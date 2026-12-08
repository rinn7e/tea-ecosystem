public sealed record Model(Forecast? Forecast, bool IsLoading, string? Error);

public abstract record Msg
{
  public sealed record Fetch : Msg;
  public sealed record Received(Forecast Forecast) : Msg;
  public sealed record Failed(string Error) : Msg;
}

protected override Model Init() => new(null, false, null);

protected override (Model, Cmd<Msg>) UpdateWithCmd(Msg msg, Model model) => msg switch
{
  Msg.Fetch when !model.IsLoading => (
    model with { IsLoading = true, Error = null },
    Cmd.OfTask<Forecast, Msg>(Api.GetForecastAsync, f => new Msg.Received(f), e => new Msg.Failed(e.Message))),
  Msg.Received m => (model with { Forecast = m.Forecast, IsLoading = false }, Cmd.None<Msg>()),
  Msg.Failed m => (model with { IsLoading = false, Error = m.Error }, Cmd.None<Msg>()),
  _ => (model, Cmd.None<Msg>())
};
