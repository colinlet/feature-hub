import AppKit
@preconcurrency import WebKit

final class AppDelegate: NSObject, NSApplicationDelegate, NSWindowDelegate, WKUIDelegate {
    var window: NSWindow?
    var webView: WKWebView?
    let server = ServerProcess()

    func applicationDidFinishLaunching(_ notification: Notification) {
        ShellLog.info("Feature Hub launching")
        installMainMenu()

        let window = NSWindow(
            contentRect: NSRect(x: 0, y: 0, width: 1200, height: 800),
            // Do not set .fullScreen here — AppKit toggles that bit itself.
            styleMask: [.titled, .closable, .miniaturizable, .resizable],
            backing: .buffered,
            defer: false
        )
        window.title = "Feature Hub"
        window.center()
        window.delegate = self
        window.minSize = NSSize(width: 900, height: 600)
        window.collectionBehavior.insert(.fullScreenPrimary)

        let webView = WKWebView(frame: window.contentView?.bounds ?? .zero)
        webView.autoresizingMask = [.width, .height]
        webView.uiDelegate = self
        window.contentView = webView
        self.webView = webView
        self.window = window

        window.makeKeyAndOrderFront(nil)
        NSApp.activate(ignoringOtherApps: true)

        DispatchQueue.global(qos: .userInitiated).async { [weak self] in
            guard let self else { return }
            do {
                try self.server.prepareAndStart()
                let url = self.server.url
                DispatchQueue.main.async {
                    self.webView?.load(URLRequest(url: url))
                }
            } catch {
                DispatchQueue.main.async {
                    self.showError(error.localizedDescription)
                }
            }
        }
    }

    func applicationShouldTerminateAfterLastWindowClosed(_ sender: NSApplication) -> Bool {
        true
    }

    func applicationWillTerminate(_ notification: Notification) {
        ShellLog.info("Feature Hub terminating")
        server.stop()
    }

    // MARK: - Menu

