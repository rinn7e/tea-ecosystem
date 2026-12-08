import * as O from 'fp-ts/Option'
import * as R from 'fp-ts/ReadonlyRecord'
import { pipe } from 'fp-ts/function'

// The language names the data no longer uses, each with the name its
// entries took. A link that filters by a retired name
// (`?language=ClojureScript`) still opens the same entries, and the next URL
// the app writes spells it with the current name (the address bar keeps the
// old one until then): a change in the data never changes what a URL opens. Add a line here whenever entries move from one
// language name to another; a test keeps every retired name out of the data.
export const retiredLanguages: Readonly<Record<string, string>> = {
  // Clojure compiled to JavaScript: the data names the language, not where
  // it compiles to (2026-12-08)
  ClojureScript: 'Clojure',
}

// The name a language has in the data now. `R.lookup` reads own keys only:
// an index would return what every object inherits (`constructor`,
// `__proto__`) for a link such as `?language=constructor`.
export const currentLanguageOf = (name: string): string =>
  pipe(
    R.lookup(name)(retiredLanguages),
    O.getOrElse(() => name),
  )
