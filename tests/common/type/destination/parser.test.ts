import { fc, test } from '@fast-check/vitest'
import * as O from 'fp-ts/Option'
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

import { targetOptionsOf } from '@/common/data/catalog'
import {
  type Screen,
  aboutScreen,
  adjacentScreen,
  anyChoice,
  buildScreen,
  catalogScreen,
  choiceOf,
  defaultAdjacentFilter,
  defaultCatalogFilter,
  defaultStatusChoice,
  destinationOfScreen,
  frameworkScreen,
  lackables,
  listScreenOf,
  notFoundScreen,
  parseDestination,
  privacyScreen,
  rubricScreen,
  statusChoiceOf,
  toUrlString,
} from '@/common/type/destination'
import { queryKeysRead } from '@/common/type/destination/parser'
import { targets } from '@/common/type/framework'

import { listingFilterArb } from '../../../helper/arbitrary'

const parse = (path: string) => parseDestination(`http://localhost${path}`)

const roundTrip = (screen: Screen) =>
  parse(toUrlString(destinationOfScreen(screen))).screen

describe('destination URL', () => {
  it('spells every screen with readable names', () => {
    expect(toUrlString(destinationOfScreen(catalogScreen()))).toBe('/')
    expect(toUrlString(destinationOfScreen(frameworkScreen('miso')))).toBe(
      '/framework/miso',
    )
    expect(toUrlString(destinationOfScreen(rubricScreen()))).toBe('/rubric')
    expect(toUrlString(destinationOfScreen(privacyScreen()))).toBe('/privacy')
    expect(toUrlString(destinationOfScreen(aboutScreen()))).toBe('/about')
    expect(toUrlString(destinationOfScreen(adjacentScreen()))).toBe('/adjacent')
    expect(toUrlString(destinationOfScreen(buildScreen('kotlin')))).toBe(
      '/build-your-own?language=kotlin',
    )
    expect(toUrlString(destinationOfScreen(buildScreen()))).toBe(
      '/build-your-own',
    )
  })

  test.prop([listingFilterArb])(
    'reads back every filter of either list it writes',
    (filter) => {
      const screen = listScreenOf(filter)
      expect(roundTrip(screen)).toEqual(screen)
    },
  )

  // Facebook, Instagram and Messenger add `fbclid` to every link they
  // open, ads add `gclid`, newsletters `utm_source`: such a link opened Not
  // Found on the page of an entry, the rubric and the about page
  test.prop([
    fc.oneof(
      listingFilterArb.map(listScreenOf),
      fc.constantFrom(
        frameworkScreen('elm'),
        rubricScreen(),
        aboutScreen(),
        privacyScreen(),
        buildScreen('kotlin'),
      ),
    ),
    fc.constantFrom('fbclid', 'gclid', 'utm_source', 'utm_campaign', 'ref'),
    fc.stringMatching(/^[A-Za-z0-9_-]{1,24}$/),
  ])(
    'opens a link with a query of its own, such as a tracking tag, as the same page',
    (screen, key, value) => {
      const url = toUrlString(destinationOfScreen(screen))
      const tagged = `${url}${url.includes('?') ? '&' : '?'}${key}=${value}`
      expect(parse(tagged).screen).toEqual(screen)
    },
  )

  it('hide the prerendered page in index.html for exactly the keys it reads', () => {
    // `index.html` hides the HTML of a page whose query the app reads,
    // and hydrates it for any other key (a tracking tag)
    const html = readFileSync(
      new URL('../../../../index.html', import.meta.url),
      'utf8',
    )
    const list = /const queryKeysRead = \[([^\]]*)\]/.exec(html)?.[1] ?? ''
    const keys = [...list.matchAll(/'([^']+)'/g)].map((match) => match[1])
    expect([...keys].sort()).toEqual([...queryKeysRead].sort())
  })

  it('spells the adjacent filter with lacks for tier', () => {
    const screen = adjacentScreen({
      list: 'adjacent',
      lacks: choiceOf(lackables, ['cmd', 'sub']),
      targets: choiceOf(targets, ['web']),
      statuses: statusChoiceOf(['archived']),
      query: '',
      language: O.none,
      layout: 'table',
      sort: O.none,
    })
    expect(toUrlString(destinationOfScreen(screen))).toBe(
      '/adjacent?lacks=cmd,sub&target=web&status=archived&layout=table',
    )
  })

  it('opens a link to a retired language name on the language it became', () => {
    const languageOf = (path: string) => {
      const { screen } = parseDestination(`http://localhost${path}`)
      return screen._tag === 'CatalogScreen' ? screen.filter.language : O.none
    }
    // ClojureScript entries are filed under Clojure since 2026-12-08
    expect(languageOf('/?language=ClojureScript')).toEqual(O.some('Clojure'))
    expect(toUrlString(parse('/?language=ClojureScript'))).toBe(
      '/?language=Clojure',
    )
    expect(languageOf('/?language=Haskell')).toEqual(O.some('Haskell'))
  })

  it('leaves the default statuses out, and writes no choice as all', () => {
    const filterOf = (path: string) => {
      const { screen } = parseDestination(`http://localhost${path}`)
      return screen._tag === 'CatalogScreen' ? screen.filter : undefined
    }
    expect(filterOf('/')?.statuses).toEqual(defaultStatusChoice())
    expect(filterOf('/?status=active,quiet')?.statuses).toEqual(
      defaultStatusChoice(),
    )
    expect(filterOf('/?status=all')?.statuses).toEqual(anyChoice(false))
    expect(filterOf('/?status=quiet,active,archived')?.statuses).toEqual(
      anyChoice(true),
    )
    expect(filterOf('/?status=nonsense')?.statuses).toEqual(
      defaultStatusChoice(),
    )
    // A link made before the status filter
    expect(filterOf('/?includeArchived=true')?.statuses).toEqual(
      anyChoice(false),
    )
    // Every tier chosen stays ticked, and narrows nothing
    expect(filterOf('/?tier=superset,full,reference')?.tiers).toEqual(
      anyChoice(true),
    )
    expect(
      toUrlString(
        destinationOfScreen(
          catalogScreen({ ...defaultCatalogFilter(), tiers: anyChoice(true) }),
        ),
      ),
    ).toBe('/?tier=reference,full,superset')
    expect(
      toUrlString(
        destinationOfScreen(
          catalogScreen({
            ...defaultCatalogFilter(),
            statuses: statusChoiceOf([]),
          }),
        ),
      ),
    ).toBe('/?status=all')
    expect(
      toUrlString(destinationOfScreen(catalogScreen(defaultCatalogFilter()))),
    ).toBe('/')
  })

  it('reads only the filters of its own list', () => {
    // The catalog has no lacks, the adjacent list no tier or category
    expect(parseDestination('http://localhost/?lacks=cmd').screen).toEqual(
      catalogScreen(),
    )
    expect(
      parseDestination('http://localhost/adjacent?tier=full&show=languages')
        .screen,
    ).toEqual(adjacentScreen())
  })

  it('reads the targets of a list among the ones it offers', () => {
    const targetsOf = (path: string) => {
      const { screen } = parseDestination(`http://localhost${path}`)
      return screen._tag === 'AdjacentScreen'
        ? screen.filter.targets
        : undefined
    }
    // No TEA-adjacent library is a game: game is left out
    expect(targetsOf('/adjacent?target=game')).toEqual(anyChoice(false))
    expect(targetsOf('/adjacent?target=web,game')).toEqual({
      _tag: 'Only',
      chosen: ['web'],
    })
    // Every target it offers is every box ticked, and writes them back,
    // with no target the list does not offer
    const six = targetOptionsOf('adjacent').join(',')
    expect(targetsOf(`/adjacent?target=${six}`)).toEqual(anyChoice(true))
    expect(
      toUrlString(
        destinationOfScreen(
          adjacentScreen({
            ...defaultAdjacentFilter(),
            targets: anyChoice(true),
          }),
        ),
      ),
    ).toBe(`/adjacent?target=${six}`)
  })

  it('reads every screen back', () => {
    const screens = [
      catalogScreen(),
      frameworkScreen('bubbletea'),
      rubricScreen(),
      aboutScreen(),
      privacyScreen(),
      adjacentScreen(),
      buildScreen('swift'),
      buildScreen('typescript'),
    ]
    screens.forEach((screen) => expect(roundTrip(screen)).toEqual(screen))
  })

  it('spells the sort with readable names, and reads a bad one as none', () => {
    expect(
      toUrlString(
        destinationOfScreen(
          catalogScreen({
            ...defaultCatalogFilter(),
            sort: O.some({ column: 'updated', direction: 'descending' }),
          }),
        ),
      ),
    ).toBe('/?sort=updated&order=descending')
    expect(parse('/?sort=added').screen).toEqual(
      catalogScreen({
        ...defaultCatalogFilter(),
        sort: O.some({ column: 'added', direction: 'descending' }),
      }),
    )
    expect(parse('/?sort=nope').screen).toEqual(catalogScreen())
    expect(parse('/?sort=name').screen).toEqual(
      catalogScreen({
        ...defaultCatalogFilter(),
        sort: O.some({ column: 'name', direction: 'ascending' }),
      }),
    )
  })

  it('reads unknown filter values as no filter', () => {
    expect(parse('/?tier=gold&target=fridge&layout=list').screen).toEqual(
      catalogScreen(defaultCatalogFilter()),
    )
    expect(parse('/build-your-own?language=cobol').screen).toEqual(
      buildScreen('typescript'),
    )
  })

  it('opens Not Found for an unknown path', () => {
    expect(parse('/nowhere/at-all').screen).toEqual(notFoundScreen())
  })
})
