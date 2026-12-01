import {
  Facts,
  Mono,
  PageHeader,
  Section,
  SourceLinks,
  VocabularyShell,
} from '@/components/vocabulary/VocabularyShell'
import { publicPageMetadata } from '@/lib/site'
import {
  TAXONOMY_BASE_PATH,
  VOCABULARY_CATALOG_URL,
  findNamespace,
  formatCitation,
  getConcept,
  getNamespaceListing,
  getVocabularyCatalog,
  groupRelations,
  namespaceOf,
  namespaceTitle,
  tail,
  type Concept,
  type ConceptSummary,
  type ElementRef,
  type NamespaceSummary,
  type VocabularyCatalog,
} from '@/lib/vocabulary'
import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'

// What a taxonomy IRI on this domain resolves to. A path names either a namespace
// (https://robosystems.ai/taxonomy/rs-gaap/v1/), which lists its elements, or one element
// in it (.../rs-gaap/v1/Assets), which gets its definition, its attributes, where it sits
// in each network, and its references.

export const revalidate = 300

// No page is built ahead of time; each is rendered on its first request and kept.
export function generateStaticParams() {
  return []
}

type Props = { params: Promise<{ path: string[] }> }

type Found =
  | { kind: 'namespace'; namespace: NamespaceSummary }
  | { kind: 'concept'; concept: Concept; namespace?: NamespaceSummary }

async function load(
  segments: string[]
): Promise<{ catalog: VocabularyCatalog; found: Found } | null> {
  const catalog = await getVocabularyCatalog()
  const namespace = findNamespace(catalog, segments)
  if (namespace) return { catalog, found: { kind: 'namespace', namespace } }
  const concept = await getConcept(segments)
  if (!concept) return null
  return {
    catalog,
    found: {
      kind: 'concept',
      concept,
      namespace: namespaceOf(catalog, segments),
    },
  }
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const segments = (await params).path
  const loaded = await load(segments)
  if (!loaded) return { title: 'Not Found | RoboSystems' }
  const path = `${TAXONOMY_BASE_PATH}/${segments.join('/')}`
  if (loaded.found.kind === 'namespace') {
    const title = namespaceTitle(loaded.found.namespace)
    return publicPageMetadata({
      path,
      title: `${title} taxonomy | RoboSystems`,
      description: `The ${loaded.found.namespace.concepts.toLocaleString('en-US')} elements of the ${title} taxonomy: every concept with its definition, attributes and place in the reporting networks.`,
    })
  }
  const { concept } = loaded.found
  // A concept page exists so its IRI resolves, not to be found by search: its definition
  // is the source taxonomy's own wording, which is published in many other places.
  return {
    robots: { index: false, follow: true },
    ...publicPageMetadata({
      path,
      title: `${concept.label ?? concept.name} (${concept.qname ?? concept.name}) | RoboSystems`,
      description:
        concept.documentation ??
        `${concept.qname ?? concept.name}, an element of the ${concept.package ?? 'RoboSystems'} taxonomy.`,
    }),
  }
}

function ElementLink({ element }: { element: ElementRef }) {
  const name = element.label ?? element.qname ?? element.iri
  return (
    <>
      {element.path ? (
        <Link
          href={`/${element.path}`}
          className="text-cyan-400 hover:text-cyan-300"
        >
          {name}
        </Link>
      ) : (
        <span className="text-gray-200">{name}</span>
      )}
      {element.qname && element.label && (
        <span className="ml-2 font-mono text-xs break-all text-gray-500">
          {element.qname}
        </span>
      )}
    </>
  )
}

// Plain anchors, not Link: a namespace lists thousands of elements, and a Link each would
// prefetch them and double the page's payload.
function ConceptList({
  concepts,
  base,
}: {
  concepts: ConceptSummary[]
  base: string
}) {
  return (
    <ul className="grid gap-x-8 gap-y-1 text-sm md:grid-cols-2">
      {concepts.map((concept) => (
        // Wrapped, not truncated: long labels share their first 60 characters.
        <li key={concept.name} className="break-words">
          <a
            href={`${base}/${concept.name}`}
            className="text-cyan-400 hover:text-cyan-300"
          >
            {concept.label ?? concept.name}
          </a>
        </li>
      ))}
    </ul>
  )
}

