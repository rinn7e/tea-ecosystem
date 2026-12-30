enum Msg {
  ViewportChanged(@common.Viewport)
}

#derive(Eq)
struct Model {
  width : Double
  height : Double
}

fn subscriptions(model : Model, emit : Emit[Msg]) -> @sub.Sub {
  ignore(model)
  @sub.on_resize(v => emit(ViewportChanged(v)))
}

fn app() -> Val[Html] {
  let (model, _) = @rabbita.create_state(
    { width: 0, height: 0, },
    subscriptions~,
    update=fn(_, msg, _) {
      let model = match msg {
        ViewportChanged(viewport) =>
          { width: viewport.width, height: viewport.height, }
      }
      (model, none)
    },
  )
  model.map(model => {
    div([
      h1("viewport"),
      p("width = \{model.width}"),
      p("height = \{model.height}"),
    ])
  })
}
