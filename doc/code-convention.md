# Code convention

The rules of this app. They follow the code convention of the realworld `frontend-web` (`rinn7e/realworld-fullstack-react-tea-cup-haskell`), cut down to a frontend with no backend, plus the parts that are new here: the screen stack, the scroll of history entries and the data files.

## Contents

- [Architecture](#architecture)
- [Navigation and the URL](#navigation-and-the-url)
- [The screen stack](#the-screen-stack)
- [No update wrapper (and the URL exception)](#no-update-wrapper-and-the-url-exception)
- [Follow the component tree](#follow-the-component-tree)
- [One source of truth](#one-source-of-truth)
- [Make impossible states impossible](#make-impossible-states-impossible)
- [Make impossible updates impossible](#make-impossible-updates-impossible)
- [Data files](#data-files)
- [The samples of the guide](#the-samples-of-the-guide)
- [TypeScript](#typescript)
- [Comments](#comments)
- [File structure](#file-structure)
- [Views](#views)
- [Styling](#styling)
- [Tests](#tests)
- [The privacy page](#the-privacy-page)

## Architecture

- The app is The Elm Architecture with `react-tea-cup` and `tea-cup-fp`: one root `Model` (`src/type.ts`), changed only through `Msg` messages in `src/update.ts`, and a tree of TEA components below it (the root, a screen, its sub-components). Each component has its own `Model`, `Msg` and `update` and talks only to its direct children.
- Every side effect (the title, the scroll, `localStorage`) runs inside a `Cmd` (`cmdSucceed` of `@rinn7e/tea-cup-prelude`), never inside an update handler. The one exception is the URL, written by the listener of the program (see [No update wrapper (and the URL exception)](#no-update-wrapper-and-the-url-exception)).
- A parent that reacts to a message of a child does it in the `case` of that message, with `updateAndCmd` in a `pipe`. Prefer calling a handler directly over `msgCmd`, which costs an extra step.

```ts
// Bad: IO inside the handler
const handler = (model: Model): [Model, Cmd<Msg>] => {
  document.title = titleOf(model)
  return [model, Cmd.none()]
}

// Good: IO in a command
export const setTitleCmd = (model: Model): Cmd<Msg> =>
  cmdSucceed(() => {
    document.title = titleOf(model)
  })
```

## Navigation and the URL

The app owns where it is; the URL only follows. This is the architecture of every move of the app, and no change may break it, not even to work around a browser (the swipe back of Safari, a scroll restored too early):

- The URL is a thin wrapper around the destination: written only from it (`destinationOf`, read from the models), after a step, by the one URL writer (`urlWriterOf`, see [No update wrapper (and the URL exception)](#no-update-wrapper-and-the-url-exception)). Nothing else writes the URL or the history: no view, no handler, no `Cmd`.
- The URL is read only at boot and on the browser back and forward (`UrlChanged`), never to decide anything else.
- A link, a button or anything else that moves the app only dispatches its message (`Navigate`); the step decides where the app goes, and the URL follows it. It never pushes a URL or saves a scroll itself: the writes that leave an entry save its scroll (`pushUrl`, `backOrPushUrl`).
- Only `src/common/util/browser-history.ts` touches `window.history`, `location` or `navigation`, and only `src/util/url.ts` imports its writes; ESLint refuses both anywhere else (`eslint.config.js`). A fix that seems to need the history elsewhere belongs in the URL writer instead.

The words:

- **Destination** (`src/common/type/destination/`): where the app is, a `screen` with its params. It is never stored: `destinationOf(model)` (`src/util/destination.ts`) reads it from the models that show it.
- **Screen**: what the destination shows, with its params (`CatalogScreen` with its `filter`, `FrameworkScreen` with its `frameworkId`, `BuildScreen` with its `language`). The screen components live in `src/screen/`. There are no pages.
- **`NavigationMsg`**: every move of the app (`Navigate`, and `UrlChanged` for a landing on a history entry), handled by `navigationMsgHandler` (`src/handler/navigation-handler.ts`), which opens the screen of the destination (`openDestination`).
- **The URL** is an adapter at the edges (`src/util/url.ts`). It is written from the destination after every step, by the URL writer of the program (`urlWriterOf`), and read only at boot (`bootDestinationOf`) and on a landing (`urlChangedMsg`). `parseDestination` and `toUrlString` are the only code that knows its spelling. URLs use full readable names (`/framework/miso`, `?tier=superset`, `?language=kotlin`), a choice of several is a list with plain commas (`?target=mobile,tui`), and a rename in the code never changes the spelling of a URL (an old `?includeArchived=true` still opens with every status shown).

How the history follows a step (`urlWriteOf`):

1. A landing (`UrlChanged`) already has its entry: it writes nothing, unless the app shows another destination than the one its URL opens (then it replaces).
2. The same destination writes nothing.
3. Typing in the search of a list, or changing only its order (a header of the table, or the sort menu of the cards, whose arrow keys change it at every step), replaces the entry (`isRefinement`): refining a list is not a new place.
4. A step onto a screen below the one shown goes back in the history when the entry under the current one holds its URL (`BackOrPushUrl`, see the next section).
5. Any other change of destination pushes an entry.

## The screen stack

The stack is a list at the bottom (the catalog, or the TEA-adjacent list) and the page of one of its entries over it (`listOf(entry)` says which list an entry belongs to). The rubric, the about and privacy pages, the guide and Not Found stand alone: a move switches to them, it does not stack them (`screenStackOf` in `src/util/screen-stack.ts`).

- **Both lists stay alive.** The root keeps the model of each list screen (`Model.catalog`, `Model.adjacent`: the model of `catalog-screen` and of `adjacent-screen`, each wrapping its listing) under every screen, so their filters survive an entry page. Every link back to a list uses `listDestinationOf(model, list)`.
- **Back or push.** Closing an entry page onto its list (`isScreenBelow`, read from the two destinations, whatever message made the step) goes back in the history of the browser when the entry right under the current one holds the URL it returns to (`backOrPushUrl`, read from the Navigation API when the write runs). So the in-app back and the browser back are the same step, and the page closed is not pushed over the catalog. Otherwise (the page was opened from a shared link, or the browser has no Navigation API) it pushes, at the top.
- **The landing of that back** comes back as `UrlChanged` to the destination already shown. It changes no model; it only restores the scroll.
- **Scroll.** The page scrolls in its own box, not the window (`src/common/util/page-scroll.ts`, drawn by `App`), with the tab bar of a phone below it as a sibling: the window never scrolls, so Safari on a phone keeps its toolbar the same size and the page never slides under the tab bar. Read and move the scroll of the page only through that module (`pageScrollTop`, `scrollPageTo`), never with `window.scrollY` or `window.scrollTo`; its scroll does not bubble to the window, so a subscription catches it in the capture phase. The app restores the scroll itself (`history.scrollRestoration = 'manual'`). The browser restores it when the traversal lands, before the screen of the entry is drawn, which clamped a long catalog to the height of the short page it replaced. Each history entry keeps its `scrollY` in its state: every write that leaves it saves it (`pushUrl`, `backOrPushUrl`), while the page is still the one it leaves, and `UrlChanged` reads it when the browser lands (`savedScrollOfEntry`). The view never writes the history: `Link` only dispatches its `Navigate`, with the scroll of the page at the click (a read, the input of the move, like the text of a field). Every move sets where its screen is drawn (`Model.scroll`): a landing at the scroll saved in its entry, a step down the stack at the scroll the list was left at (`Model.listScrollY`, from the `scrollY` of the `Navigate` that left it), any other move at the top. `App` scrolls there in a layout effect (`useScrollOf`), after React has drawn the screen and before the browser paints it, so a list never shows at the top for a frame before its scroll comes back. Never scroll from a command on a move: a command runs before the next screen is drawn, while the page still has the height of the one it replaces.

## No update wrapper (and the URL exception)

Do not add a step by wrapping the whole `update` of a component to run after every message. Put the step in the `case` of the messages that change that state, with `updateAndCmd` in its `pipe`. A wrapper hides the step from whoever reads the `case`.

The one exception is the URL, and it is not a wrapper either: it is the listener of the program (`urlWriterOf` in `src/util/url.ts`, passed as `listener` in `src/program.tsx`). The URL is not state: it is written from the destination, which is read from the models, the same way the view is rendered from them. The program calls the listener right after `update` and before React draws the step (a `Cmd` runs only after the render), so a push still sees the page it leaves and saves its scroll in the entry it leaves. The listener keeps the model of the step before, decides from the state before and after the step (`urlWriteOf`; the message only says whether the step was a landing), writes at once, and dispatches nothing, so it never changes a model or writes again. Nothing else writes the history: not the view, not a handler, not a command (the one command on it, `manualScrollRestorationCmd`, sets how the browser restores the scroll at boot, and writes no entry). The URL is read only at boot (the `location` that `ProgramWithNav` gives `init`) and on a landing (`urlChangedMsg`). The lint holds it (`eslint.config.js`): only `src/common/util/browser-history.ts` may touch `history`, `location` or `navigation` of the browser, and only `src/util/url.ts` may import its writes (`pushUrl`, `replaceUrl`, `backOrPushUrl`). Nothing may wrap `update`.

## Follow the component tree

Components nest as a tree, and their `init` and handlers nest the same way: each one sets up or updates its own model and calls those of its direct children, nothing more. When a child must react to something new, add the step to the function that already passes this kind of change down to it, in the component that owns the child. Never reshape the code to fit navigation: navigation lives in the tree.

## One source of truth

Every fact lives in one place in the model, and the types allow only the states that can happen. Do not keep a second copy of something the model already holds, and do not add a field whose value can be worked out from another one.

- The destination is never stored. The screen model says which screen is shown (its tag, read by `currentScreenOf`), and a screen with params keeps them as fields of its own: the catalog `filter`, the framework of a framework page, the `language` of the guide.
- A change of a param (a filter, a language) only updates its owner. The URL follows after the step, with no navigation.

## Make impossible states impossible

A state the app cannot be in must not type check, or, when a type cannot say it, must fail a test. Then no view has to work out again whether a value makes sense, and a new feature cannot read a meaning two ways. A run of review findings in one area (each a case where two values meant the same, or a value meant nothing) is the sign that the type allows too much: fix the type, not the cases.

1. One state per meaning. When two values mean the same (no box ticked and every box ticked both narrow nothing), make them one state, and keep a flag for what tells the two apart on screen (`allSelected`: every box drawn ticked, every option named in the URL, for the statuses the state "Show the archived" leads to, where the archived line offers Hide, and a count on the Filters button with Clear filters shown, `isAnyTicked`). A filter of the popover is a `Choice` (`src/common/type/destination/choice.ts`), never a plain array: `Any` narrows nothing, and `Only` holds some of the options it was given, never every one (each caller passes the options of its list). Whether a filter narrows is always `narrowsChoice`, never a count of options. The statuses add `Default` (active and quiet) to it (`StatusChoice`).
2. A field that applies to one case lives in that case. Put it inside a variant of a tagged union, never side by side with a field of another case: the model of a page screen (framework, rubric, about, build) is in its `ScreenModel` variant, not an optional field of the root, and the filter of a list is a `CatalogFilter` (with its tiers and category of entry) or an `AdjacentFilter` (with what an entry lacks), tagged by `list`, so neither can hold a filter of the other list. A list screen holds the filter of its own list (`Listing.Model<CatalogFilter>`), and the listing reads which list it shows from its filter, not from a second prop. The two list models are the exception on purpose: they stay on the root (`Model.catalog`, `Model.adjacent`) because they live under every screen.
3. Values that change together are one union, not several flags. A tooltip is `Option<Tooltip>` with a `phase` (`waiting`, `shown`, `leaving`), and the popover is `closed`, `open` or `closing`, never two booleans that could both be true.
4. Normalize at the edges. A value from outside (the URL, a toggle, a filter carried to the other list) goes through the one function that builds the state (`choiceOf`, `statusChoiceOf`), so the views only read. A value with an owner is branded (next section), so nothing else can build it.
5. Derive, do not store. A value that follows from another (the logos in a row from the width, the first recent day from the time) is computed where it is read, or passed as a derived prop, never kept as a second field.
6. When the type cannot hold it, a test does. The data files are plain JSON, so the rules of an entry (its tier holds the rubric, a public repository has its dates, an entry of `data/adjacent.json` has the tier `adjacent`) are checked by `tests/common/data/catalog.test.ts`. Name the test next to the field it guards.

## Make impossible updates impossible

A fact with an owner gets a type only its owner makes, so a write that skips the owner does not type check: a branded type, `Brand<T, B>` (`src/common/type/brand-wrapper.ts`), where `B` is a `declare class` with one private method that the owner declares next to the type and never exports.

| Value                    | Made only by                                                                                                                  | So you cannot                                                                                                                            |
| ------------------------ | ----------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| `CurrentScreenModel`     | `currentScreenModelOfMove` (used by the navigation only), `sameScreenWith` (`src/type.ts`)                                    | change the screen without a move                                                                                                         |
| `Choice`, `StatusChoice` | `choiceOf`, `anyChoice`, `statusChoiceOf`, `defaultStatusChoice`, `anyStatusChoice` (`src/common/type/destination/choice.ts`) | store a filter that ticks every option it was given as narrowing, or holds one outside them (each caller passes the options of its list) |

- Reading stays free: a brand is a subtype.
- `eslint.config.js` forbids `currentScreenModelOfMove` outside the navigation and tests.
- Review blocks a cast to an owned type outside its owner file, and a screen model fresh from a screen `init` handed to `sameScreenWith` (that is a move).

## Data files

- The catalog is `data/frameworks.json` and `data/adjacent.json`, decoded at load with the `io-ts` codecs of `src/common/type/framework.ts` (`decodeOrThrow` in `src/common/data/catalog.ts`). The tests decode them in CI, so a file that does not decode never ships.
- Every entry must hold the rules of its tier (`rubricProblemsOf`). Every tier of the catalog needs the requirements of full TEA (`missedRequirementsOf`): Model, Msg, update and Cmd `native`, Sub `native` or `managed`. An `equivalent` grade describes a part and never meets a requirement. A superset is full TEA plus something beyond it, named in a note that starts with `Superset: `; an entry with nothing beyond TEA is full TEA. A library that misses a requirement goes to `data/adjacent.json`, and its first note says which and why (`Misses Cmd and Sub: ...`, in the order Model, Msg, update, Cmd, Sub).
- `language` is the language the entry is written in, not where it compiles to: ClojureScript is `Clojure`, a Fable app is `F#`, BuckleScript TEA is `OCaml` and Miso is `Haskell`, and their `targets` say they run in the browser. One language has one name, so its logo shows once in the row of languages. Entries that move from one name to another leave the old one in `retiredLanguages` (`src/common/data/retired-language.ts`), so a link that filters by it still opens them; a test keeps a retired name out of the data.
- A project in several languages is one entry when its languages are used together in one app, and one entry per language when each port stands alone. Together: one runtime with an API in each language (MVUish, `F# and C#`), or one design shipped for each platform of one product (Keemun and Workflow, `Kotlin and Swift`: the Android half in Kotlin, the iOS half in Swift, even from two repositories). Its `language` names both, joined by `and`, and the row of languages shows each. Alone: ports of one design that an app picks one of (Layoutz in Haskell, Scala, OCaml and Clojure, from one repository): one entry each, named `<Name> (<Language>)`, each with its own `source`, grades and example, since the ports differ (only the Haskell views of Layoutz send messages). A developer then finds each port among the entries of its own language.
- An `id` is the URL segment of the page (`/framework/<id>`): lowercase words joined by `-`, unique across both files, never renamed.
- `verified: true` only when every grade of the entry was checked against its docs or source.
- `discoveredAt` is the time the entry was added to the catalog, in UTC (`YYYY-MM-DDTHH:MM:SSZ`), on every entry: the time of the commit that adds it, or for an entry the weekly search found, the time of its run, so the entries of one day sort newest first under "Newly added". Everything else shows and compares only its day (`addedDayOf`). An entry added after the first list (`FIRST_LIST_DAY`, 2026-11-13) shows the ribbon "Recently added" on its card and its page for `RECENT_DAYS` (30) days (`isRecentlyAdded`); on its page the ribbon also holds the day it was added (`addedView`), which an older entry shows as a plain date in the same place; the root passes the first day that still counts (`recentSinceOf`), so a view is drawn again once a day, not every minute. The table shows the day in its Added column instead of a ribbon.
- `repo` is required: the full URL of the public repository of the entry (`https://<host>/<owner>/<name>`), on any host: GitHub, GitLab, Codeberg or another Gitea. Check the README and the registry page (crates.io, pub.dev) for it first. Only when the source is not public (hojicha: a Gitea that needs a sign-in) does `repo` fall back to the website of the entry, and `website` then holds the same URL. That equal `website` is what marks the fallback: the code and `scripts/fetch-repo-stats.mjs` tell the two apart by it (`hasPublicRepo`), so a repository on any host, a self-hosted Gitea or Forgejo included, counts as public, and a test lists the entries that fall back. `stars`, `createdAt` and `updatedAt` (the day of the last push, or of the last activity on GitLab and Gitea) come from a repository: refresh them with `GITHUB_TOKEN=<token> node scripts/fetch-repo-stats.mjs`, then `pnpm run format`; the script skips a `repo` that falls back to the website. Both lists show Elm (the Originator) first, then `react-tea-cup` (the pick of the maintainer, and the library the site is built with), then the most starred; an entry with no public repository has no stars and comes last.
- `website` is optional: the own website or docs of the entry, apart from its repository (`https://sky-lang.org` for Sky, a reference page such as `https://react.dev/reference/react/useReducer`). Leave it out when the repository is all an entry has (react-tea-cup).
- `source` is the full URL of the directory of an entry inside `repo` when it is one package of a monorepo (Tyrian and Indigo in `indigoengine`, Oak in the repository of the Monad language, `@xstate/store` in `statelyai/xstate`, and an entry that is one function of a bigger library takes its own reference page, its `website`: `useReducer` opens `https://react.dev/reference/react/useReducer`). A repository that is the project itself keeps its root, even when it holds several packages (Foldkit, Yew, Phoenix), on the default branch of that repository. The star button and the source link at the top of the page of an entry both open `sourceUrlOf` (`source`, else `repo`), so they always match and always lead to the source; `website` shows under its summary when it is not the address the source link already opens.
- `data/snippet/<id>.<extension>` is the example of an entry, shown highlighted on its page (the extension picks the grammar, `src/common/data/snippet.ts`), and `snippetSource` is the URL it was copied from. Copy it from the entry's own README, docs or official examples, never from memory: cut lines that are not about the loop (imports, setup, comments), keep the rest as written, and stay near 40 lines. An entry whose own docs show no example has no file. When its license forbids the copy (the rider of charmed_rust grants no rights to OpenAI and Anthropic, the maker of the model of the weekly search), write a short example of your own against its public API instead, with `snippetSource` the source of that API, and say so in a note. The tests check that every file names an entry and every example has its source.
- `logo` names a file in `public/logo/`, an SVG or a WebP of at most 144 px (`magick <file> -resize '144x144>' -quality 90 <name>.webp`), so the first page stays light (a test keeps each under 20 KB): the project's own logo (the avatar of its own GitHub organization, or the logo of its README), square or with the mark in its centre. Never the avatar of a person or of a parent company. Without one, the tile shows the logo of its language on stripes (a test checks that every such language has a logo); a language entry (`isLanguageEntry`: Elm, Gren) shows its language logo with no stripes.
- `data/rejected.json` lists the projects a person turned down (`repo`, `rejectedAt`, `reason`), decoded by `src/common/data/rejected.ts`, so the weekly search (`.github/discover-prompt.md`) never proposes them again. A project is listed or turned down, never both (`listedRejectionsOf`, by the source of an entry and the repository it moved from, `repoKeyOf` ignoring case, `www.`, `.git` and a slash at the end), and no two entries share a source. A rejection names a whole repository, so turning one down also turns down every package of it that is not listed yet.
- Text in the data is plain ASCII: no curly quotes, no long dashes, no apostrophes in contractions.
- Read the source before writing a fact about an entry: open its README (and its website when it has one) for every entry you set a `logo`, `status` or `repo` on. API fields are not enough: an archived repository may only have moved (Tyrian and Indigo moved into `PurpleKingdomGames/indigoengine` in 2025, so their `repo` is the new one and `originRepo` the old one), an active one may be abandoned in its README (Seed), and a logo may be an emoji or a glyph in the title (react-tea-cup, Milo: `logoText`). Check every entry, not a sample.

## The samples of the guide

- The code of "Build your own TEA" is one plain text file per step and language: `src/screen/build-screen/snippet/<number>-<id>.<language>.txt`, imported raw (`import.meta.glob` with `?raw`) and highlighted once at load (`step.ts`).
- They are text, not code of this app: not compiled, linted or formatted (`.prettierignore`). Keep them compiling in their own language when you edit them.
- The Swift and Kotlin runtime samples come from the iOS and Android admin apps of the realworld example; keep them close to that source, which the page links.
- `tests/screen/build-screen/step.test.ts` checks that every step has a sample in every language.

## TypeScript

- Define a type explicitly and annotate its codec with it (`export const FrameworkJson: t.Type<Framework> = ...`); never `t.TypeOf<typeof ...>`.
- No type assertions (`as`), enforced by lint, except the makers of an owned type; prefer `satisfies` and type guards.
- No type synonyms that only rename a type.
- No default type parameters (`type Model<F extends ListingFilter = ListingFilter>`): every use names its type argument (`Listing.Model<CatalogFilter>`, `Model<ListingFilter>` where any list fits). A default hides which type a value holds, so a caller that meant one list silently gets the wider type.
- Prefer `fp-ts` with `pipe` over plain array and object methods (`A.map`, `O.fold`), and import modules by name (`fp-ts/Option`, never `fp-ts/lib/Option`).
- No `let`: use `const`, ternaries and pure helpers.
- No early returns: write the full `if / else if / else` tree. Use a `switch` on the `_tag` of a union.
- An `Eq` of a union checks each variant explicitly.
- The `Eq` of a generic type is a builder that takes the `Eq` of its type argument (`mkModelEq(filterEq)`), never one `Eq` fixed at the widest type: the catalog compares its model with `mkModelEq(CatalogFilterEq)`.
- Imports in three groups (libraries, `@/` paths, relative paths), sorted by Prettier.
- Re-export only from `index.ts` files.

## Comments

Code says what it does by itself; a comment says only what the code cannot. A comment needed to explain what a piece of code does usually means the code is too complex for its own good.

1. Make the code explain itself first: a name that says what a value is, a type that rules out the wrong states (a brand, a union with a `_tag`), a small function with a name instead of a block with a comment over it. When a comment seems needed to say what the code does, rename or split the code instead.
2. Never write a comment that restates the code: the name, the type or the line under it already says it.
3. Comment only what the code cannot say: why it is this way and not the obvious way, a decision and its reason, a fact of the outside world (a host that answers 403 to scripts, a browser quirk), or the test that guards a rule (`test "keep every framework within the rules of its tier"`).
4. When the code changes, change or remove its comment with it, so no comment describes code that is gone.

## File structure

- File and folder names are singular and kebab-case. Global styles are in `src/asset/`.
- A component (or screen) is split into `type.ts` (`Model`, `Msg`, `Props`, their `Eq`), `update.ts` (`init`, `update`), `component.tsx` (the views, exporting only the memo version), `index.ts` (re-exports `type`, `update` and its other modules, such as `subscription` or `util`, never `component`) and, when it listens to something, `subscription.ts`.
- Every screen has these files, also one with no state yet (the rubric, the about page, the privacy page): its `Model` is empty and its `Msg` is a `NoOp`, so a feature on it starts from its own folder and does not have to build the frame first. Its `ScreenModel` variant carries the model, and the root `update` hands each screen message to the `update` of its screen. The framework page has a `Model` and no `Msg` yet (it was split before this rule) and gets the `NoOp` frame with its first message. The root keeps the model of the two list screens in `Model.catalog` and `Model.adjacent` instead of in the `ScreenModel` (see [The screen stack](#the-screen-stack)).
- `not-found-screen` is the one screen kept as a lone `component.tsx`, as in the realworld `frontend-web`: it is a static message with a link back to the catalog, which shows for any address the app does not know, so it has nothing to hold or change.
- Dependency order: `src/common/` imports nothing outside `common/`; then `src/component/`; then `src/screen/`; then the root (`src/handler/`, `src/util/`, `src/type.ts`, `src/update.ts`, `src/app.tsx`).

## Views

- Two pages that show the same kind of data use one component in `src/component/`, fed from each screen with its own data: the catalog and the TEA-adjacent page are both `src/component/listing/` over `data/frameworks.json` and `data/adjacent.json`. Never build a second, simpler copy of a view for the second source.

- A dumb view (no hooks, no state) is a camelCase view helper called inline, `xxxView({ ... })`, returning JSX.
- PascalCase JSX only for memo components (`XxxMemo`, with a `PropsEq`) or components that need hooks (`Link`).
- `EqAlways` only for values that never change (the dispatcher).
- Memo where a draw costs something, so a change of the root model (a resize, a tooltip, the scroll) does not draw the whole page again: every screen, the listing, the bar, the tab bar and the footer are `XxxMemo` with a `PropsEq` (or plain `memo` with no props). A component that is one small box redrawn only by its own model (the tooltip layer, the back to top button) stays a view helper.
- Pass a memo component the value it draws from, not the raw input: the root passes the listing `logosPerRow` (`logosPerRowOf` the window width), so a resize draws the list again only when that number changes.
- A tooltip is the TEA tooltip of `src/component/tooltip/`, never a `title` attribute or a library: wrap the thing in `TooltipTrigger` with its `content` as data (`{ title, text }`). The root model holds the one tooltip of the app (open delay, a `seq` against stale timers, `warm` so a row of triggers opens at once), its subscription closes it on Escape, scroll, resize or a press, and the root draws it in one fixed layer.
- A link never sits inside another link. A card that opens a page and also holds a link of its own (the code button of a listing card) is a `relative` box whose title `Link` stretches over it with `stretched-link` (`src/asset/index.css`); the inner link, and every part with a tooltip, is raised above it with `relative z-10`.
- A press shows the hover look: the `hover` variant of `src/asset/index.css` also holds on `:active`, so a tap on a phone answers at once. Give everything clickable a `hover:` style, and never add a separate press style.
- The build renders every page to HTML in Node (`src/prerender.tsx`, `scripts/prerender.mjs`), and the browser hydrates it (`src/root.tsx`). So a render reads no browser API (`window`, `document`, `matchMedia`): those belong in handlers, effects and commands. And the first render must draw the same page in Node and in the browser: a value only the browser knows (the time, the width of the window) starts from the one the page was rendered with (`bootOf` in `src/common/util/boot.ts`) and arrives by a message after. A React error 418 in the console is a first render that differs.

## Styling

- The look follows the website of Elm: read [doc/design/style-guide.md](design/style-guide.md) (tokens, type, shapes, what not to do) and the pages of elm-lang.org it lists (section 1) before changing the UI.
- Tailwind v4 with the tokens of `src/asset/index.css` (`bg-panel`, `text-ink-muted`, `text-accent` for blue that meets text, `border-edge` for the brighter blue of borders, `bg-bar` for the back-to-top button, one color per grade). The tokens switch for dark mode, so classes need no `dark:` variants.
- Every text is regular weight (`font-normal`); hierarchy comes from size and space. Boxes take the hard offset shadow (`offset-shadow`, or `offset-shadow-edge` for the main one) and square corners (3 px at most).
- Mobile first, with three layouts: phone, tablet and desktop.
  - Phone: unprefixed classes, always written first.
  - Tablet: `sm:` (640 px, the default of Tailwind), for an element whose layout differs on a tablet.
  - Desktop: `lg:` (1024 px).
  - A breakpoint only overrides the layout below it, upward. No `md:`, `xl:`, `2xl:` or `max-*`.
  - Most elements need no tablet step: the phone layout holds up to `lg:`. The breakpoints and what uses `sm:` today are in the table of `doc/design/style-guide.md` (section 4, Breakpoints).
- A layout that depends on the width of the window beyond what CSS can do (how many language logos fit a row) reads `windowWidth` from the root model (or a value the root derives from it, such as `logosPerRow`), kept by `windowWidthChanges` in `src/common/util/window-width.ts`; a view never reads the window itself.
- The same goes for the time: a view that shows how long ago something was (`relativeTimeOf` in `src/common/util/date.ts`) reads `now` from the root model, read at boot and refreshed every minute by a `Time.every` subscription; a view never calls `Date.now()` itself. The status of an entry compares its last push with the time the site loaded: `init` derives the entries of both lists once (`entriesAt`), keeps them in the root model (`entries`) and passes them down; the tests use the entries at time 0 (`tests/helper/entries.ts`), so they do not change as the time or the data moves on.
- No margin utilities: space with the padding or `gap` of the parent.
- Spacing and sizes in explicit pixels in brackets (`px-[16px]`); font sizes in `rem` (`text-sm`, `text-[0.8125rem]`).
- Mirror-symmetric frames: the header is a `grid-cols-[1fr_auto_1fr]` with the emblem on the axis, cards in a row are all the same size (no featured middle card, see the style guide), and headings are centred while long text stays left-aligned in a centred column.
- Nothing heavy for the GPU: no `backdrop-filter` or blur, no large shadows, no looping animation. Plain borders and solid or semi-transparent backgrounds.
- Icons are SVG (`@tabler/icons-react`), never emoji.

## Tests

- Vitest, in `tests/`, mirroring the path of the code under test (`src/util/url.ts` is `tests/util/url.test.ts`), importing through `@/`.
- Build models the way the app does: `bootOn(path)` and `navigate` in `tests/helper/app.ts`, never by hand.
- Prefer a property to a list of cases: a rule that holds for every value, checked by fast-check (`@fast-check/vitest`, `test.prop`) on random values from the generators of `tests/helper/arbitrary.ts`. A new branch is then covered with no new case: the filters of both lists, their URL round trip, Clear filters, the toggles and every box ticked read as none are each one property. The generators build values the way the app does (`choiceOf`, `statusChoiceOf`), so only states the app can be in come out, and keep each field at its default most of the time, so a value that differs in one field alone comes out too; a choice ticks no box or every box as often as a part of them. Each property runs on a thousand values (`tests/setup.ts`), so a rare state comes out on every run. A law of equality draws its two values with `pairArb`: equal, one field apart, or drawn apart.
- Keep an example only for what a rule cannot state: a spelling (the exact URL of a filter), a fact of the data (Seed is the one Rust entry stored as archived), or a sequence of messages (the popover opening, then fading out).
- A failing property prints its seed and the smallest value that breaks it (fast-check shrinks it): run it again with that seed (`test.prop([...], { seed })`) to debug it, then fix the code, never the seed.
- Check that a property catches what it is for: break the code it guards for a moment and see the suite fail on several runs (the values are random, so one run proves little).
- Before calling a change done: `pnpm run check`, `lint`, `format:check` and `test`, then check the change in a browser (both color schemes, and 375 px wide with no horizontal scroll).

## The privacy page

The privacy page (`/privacy`, `src/screen/privacy-screen/component.tsx`) lists every party that sees a visit and everything the site keeps in the browser. It is only true while it matches the code and the hosting, so it changes with them.

- A change that adds or removes one of these updates the page in the same commit:
  1. A request from the browser to another host: a `fetch`, a script, a stylesheet, a font or an image from a CDN, an embed (a video, a comment widget, a map).
  2. Something kept in the browser: a cookie, `localStorage`, `sessionStorage`, IndexedDB, a cache.
  3. A new analytics or monitoring tool, also one turned on outside the code, in the Cloudflare dashboard (Zaraz, a second analytics product, a change of what Web Analytics collects).
  4. A move of the hosting: off GitHub Pages, or off the Cloudflare proxy in front of it.
- Today the list is: GitHub Pages (the host), Cloudflare (the proxy in front of it, and Web Analytics), the GitHub API (the star count, `src/common/util/repo-stars.ts`), and one value in `localStorage` (the cached star count, from the same file).
- `tests/screen/privacy-screen/disclosure.test.ts` fails when a file of `src/` or `index.html` starts making requests, keeping data in the browser or loading an asset from another host and is not in its list. Fix it by updating the page first, then adding the file to the list of the test. The test cannot see the dashboard (item 3) or the hosting (item 4): those stay a rule for review.
