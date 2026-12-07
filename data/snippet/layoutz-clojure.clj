(run-app
  {:init (fn [] [{:n 0} (cmd-none)])
   :update (fn [msg state]
             (case msg
               :inc [(update state :n inc) (cmd-none)]
               :dec [(update state :n dec) (cmd-none)]
               [state (cmd-none)]))
   :subscriptions (fn [_]
                    (sub-key-press
                      (fn [{:keys [type]}]
                        (case type :up :inc :down :dec nil))))
   :view (fn [{:keys [n]}]
           (layout
             [(section "Counter" (str "Count: " n))
              br
              (ul ["Press up/down" "Ctrl-Q to quit"])]))})
```
(run-app app)                          ;; default options
(run-app app {:alignment :center})     ;; centered in terminal
(run-inline app)                       ;; animate in-place, no alt screen
