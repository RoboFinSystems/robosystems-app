import {
  Attribution,
  Mono,
  PageHeader,
  Section,
  VocabularyShell,
} from '@/components/vocabulary/VocabularyShell'
import { publicPageMetadata } from '@/lib/site'
import {
  TAXONOMY_BASE_PATH,
  VOCAB_BASE_PATH,
  getVocabularyCatalog,
  namespaceTitle,
  orBuildFallback,
} from '@/lib/vocabulary'
import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'

// The framework taxonomies: the reporting concepts a ledger is mapped onto and a report is
// tagged with. One door per namespace on this domain, then every package as published.

export const revalidate = 300

const TITLE = 'Framework taxonomies | RoboSystems'
const DESCRIPTION =
  'The reporting taxonomies RoboSystems ships: rs-gaap and its disclosures, metrics and drivers, built on the fac and cm frameworks, with every concept, its definition, its place in the calculation and presentation networks, and its references.'

/** Frameworks in reading order: the reporting vocabulary first, then what it builds on. */
const FRAMEWORK_ORDER = ['rs-gaap', 'fac', 'cm']

function frameworkDescription(
  framework: string,
  elements: number | undefined
): string | null {
  const count = elements ? elements.toLocaleString('en-US') : null
  switch (framework) {
    case 'rs-gaap':
      return `The reporting vocabulary: ${count ?? 'the'} US GAAP concepts, chosen by what filers use in their latest 10-Ks, with the calculations, presentation, labels, ASC references and disclosures a statement is built from. Concepts keep their us-gaap names.`
    case 'fac':
      return `Fundamental Accounting Concepts: ${count ?? 'the'} high-level concepts (assets, revenue, net income) and the accounting identities that tie them together, plus the trait vocabulary every framework uses to classify an element. Derived from Charlie Hoffman's FAC.`
    case 'cm':
      return 'Conceptual Model: two concepts, Debit and Credit, that give each chart-of-accounts line its posting side. It is not a reporting taxonomy.'
    default:
      return null
  }
}

function byFrameworkOrder(a: string, b: string): number {
  const rank = (f: string) => {
    const i = FRAMEWORK_ORDER.indexOf(f)
    return i === -1 ? FRAMEWORK_ORDER.length : i
  }
  return rank(a) - rank(b) || a.localeCompare(b)
}

export const metadata: Metadata = publicPageMetadata({
  path: TAXONOMY_BASE_PATH,
  title: TITLE,
  description: DESCRIPTION,
})

export default async function TaxonomyPage() {
  const catalog = await orBuildFallback(getVocabularyCatalog(), null)
  if (!catalog) notFound()
  const crumbs = [{ name: 'Taxonomies', path: TAXONOMY_BASE_PATH }]
  const frameworks = [
    ...new Set(catalog.packages.map((p) => p.framework)),
  ].sort(byFrameworkOrder)

  return (
    <VocabularyShell crumbs={crumbs}>
      <PageHeader title="Framework taxonomies">
        <p className="mt-6 text-lg text-gray-400">
          Accounting vocabulary as data: the concepts a chart of accounts is
          mapped onto and a report is tagged with, published as JSON-LD
          packages. Every concept named on this domain has a page at its own
          address.
        </p>
        <p className="mt-3 text-gray-400">
          The packages are written in the{' '}
          <Link
            href={VOCAB_BASE_PATH}
            className="text-cyan-400 hover:text-cyan-300"
          >
            RoboSystems vocabulary
          </Link>
          .
        </p>
      </PageHeader>

      <Section title="Namespaces" id="namespaces">
        <div className="grid gap-6 md:grid-cols-2">
          {catalog.namespaces.map((namespace) => (
            <Link
              key={namespace.path}
              href={`/${namespace.path}`}
              className="group block rounded-xl border border-gray-800 bg-gray-900/50 p-6 transition-all hover:border-cyan-500/50 hover:bg-gray-900/70"
            >
              <h3 className="mb-2 text-xl font-bold text-white transition-colors group-hover:text-cyan-400">
                {namespaceTitle(namespace)}
              </h3>
              <p className="font-mono text-xs break-all text-gray-500">
                {namespace.namespace}
              </p>
              <p className="mt-3 text-sm text-gray-400">
                {namespace.concepts.toLocaleString('en-US')}{' '}
                {namespace.concepts === 1 ? 'element' : 'elements'}
              </p>
            </Link>
          ))}
        </div>
      </Section>

      {frameworks.map((framework) => {
        const description = frameworkDescription(
          framework,
          catalog.packages.find((p) => p.standard === framework)?.elements
        )
        return (
          <Section
            key={framework}
            title={`Packages: ${framework}`}
            id={`packages-${framework}`}
          >
            {description && (
              <p className="mb-4 max-w-3xl text-gray-400">{description}</p>
            )}
            <div className="overflow-hidden rounded-xl border border-gray-800">
              <table className="w-full text-left text-sm">
                <thead className="bg-gray-900/50 text-gray-400">
                  <tr>
                    <th scope="col" className="px-4 py-3 font-semibold">
                      Package
                    </th>
                    <th scope="col" className="px-4 py-3 font-semibold">
                      Holds
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {catalog.packages
                    .filter((p) => p.framework === framework)
                    .map((p) => (
                      <tr
                        key={p.standard}
                        className="border-t border-gray-800 align-top"
                      >
                        <th scope="row" className="w-72 px-4 py-3 font-normal">
                          <a
                            href={p.file}
                            className="font-mono text-cyan-400 hover:text-cyan-300"
                          >
                            {p.standard}
                          </a>
                          <span className="text-gray-500"> {p.version}</span>
                        </th>
                        <td className="px-4 py-3 text-gray-300">
                          {[
                            p.elements && `${p.elements} elements`,
                            p.associations && `${p.associations} arcs`,
                            p.structures && `${p.structures} structures`,
                          ]
                            .filter(Boolean)
                            .join(', ') || 'rules and metadata'}
                          {p.namespace && p.elements > 0 && (
                            <span className="mt-1 block">
                              <Mono>{p.namespace}</Mono>
                            </span>
                          )}
                        </td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>
          </Section>
        )
      })}
      <Attribution notices={catalog.notices ?? []} />
    </VocabularyShell>
  )
}
