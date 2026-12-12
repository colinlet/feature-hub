import Foundation

enum FeatureHubPaths {
    static var root: URL {
        FileManager.default.homeDirectoryForCurrentUser
            .appendingPathComponent(".feature-hub", isDirectory: true)
    }

    static var logsDir: URL {
        root.appendingPathComponent("logs", isDirectory: true)
    }

    static var serverLog: URL {
        logsDir.appendingPathComponent("server.log")
    }

    static var shellLog: URL {
        logsDir.appendingPathComponent("shell.log")
    }

    static func ensureLogsDir() throws {
        try FileManager.default.createDirectory(at: logsDir, withIntermediateDirectories: true)
    }
}

/// Append-only shell diagnostics under ~/.feature-hub/logs/shell.log
enum ShellLog {
    enum Level: String {
        case info
        case warning
        case error
    }

    private static let lock = NSLock()
    private static let iso: ISO8601DateFormatter = {
        let f = ISO8601DateFormatter()
        f.formatOptions = [.withInternetDateTime, .withFractionalSeconds]
        return f
    }()

    static func info(_ message: String) { append(.info, message) }
    static func warning(_ message: String) { append(.warning, message) }
    static func error(_ message: String) { append(.error, message) }

    static func append(_ level: Level, _ message: String) {
        lock.lock()
        defer { lock.unlock() }

        do {
            try FeatureHubPaths.ensureLogsDir()
            let line = "[\(iso.string(from: Date()))] \(level.rawValue.uppercased()) \(message)\n"
            let url = FeatureHubPaths.shellLog
            if !FileManager.default.fileExists(atPath: url.path) {
                FileManager.default.createFile(atPath: url.path, contents: nil)
            }
            let handle = try FileHandle(forWritingTo: url)
            defer { try? handle.close() }
            try handle.seekToEnd()
            if let data = line.data(using: .utf8) {
                try handle.write(contentsOf: data)
            }
        } catch {
            // Last resort: stderr so Console.app may still show something.
            fputs("ShellLog failed: \(error.localizedDescription)\n", stderr)
            fputs("\(level.rawValue): \(message)\n", stderr)
        }
    }
}
