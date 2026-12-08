import { fc, test } from '@fast-check/vitest'
import { describe, expect, it } from 'vitest'

import {
  currentLanguageOf,
  retiredLanguages,
} from '@/common/data/retired-language'
import { languagesOf } from '@/common/type/framework'

import { adjacentEntries, frameworks } from '../../helper/entries'

const languagesOfData = new Set(
  [...frameworks, ...adjacentEntries].flatMap((f) => [
    f.language,
    ...languagesOf(f),
  ]),
)

describe('retiredLanguages', () => {
  it('names no language the data still uses', () => {
    const stillUsed = Object.keys(retiredLanguages).filter((name) =>
      languagesOfData.has(name),
    )
    expect(stillUsed).toEqual([])
  })

  it('leads each retired name to a language of the data', () => {
    const nowhere = Object.entries(retiredLanguages)
      .filter(([, current]) => !languagesOfData.has(current))
      .map(([retired]) => retired)
    expect(nowhere).toEqual([])
  })

  it('spells ClojureScript as Clojure', () => {
    expect(currentLanguageOf('ClojureScript')).toBe('Clojure')
  })

  test.prop([
    fc.string().filter((name) => !Object.hasOwn(retiredLanguages, name)),
  ])('keeps every other name as it is', (name) => {
    expect(currentLanguageOf(name)).toBe(name)
  })

  // A random string rarely draws them
  it('keeps the names every object inherits as they are', () => {
    expect(currentLanguageOf('constructor')).toBe('constructor')
    expect(currentLanguageOf('toString')).toBe('toString')
    expect(currentLanguageOf('__proto__')).toBe('__proto__')
  })
})
