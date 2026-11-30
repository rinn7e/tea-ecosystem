type Doc = { count: number };
type Intent = { kind: "increment" };

function update(doc: Doc, intent: Intent): Doc {
  return intent.kind === "increment"
    ? { count: doc.count + 1 }
    : doc;
}

const Button = part("button")
  .props<{ label: string; press: Intent }>()
  .size((props, measure) => v(measure.text(props.label).x + 28, 34))
  .style((tokens, channels) => ({
    fill: tokens.mix(tokens.surface, tokens.accent, 0.2 + 0.3 * channels.hover + 0.4 * channels.press),
    lift: 2 * channels.hover - 2 * channels.press,
    text: tokens.text,
  }))
  .render((node, paint, style) => {
    paint.box(node.rect.raise(style.lift), 8, style.fill);
    paint.label(node.props.label, node.rect.center, style.text);
  })
  .press((node) => node.props.press);

function view(doc: Doc) {
  return Stack("root", { gap: 12, pad: 24 }, [
    Label("message", { text: `Clicked ${doc.count} times` }),
    Button("button", { label: "Click me", press: { kind: "increment" } }),
  ]);
}

const canvas = document.getElementById("app") as HTMLCanvasElement;
mount(canvas, { init: { count: 0 }, update, view });
