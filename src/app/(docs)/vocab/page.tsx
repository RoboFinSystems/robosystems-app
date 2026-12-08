import {
  Mono,
  PageHeader,
  Section,
  SourceLinks,
  VocabularyShell,
} from '@/components/vocabulary/VocabularyShell'
import { publicPageMetadata } from '@/lib/site'
import {
  LABEL_GROUP_NOTE,
  TAXONOMY_BASE_PATH,
  VOCABULARY_SECTIONS,
  VOCAB_BASE_PATH,
  getVocabularyCatalog,
  orBuildFallback,
  splitLabelTerms,
  termPath,
  type TermSummary,
} from '@/lib/vocabulary'
import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'

// What https://robosystems.ai/vocab/ names: the rs: vocabulary every framework package and
// every holon is written in. The page lists each class and property by the part of the
// model it belongs to; each links to the page its own IRI resolves to.

export const revalidate = 300

const TITLE = 'The RoboSystems vocabulary (rs:) | RoboSystems'
const DESCRIPTION =
  'Every class and property in the RoboSystems RDF vocabulary: the terms framework packages and holon reports are written in, from the ledger lines behind a fact to the taxonomy elements it is tagged with.'

export const metadata: Metadata = publicPageMetadata({
  path: VOCAB_BASE_PATH,
  title: TITLE,
  description: DESCRIPTION,
})

const FILE_NOTES: Record<string, string> = {
  'ontology.ttl': 'every class and property, with its definition (Turtle)',
  'context.jsonld': 'the JSON-LD context the packages are written with',
  'shapes.ttl': 'SHACL shapes for framework packages',
}

function TermTable({ terms }: { terms: TermSummary[] }) {
  return (
    <div className="overflow-hidden rounded-xl border border-gray-800">
      <table className="w-full text-left text-sm">
        <tbody>
          {terms.map((term) => (
            <tr
              key={term.name}
              className="border-b border-gray-800 align-top last:border-b-0"
            >
              <th scope="row" className="w-64 px-4 py-3 font-normal">
                <Mono href={termPath(term.name)}>rs:{term.name}</Mono>
              </th>
              <td className="px-4 py-3 text-gray-300">{term.comment}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

export default async function VocabularyPage() {
  const catalog = await orBuildFallback(getVocabularyCatalog(), null)
  if (!catalog) notFound()
  const { vocabulary } = catalog
  const crumbs = [{ name: 'Vocabulary', path: VOCAB_BASE_PATH }]
  const otherTerms = vocabulary.other_terms ?? []

  return (
    <VocabularyShell crumbs={crumbs}>
      <PageHeader
        title="The RoboSystems vocabulary"
        identifier="rs:"
        iri={vocabulary.namespace}
      >
        <p className="mt-6 text-lg text-gray-400">
          The {vocabulary.terms.length} classes and properties that framework
          packages and holon reports are written in. Where XBRL, XLink, SKOS,
          PROV-O or Dublin Core already has the word, the documents use it;
          <code className="font-mono text-cyan-300"> rs:</code> holds only what
          those lack.
        </p>
        <p className="mt-3 text-gray-400">
          The concepts a report is tagged with are in the{' '}
          <Link
            href={TAXONOMY_BASE_PATH}
            className="text-cyan-400 hover:text-cyan-300"
          >
            framework taxonomies
          </Link>
          .
        </p>
      </PageHeader>

      <Section title="The files" id="files">
        <SourceLinks
          links={Object.entries(vocabulary.files).map(([name, href]) => ({
            label: name,
            href,
            note: FILE_NOTES[name],
          }))}
        />
        <p className="mt-4 text-sm text-gray-500">
          What a valid holon looks like is defined with the code that checks it,
          in{' '}
          <a
            href="https://github.com/RoboFinSystems/xbrlkit/tree/main/xbrlkit/holon"
            className="text-cyan-400 hover:text-cyan-300"
          >
            xbrlkit
          </a>
          : one SHACL file per named graph, and the format document beside them.
        </p>
      </Section>

      {VOCABULARY_SECTIONS.map((section) => {
        const terms = vocabulary.terms.filter((t) => t.section === section.key)
        if (terms.length === 0) return null
        const classes = terms.filter((t) => t.kind === 'class')
        const { labels, others: properties } = splitLabelTerms(
          terms.filter((t) => t.kind === 'property')
        )
        return (
          <Section
            key={section.key}
            title={section.title}
            id={section.key.toLowerCase()}
          >
            <p className="mb-6 text-gray-400">{section.body}</p>
            {classes.length > 0 && (
              <>
                <h3 className="mb-3 text-sm font-semibold tracking-wide text-gray-500 uppercase">
                  Classes
                </h3>
                <TermTable terms={classes} />
              </>
            )}
            {properties.length > 0 && (
              <>
                <h3 className="mt-8 mb-3 text-sm font-semibold tracking-wide text-gray-500 uppercase">
                  Properties
                </h3>
                <TermTable terms={properties} />
              </>
            )}
            {labels.length > 0 && (
              <>
                <h3 className="mt-8 mb-3 text-sm font-semibold tracking-wide text-gray-500 uppercase">
                  Labels
                </h3>
                <p className="mb-4 text-sm text-gray-500">{LABEL_GROUP_NOTE}</p>
                <TermTable terms={labels} />
              </>
            )}
          </Section>
        )
      })}

      {otherTerms.length > 0 && (
        <Section title="From other vocabularies" id="other-vocabularies">
          <p className="mb-6 text-gray-400">
            The terms the documents take from another standard in place of an
            rs: one, and the classes that carry each. None is declared here:
            each is defined where it comes from.
          </p>
          <div className="overflow-hidden rounded-xl border border-gray-800">
            <table className="w-full text-left text-sm">
              <tbody>
                {otherTerms.map((other) => (
                  <tr
                    key={other.qname}
                    className="border-b border-gray-800 align-top last:border-b-0"
                  >
                    <th scope="row" className="w-64 px-4 py-3 font-normal">
                      <Mono href={other.iri}>{other.qname}</Mono>
                    </th>
                    <td className="px-4 py-3 text-gray-300">
                      {other.used_on.map((name, i) => (
                        <span key={name}>
                          {i > 0 && ', '}
                          <Mono href={`${termPath(name)}#other-vocabularies`}>
                            rs:{name}
                          </Mono>
                        </span>
                      ))}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Section>
      )}
    </VocabularyShell>
  )
}