const ELEMENT_GROUPS = [
  { key: 'concept', title: 'Concepts', body: 'What a fact reports.' },
  {
    key: 'abstract',
    title: 'Abstracts',
    body: 'Headings that group other elements and are never reported with a value.',
  },
  {
    key: 'axis',
    title: 'Axes',
    body: 'The dimensions a fact can be broken out by.',
  },
  { key: 'member', title: 'Members', body: 'The values an axis takes.' },
  {
    key: 'hypercube',
    title: 'Tables',
    body: 'Hypercubes: the axes that apply to a set of concepts.',
  },
]

async function NamespacePage({
  namespace,
  segments,
}: {
  namespace: NamespaceSummary
  segments: string[]
}) {
  const listing = await getNamespaceListing(namespace)
  if (!listing) notFound()
  const path = `${TAXONOMY_BASE_PATH}/${segments.join('/')}`
  const title = namespaceTitle(namespace)
  const crumbs = [
    { name: 'Taxonomies', path: TAXONOMY_BASE_PATH },
    { name: title, path },
  ]
  const known = new Set(ELEMENT_GROUPS.map((g) => g.key))
  const other = listing.concepts.filter((c) => !known.has(c.element_type ?? ''))

  return (
    <VocabularyShell crumbs={crumbs}>
      <PageHeader
        eyebrow="Taxonomy namespace"
        title={title}
        iri={namespace.namespace}
      >
        <p className="mt-6 text-lg text-gray-400">
          {listing.concepts.length.toLocaleString('en-US')} elements. Each has a
          page at its own address under this namespace.
        </p>
      </PageHeader>

      {ELEMENT_GROUPS.map((group) => {
        const concepts = listing.concepts.filter(
          (c) => c.element_type === group.key
        )
        if (concepts.length === 0) return null
        return (
          <Section
            key={group.key}
            title={`${group.title} (${concepts.length.toLocaleString('en-US')})`}
            id={group.key}
          >
            <p className="mb-4 text-sm text-gray-500">{group.body}</p>
            <ConceptList concepts={concepts} base={path} />
          </Section>
        )
      })}
      {other.length > 0 && (
        <Section title={`Other (${other.length})`} id="other">
          <ConceptList concepts={other} base={path} />
        </Section>
      )}
    </VocabularyShell>
  )
}

const yesNo = (value: boolean | null) =>
  value === null ? null : value ? 'Yes' : 'No'

