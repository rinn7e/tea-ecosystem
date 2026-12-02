const NoteTitleMessage = UiSchema.TaggedEnum({
  UpdatedTitle: { title: Schema.String },
  SubmittedTitleForm: {},
  SucceededRenameNote: { note: Note },
  FailedRenameNote: { reason: Schema.String }
})
const NoteTitleEvents = UiSchema.TaggedEnum({ Renamed: { note: Note } })

class RenameNote extends Command.Service<RenameNote>()("notes/RenameNote", {
  args: { note: Note },
  success: NoteTitleMessage
}) {
  static readonly layer = this.toLayer(Effect.gen(function*() {
    const notes = yield* Notes
    return ({ note }) =>
      notes.save(note).pipe(Effect.match({
        onSuccess: (note) => NoteTitleMessage.SucceededRenameNote({ note }),
        onFailure: ({ reason }) => NoteTitleMessage.FailedRenameNote({ reason })
      }))
  }))
}

export const NoteTitle = Html.component({
  name: "NoteTitle",
  props: Schema.Struct({ note: Note }),
  model: Schema.Struct({ title: Schema.String, error: Schema.NullOr(Schema.String) }),
  message: NoteTitleMessage,
  events: NoteTitleEvents
}).make({
  init: ($) => ({ title: $.props.note.title, error: null }),
  update: {
    UpdatedTitle: ($, { title }) => $.evolve({ title }),
    SubmittedTitleForm: ($) =>
      $.evolve({ error: null })
        .run(RenameNote.make({ note: { ...$.props.note, title: $.model.title } })),
    SucceededRenameNote: ($, { note }) => $.emit(NoteTitleEvents.Renamed({ note })),
    FailedRenameNote: ($, { reason }) => $.evolve({ error: reason })
  },
  view: (h, model) =>
    h.form.on("submit", NoteTitleMessage.SubmittedTitleForm()).children(
      h.input.value(model.title)
        .on("input", ({ value }) => NoteTitleMessage.UpdatedTitle({ title: value })),
      h.button.disabled(h.isRunning(RenameNote)).children("Rename"),
      model.error && h.p.attr("role", "alert").children(model.error)
    )
}).pipe(
  Component.provide(RenameNote.layer.pipe(Layer.provide(Notes.layerHttp)))
)
