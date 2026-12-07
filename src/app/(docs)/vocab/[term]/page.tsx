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
  LABEL_GROUP_NOTE,
  VOCABULARY_CATALOG_URL,
  VOCAB_BASE_PATH,
  getTerm,
  getVocabularyCatalog,
  qnamePath,
  splitLabelTerms,
  termPath,
  type TermSummary,
} from '@/lib/vocabulary'
import type { Metadata } from 'next'
import { notFound, redirect } from 'next/navigation'

// What one rs: IRI resolves to, such as https://robosystems.ai/vocab/Fact: the term's
// definition, what it applies to, and the file it is declared in.

export const revalidate = 300

// No page is built ahead of time; each is rendered on its first request and kept.
export function generateStaticParams() {
  return []
}

type Props = { params: Promise<{ term: string }> }

// The ontology names itself https://robosystems.ai/vocab/v1; that is the vocabulary page.
const ONTOLOGY_VERSION = 'v1'

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { term: name } = await params
  const term = name === ONTOLOGY_VERSION ? null : await getTerm(name)
  if (!term) return { title: 'Term Not Found | RoboSystems' }
  return publicPageMetadata({
    path: termPath(term.name),
    title: `${term.qname}: ${term.label ?? term.name} | RoboSystems vocabulary`,
    description:
      term.comment ??
      `${term.qname}, a ${term.kind} in the RoboSystems vocabulary.`,
  })
}

export default async function TermPage({ params }: Props) {
  const { term: name } = await params
  if (name === ONTOLOGY_VERSION) redirect(VOCAB_BASE_PATH)
  const term = await getTerm(name)
  if (!term) notFound()
  const catalog = await getVocabularyCatalog()
  const parents = [...term.subclass_of, ...(term.subproperty_of ?? [])]
  const summaries = new Map(catalog.vocabulary.terms.map((t) => [t.name, t]))
  const summarize = (name: string): TermSummary =>
    summaries.get(name) ?? {
      name,
      kind: 'property',
      section: term.section,
      label: null,
      comment: null,
      deprecated: false,
    }
  const { labels, others } = splitLabelTerms(term.properties.map(summarize))
  const shared = (term.shared_properties ?? []).map(summarize)
  const usedOn = term.domain ? [term.domain] : (term.used_on ?? [])
  const otherProperties = term.other_properties ?? []

  const crumbs = [
    { name: 'Vocabulary', path: VOCAB_BASE_PATH },
    { name: term.qname, path: termPath(term.name) },
  ]

  return (
    <VocabularyShell
      crumbs={crumbs}
      defines={{
        iri: term.iri,
        name: term.label ?? term.name,
        description: term.comment,
        set: { name: 'The RoboSystems vocabulary', path: VOCAB_BASE_PATH },
      }}
    >
      <PageHeader
        eyebrow={term.kind === 'class' ? 'Class' : 'Property'}
        title={term.label ?? term.name}
        identifier={term.qname}
        iri={term.iri}
      >
        {term.deprecated && (
          <p className="mt-4 inline-block rounded border border-amber-500/40 bg-amber-500/10 px-3 py-1 text-sm text-amber-300">
            Retired: no document may use this term.
          </p>
        )}
        {term.comment && (
          <p className="mt-6 text-lg text-gray-300">{term.comment}</p>
        )}
      </PageHeader>

      <Facts
        rows={[
          {
            label: 'Kind',
            value: term.kind === 'class' ? 'Class' : 'Property',
          },
          {
            label: 'Part of the model',
            value: (
              <Mono href={`${VOCAB_BASE_PATH}#${term.section.toLowerCase()}`}>
                {term.section}
              </Mono>
            ),
          },
          {
            label: 'Used on',
            value:
              usedOn.length > 0 &&
              usedOn.map((cls, i) => (
                <span key={cls}>
                  {i > 0 && ', '}
                  <Mono href={qnamePath(cls)}>{cls}</Mono>
                </span>
              )),
          },
          {
            label: 'Value',
            value: term.range && (
              <Mono href={qnamePath(term.range)}>{term.range}</Mono>
            ),
          },
          {
            label: 'A kind of',
            value:
              parents.length > 0 &&
              parents.map((parent, i) => (
                <span key={parent}>
                  {i > 0 && ', '}
                  <Mono href={qnamePath(parent)}>{parent}</Mono>
                </span>
              )),
          },
          {
            label: 'See also',
            value: iriList(term.see_also),
          },
          {
            label: 'Derived from',
            value: iriList(term.derived_from),
          },
        ]}
      />

      {others.length > 0 && (
        <Section title={`Properties of ${term.qname}`} id="properties">
          <p className="mb-4 text-sm text-gray-500">
            The properties declared on this class alone.
          </p>
          <TermNames terms={others} />
        </Section>
      )}

      {shared.length > 0 && (
        <Section title="Shared with other classes" id="shared-properties">
          <p className="mb-4 text-sm text-gray-500">
            Properties {term.qname} carries that other classes carry too. Each
            says in its own definition what it means on this one.
          </p>
          <TermNames terms={shared} />
        </Section>
      )}

      {labels.length > 0 && (
        <Section title={`Labels of ${term.qname}`} id="labels">
          <p className="mb-4 text-sm text-gray-500">{LABEL_GROUP_NOTE}</p>
          <TermNames terms={labels} />
        </Section>
      )}

      {otherProperties.length > 0 && (
        <Section title="From other vocabularies" id="other-vocabularies">
          <p className="mb-4 text-sm text-gray-500">
            What {term.qname} carries under another standard&apos;s own term.
            The vocabulary declares none of these: each is defined where it
            comes from.
          </p>
          <div className="overflow-hidden rounded-xl border border-gray-800">
            <table className="w-full text-left text-sm">
              <tbody>
                {otherProperties.map((other) => (
                  <tr
                    key={other.qname}
                    className="border-b border-gray-800 align-top last:border-b-0"
                  >
                    <th scope="row" className="w-64 px-4 py-3 font-normal">
                      <Mono href={other.iri}>{other.qname}</Mono>
                    </th>
                    <td className="px-4 py-3 text-gray-300">{other.note}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Section>
      )}

      <Section title="Source" id="source">
        <SourceLinks
          links={[
            {
              label: 'ontology.ttl',
              href: catalog.vocabulary.files['ontology.ttl'],
              note: 'the declaration, in Turtle',
            },
            {
              label: `${term.name}.json`,
              href: new URL(
                `vocab/${term.name}.json`,
                VOCABULARY_CATALOG_URL
              ).toString(),
              note: 'this page as data',
            },
          ]}
        />
      </Section>
    </VocabularyShell>
  )
}

/**
 * Links out of the vocabulary: a standard's IRI or the work a term came from.
 * Null when there are none, so Facts leaves the row out rather than showing it
 * empty (it hides null values, and an element is never null).
 */
function iriList(iris?: string[]) {
  if (!iris || iris.length === 0) return null
  return (
    <ul className="space-y-1">
      {iris.map((iri) => (
        <li key={iri}>
          <Mono href={iri}>{iri}</Mono>
        </li>
      ))}
    </ul>
  )
}

function TermNames({ terms }: { terms: TermSummary[] }) {
  return (
    <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
      {terms.map((t) => (
        <li key={t.name}>
          <Mono href={termPath(t.name)}>rs:{t.name}</Mono>
        </li>
      ))}
    </ul>
  )
}
