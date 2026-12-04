import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  findNamespace,
  formatCitation,
  getConcept,
  getTerm,
  getVocabularyCatalog,
  getVocabularyPaths,
  groupRelations,
  isLabelTerm,
  isSafePath,
  isVocabularyPublished,
  namespaceOf,
  namespaceTitle,
  qnamePath,
  splitLabelTerms,
  tail,
  type Relation,
  type VocabularyCatalog,
} from '../vocabulary'

const catalog: VocabularyCatalog = {
  digest: 'd',
  schema_version: 1,
  asset_base: 'https://cdn.test/vocabulary/',
  vocabulary: {
    iri: 'https://robosystems.ai/vocab/v1',
    namespace: 'https://robosystems.ai/vocab/',
    files: {
      'ontology.ttl': 'https://cdn.test/vocabulary/vocab/v1/ontology.ttl',
    },
    terms: [
      {
        name: 'Fact',
        kind: 'class',
        section: 'Report',
        label: 'Fact',
        comment: 'One reported value.',
        deprecated: false,
      },
      {
        name: 'arcFrom',
        kind: 'property',
        section: 'Retired',
        label: 'arc from (retired)',
        comment: 'Retired.',
        deprecated: true,
      },
    ],
  },
  namespaces: [
    {
      namespace: 'https://robosystems.ai/taxonomy/rs-gaap/v1/',
      path: 'taxonomy/rs-gaap/v1',
      concepts: 1,
      index: 'https://cdn.test/vocabulary/taxonomy/rs-gaap/v1/index.json',
    },
    {
      namespace: 'https://robosystems.ai/taxonomy/rs-gaap/disclosures/v1/',
      path: 'taxonomy/rs-gaap/disclosures/v1',
      concepts: 0,
      index:
        'https://cdn.test/vocabulary/taxonomy/rs-gaap/disclosures/v1/index.json',
    },
  ],
  packages: [],
}

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status })

const relation = (overrides: Partial<Relation>): Relation => ({
  type: 'calculation',
  arcrole: null,
  role: 'https://robosystems.ai/roles/BalanceSheet',
  weight: 1,
  order: 100,
  end: 'to',
  element: {
    iri: 'https://robosystems.ai/taxonomy/rs-gaap/v1/AssetsCurrent',
    qname: 'rs-gaap:AssetsCurrent',
    label: 'Assets, Current',
    path: 'taxonomy/rs-gaap/v1/AssetsCurrent',
  },
  ...overrides,
})

describe('reading the catalog', () => {
  afterEach(() => vi.mocked(globalThis.fetch).mockReset())

  it('throws when the catalog cannot be read, rather than reporting nothing', async () => {
    vi.mocked(globalThis.fetch).mockResolvedValue(json({}, 503))
    await expect(getVocabularyCatalog()).rejects.toThrow()
  })

  it('reads a term from the path its IRI names', async () => {
    vi.mocked(globalThis.fetch).mockResolvedValue(json({ name: 'Fact' }))
    await expect(getTerm('Fact')).resolves.toEqual({ name: 'Fact' })
    expect(String(vi.mocked(globalThis.fetch).mock.calls[0][0])).toMatch(
      /\/vocab\/Fact\.json$/
    )
  })

  it('reports a term the bucket does not hold as missing: it answers 403 or 404', async () => {
    vi.mocked(globalThis.fetch).mockResolvedValueOnce(json({}, 403))
    await expect(getTerm('Nope')).resolves.toBeNull()
    vi.mocked(globalThis.fetch).mockResolvedValueOnce(json({}, 404))
    await expect(getConcept(['rs-gaap', 'v1', 'Nope'])).resolves.toBeNull()
  })

  it("never reads a namespace's listing as a concept", async () => {
    vi.mocked(globalThis.fetch).mockResolvedValue(
      json({ namespace: 'x', concepts: [] })
    )
    await expect(getConcept(['rs-gaap', 'v1', 'index'])).resolves.toBeNull()
    expect(globalThis.fetch).not.toHaveBeenCalled()
  })

  it('throws on any other failure, so a blip is not cached as a 404', async () => {
    vi.mocked(globalThis.fetch).mockResolvedValue(json({}, 503))
    await expect(getTerm('Fact')).rejects.toThrow()
  })

  it('never builds a key from a path that could leave the catalog', async () => {
    await expect(getTerm('../index')).resolves.toBeNull()
    await expect(getConcept(['rs-gaap', '..', 'x'])).resolves.toBeNull()
    await expect(getConcept([])).resolves.toBeNull()
    expect(globalThis.fetch).not.toHaveBeenCalled()
    expect(isSafePath(['rs-gaap', 'v1', 'Assets'])).toBe(true)
    expect(isSafePath(['a?b'])).toBe(false)
  })
})

describe('isVocabularyPublished', () => {
  afterEach(() => vi.mocked(globalThis.fetch).mockReset())

  it('is true when the catalog reads and false, without throwing, when it does not', async () => {
    vi.mocked(globalThis.fetch).mockResolvedValueOnce(json(catalog))
    await expect(isVocabularyPublished()).resolves.toBe(true)
    vi.mocked(globalThis.fetch).mockResolvedValueOnce(json({}, 403))
    await expect(isVocabularyPublished()).resolves.toBe(false)
  })
})

