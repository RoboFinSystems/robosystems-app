import { getAllPosts } from '@/lib/blog'
import {
  DOCS_SITE,
  getDocsCatalog,
  getDocsNav,
  latestUpdate,
  orBuildFallback,
} from '@/lib/docs'
import { GRAPHQL_BASE_PATH, getGraphqlCatalog } from '@/lib/graphql'
import {
  API_BASE_PATH,
  EXTENSIONS_BASE_PATH,
  catalogForSurface,
  getApiCatalog,
} from '@/lib/openapi'
import { PRODUCT_PAGES, productPageUrl } from '@/lib/product-pages'
import { getVocabularyPaths } from '@/lib/vocabulary'
import type { MetadataRoute } from 'next'

/**
 * Newest valid date in a list, or none. A `lastmod` is a real date or absent: a date
 * stamped at request time teaches Bing and Google to ignore the field on every entry,
 * including the posts whose dates are true.
 */
function latestDate(dates: (string | undefined)[]): Date | undefined {
  const ts = dates
    .filter((d): d is string => !!d)
    .map((d) => new Date(d).getTime())
    .filter((n) => !Number.isNaN(n))
  return ts.length ? new Date(Math.max(...ts)) : undefined
}

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const baseUrl = 'https://robosystems.ai'

  // Get all blog posts (from the S3 catalog)
  const posts = await orBuildFallback(getAllPosts(), [])
  const blogPosts = posts.map((post) => ({
    url: `${baseUrl}/blog/${post.slug}`,
    lastModified: new Date(post.date),
    changeFrequency: 'monthly' as const,
    priority: 0.7,
  }))

  // Guides and technical docs from the docs catalog; lastmod is each page's last change
  // in the robosystems repo.
  const catalog = await orBuildFallback(getDocsCatalog(), null)
  const docsNavPages = (['product', 'technical'] as const).flatMap((layer) =>
    catalog ? (getDocsNav(catalog, DOCS_SITE, layer)?.ordered ?? []) : []
  )
  const docsPages: MetadataRoute.Sitemap = docsNavPages.map((page) => ({
    url: `${baseUrl}${page.path}`,
    lastModified: page.updated ? new Date(page.updated) : undefined,
    changeFrequency: 'monthly' as const,
    priority: 0.7,
  }))

  // The API reference, from the live OpenAPI spec: the overview, a page per tag and a page
  // per operation. No lastModified anywhere in this block — the spec carries no per-
  // operation history, so the only date available is the API's release date, and stamping
  // it on all 200 pages would claim every operation changed on every release.
  const spec = await getApiCatalog()
  const api = spec ? catalogForSurface(spec, 'platform') : null
  const apiPages: MetadataRoute.Sitemap = api
    ? [
        { url: `${baseUrl}${API_BASE_PATH}`, priority: 0.8 },
        ...api.tags.map((tag) => ({
          url: `${baseUrl}${tag.path}`,
          priority: 0.6,
        })),
        ...api.operations.map((operation) => ({
          url: `${baseUrl}${operation.path}`,
          priority: 0.5,
        })),
      ].map((entry) => ({ ...entry, changeFrequency: 'monthly' as const }))
    : []

  // The extensions surface: its hub, a page per write and analytics tag, and a page per
  // operation. The GraphQL tag is left out on purpose — its two HTTP operations render on
  // the GraphQL page itself rather than as pages of their own.
  const extensions = spec ? catalogForSurface(spec, 'extensions') : null
  const extensionsPages: MetadataRoute.Sitemap = extensions
    ? [
        { url: `${baseUrl}${EXTENSIONS_BASE_PATH}`, priority: 0.8 },
        ...extensions.tags
          .filter((tag) => tag.slug !== 'graphql')
          .map((tag) => ({ url: `${baseUrl}${tag.path}`, priority: 0.6 })),
        ...extensions.operations
          .filter((operation) => operation.tagSlug !== 'graphql')
          .map((operation) => ({
            url: `${baseUrl}${operation.path}`,
            priority: 0.5,
          })),
      ].map((entry) => ({ ...entry, changeFrequency: 'monthly' as const }))
    : []

  // The GraphQL reference, from the API's own introspection: the overview and a page per
  // query field. No lastModified, for the same reason as the REST block — the schema
  // carries no per-field history.
  const gql = await getGraphqlCatalog()
  const graphqlPages: MetadataRoute.Sitemap = gql
    ? [
        { url: `${baseUrl}${GRAPHQL_BASE_PATH}`, priority: 0.8 },
        ...gql.fields.map((field) => ({
          url: `${baseUrl}${GRAPHQL_BASE_PATH}/${field.slug}`,
          priority: 0.5,
        })),
      ].map((entry) => ({ ...entry, changeFrequency: 'monthly' as const }))
    : []

  // The rs: vocabulary and the framework taxonomies: a page per term and per concept, each
  // at the address its own IRI names. No lastModified, as with the API reference: the
  // catalog carries no per-term history.
  const vocabularyPages: MetadataRoute.Sitemap = (
    await getVocabularyPaths()
  ).map((path) => ({
    url: `${baseUrl}${path}`,
    changeFrequency: 'monthly' as const,
    priority: path.split('/').length > 2 ? 0.4 : 0.7,
  }))

  // The research portal lives on roboinvestor.ai (its sitemap lists it); /research and
  // /research/:ticker here are 308s in next.config.js and are deliberately not listed.
  // Static pages send no lastModified: they change on deploys, and nothing here knows
  // when. /register is noindex and left out.
  const newestPost = latestDate(posts.map((p) => p.date))
  const staticPages: MetadataRoute.Sitemap = [
    { path: '/platform', changeFrequency: 'monthly', priority: 0.8 },
    { path: '/enterprise', changeFrequency: 'monthly', priority: 0.8 },
    { path: '/pricing', changeFrequency: 'monthly', priority: 0.8 },
    { path: '/about', changeFrequency: 'monthly', priority: 0.6 },
    { path: '/pages/privacy', changeFrequency: 'yearly', priority: 0.3 },
    { path: '/pages/terms', changeFrequency: 'yearly', priority: 0.3 },
    { path: '/pages/msa', changeFrequency: 'yearly', priority: 0.3 },
  ].map(({ path, changeFrequency, priority }) => ({
    url: `${baseUrl}${path}`,
    changeFrequency: changeFrequency as 'monthly' | 'yearly',
    priority,
  }))

  return [
    { url: baseUrl, changeFrequency: 'weekly', priority: 1 },
    {
      url: `${baseUrl}/blog`,
      lastModified: newestPost,
      changeFrequency: 'weekly',
      priority: 0.9,
    },
    {
      url: `${baseUrl}/docs`,
      lastModified: latestUpdate(docsNavPages),
      changeFrequency: 'weekly',
      priority: 0.9,
    },
    ...staticPages,
    // Pages built to be found: lastmod is each page's real last edit, from the registry.
    ...PRODUCT_PAGES.map((page) => ({
      url: productPageUrl(page),
      lastModified: new Date(page.updated),
      changeFrequency: 'monthly' as const,
      priority: 0.9,
    })),
    ...docsPages,
    ...apiPages,
    ...extensionsPages,
    ...graphqlPages,
    ...vocabularyPages,
    ...blogPosts,
  ]
}
