// Vocabulary catalog access. The rs: vocabulary and the framework packages mint IRIs on this
// domain (https://robosystems.ai/vocab/Fact, .../taxonomy/rs-gaap/v1/Assets), and each one
// resolves to a page here. The catalog behind them is built by the robosystems repo's
// Publish Docs workflow (robosystems/scripts/publish_vocabulary.py) from frameworks/ and
// served from the content CDN: one index.json, a JSON record per IRI at the path of that
// IRI, and the source files as kept. Fetched server-side with ISR, like the docs.

import { orBuildFallback } from '@robosystems/core/docs/catalog'

export { orBuildFallback }

export const VOCABULARY_CATALOG_URL =
  process.env.NEXT_PUBLIC_VOCABULARY_CATALOG_URL ||
  'https://assets.robosystems.ai/vocabulary/index.json'

export const VOCABULARY_REVALIDATE_SECONDS = 300

export const VOCAB_BASE_PATH = '/vocab'
export const TAXONOMY_BASE_PATH = '/taxonomy'
export const SITE_ORIGIN = 'https://robosystems.ai'

/**
 * The parts of ontology.ttl, in the order a number travels: from the books to the report,
 * then what the report is tagged with. The file itself declares them in definition order.
 */
export const VOCABULARY_SECTIONS = [
  {
    key: 'Ledger',
    title: 'Ledger',
    body: 'The books a number starts in: events, transactions, entries and ledger lines, the agents and accounts they name, and the contributions that sum them into a fact.',
  },
  {
    key: 'Report',
    title: 'Report',
    body: 'The report and its facts: the entity, the period, the unit and the dimensions each value points at.',
  },
  {
    key: 'Taxonomy',
    title: 'Taxonomy',
    body: 'Elements, structures and the arcs between them: what a framework package holds, and how a report is arranged.',
  },
  {
    key: 'Packages',
    title: 'Packages',
    body: 'What only a framework package or a chart template says: traits, disclosure rules, reporting styles, rules.',
  },
  {
    key: 'Retired',
    title: 'Retired',
    body: 'Terms no document may use any more, kept so the namespace says what became of them.',
  },
] as const

export interface TermSummary {
  name: string
  kind: 'class' | 'property'
  section: string
  label: string | null
  comment: string | null
  deprecated: boolean
  /** The term's place in ontology.ttl. Absent from older catalogs. */
  order?: number
  /** Absent from records published before these fields existed. */
  subproperty_of?: string[]
}

/**
 * A term a class carries that another vocabulary names (a period's xbrli:instant), with
 * what it holds on that class. From shapes.ttl; the rs: vocabulary declares none of them.
 */
export interface OtherProperty {
  qname: string
  iri: string
  note: string
}

/** One such term, once, with the names of the classes that carry it. */
export interface OtherTerm {
  qname: string
  iri: string
  used_on: string[]
}

export interface Term extends TermSummary {
  iri: string
  qname: string
  domain: string | null
  range: string | null
  subclass_of: string[]
  /** Full IRIs of what the term stands for in another standard. */
  see_also?: string[]
  /** Full IRIs of the work the term was derived from. */
  derived_from?: string[]
  properties: string[]
  /**
   * On a class, the properties it has in common with other classes. Absent
   * from records published before the field existed.
   */
  shared_properties?: string[]
  /**
   * On a property used on several classes, their qnames. A property with a
   * `domain` has none. Absent from records published before the field existed.
   */
  used_on?: string[]
  /** Absent from records published before the field existed. */
  other_properties?: OtherProperty[]
}

export interface NamespaceSummary {
  namespace: string
  path: string
  concepts: number
  index: string
}

export interface PackageSummary {
  standard: string
  version: string
  framework: string
  taxonomy_type: string | null
  namespace: string | null
  description: string | null
  elements: number
  associations: number
  structures: number
  file: string
}

/**
 * A framework's attribution: what it is derived from, in the publisher's own words, and
 * the full notice (which quotes the upstream taxonomy's terms) as a file.
 */
export interface FrameworkNotice {
  framework: string
  summary: string[]
  file: string
}

export interface VocabularyCatalog {
  digest: string
  schema_version: number
  asset_base: string
  vocabulary: {
    iri: string
    namespace: string
    files: Record<string, string>
    terms: TermSummary[]
    /** Absent from catalogs published before the field existed. */
    other_terms?: OtherTerm[]
  }
  namespaces: NamespaceSummary[]
  packages: PackageSummary[]
  notices?: FrameworkNotice[]
}

export interface ConceptSummary {
  name: string
  qname: string | null
  label: string | null
  element_type: string | null
  abstract: boolean | null
}

export interface NamespaceListing {
  namespace: string
  concepts: ConceptSummary[]
}

export interface ElementRef {
  iri: string
  qname: string | null
  label: string | null
  /**
   * The element's page on this site, without a leading slash (`taxonomy/rs-gaap/v1/Assets`),
   * or null when it is named on another domain.
   */
  path: string | null
}

