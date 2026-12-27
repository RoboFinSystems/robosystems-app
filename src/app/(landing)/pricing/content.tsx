'use client'

import EmailForATime from '@/components/landing/EmailForATime'
import EngineerBand from '@/components/landing/EngineerBand'
import Footer from '@/components/landing/Footer'
import Header from '@/components/landing/Header'
import SalesContactModal from '@/components/landing/SalesContactModal'
import { BOOK_PATH } from '@/lib/site'
import { Dust, GraphOrb, NodeGlow } from '@robosystems/core/graph-stage'
import { useUser } from '@robosystems/core/hooks'
import Link from 'next/link'
import { useState } from 'react'
import DedicatedDeployment from './DedicatedDeployment'
import GraphPricing from './GraphPricing'
import RepositoryPricing from './RepositoryPricing'

const primaryButton =
  'rounded-lg bg-linear-to-r from-cyan-500 to-blue-500 px-8 py-3 font-medium text-white shadow-lg shadow-cyan-500/25 transition-all hover:shadow-cyan-500/40'
const secondaryButton =
  'rounded-lg border border-gray-700 px-8 py-3 font-medium text-gray-300 transition-all hover:border-gray-500 hover:text-white'

// `registerHref` is /register, or on a marked page (/pricing/from/<source>) the register
// path carrying the same marker, so the analytics can follow a source to sign-up.
export default function PricingContent({
  registerHref = '/register',
}: {
  registerHref?: string
} = {}) {
  const [showContact, setShowContact] = useState(false)
  const { isAuthenticated } = useUser()

  return (
    <div className="min-h-screen bg-black">
      <Header />
      <NodeGlow />

      <main className="pt-24">
        {/* Hero Section */}
        <section className="relative overflow-hidden bg-black py-16 sm:py-24">
          <Dust />
          <GraphOrb side="right" count={1} />

          <div className="relative mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <div className="text-center">
              <h1 className="font-heading mb-6 text-4xl font-bold text-white sm:text-5xl md:text-6xl">
                Run it with us, or run it yourself
              </h1>
              <p className="mx-auto max-w-3xl text-lg text-gray-300 sm:text-xl">
                Managed hosting and Dedicated are run by RFS LLC, and the
                platform&apos;s own AI runs Claude through AWS Bedrock.
                Self-hosting is free under Apache 2.0 and MIT. Queries, MCP
                tools and API calls are included; credits are only for AI agent
                calls.
              </p>
            </div>
          </div>
        </section>

        {/* Pricing Section */}
        <section className="relative bg-zinc-950 py-16 sm:py-20">
          <Dust />
          <div className="relative mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <GraphPricing
              isAuthenticated={isAuthenticated}
              registerHref={registerHref}
              onContactSales={() => setShowContact(true)}
            />
            <DedicatedDeployment onContactSales={() => setShowContact(true)} />
            <RepositoryPricing
              isAuthenticated={isAuthenticated}
              registerHref={registerHref}
              onContactSales={() => setShowContact(true)}
            />

            {/* FAQs */}
            <div className="mt-16">
              <h3 className="mb-8 text-center text-2xl font-bold text-white">
                Frequently Asked Questions
              </h3>
              <div className="mx-auto max-w-3xl space-y-6">
                <div className="node-card rounded-lg border border-gray-800 bg-zinc-900 p-6 transition-all duration-300 hover:border-gray-700">
                  <h4 className="mb-2 font-semibold text-white">
                    What are credits used for?
                  </h4>
                  <p className="text-gray-400">
                    Credits power AI agent calls (run through AWS Bedrock) on
                    your graph data: the console&apos;s{' '}
                    <span className="text-gray-300">answers</span> to
                    plain-English questions (with the data and the query behind
                    each one), the{' '}
                    <span className="text-gray-300">
                      changes it makes with /do
                    </span>{' '}
                    (metrics, forecasts and report drafts, and on a ledger,
                    sorting bank-feed lines and drafting the month&apos;s
                    schedule entries for a person to approve), and{' '}
                    <span className="text-gray-300">account mapping</span>,
                    which maps your chart of accounts to rs-gaap, the
                    RoboSystems reporting taxonomy, with confidence scores.
                    Credits are calculated from actual token usage per call.
                    Everything else (MCP tool access, database queries, document
                    search, semantic memory, file uploads, graph
                    materialization, backups, and downloads) is included in your
                    plan at no additional credit cost (subject to rate limits by
                    tier).
                  </p>
                </div>
                <div className="node-card rounded-lg border border-gray-800 bg-zinc-900 p-6 transition-all duration-300 hover:border-gray-700">
                  <h4 className="mb-2 font-semibold text-white">
                    How do backups work?
                  </h4>
                  <p className="text-gray-400">
                    Your graphs are backed up{' '}
                    <span className="text-gray-300">automatically</span> each
                    night, and we keep each one for your tier&apos;s retention
                    window (7 days on Standard, 30 on Large, 90 on XLarge)
                    before removing it. You can also take one{' '}
                    <span className="text-gray-300">on demand</span> from the
                    Backups page or the API: up to 2 a day on Standard, 10 on
                    Large, and no limit on XLarge. Nightly backups don&apos;t
                    count against that allowance. Every backup is a downloadable
                    archive, so you can always keep your own copy. Graphs
                    materialized from a connection (your accounting system, or
                    SEC filings) can also be rebuilt from that source. Creating
                    and downloading backups are included in your plan and
                    don&apos;t consume credits.
                  </p>
                </div>
                <div className="node-card rounded-lg border border-gray-800 bg-zinc-900 p-6 transition-all duration-300 hover:border-gray-700">
                  <h4 className="mb-2 font-semibold text-white">
                    Can I cancel my subscription?
                  </h4>
                  <p className="text-gray-400">
                    Yes, you can cancel at any time and your subscription
                    remains active until the end of the current billing period.
                    To change a graph&apos;s tier, upgrade it from your
                    organization&apos;s billing page; the graph moves to the new
                    instance with its data.
                  </p>
                </div>
                <div className="node-card rounded-lg border border-gray-800 bg-zinc-900 p-6 transition-all duration-300 hover:border-gray-700">
                  <h4 className="mb-2 font-semibold text-white">
                    Is the managed platform SOC 2 audited?
                  </h4>
                  <p className="text-gray-400">
                    Yes. Sensiba LLP, an independent CPA firm, issued our SOC 2
                    Type II report on the Security criteria for the period
                    August 15 to November 14, 2026. It covers the managed
                    platform, where every graph subscription runs. The report is
                    available under NDA through the{' '}
                    <a
                      href="https://trust.robosystems.ai"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-cyan-400 hover:text-cyan-300"
                    >
                      Trust Center
                    </a>
                    .
                  </p>
                </div>
                <div className="node-card rounded-lg border border-gray-800 bg-zinc-900 p-6 transition-all duration-300 hover:border-gray-700">
                  <h4 className="mb-2 font-semibold text-white">
                    What&apos;s the difference between a graph subscription and
                    a Dedicated Deployment?
                  </h4>
                  <p className="text-gray-400">
                    A graph subscription is one graph on its own dedicated
                    graph-database instance, on our managed platform:
                    self-serve, priced per graph. A Dedicated Deployment is the
                    whole platform provisioned into an AWS account dedicated to
                    your organization, which we operate for you: account-level
                    isolation, sign-in and user provisioning from your identity
                    provider, and the option to transfer the account to your own
                    ownership later. Start with a subscription; a Dedicated
                    Deployment fits when procurement, identity or isolation
                    requirements call for a separate account.{' '}
                    <Link
                      href="/enterprise"
                      className="text-cyan-400 hover:text-cyan-300"
                    >
                      Compare deployment options &rarr;
                    </Link>
                  </p>
                </div>
                <div className="node-card rounded-lg border border-gray-800 bg-zinc-900 p-6 transition-all duration-300 hover:border-gray-700">
                  <h4 className="mb-2 font-semibold text-white">
                    Do you support SSO?
                  </h4>
                  <p className="text-gray-400">
                    On Dedicated Deployments, yes: OIDC single sign-on and SCIM
                    2.0 user provisioning from your identity provider, verified
                    against Okta and configured during onboarding. On the
                    managed platform, sign-in is email and password with
                    passkeys as a second factor.
                  </p>
                </div>
              </div>
            </div>
          </div>
        </section>

        <EngineerBand />

        {/* CTA Section */}
        <section className="relative bg-black py-16">
          <Dust />
          <div className="relative mx-auto max-w-4xl px-4 text-center sm:px-6 lg:px-8">
            <h2 className="font-heading mb-4 text-3xl font-bold text-white">
              Not sure which fits?
            </h2>
            <p className="mb-8 text-lg text-gray-400">
              {isAuthenticated
                ? 'Manage your graphs and subscriptions from your dashboard'
                : "Start the SEC repository's 14-day trial, no card needed, or book 20 minutes and we'll say which route fits."}
            </p>
            <div className="flex flex-col items-center justify-center gap-4 sm:flex-row">
              {isAuthenticated ? (
                <Link href="/home" className={primaryButton}>
                  Go to Dashboard
                </Link>
              ) : (
                <>
                  <Link href={registerHref} className={primaryButton}>
                    Start free trial
                  </Link>
                  <a href={BOOK_PATH} className={secondaryButton}>
                    Book 20 minutes
                  </a>
                </>
              )}
              <button
                onClick={() => {
                  setShowContact(true)
                }}
                className={secondaryButton}
              >
                Talk to us
              </button>
            </div>
            {!isAuthenticated && <EmailForATime />}
          </div>
        </section>
      </main>

      <Footer />

      {/* Contact Modal: the sales variant, so "Talk to us" asks about the
          buyer's organization rather than their integration needs. */}
      <SalesContactModal
        isOpen={showContact}
        onClose={() => setShowContact(false)}
        variant="sales"
      />
    </div>
  )
}
