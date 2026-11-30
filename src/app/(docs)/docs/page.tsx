import { DOCS_SITE, getDocsCatalog, getDocsNav } from '@/lib/docs'
import { publicPageMetadata } from '@/lib/site'
import {
  TAXONOMY_BASE_PATH,
  VOCAB_BASE_PATH,
  isVocabularyPublished,
} from '@/lib/vocabulary'
import { orBuildFallback } from '@robosystems/core/docs/catalog'
import type { Metadata } from 'next'
import Link from 'next/link'

// The docs landing: one door per kind of documentation, then every guide and every
// technical page by section, so the landing links both sets in its server HTML. The Guides
// and RoboInvestor doors appear only once the catalog carries their collections, so
// neither ever links a 404.

export const revalidate = 300

const TITLE = 'Documentation | RoboSystems'
const DESCRIPTION =
  'Guides to using RoboSystems through Claude, ChatGPT and other MCP clients, technical documentation for the platform, and the REST API reference.'

export const metadata: Metadata = publicPageMetadata({
  path: '/docs',
  title: TITLE,
  description: DESCRIPTION,
})

interface Door {
  title: string
  href: string
  body: string
  external: boolean
  /** Only shown once that site's guides exist in the catalog, so no door is a 404. */
  productSite?: string
}

// Two kinds of door, labelled as such. Guides teach the products; the reference
// documents the surfaces. Before this they sat in one grid, where "Guides" (meaning
// RoboSystems') stood beside RoboLedger and RoboInvestor, which are also guides, and
// "API reference" stood beside Extensions, which is also an API reference.
const GUIDE_DOORS: Door[] = [
  {
    title: 'RoboSystems',
    href: '/docs/guides',
    body: 'Use the platform through Claude, ChatGPT or any MCP client: connect, choose a graph, analyze SEC filings.',
    external: false,
    productSite: DOCS_SITE,
  },
  {
    title: 'RoboLedger',
    href: 'https://roboledger.ai/docs',
    body: 'The general ledger built on RoboSystems: close, consolidate, report and plan from Claude, ChatGPT or any MCP client.',
    external: true,
  },
  {
    title: 'RoboInvestor',
    href: 'https://roboinvestor.ai/docs',
    body: 'Your portfolio on one graph: positions with their terms, and the reports your companies send, from RoboLedger or a PDF or spreadsheet, from Claude, ChatGPT or any MCP client.',
    external: true,
    productSite: 'roboinvestor',
  },
]

const REFERENCE_DOORS: Door[] = [
  {
    title: 'Platform API',
    href: '/docs/api',
    body: "Graphs, billing, auth and connections, with every endpoint's parameters, schemas and an example call.",
    external: false,
  },
  {
    title: 'Extensions API',
    href: '/docs/extensions',
    body: 'RoboLedger and RoboInvestor on one surface: read-only GraphQL queries, named command writes, and analytical view operations.',
    external: false,
  },
  {
    title: 'Technical docs',
    href: '/docs/technical',
    body: 'Build on, run and extend the platform: graphs, the MCP server, the operations and GraphQL surfaces, the SEC pipeline, and self-hosting.',
    external: false,
  },
]

// The model itself, for a reader who wants the definitions and not a way to call them.
// Shown only once the vocabulary catalog is published, so neither door is a 404.
const VOCABULARY_DOORS: Door[] = [
  {
    title: 'Vocabulary',
    href: VOCAB_BASE_PATH,
    body: 'Every class and property that reports and framework packages are written in, from a taxonomy element and a fact to the ledger lines behind it.',
    external: false,
  },
  {
    title: 'Taxonomies',
    href: TAXONOMY_BASE_PATH,
    body: 'The reporting concepts a ledger is mapped onto and a report is tagged with: each with its definition, its place in the statements, and its references.',
    external: false,
  },
]

function DoorGrid({ doors }: { doors: Door[] }) {
  const className =
    'group block rounded-xl border border-gray-800 bg-gray-900/50 p-6 transition-all hover:border-cyan-500/50 hover:bg-gray-900/70'
  return (
    <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
      {doors.map((door) => {
        const content = (
          <>
            <h3 className="mb-2 text-xl font-bold text-white transition-colors group-hover:text-cyan-400">
              {door.title}
            </h3>
            <p className="text-sm text-gray-400">{door.body}</p>
          </>
        )
        return door.external ? (
          <a key={door.title} href={door.href} className={className}>
            {content}
          </a>
        ) : (
          <Link key={door.title} href={door.href} className={className}>
            {content}
          </Link>
        )
      })}
    </div>
  )
}

export default async function DocsLandingPage() {
  const catalog = await orBuildFallback(getDocsCatalog(), null)
  const technical = catalog && getDocsNav(catalog, DOCS_SITE, 'technical')
  const guides = catalog && getDocsNav(catalog, DOCS_SITE, 'product')
  const hasGuides = !!guides && guides.ordered.length > 0
  const hasProductDocs = (site: string) =>
    !!catalog && !!getDocsNav(catalog, site, 'product')?.ordered.length
  const referenceDoors = (await isVocabularyPublished())
    ? [...REFERENCE_DOORS, ...VOCABULARY_DOORS]
    : REFERENCE_DOORS
  const guideDoors = GUIDE_DOORS.filter(
    (door) => !door.productSite || hasProductDocs(door.productSite)
  )

  return (
    <div className="mx-auto max-w-6xl px-4 pb-24 sm:px-6 lg:px-8">
      <header className="mb-12 max-w-3xl">
        <h1 className="font-heading text-4xl font-bold text-white md:text-5xl">
          Documentation
        </h1>
        <p className="mt-4 text-lg text-gray-400">
          RoboSystems is the open-source knowledge graph for finance, and the
          platform behind RoboLedger and RoboInvestor. Start with the
          documentation for what you are doing.
        </p>
      </header>

      {guideDoors.length > 0 && (
        <section>
          <h2 className="font-heading mb-6 text-2xl font-bold text-white">
            Guides
          </h2>
          <DoorGrid doors={guideDoors} />
        </section>
      )}

      <section className="mt-16">
        <h2 className="font-heading mb-6 text-2xl font-bold text-white">
          Reference
        </h2>
        <DoorGrid doors={referenceDoors} />
      </section>

      {guides && hasGuides && (
        <section className="mt-16">
          <h2 className="font-heading mb-8 text-2xl font-bold text-white">
            RoboSystems guides
          </h2>
          <ul className="grid gap-x-8 gap-y-2 sm:grid-cols-2 lg:grid-cols-3">
            {guides.ordered.map((page) => (
              <li key={page.slug}>
                <Link
                  href={page.path}
                  className="text-gray-300 transition-colors hover:text-cyan-400"
                >
                  {page.slug === 'index' ? 'Overview' : page.title}
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      {technical && technical.sections.length > 0 && (
        <section className="mt-16">
          <h2 className="font-heading mb-8 text-2xl font-bold text-white">
            Technical docs
          </h2>
          <div className="grid gap-8 sm:grid-cols-2 lg:grid-cols-3">
            {technical.sections.map((section, i) => (
              <div key={section.title ?? i}>
                {section.title && (
                  <h3 className="mb-3 text-sm font-semibold tracking-wide text-gray-500 uppercase">
                    {section.title}
                  </h3>
                )}
                <ul className="space-y-2">
                  {section.pages.map((page) => (
                    <li key={page.slug}>
                      <Link
                        href={page.path}
                        className="text-gray-300 transition-colors hover:text-cyan-400"
                      >
                        {page.title}
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  )
}