    private func installMainMenu() {
        let mainMenu = NSMenu()

        let appMenuItem = NSMenuItem()
        mainMenu.addItem(appMenuItem)

        let appMenu = NSMenu(title: "Feature Hub")
        appMenuItem.submenu = appMenu

        appMenu.addItem(
            withTitle: "About Feature Hub",
            action: #selector(NSApplication.orderFrontStandardAboutPanel(_:)),
            keyEquivalent: ""
        )
        appMenu.addItem(.separator())

        let settingsItem = NSMenuItem(
            title: "Settings…",
            action: #selector(showSettings(_:)),
            keyEquivalent: ","
        )
        settingsItem.target = self
        appMenu.addItem(settingsItem)
        appMenu.addItem(.separator())

        appMenu.addItem(
            withTitle: "Quit Feature Hub",
            action: #selector(NSApplication.terminate(_:)),
            keyEquivalent: "q"
        )

        // Edit menu so WKWebView / settings fields get standard copy-paste shortcuts.
        let editMenuItem = NSMenuItem()
        mainMenu.addItem(editMenuItem)
        let editMenu = NSMenu(title: "Edit")
        editMenuItem.submenu = editMenu
        editMenu.addItem(withTitle: "Undo", action: Selector(("undo:")), keyEquivalent: "z")
        editMenu.addItem(withTitle: "Redo", action: Selector(("redo:")), keyEquivalent: "Z")
        editMenu.addItem(.separator())
        editMenu.addItem(withTitle: "Cut", action: #selector(NSText.cut(_:)), keyEquivalent: "x")
        editMenu.addItem(withTitle: "Copy", action: #selector(NSText.copy(_:)), keyEquivalent: "c")
        editMenu.addItem(withTitle: "Paste", action: #selector(NSText.paste(_:)), keyEquivalent: "v")
        editMenu.addItem(withTitle: "Select All", action: #selector(NSText.selectAll(_:)), keyEquivalent: "a")

        let windowMenuItem = NSMenuItem()
        mainMenu.addItem(windowMenuItem)
        let windowMenu = NSMenu(title: "Window")
        windowMenuItem.submenu = windowMenu

        let minimizeItem = NSMenuItem(
            title: "Minimize",
            action: #selector(minimizeWindow(_:)),
            keyEquivalent: "m"
        )
        minimizeItem.target = self
        windowMenu.addItem(minimizeItem)

        let zoomItem = NSMenuItem(
            title: "Zoom",
            action: #selector(zoomWindow(_:)),
            keyEquivalent: ""
        )
        zoomItem.target = self
        windowMenu.addItem(zoomItem)

        windowMenu.addItem(.separator())

        let fullScreenItem = NSMenuItem(
            title: "Enter Full Screen",
            action: #selector(toggleFullScreenWindow(_:)),
            keyEquivalent: "f"
        )
        fullScreenItem.keyEquivalentModifierMask = [.control, .command]
        fullScreenItem.target = self
        windowMenu.addItem(fullScreenItem)

        NSApp.windowsMenu = windowMenu
        NSApp.mainMenu = mainMenu
    }

    @objc private func minimizeWindow(_ sender: Any?) {
        window?.performMiniaturize(sender)
    }

    @objc private func zoomWindow(_ sender: Any?) {
        window?.zoom(sender)
    }

    @objc private func toggleFullScreenWindow(_ sender: Any?) {
        window?.toggleFullScreen(sender)
    }

    @objc private func showSettings(_ sender: Any?) {
        window?.makeKeyAndOrderFront(nil)
        NSApp.activate(ignoringOtherApps: true)

        let js = """
        (function () {
          if (window.FeatureHubSettings && typeof window.FeatureHubSettings.open === 'function') {
            window.FeatureHubSettings.open();
            return true;
          }
          return false;
        })()
        """

        guard let webView else {
            showSettingsNotReady(detail: "WKWebView is nil")
            return
        }

        webView.evaluateJavaScript(js) { [weak self] result, error in
            DispatchQueue.main.async {
                if let error {
                    self?.showSettingsNotReady(detail: error.localizedDescription)
                } else if (result as? Bool) != true {
                    self?.showSettingsNotReady(detail: "FeatureHubSettings.open unavailable")
                }
            }
        }
    }

    private func showSettingsNotReady(detail: String) {
        ShellLog.warning("Settings unavailable: \(detail)")
        let alert = NSAlert()
        alert.messageText = "Settings unavailable"
        alert.informativeText =
            "Feature Hub is still starting. Try again once the window has loaded.\n\nSee \(FeatureHubPaths.shellLog.path)"
        alert.alertStyle = .informational
        alert.runModal()
    }

    private func showError(_ message: String) {
        ShellLog.error("Start failed: \(message)")
        let alert = NSAlert()
        alert.messageText = "Feature Hub failed to start"
        alert.informativeText =
            "\(message)\n\nLogs:\n\(FeatureHubPaths.shellLog.path)\n\(FeatureHubPaths.serverLog.path)"
        alert.alertStyle = .critical
        alert.runModal()
        NSApp.terminate(nil)
    }

    // MARK: - WKUIDelegate (window.alert / confirm / prompt)

    func webView(
        _ webView: WKWebView,
        runJavaScriptAlertPanelWithMessage message: String,
        initiatedByFrame frame: WKFrameInfo,
        completionHandler: @escaping () -> Void
    ) {
        let alert = NSAlert()
        alert.messageText = window?.title ?? "Feature Hub"
        alert.informativeText = message
        alert.alertStyle = .informational
        alert.addButton(withTitle: "OK")
        if let host = window ?? NSApp.mainWindow {
            alert.beginSheetModal(for: host) { _ in
                completionHandler()
            }
        } else {
            alert.runModal()
            completionHandler()
        }
    }

    func webView(
        _ webView: WKWebView,
        runJavaScriptConfirmPanelWithMessage message: String,
        initiatedByFrame frame: WKFrameInfo,
        completionHandler: @escaping (Bool) -> Void
    ) {
        let alert = NSAlert()
        alert.messageText = window?.title ?? "Feature Hub"
        alert.informativeText = message
        alert.alertStyle = .warning
        alert.addButton(withTitle: "OK")
        alert.addButton(withTitle: "Cancel")
        let host = window ?? NSApp.mainWindow
        if let host {
            alert.beginSheetModal(for: host) { response in
                completionHandler(response == .alertFirstButtonReturn)
            }
        } else {
            completionHandler(alert.runModal() == .alertFirstButtonReturn)
        }
    }

    func webView(
        _ webView: WKWebView,
        runJavaScriptTextInputPanelWithPrompt prompt: String,
        defaultText: String?,
        initiatedByFrame frame: WKFrameInfo,
        completionHandler: @escaping (String?) -> Void
    ) {
        let alert = NSAlert()
        alert.messageText = window?.title ?? "Feature Hub"
        alert.informativeText = prompt
        alert.alertStyle = .informational
        alert.addButton(withTitle: "OK")
        alert.addButton(withTitle: "Cancel")
        let field = NSTextField(frame: NSRect(x: 0, y: 0, width: 280, height: 24))
        field.stringValue = defaultText ?? ""
        alert.accessoryView = field
        let host = window ?? NSApp.mainWindow
        let finish: (NSApplication.ModalResponse) -> Void = { response in
            completionHandler(response == .alertFirstButtonReturn ? field.stringValue : nil)
        }
        if let host {
            alert.beginSheetModal(for: host, completionHandler: finish)
        } else {
            finish(alert.runModal())
        }
    }
}

let app = NSApplication.shared
let delegate = AppDelegate()
app.delegate = delegate
app.setActivationPolicy(.regular)
app.run()