export interface Relation {
  type: string | null
  arcrole: string | null
  role: string | null
  weight: number | null
  order: number | null
  /** Which end of the arc the other element is at. */
  end: 'from' | 'to'
  element: ElementRef
}

export interface Concept {
  iri: string
  qname: string | null
  name: string
  namespace: string
  package: string | null
  label: string | null
  documentation: string | null
  element_type: string | null
  item_type: string | null
  balance: string | null
  period_type: string | null
  abstract: boolean | null
  monetary: boolean | null
  deprecated: boolean
  replaced_by: ElementRef[]
  is_structure: boolean
  traits: string[]
  labels: {
    role: string | null
    language: string | null
    text: string | null
  }[]
  references: { type: string | null; citation: string | null }[]
  equivalent: ElementRef[]
  relations: Relation[]
}

/**
 * The catalog. Throws when it cannot be read, so a page regenerating during a CDN blip
 * keeps its last good render instead of caching a 404. Callers that can do without it
 * (the sitemap, the build) catch.
 */
export async function getVocabularyCatalog(): Promise<VocabularyCatalog> {
  const res = await fetch(VOCABULARY_CATALOG_URL, {
    next: { revalidate: VOCABULARY_REVALIDATE_SECONDS },
  })
  if (!res.ok) throw new Error(`Vocabulary catalog fetch failed: ${res.status}`)
  return (await res.json()) as VocabularyCatalog
}

/**
 * One record, by its key under the catalog. Null when there is none: the bucket answers
 * 403 as well as 404 for a key it does not hold. Anything else throws.
 */
async function getRecord<T>(key: string): Promise<T | null> {
  const res = await fetch(new URL(key, VOCABULARY_CATALOG_URL), {
    next: { revalidate: VOCABULARY_REVALIDATE_SECONDS },
  })
  if (res.status === 403 || res.status === 404) return null
  if (!res.ok) {
    throw new Error(`Vocabulary record fetch failed for ${key}: ${res.status}`)
  }
  return (await res.json()) as T
}

/** A segment a record key may be built from: no traversal, no query, no empty part. */
const SAFE_SEGMENT = /^[A-Za-z0-9][A-Za-z0-9._-]*$/

export function isSafePath(segments: string[]): boolean {
  return segments.length > 0 && segments.every((s) => SAFE_SEGMENT.test(s))
}

export async function getTerm(name: string): Promise<Term | null> {
  if (!isSafePath([name])) return null
  return getRecord<Term>(`vocab/${name}.json`)
}

/** The concept at a path under /taxonomy, such as ['rs-gaap', 'v1', 'Assets']. */
export async function getConcept(segments: string[]): Promise<Concept | null> {
  if (!isSafePath(segments)) return null
  // `<namespace>/index.json` is the namespace's listing, not a concept record.
  if (segments[segments.length - 1] === 'index') return null
  return getRecord<Concept>(`taxonomy/${segments.join('/')}.json`)
}

export async function getNamespaceListing(
  namespace: NamespaceSummary
): Promise<NamespaceListing | null> {
  return getRecord<NamespaceListing>(`${namespace.path}/index.json`)
}

export function findNamespace(
  catalog: VocabularyCatalog,
  segments: string[]
): NamespaceSummary | undefined {
  const path = `taxonomy/${segments.join('/')}`
  return catalog.namespaces.find((n) => n.path === path)
}

/** The namespace a concept at these segments belongs to: all but the last. */
export function namespaceOf(
  catalog: VocabularyCatalog,
  segments: string[]
): NamespaceSummary | undefined {
  return findNamespace(catalog, segments.slice(0, -1))
}

/**
 * Whether the catalog is there to render from. Never throws: a page that only links to
 * the vocabulary must not fail because the vocabulary cannot be read.
 */
export async function isVocabularyPublished(): Promise<boolean> {
  try {
    await getVocabularyCatalog()
    return true
  } catch {
    return false
  }
}

/**
 * The vocabulary and taxonomy pages worth a search engine's time: the two indexes and each
 * namespace. Term pages are left to be found by link, and concept pages are noindex (their
 * definitions are the source taxonomy's own wording, published in many places), so neither
 * is listed. Fails soft to an empty list: a sitemap missing these for one revalidation is
 * better than no sitemap.
 */
export async function getVocabularyPaths(): Promise<string[]> {
  try {
    const catalog = await getVocabularyCatalog()
    return [
      VOCAB_BASE_PATH,
      TAXONOMY_BASE_PATH,
      ...catalog.namespaces.map((namespace) => `/${namespace.path}`),
    ]
  } catch {
    return []
  }
}

/** What the label role group is, shown above it on the index and on a class page. */
export const LABEL_GROUP_NOTE =
  'One property per XBRL label role, each a kind of rdfs:label, in families: the common roles first, then the negated, the positive, negative and zero variants, and the older US roles.'

