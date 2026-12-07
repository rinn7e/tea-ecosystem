object CounterApp extends LayoutzApp[Int, String] {
  def init = (0, Cmd.none)

  def update(msg: String, count: Int) = msg match {
    case "inc" => (count + 1, Cmd.none)
    case "dec" => (count - 1, Cmd.none)
    case _     => (count, Cmd.none)
  }

  def subscriptions(count: Int) =
    Sub.onKeyPress {
      case Key.Char('+') => Some("inc")
      case Key.Char('-') => Some("dec")
      case _             => None
    }

  def view(count: Int) = vstack(
    section("Counter")(s"Count: $count"),
    br,
    ul("Press `+` or `-` to change counter"),
    ul("Press Ctrl+Q to quit")
  )

}

object CounterAppRunner {
  def main(args: Array[String]): Unit = CounterApp.run
}
