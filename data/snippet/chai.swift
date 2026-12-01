struct Counter: Model {
    var count = 0

    func initialize() -> Command? { nil }

    mutating func update(_ msg: any Message) -> Command? {
        guard let key = msg as? KeyMsg else { return nil }
        switch key.type {
        case .up:        count += 1
        case .down:      count -= 1
        case .ctrl("c"): return .quit
        default:         break
        }
        return nil
    }

    var body: ViewOutput {
        "Count: \(count)\n\nPress ↑/↓ to change, Ctrl+C to quit.\n"
    }
}

@main struct App {
    static func main() async throws {
        try await Program(Counter()).run()
    }
}
