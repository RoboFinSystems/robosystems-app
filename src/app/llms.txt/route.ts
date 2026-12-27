import { getAllPosts } from '@/lib/blog'
import type { DocsPage } from '@/lib/docs'
import { DOCS_SITE, getDocsCatalog, getDocsNav } from '@/lib/docs'
import { PRODUCT_PAGES, productPageUrl } from '@/lib/product-pages'
import { SITE_DESCRIPTION, SITE_NAME, SITE_URL } from '@/lib/site'
import { orBuildFallback } from '@robosystems/core/docs/catalog'

// llms.txt (llmstxt.org): a plain-markdown map of the site for language models. Built from
// the same docs and blog catalogs as the sitemap, so it cannot list a page that is gone.
// The per-operation API reference stays out; its two hub pages stand in for it.

export const revalidate = 300

function link(title: string, url: string, note?: string): string {
  const text = note?.replace(/\s+/g, ' ').trim()
  return text ? `- [${title}](${url}): ${text}` : `- [${title}](${url})`
}

function docsLinks(pages: DocsPage[]): string[] {
  return pages.map((p) => link(p.title, `${SITE_URL}${p.path}`, p.description))
}

export async function GET() {
  const [catalog, posts] = await Promise.all([
    orBuildFallback(getDocsCatalog(), null),
    orBuildFallback(getAllPosts(), []),
  ])
  const guides = catalog
    ? (getDocsNav(catalog, DOCS_SITE, 'product')?.ordered ?? [])
    : []
  const technical = catalog
    ? (getDocsNav(catalog, DOCS_SITE, 'technical')?.ordered ?? [])
    : []

  const body = [
    `# ${SITE_NAME}`,
    '',
    `> ${SITE_DESCRIPTION}`,
    '',
    "RoboSystems is the open-source knowledge graph for finance (Apache 2.0 and MIT), built and operated by RFS LLC. It is the knowledge layer for finance AI: on top of the ledger and documents you already have, with no need to replace your system of record. Technically it is a multimodal knowledge graph: an analytical graph database at its core, with documents and agent memory, to power AI applications on financial data. It is free to self-host, on one server or as the full platform in your own AWS account. Three kinds of graph on one platform: entity graphs, one for a reporting entity or group, holding its books (RoboLedger, the general ledger built on it) or its portfolio and the reports its companies send (RoboInvestor); shared repositories, which RoboSystems builds from public sources and keeps current for every subscriber to benchmark, research and compare against, today the SEC repository of 8,000+ public companies' XBRL filings; and generic graphs you model yourself from your own schema, loaded from Parquet and queried with Cypher. An entity graph and the SEC repository share the RoboSystems ontology, labelled in XBRL's standard terms wherever XBRL has one; a graph you model yourself uses your own schema. All three run on LadybugDB. Ledger reports use rs-gaap, the RoboSystems reporting taxonomy, and leave as a holon (RDF), a DataBook (the holon as a Markdown document), Tavi JSON or XBRL 2.1. It serves them over MCP at https://api.robosystems.ai/v1/mcp, so Claude, ChatGPT, or any MCP client can query them, extend a subgraph beside them, and keep semantic memory across sessions. The Finance AI Deployment, delivered by Harbinger FinLab (https://harbinger.finance/#deployment), puts RoboSystems where you choose (the RoboSystems managed platform, a Dedicated Deployment RoboSystems runs, or your own cloud), on your books, with working agent workflows, in two to three weeks, at a fixed fee quoted on a call, half up front and half at handover, with hosting separate. It is delivered by a forward-deployed engineer for finance, and it is the entry scope: larger scopes, such as a deployment for a data team in its own cloud or received financial statements read into a firm's own taxonomy framework, are scoped on a call and quoted. QuickBooks connects directly; any other ledger comes in through the API or a file. Integrators and consultancies can deliver the Finance AI Deployment for their clients: they keep the services, and RoboSystems runs the platform.",
    '',
    'The hosted service has a SOC 2 Type II report on the Security criteria, issued by Sensiba LLP, an independent CPA firm, for the period August 15 to November 14, 2026. It covers the service RFS LLC operates, not a self-hosted deployment, and is available under NDA through the Trust Center: https://trust.robosystems.ai',
    '',
    '## Product',
    link('Platform', `${SITE_URL}/platform`, 'what the platform does'),
    link('Pricing', `${SITE_URL}/pricing`),
    link('Enterprise', `${SITE_URL}/enterprise`, 'dedicated deployments'),
    link(
      'About',
      `${SITE_URL}/about`,
      'who builds it and the company behind it'
    ),
    ...PRODUCT_PAGES.map((page) =>
      link(page.navLabel, productPageUrl(page), page.description)
    ),
    '',
    '## Guides',
    ...docsLinks(guides),
    '',
    '## Technical docs',
    ...docsLinks(technical),
    link('REST API reference', `${SITE_URL}/docs/api`, 'a page per operation'),
    link(
      'Extensions reference',
      `${SITE_URL}/docs/extensions`,
      'the RoboLedger and RoboInvestor operations and GraphQL reads'
    ),
    '',
    '## Blog',
    ...posts.map((post) =>
      link(
        post.title,
        `${SITE_URL}/blog/${post.slug}`,
        post.metaDescription || post.excerpt
      )
    ),
    '',
  ].join('\n')

  return new Response(body, {
    headers: { 'Content-Type': 'text/plain; charset=utf-8' },
  })
}