describe('getVocabularyPaths', () => {
  afterEach(() => vi.mocked(globalThis.fetch).mockReset())

  it('lists the indexes and the namespaces, and no term or concept page', async () => {
    vi.mocked(globalThis.fetch).mockResolvedValue(json(catalog))
    await expect(getVocabularyPaths()).resolves.toEqual([
      '/vocab',
      '/taxonomy',
      '/taxonomy/rs-gaap/v1',
      '/taxonomy/rs-gaap/disclosures/v1',
    ])
    expect(globalThis.fetch).toHaveBeenCalledTimes(1)
  })

  it('is empty when the catalog cannot be read', async () => {
    vi.mocked(globalThis.fetch).mockResolvedValue(json({}, 503))
    await expect(getVocabularyPaths()).resolves.toEqual([])
  })
})

describe('namespaces', () => {
  it('finds a namespace by its path, and the namespace a concept is in', () => {
    expect(findNamespace(catalog, ['rs-gaap', 'v1'])?.concepts).toBe(1)
    expect(findNamespace(catalog, ['rs-gaap', 'v1', 'Assets'])).toBeUndefined()
    expect(namespaceOf(catalog, ['rs-gaap', 'v1', 'Assets'])?.path).toBe(
      'taxonomy/rs-gaap/v1'
    )
  })

  it('names a namespace without its version', () => {
    expect(namespaceTitle(catalog.namespaces[0])).toBe('rs-gaap')
    expect(namespaceTitle(catalog.namespaces[1])).toBe('rs-gaap disclosures')
  })
})

describe('formatting', () => {
  it('links an rs: name to its page and leaves any other vocabulary alone', () => {
    expect(qnamePath('rs:Fact')).toBe('/vocab/Fact')
    expect(qnamePath('prov:Collection')).toBeNull()
    expect(qnamePath(null)).toBeNull()
  })

  it('shows the recognisable end of an IRI', () => {
    expect(tail('https://robosystems.ai/roles/BalanceSheet')).toBe(
      'BalanceSheet'
    )
    expect(
      tail('https://robosystems.ai/taxonomy/fac-traits/v1/liquidity/current', 2)
    ).toBe('liquidity / current')
    expect(tail(null)).toBe('')
  })

  it('reads a stored reference as a citation with its link', () => {
    expect(
      formatCitation(
        'Publisher=FASB; Name=Accounting Standards Codification; Topic=210; SubTopic=10; Section=45; Paragraph=1; Subparagraph=(f); URI=http://asc.fasb.org/extlink&oid=1'
      )
    ).toEqual({
      text: 'FASB Accounting Standards Codification 210-10-45-1 (f)',
      url: 'http://asc.fasb.org/extlink&oid=1',
    })
    expect(formatCitation('a plain note')).toEqual({
      text: 'a plain note',
      url: null,
    })
    expect(formatCitation('Name=X; URI=javascript:alert(1)').url).toBeNull()
  })
})

describe('groupRelations', () => {
  it("groups by kind, direction and network, and titles each from the concept's side", () => {
    const groups = groupRelations([
      relation({ type: 'presentation', role: 'https://x/BS', order: 2 }),
      relation({
        order: 200,
        element: { ...relation({}).element, qname: 'b' },
      }),
      relation({
        order: 100,
        element: { ...relation({}).element, qname: 'a' },
      }),
      relation({ end: 'from' }),
    ])
    expect(groups.map((g) => g.title)).toEqual([
      'Rolls up into',
      'Sums',
      'Presents',
    ])
    expect(groups[1].relations.map((r) => r.element.qname)).toEqual(['a', 'b'])
  })

  it('keeps a kind of arc it has no wording for', () => {
    expect(groupRelations([relation({ type: 'custom' })])[0].title).toBe(
      'custom (to)'
    )
  })
})

describe('splitLabelTerms', () => {
  const term = (name: string, order?: number, subproperty_of?: string[]) => ({
    name,
    kind: 'property' as const,
    section: 'Taxonomy',
    label: null,
    comment: null,
    deprecated: false,
    order,
    subproperty_of,
  })

  it('lists label roles in declaration order and the rest by name', () => {
    const { labels, others } = splitLabelTerms([
      term('negatedTotal', 40, ['rdfs:label']),
      term('itemType', 5),
      term('terseLabel', 21, ['rdfs:label']),
      term('abstract', 9),
      term('negatedTotalLabel', 30, ['rdfs:label']),
    ])
    expect(labels.map((t) => t.name)).toEqual([
      'terseLabel',
      'negatedTotalLabel',
      'negatedTotal',
    ])
    expect(others.map((t) => t.name)).toEqual(['abstract', 'itemType'])
  })

  it('treats a catalog without the new fields as having no labels', () => {
    expect(isLabelTerm(term('terseLabel'))).toBe(false)
    const { labels, others } = splitLabelTerms([term('b'), term('a')])
    expect(labels).toEqual([])
    expect(others.map((t) => t.name)).toEqual(['a', 'b'])
  })
})
