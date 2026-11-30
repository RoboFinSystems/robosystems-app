import type { Crumb } from '@/components/docs/DocsJsonLd'
import { SITE_ORIGIN, type FrameworkNotice } from '@/lib/vocabulary'
import Link from 'next/link'
import type { ReactNode } from 'react'

// The frame every vocabulary and taxonomy page shares: the breadcrumb, the page, and the
// markup that tells a crawler what the page defines. These pages are what an IRI on this
// domain resolves to, so each one states that IRI and links the machine-readable source.

/** One JSON-LD block. `</` is escaped so page text can never break out of the script. */
function JsonLd({ data }: { data: Record<string, unknown> }) {
  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{
        __html: JSON.stringify(data).replace(/</g, '\\u003c'),
      }}
    />
  )
}

/** What a term or concept page defines, as schema.org DefinedTerm. */
export interface DefinedTerm {
  iri: string
  name: string
  description: string | null
  /** The set it belongs to: the vocabulary or a taxonomy namespace. */
  set: { name: string; path: string }
}

export function VocabularyShell({
  crumbs,
  defines,
  children,
}: {
  crumbs: Crumb[]
  defines?: DefinedTerm
  children: ReactNode
}) {
  // Every trail starts at the docs landing, which is where these pages are linked from. An
  // index page's trail is then "Docs / Vocabulary" and not its own name alone.
  crumbs = [{ name: 'Docs', path: '/docs' }, ...crumbs]
  const breadcrumbs = {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: crumbs.map((crumb, i) => ({
      '@type': 'ListItem',
      position: i + 1,
      name: crumb.name,
      item: `${SITE_ORIGIN}${crumb.path}`,
    })),
  }
  return (
    <div className="mx-auto max-w-5xl px-4 pb-24 sm:px-6 lg:px-8">
      <nav aria-label="Breadcrumb" className="mb-6 text-sm text-gray-500">
        <ol className="flex flex-wrap items-center gap-2">
          {crumbs.map((crumb, i) => (
            <li key={crumb.path} className="flex items-center gap-2">
              {i > 0 && <span aria-hidden="true">/</span>}
              {i < crumbs.length - 1 ? (
                <Link href={crumb.path} className="hover:text-cyan-400">
                  {crumb.name}
                </Link>
              ) : (
                <span className="text-gray-300">{crumb.name}</span>
              )}
            </li>
          ))}
        </ol>
      </nav>
      {children}
      <JsonLd data={breadcrumbs} />
      {defines && (
        <JsonLd
          data={{
            '@context': 'https://schema.org',
            '@type': 'DefinedTerm',
            '@id': defines.iri,
            name: defines.name,
            ...(defines.description
              ? { description: defines.description }
              : {}),
            url: defines.iri,
            inDefinedTermSet: {
              '@type': 'DefinedTermSet',
              name: defines.set.name,
              url: `${SITE_ORIGIN}${defines.set.path}`,
            },
          }}
        />
      )}
    </div>
  )
}

/** The page title, with the identifier a tool would use beneath it. */
export function PageHeader({
  eyebrow,
  title,
  identifier,
  iri,
  children,
}: {
  /** What kind of thing the page is. Left out where the title already says it. */
  eyebrow?: string
  title: string
  identifier?: string | null
  iri?: string
  children?: ReactNode
}) {
  return (
    <header className="mb-10 border-b border-gray-800 pb-8">
      {eyebrow && (
        <p className="mb-3 text-sm font-semibold tracking-wide text-cyan-400 uppercase">
          {eyebrow}
        </p>
      )}
      <h1 className="font-heading text-4xl font-bold break-words text-white md:text-5xl">
        {title}
      </h1>
      {identifier && (
        <p className="mt-4 font-mono text-lg break-all text-cyan-300">
          {identifier}
        </p>
      )}
      {iri && (
        <p className="mt-2 font-mono text-sm break-all text-gray-500">{iri}</p>
      )}
      {children}
    </header>
  )
}

export function Section({
  title,
  id,
  children,
}: {
  title: string
  id?: string
  children: ReactNode
}) {
  return (
    <section className="mt-12 scroll-mt-28" id={id}>
      <h2 className="font-heading mb-4 text-2xl font-bold text-white">
        {title}
      </h2>
      {children}
    </section>
  )
}

/** A term's or a concept's attributes: one row each, absent values left out. */
export function Facts({
  rows,
}: {
  rows: { label: string; value: ReactNode | null | undefined }[]
}) {
  const shown = rows.filter(
    (row) =>
      row.value !== null &&
      row.value !== undefined &&
      row.value !== false &&
      row.value !== ''
  )
  if (shown.length === 0) return null
  return (
    <dl className="grid grid-cols-1 overflow-hidden rounded-xl border border-gray-800 sm:grid-cols-[14rem_1fr]">
      {shown.map((row) => (
        <div
          key={row.label}
          className="contents [&>*]:border-b [&>*]:border-gray-800 last:[&>*]:border-b-0"
        >
          <dt className="bg-gray-900/50 px-4 py-3 text-sm font-semibold text-gray-400">
            {row.label}
          </dt>
          <dd className="px-4 py-3 text-sm break-words text-gray-200">
            {row.value}
          </dd>
        </div>
      ))}
    </dl>
  )
}

/** A name in the vocabulary's own notation, linked when it has a page here. */
export function Mono({
  children,
  href,
}: {
  children: ReactNode
  href?: string | null
}) {
  const className = 'font-mono text-sm break-all'
  return href ? (
    <Link
      href={href}
      className={`${className} text-cyan-400 hover:text-cyan-300`}
    >
      {children}
    </Link>
  ) : (
    <span className={`${className} text-gray-300`}>{children}</span>
  )
}

/** The machine-readable sources of a page, for a reader who came for the file. */
export function SourceLinks({
  links,
}: {
  links: { label: string; href: string; note?: string }[]
}) {
  return (
    <ul className="space-y-2 text-sm">
      {links.map((link) => (
        <li key={link.href}>
          <a href={link.href} className="text-cyan-400 hover:text-cyan-300">
            {link.label}
          </a>
          {link.note && <span className="text-gray-500">: {link.note}</span>}
        </li>
      ))}
    </ul>
  )
}

/**
 * What a published taxonomy derives from, in its publisher's words, with the full notice
 * one link away. Shown once, on the taxonomy index.
 */
export function Attribution({ notices }: { notices: FrameworkNotice[] }) {
  if (notices.length === 0) return null
  return (
    <footer
      aria-label="Attribution"
      className="mt-16 border-t border-gray-800 pt-6 text-xs leading-relaxed text-gray-500"
    >
      {notices.map((notice) => (
        <div key={notice.framework} className="space-y-2">
          {notice.summary.map((paragraph) => (
            <p key={paragraph}>{paragraph}</p>
          ))}
          <p>
            <a href={notice.file} className="text-cyan-400 hover:text-cyan-300">
              Read the full notice
            </a>
          </p>
        </div>
      ))}
    </footer>
  )
}