/** A label role term: the vocabulary declares each a kind of rdfs:label. */
export function isLabelTerm(
  term: Pick<TermSummary, 'subproperty_of'>
): boolean {
  return term.subproperty_of?.includes('rdfs:label') ?? false
}

/**
 * Split terms into label roles, in the order ontology.ttl declares them (in
 * families: standard, terse, total, negated, ...), and the rest, by name.
 */
export function splitLabelTerms<T extends TermSummary>(
  terms: T[]
): { labels: T[]; others: T[] } {
  const labels = terms
    .filter(isLabelTerm)
    .sort(
      (a, b) =>
        (a.order ?? Number.MAX_SAFE_INTEGER) -
        (b.order ?? Number.MAX_SAFE_INTEGER)
    )
  const others = terms
    .filter((t) => !isLabelTerm(t))
    .sort((a, b) => a.name.localeCompare(b.name))
  return { labels, others }
}

export function termPath(name: string): string {
  return `${VOCAB_BASE_PATH}/${name}`
}

/** `rs:Fact` to its page; a term from another vocabulary has no page here. */
export function qnamePath(qname: string | null): string | null {
  return qname?.startsWith('rs:') ? termPath(qname.slice(3)) : null
}

/** The last segment of a role or trait IRI, the part a reader recognises. */
export function tail(iri: string | null, segments = 1): string {
  if (!iri) return ''
  return iri
    .replace(/[#/]+$/, '')
    .split(/[#/]/)
    .slice(-segments)
    .join(' / ')
}

/** A short name for a namespace: 'rs-gaap', 'rs-gaap disclosures'. */
export function namespaceTitle(namespace: NamespaceSummary): string {
  const parts = namespace.path.split('/').slice(1)
  return parts.filter((p) => !/^v\d+$/.test(p)).join(' ')
}

export interface Citation {
  text: string
  url: string | null
}

/**
 * A reference as a reader cites it. The packages store one as
 * `Publisher=FASB; Name=Accounting Standards Codification; Topic=210; ...; URI=...`.
 */
export function formatCitation(citation: string | null): Citation {
  if (!citation) return { text: '', url: null }
  const parts = new Map<string, string>()
  for (const piece of citation.split(';')) {
    const at = piece.indexOf('=')
    if (at > 0) parts.set(piece.slice(0, at).trim(), piece.slice(at + 1).trim())
  }
  if (parts.size === 0) return { text: citation, url: null }
  const numbers = ['Topic', 'SubTopic', 'Section', 'Paragraph']
    .map((key) => parts.get(key))
    .filter((v): v is string => !!v)
    .join('-')
  const text = [
    parts.get('Publisher'),
    parts.get('Name'),
    numbers,
    parts.get('Subparagraph'),
  ]
    .filter((v): v is string => !!v)
    .join(' ')
  const uri = parts.get('URI')
  return {
    text: text || citation,
    url: uri && /^https?:\/\//.test(uri) ? uri : null,
  }
}

export interface RelationGroup {
  key: string
  title: string
  role: string | null
  relations: Relation[]
}

const RELATION_TITLES: Record<string, { from: string; to: string }> = {
  calculation: { from: 'Rolls up into', to: 'Sums' },
  presentation: { from: 'Presented under', to: 'Presents' },
  'general-special': { from: 'A kind of', to: 'Kinds of this' },
  derivation: { from: 'Derives', to: 'Derived from' },
  equivalence: { from: 'Equivalent to', to: 'Equivalent to' },
}

/**
 * A concept's arcs as a reader asks about them: one group per kind of arc, direction and
 * network, in a fixed order, each sorted by the order the network gives.
 */
export function groupRelations(relations: Relation[]): RelationGroup[] {
  const groups = new Map<string, RelationGroup>()
  for (const relation of relations) {
    const type = relation.type ?? 'other'
    const titles = RELATION_TITLES[type]
    const title = titles ? titles[relation.end] : `${type} (${relation.end})`
    const key = `${type}|${relation.end}|${relation.role ?? ''}`
    const group = groups.get(key) ?? {
      key,
      title,
      role: relation.role,
      relations: [],
    }
    group.relations.push(relation)
    groups.set(key, group)
  }
  const rank = Object.keys(RELATION_TITLES)
  const position = (group: RelationGroup) => {
    const at = rank.indexOf(group.key.split('|')[0])
    return at === -1 ? rank.length : at
  }
  return [...groups.values()]
    .map((group) => ({
      ...group,
      relations: [...group.relations].sort(
        (a, b) =>
          (a.order ?? 0) - (b.order ?? 0) ||
          (a.element.qname ?? a.element.iri).localeCompare(
            b.element.qname ?? b.element.iri
          )
      ),
    }))
    .sort((a, b) => position(a) - position(b) || a.key.localeCompare(b.key))
}
