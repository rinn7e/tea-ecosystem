type msg = Inc | Dec

let counter_app = {
  init = (0, CmdNone);
  update = (fun msg count -> match msg with
    | Inc -> (count + 1, CmdNone)
    | Dec -> (count - 1, CmdNone));
  subscriptions = (fun _ -> sub_key_press (fun key -> match key with
    | KeyChar '+' -> Some Inc
    | KeyChar '-' -> Some Dec
    | _ -> None));
  view = (fun count ->
    layout [
      section ~title:"Counter" [ s ("Count: " ^ string_of_int count) ];
      br;
      ul [ li (s "Press `+` or `-`") ]
    ]);
}

let () = run_app counter_app