function ConceptPage({
  concept,
  namespace,
  catalog,
  segments,
}: {
  concept: Concept
  namespace?: NamespaceSummary
  catalog: VocabularyCatalog
  segments: string[]
}) {
  const path = `${TAXONOMY_BASE_PATH}/${segments.join('/')}`
  const namespacePath = namespace ? `/${namespace.path}` : TAXONOMY_BASE_PATH
  const setName = namespace ? namespaceTitle(namespace) : 'Taxonomies'
  const crumbs = [
    { name: 'Taxonomies', path: TAXONOMY_BASE_PATH },
    ...(namespace ? [{ name: setName, path: namespacePath }] : []),
    { name: concept.name, path },
  ]
  const groups = groupRelations(concept.relations)
  const packageFile = catalog.packages.find(
    (p) => p.standard === concept.package
  )?.file

  return (
    <VocabularyShell
      crumbs={crumbs}
      defines={{
        iri: concept.iri,
        name: concept.label ?? concept.name,
        description: concept.documentation,
        set: { name: `${setName} taxonomy`, path: namespacePath },
      }}
    >
      <PageHeader
        eyebrow={`${setName} ${concept.element_type ?? 'element'}`}
        title={concept.label ?? concept.name}
        identifier={concept.qname}
        iri={concept.iri}
      >
        {concept.deprecated && (
          <p className="mt-4 inline-block rounded border border-amber-500/40 bg-amber-500/10 px-3 py-1 text-sm text-amber-300">
            {concept.qname?.startsWith('rs-gaap:')
              ? 'Deprecated in us-gaap. rs-gaap keeps it for companies that report without axes.'
              : 'Deprecated: kept for existing data, not for new facts.'}
          </p>
        )}
        {concept.documentation && (
          <p className="mt-6 text-lg text-gray-300">{concept.documentation}</p>
        )}
      </PageHeader>

      <Facts
        rows={[
          { label: 'Element type', value: concept.element_type },
          { label: 'Balance', value: concept.balance },
          { label: 'Period type', value: concept.period_type },
          { label: 'Value', value: concept.item_type },
          { label: 'Monetary', value: yesNo(concept.monetary) },
          { label: 'Abstract', value: yesNo(concept.abstract) },
          {
            label: 'Use instead',
            value:
              concept.replaced_by.length > 0 &&
              concept.replaced_by.map((element) => (
                <span key={element.iri} className="block">
                  <ElementLink element={element} />
                </span>
              )),
          },
          {
            label: 'Traits',
            value:
              concept.traits.length > 0 &&
              concept.traits.map((trait) => (
                <span key={trait} className="block">
                  {tail(trait, 2)}
                </span>
              )),
          },
          {
            label: 'Other labels',
            value:
              concept.labels.length > 0 &&
              concept.labels.map((label, i) => (
                <span key={`${label.role}-${i}`} className="block">
                  {label.text}
                  <span className="ml-2 text-xs text-gray-500">
                    {label.role}
                  </span>
                </span>
              )),
          },
          {
            label: 'Declared in',
            value: concept.package && <Mono>{concept.package}</Mono>,
          },
        ]}
      />

      {groups.length > 0 && (
        <Section title="Where it sits" id="relations">
          <div className="space-y-8">
            {groups.map((group) => (
              <div key={group.key}>
                <h3 className="mb-3 text-sm font-semibold tracking-wide text-gray-400 uppercase">
                  {group.title}
                  {group.role && (
                    <span className="ml-2 font-normal tracking-normal text-gray-500 normal-case">
                      in {tail(group.role)}
                    </span>
                  )}
                </h3>
                <ul className="space-y-1 text-sm">
                  {group.relations.map((relation, i) => (
                    <li key={`${relation.element.iri}-${i}`}>
                      {relation.weight !== null &&
                        relation.type === 'calculation' && (
                          <span className="mr-2 inline-block w-4 text-center font-mono text-gray-500">
                            {relation.weight < 0 ? '−' : '+'}
                          </span>
                        )}
                      <ElementLink element={relation.element} />
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </Section>
      )}

      {concept.equivalent.length > 0 && (
        <Section title="Equivalent in other frameworks" id="equivalent">
          <ul className="space-y-1 text-sm">
            {concept.equivalent.map((element) => (
              <li key={element.iri}>
                <ElementLink element={element} />
              </li>
            ))}
          </ul>
        </Section>
      )}

      {concept.references.length > 0 && (
        <Section title="References" id="references">
          <ul className="space-y-2 text-sm text-gray-300">
            {concept.references.map((reference, i) => {
              const citation = formatCitation(reference.citation)
              return (
                <li key={`${reference.citation}-${i}`}>
                  {citation.url ? (
                    <a
                      href={citation.url}
                      rel="nofollow noopener"
                      className="text-cyan-400 hover:text-cyan-300"
                    >
                      {citation.text}
                    </a>
                  ) : (
                    citation.text
                  )}
                </li>
              )
            })}
          </ul>
        </Section>
      )}

      <Section title="Source" id="source">
        <SourceLinks
          links={[
            ...(packageFile
              ? [
                  {
                    label: `${concept.package} package`,
                    href: packageFile,
                    note: 'the declaration, in JSON-LD',
                  },
                ]
              : []),
            {
              label: `${concept.name}.json`,
              href: new URL(
                `taxonomy/${segments.join('/')}.json`,
                VOCABULARY_CATALOG_URL
              ).toString(),
              note: 'this page as data, assembled across the packages',
            },
          ]}
        />
      </Section>
    </VocabularyShell>
  )
}

export default async function TaxonomyPathPage({ params }: Props) {
  const segments = (await params).path
  const loaded = await load(segments)
  if (!loaded) notFound()
  const { catalog, found } = loaded
  return found.kind === 'namespace' ? (
    <NamespacePage namespace={found.namespace} segments={segments} />
  ) : (
    <ConceptPage
      concept={found.concept}
      namespace={found.namespace}
      catalog={catalog}
      segments={segments}
    />
  )
}
