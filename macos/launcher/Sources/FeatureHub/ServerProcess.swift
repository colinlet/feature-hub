import Darwin
import Foundation

/// Starts bundled `hub_server.py` and stops it when the app quits.
final class ServerProcess {
    private(set) var url: URL = URL(string: "http://127.0.0.1:9527")!
    private var process: Process?
    private var logHandle: FileHandle?

    private var supportDir: URL {
        let base = FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask).first!
        return base.appendingPathComponent("FeatureHub", isDirectory: true)
    }

    private var configURL: URL { supportDir.appendingPathComponent("hub.config.json") }
    private var dataDir: URL { supportDir.appendingPathComponent("data", isDirectory: true) }
    private var serverLogURL: URL { FeatureHubPaths.serverLog }

    private var resourcesURL: URL {
        if let url = Bundle.main.resourceURL {
            return url
        }
        // swift build / bare binary: Resources sit next to Contents when installed;
        // for local `swift run` fall back to repo layout is not supported — require .app.
        return Bundle.main.bundleURL.appendingPathComponent("Contents/Resources")
    }

    func prepareAndStart() throws {
        let fm = FileManager.default
        try fm.createDirectory(at: supportDir, withIntermediateDirectories: true)
        try fm.createDirectory(at: dataDir, withIntermediateDirectories: true)
        try FeatureHubPaths.ensureLogsDir()

        let resources = resourcesURL
        let example = resources.appendingPathComponent("hub.config.example.json")
        let python = resources.appendingPathComponent("python/bin/python3")
        let server = resources.appendingPathComponent("server/hub_server.py")
        let webDir = resources.appendingPathComponent("web")

        guard fm.isExecutableFile(atPath: python.path) else {
            let msg = "Bundled Python missing at \(python.path). Rebuild with macos/scripts/bundle-python.sh && build-app.sh."
            ShellLog.error(msg)
            throw ServerError.message(msg)
        }
        guard fm.fileExists(atPath: server.path) else {
            let msg = "Server missing at \(server.path)."
            ShellLog.error(msg)
            throw ServerError.message(msg)
        }
        guard fm.fileExists(atPath: webDir.appendingPathComponent("index.html").path) else {
            let msg = "Web root missing at \(webDir.path)."
            ShellLog.error(msg)
            throw ServerError.message(msg)
        }

        if !fm.fileExists(atPath: configURL.path) {
            guard fm.fileExists(atPath: example.path) else {
                let msg = "Config example missing at \(example.path)."
                ShellLog.error(msg)
                throw ServerError.message(msg)
            }
            try fm.copyItem(at: example, to: configURL)
            ShellLog.info("Created config at \(configURL.path)")
        }

        let (host, port) = try readHostPort(from: configURL)
        url = URL(string: "http://\(host):\(port)")!

        if isPortOpen(host: host, port: port) {
            ShellLog.info("Port \(port) already open — reusing existing server at \(url.absoluteString)")
            return
        }

        if !fm.fileExists(atPath: serverLogURL.path) {
            fm.createFile(atPath: serverLogURL.path, contents: nil)
        }
        let handle = try FileHandle(forWritingTo: serverLogURL)
        try handle.seekToEnd()
        logHandle = handle

        let proc = Process()
        proc.executableURL = python
        proc.arguments = [
            server.path,
            "--config", configURL.path,
            "--web-dir", webDir.path,
            "--data-dir", dataDir.path,
        ]
        proc.standardOutput = handle
        proc.standardError = handle
        proc.terminationHandler = { _ in
            try? handle.close()
        }

        ShellLog.info("Starting server → \(url.absoluteString); log \(serverLogURL.path)")
        try proc.run()
        process = proc

        let deadline = Date().addingTimeInterval(5)
        while Date() < deadline {
            if isPortOpen(host: host, port: port) {
                ShellLog.info("Server ready at \(url.absoluteString)")
                return
            }
            if !proc.isRunning {
                let msg = "Server exited early. See \(serverLogURL.path) and \(FeatureHubPaths.shellLog.path)"
                ShellLog.error(msg)
                throw ServerError.message(msg)
            }
            Thread.sleep(forTimeInterval: 0.15)
        }
        let msg = "Server did not become ready at \(url.absoluteString). See \(serverLogURL.path) and \(FeatureHubPaths.shellLog.path)"
        ShellLog.error(msg)
        throw ServerError.message(msg)
    }

    func stop() {
        guard let proc = process, proc.isRunning else { return }
        ShellLog.info("Stopping server")
        proc.terminate()
        let deadline = Date().addingTimeInterval(2)
        while proc.isRunning, Date() < deadline {
            Thread.sleep(forTimeInterval: 0.05)
        }
        if proc.isRunning {
            ShellLog.warning("Server still running after terminate — sending interrupt")
            proc.interrupt()
        }
        process = nil
        try? logHandle?.close()
        logHandle = nil
    }

    private func readHostPort(from config: URL) throws -> (String, Int) {
        let data = try Data(contentsOf: config)
        let obj = try JSONSerialization.jsonObject(with: data)
        guard let dict = obj as? [String: Any] else {
            return ("127.0.0.1", 9527)
        }
        let host = (dict["host"] as? String)?.trimmingCharacters(in: .whitespacesAndNewlines)
        let port: Int
        if let p = dict["port"] as? Int {
            port = p
        } else if let p = dict["port"] as? String, let n = Int(p) {
            port = n
        } else {
            port = 9527
        }
        return (host?.isEmpty == false ? host! : "127.0.0.1", port)
    }

    private func isPortOpen(host: String, port: Int) -> Bool {
        let sock = socket(AF_INET, SOCK_STREAM, 0)
        guard sock >= 0 else { return false }
        defer { close(sock) }

        var timeout = timeval(tv_sec: 0, tv_usec: 300_000)
        _ = setsockopt(sock, SOL_SOCKET, SO_RCVTIMEO, &timeout, socklen_t(MemoryLayout<timeval>.size))
        _ = setsockopt(sock, SOL_SOCKET, SO_SNDTIMEO, &timeout, socklen_t(MemoryLayout<timeval>.size))

        var addr = sockaddr_in()
        addr.sin_family = sa_family_t(AF_INET)
        addr.sin_port = in_port_t(UInt16(port).bigEndian)
        if host == "localhost" || host == "127.0.0.1" {
            addr.sin_addr = in_addr(s_addr: inet_addr("127.0.0.1"))
        } else {
            guard inet_pton(AF_INET, host, &addr.sin_addr) == 1 else { return false }
        }

        let result = withUnsafePointer(to: &addr) {
            $0.withMemoryRebound(to: sockaddr.self, capacity: 1) {
                connect(sock, $0, socklen_t(MemoryLayout<sockaddr_in>.size))
            }
        }
        return result == 0
    }
}

enum ServerError: LocalizedError {
    case message(String)
    var errorDescription: String? {
        switch self {
        case .message(let s): return s
        }
    }
}
