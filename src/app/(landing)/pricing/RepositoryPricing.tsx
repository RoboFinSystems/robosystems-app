import { CHATGPT_PLUGIN_URL, CLAUDE_CONNECTOR_URL } from '@/lib/site'
import Link from 'next/link'

const CHECK_ICON = (
  <svg
    className="mr-3 h-5 w-5 shrink-0 text-green-400"
    fill="none"
    stroke="currentColor"
    viewBox="0 0 24 24"
  >
    <path
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth={2}
      d="M5 13l4 4L19 7"
    />
  </svg>
)

const TRIAL_DAYS = 14

interface RepositoryPricingProps {
  isAuthenticated: boolean
  /** Where Start free trial goes; a marked pricing page passes its marked register path. */
  registerHref?: string
  onContactSales: () => void
}

export default function RepositoryPricing({
  isAuthenticated,
  registerHref = '/register',
  onContactSales,
}: RepositoryPricingProps) {
  return (
    <div id="sec-repository" className="mt-20 mb-4 scroll-mt-24">
      <h2 className="mb-3 text-center text-3xl font-bold text-white">
        SEC Shared Repository
      </h2>
      <p className="mx-auto mb-10 max-w-2xl text-center text-gray-400">
        75,000+ XBRL filings from 8,000+ public companies, 2024 onward, in the
        same schema as your ledger. Ask in plain English from Claude, ChatGPT or
        any MCP client.
      </p>
      <p className="mx-auto mb-10 max-w-2xl text-center text-sm text-gray-500">
        Already in Claude or ChatGPT? RoboSystems is listed in{' '}
        <a
          href={CLAUDE_CONNECTOR_URL}
          target="_blank"
          rel="noopener noreferrer"
          className="text-green-400 underline decoration-green-500/40 underline-offset-4 transition-colors hover:text-green-300"
        >
          Claude&apos;s connector directory
        </a>{' '}
        and{' '}
        <a
          href={CHATGPT_PLUGIN_URL}
          target="_blank"
          rel="noopener noreferrer"
          className="text-green-400 underline decoration-green-500/40 underline-offset-4 transition-colors hover:text-green-300"
        >
          ChatGPT&apos;s plugin directory
        </a>
        , so a subscription works in the chat you already use.
      </p>
      {/* The trial's terms mirror the SEC manifest (`trial_days`) and the
          trial limits row in the API; change them together. */}
      <div className="mx-auto mb-10 max-w-3xl rounded-xl border border-green-500/40 bg-green-500/10 px-5 py-4 text-center">
        <p className="font-medium text-white">
          Start with a {TRIAL_DAYS}-day free trial on either plan
        </p>
        <p className="mt-1 text-sm text-gray-300">
          The trial opens the analysis tools over MCP and the API, at lower rate
          limits than the plan. Raw Cypher queries, the AI analyst and your
          monthly credits open with the first payment. No card is needed to
          start: add one before the trial ends and your plan starts when it
          does, or start it sooner from your organization&apos;s Subscriptions
          tab. Without a card the trial ends and nothing is charged. A verified
          email address starts it, and it includes one download of the graph a
          month.
        </p>
      </div>
      <div className="mx-auto grid max-w-3xl gap-6 sm:gap-8 md:grid-cols-2">
        {/* Starter */}
        <div className="node-card group relative flex flex-col overflow-hidden rounded-2xl border border-green-500/30 bg-linear-to-br from-green-900/50 to-green-900/20 p-4 transition-all duration-300 hover:border-green-500/50 sm:p-6 md:p-8">
          <div className="absolute inset-0 bg-linear-to-br from-green-500/5 to-transparent opacity-0 transition-opacity duration-300 group-hover:opacity-100"></div>
          <div className="relative flex flex-1 flex-col">
            <div className="mb-8">
              <h3 className="font-heading mb-2 text-2xl font-bold text-white">
                Starter
              </h3>
              <div className="mb-4">
                <span className="text-4xl font-bold text-white">$29</span>
                <span className="text-gray-400">/month</span>
              </div>
              <p className="mb-2 text-sm font-medium text-green-300">
                after a {TRIAL_DAYS}-day free trial
              </p>
              <p className="text-gray-400">
                SEC repository access for individuals
              </p>
            </div>
            <ul className="mb-8 space-y-4">
              <li className="flex items-start text-gray-300">
                {CHECK_ICON}
                5,000 AI agent credits per month
              </li>
              <li className="flex items-start text-gray-300">
                {CHECK_ICON}
                All companies, all filings from 2024 onward
              </li>
              <li className="flex items-start text-gray-300">
                {CHECK_ICON}
                MCP access from Claude, ChatGPT, or any MCP client
              </li>
              <li className="flex items-start text-gray-300">
                {CHECK_ICON}
                API access
              </li>
              <li className="flex items-start text-gray-300">
                {CHECK_ICON}
                Standard rate limits
              </li>
            </ul>
            <div className="mt-auto flex flex-col gap-3">
              <Link
                href={isAuthenticated ? '/repositories/browse' : registerHref}
                className="block w-full rounded-lg bg-green-500/80 py-3 text-center font-medium text-white transition-all duration-300 hover:bg-green-600/80"
              >
                {isAuthenticated ? 'Browse Repositories' : 'Start free trial'}
              </Link>
              <button
                onClick={onContactSales}
                className="block w-full rounded-lg border border-green-700 py-3 text-center font-medium text-gray-300 transition-all duration-300 hover:bg-green-800/20 hover:text-white"
              >
                Talk to us
              </button>
            </div>
          </div>
        </div>

        {/* Advanced: the name must match the manifest plan name the app and
            Stripe use ("Advanced"); it read "Pro" here until 2026-08-15, so a
            buyer evaluated one tier name and purchased a differently-named one. */}
        <div className="node-card group relative flex flex-col overflow-hidden rounded-2xl border-2 border-green-500 bg-linear-to-br from-green-900/50 to-green-900/20 p-4 transition-all duration-300 hover:border-green-400 sm:p-6 md:p-8">
          <div className="absolute inset-0 bg-linear-to-br from-green-500/5 to-transparent opacity-0 transition-opacity duration-300 group-hover:opacity-100"></div>
          <div className="relative flex flex-1 flex-col">
            <div className="mb-8">
              <h3 className="font-heading mb-2 text-2xl font-bold text-white">
                Advanced
              </h3>
              <div className="mb-4">
                <span className="text-4xl font-bold text-white">$99</span>
                <span className="text-gray-400">/month</span>
              </div>
              <p className="mb-2 text-sm font-medium text-green-300">
                after a {TRIAL_DAYS}-day free trial
              </p>
              <p className="text-gray-400">
                Higher throughput for production workloads
              </p>
            </div>
            <ul className="mb-8 space-y-4">
              <li className="flex items-start text-gray-300">
                {CHECK_ICON}
                17,000 AI agent credits per month
              </li>
              <li className="flex items-start text-gray-300">
                {CHECK_ICON}
                Everything in Starter
              </li>
              <li className="flex items-start text-gray-300">
                {CHECK_ICON}
                5x higher rate limits
              </li>
              <li className="flex items-start text-gray-300">
                {CHECK_ICON}
                Production-ready throughput
              </li>
            </ul>
            <div className="mt-auto flex flex-col gap-3">
              <Link
                href={isAuthenticated ? '/repositories/browse' : registerHref}
                className="block w-full rounded-lg bg-green-600 py-3 text-center font-medium text-white transition-all duration-300 hover:bg-green-700"
              >
                {isAuthenticated ? 'Browse Repositories' : 'Start free trial'}
              </Link>
              <button
                onClick={onContactSales}
                className="block w-full rounded-lg border border-green-500 py-3 text-center font-medium text-gray-300 transition-all duration-300 hover:bg-green-900/20 hover:text-white"
              >
                Talk to us
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
