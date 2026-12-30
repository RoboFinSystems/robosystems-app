'use client'

import Footer from '@/components/landing/Footer'
import Header from '@/components/landing/Header'
import SchemaArchitecture from '@/components/platform/SchemaArchitecture'
import { BOOK_PATH } from '@/lib/site'
import {
  Dust,
  GraphGalaxies,
  GraphOrb,
  NodeGlow,
} from '@robosystems/core/graph-stage'
import { LiveDemo } from '@robosystems/core/ui-components'
import Link from 'next/link'

export default function PlatformContent() {
  return (
    <div className="min-h-screen bg-black">
      <Header />
      <NodeGlow />

      <main>
        {/* Hero Section */}
        <section className="relative overflow-hidden bg-black pt-32 pb-16 sm:pt-40 sm:pb-24">
          <Dust />
          <GraphOrb side="right" count={1} />

          <div className="relative mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <div className="text-center">
              <h1 className="font-heading mb-6 text-4xl font-bold text-white sm:text-5xl md:text-6xl">
                Three kinds of knowledge graphs, one platform
              </h1>
              <p className="mx-auto max-w-3xl text-lg text-gray-300 sm:text-xl">
                The graph is the core: facts, the taxonomies that give them
                meaning, and how they connect. The knowledge layer is that graph
                together with your documents, your AI&apos;s memory, and
                subgraphs, the workspaces it builds in.
              </p>
              <p className="mx-auto mt-6 max-w-3xl text-base text-gray-400 sm:text-lg">
                Your company&apos;s graph holds its books, or its portfolio and
                the reports its companies send. Shared repositories hold public
                data: today, 8,000+ public companies&apos; SEC filings. And you
                can define graphs of your own from your own schema. Your
                company&apos;s graph and the SEC repository share the
                RoboSystems ontology, so your numbers and a public
                company&apos;s compare line for line.
              </p>
            </div>
          </div>
        </section>

        {/* Platform Overview with Screenshots */}
        <section className="relative bg-zinc-950 py-16 sm:py-20">
          <Dust />
          <GraphGalaxies count={1} />
          <div className="relative mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <div className="mb-12 text-center">
              <h2 className="font-heading mb-4 text-3xl font-bold text-white sm:text-4xl">
                Knowledge Graph Management
              </h2>
              <p className="mx-auto max-w-3xl text-gray-400">
                Connect your sources, keep the relationships between them, and
                build on top. Built on{' '}
                <a
                  href="https://ladybugdb.com/"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-orange-400 transition-colors hover:text-orange-300"
                >
                  LadybugDB
                </a>
                , a columnar graph database.
              </p>
            </div>

            <div className="mx-auto mb-12 max-w-6xl">
              <LiveDemo
                name="graphs"
                aspect={1200 / 820}
                phoneAspect={720 / 1000}
                label="The RoboSystems graph selector moves from a RoboLedger company graph to a RoboInvestor fund graph and the shared SEC repository, each opening on its dashboard with its own metrics, schema extensions and sidebar. On the SEC repository the console opens from the bar along the bottom and compares gross margins for three public coffee roasters from their 10-Ks; switching back to the company graph resets the console, which then answers which customers owe the most with its generated Cypher and rows and recalls a saved memory about the largest account."
                className="rounded-2xl border border-gray-800 bg-black shadow-2xl"
              />
            </div>
          </div>
        </section>

        {/* AI-Powered Console */}
        <section className="relative bg-black py-16 sm:py-20">
          <Dust />
          <div className="relative mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <div className="mb-12 text-center">
              <h2 className="font-heading mb-4 text-3xl font-bold text-white sm:text-4xl">
                The console
              </h2>
              <p className="mx-auto max-w-3xl text-gray-400">
                Every graph you subscribe to comes with an AI analyst. Ask in
                plain English and it generates the Cypher, runs it, and answers
                with a narrative backed by the data and the query behind it, or
                write Cypher yourself, which never costs credits. On your own
                graphs it can make changes too, and document search and semantic
                memory are built into the same console.
              </p>
            </div>

            <div className="grid gap-6 md:grid-cols-3">
              <div className="node-card group rounded-xl border border-gray-800 bg-gradient-to-br from-zinc-900 to-zinc-800/30 p-6 transition-all">
                <div className="node-icon mb-3 flex h-12 w-12 items-center justify-center">
                  <svg
                    className="h-6 w-6 text-cyan-400"
                    fill="none"
                    stroke="currentColor"
                    viewBox="0 0 24 24"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={2}
                      d="M8 10h.01M12 10h.01M16 10h.01M9 16H5a2 2 0 01-2-2V6a2 2 0 012-2h14a2 2 0 012 2v8a2 2 0 01-2 2h-5l-5 5v-5z"
                    />
                  </svg>
                </div>
                <h3 className="mb-2 text-lg font-semibold text-white">
                  Natural Language Queries
                </h3>
                <p className="text-sm text-gray-400">
                  Ask questions in plain English and an AI analyst answers with
                  a narrative, the underlying data, and the generated Cypher,
                  ready to inspect and re-run. Examples adapt to each
                  graph&apos;s schema.
                </p>
              </div>

              <div className="node-card group rounded-xl border border-gray-800 bg-gradient-to-br from-zinc-900 to-zinc-800/30 p-6 transition-all">
                <div className="node-icon mb-3 flex h-12 w-12 items-center justify-center">
                  <svg
                    className="h-6 w-6 text-green-400"
                    fill="none"
                    stroke="currentColor"
                    viewBox="0 0 24 24"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={2}
                      d="M13 10V3L4 14h7v7l9-11h-7z"
                    />
                  </svg>
                </div>
                <h3 className="mb-2 text-lg font-semibold text-white">
                  Changes with /do
                </h3>
                <p className="text-sm text-gray-400">
                  Start a request with /do and it builds metrics and forecasts,
                  drafts reports, and on a ledger sorts bank-feed lines and
                  drafts the month&apos;s schedule entries, then lists every
                  change. Changes run on a stronger model than questions, and
                  nothing it drafts posts without a person.
                </p>
              </div>

              <div className="node-card group rounded-xl border border-gray-800 bg-gradient-to-br from-zinc-900 to-zinc-800/30 p-6 transition-all">
                <div className="node-icon mb-3 flex h-12 w-12 items-center justify-center">
                  <svg
                    className="h-6 w-6 text-purple-400"
                    fill="none"
                    stroke="currentColor"
                    viewBox="0 0 24 24"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={2}
                      d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z"
                    />
                  </svg>
                </div>
                <h3 className="mb-2 text-lg font-semibold text-white">
                  Documents &amp; Memory
                </h3>
                <p className="text-sm text-gray-400">
                  Search your graph&apos;s documents and recall semantic
                  memories that persist across sessions: the same context
                  available to any AI assistant over MCP.
                </p>
              </div>
            </div>
          </div>
        </section>

        <SchemaArchitecture />

        {/* CTA Section */}
        <section className="relative bg-zinc-950 py-16">
          <Dust />
          <div className="relative mx-auto max-w-4xl px-4 text-center sm:px-6 lg:px-8">
            <h2 className="font-heading mb-4 text-3xl font-bold text-white">
              Talk it through in 20 minutes
            </h2>
            <p className="mb-8 text-lg text-gray-400">
              Tell us what you want your AI to read, and we&apos;ll say which
              route fits.
            </p>
            <div className="flex flex-col items-center justify-center gap-4 sm:flex-row">
              <Link
                href="/register"
                className="rounded-lg bg-linear-to-r from-cyan-500 to-blue-500 px-8 py-3 font-medium whitespace-nowrap text-white shadow-lg shadow-cyan-500/25 transition-all hover:shadow-cyan-500/40"
              >
                Start free trial
              </Link>
              <a
                href={BOOK_PATH}
                className="rounded-lg border border-gray-700 px-8 py-3 font-medium whitespace-nowrap text-white transition-all hover:border-gray-500"
              >
                Book 20 minutes
              </a>
            </div>
            <p className="mt-6 text-sm text-gray-400">
              The trial is 14 days on the SEC repository, no card. Graphs start
              at $99 a month. Or read the{' '}
              <Link
                href="/docs/technical"
                className="text-secondary-400 hover:text-secondary-300"
              >
                technical docs
              </Link>{' '}
              and the{' '}
              <a
                href="https://github.com/RoboFinSystems/robosystems"
                target="_blank"
                rel="noopener noreferrer"
                className="text-secondary-400 hover:text-secondary-300"
              >
                code
              </a>{' '}
              first.
            </p>
          </div>
        </section>
      </main>

      <Footer />
    </div>
  )
}
