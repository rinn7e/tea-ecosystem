type Model struct {
	Count int
}

type Increment struct{}

var button widget.Clickable
var theme = material.NewTheme()

func run() {
	w := mvu.NewWindow(app.Title("MVU Counter"))

	update := func(model Model, message mvu.Message) (Model, mvu.Command) {
		switch message.(type) {
		case Increment:
			model.Count++
		}
		return model, mvu.DoNothing()
	}

	view := func(model Model) layout.Widget {
		return func(gtx layout.Context) layout.Dimensions {
			for button.Clicked(gtx) {
				mvu.MessageOp{Message: Increment{}}.Add(gtx.Ops)
			}

			return layout.Center.Layout(gtx,
				material.Button(theme, &button, fmt.Sprintf("Count: %d", model.Count)).Layout,
			)
		}
	}

	init := func() (Model, mvu.Command) {
		return Model{}, mvu.DoNothing()
	}

	if err := mvu.Run(w, init, update, view); err != nil {
		log.Fatal(err)
	}
	os.Exit(0)
}
