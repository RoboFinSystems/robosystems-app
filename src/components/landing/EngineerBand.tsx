import { BOOK_PATH } from '@/lib/site'
import { Dust } from '@robosystems/core/graph-stage'
import Link from 'next/link'

/** The offer in brief. The full version is DeploymentSection, on /enterprise. */
export default function EngineerBand() {
  return (
    <section className="relative bg-black py-16 sm:py-24">
      <Dust />
      <div className="relative mx-auto max-w-5xl px-4 sm:px-6 lg:px-8">
        <div className="node-card relative overflow-hidden rounded-2xl border border-cyan-500/30 bg-linear-to-br from-zinc-900 to-cyan-950/30 p-6 text-center sm:p-10">
          <p className="mb-3 inline-block rounded-full border border-cyan-500/30 bg-cyan-500/10 px-3 py-1 text-xs font-medium tracking-wide text-cyan-400 uppercase">
            Delivered by Harbinger FinLab
          </p>
          <h2 className="font-heading mb-4 text-3xl font-bold text-white">
            A forward-deployed engineer for finance
          </h2>
          <p className="mx-auto max-w-3xl text-gray-300">
            An engineer works beside your team to deploy RoboSystems where you
            choose, connect your data and hand over something your people can
            run. It starts with the Finance AI Deployment, a fixed-fee scope of
            two to three weeks. Larger scopes are quoted on a call, and hosting
            is separate.
          </p>
          <div className="mt-8 flex flex-col items-center justify-center gap-4 sm:flex-row">
            <a
              href={BOOK_PATH}
              className="rounded-lg bg-cyan-600 px-6 py-3 font-medium text-white transition-colors hover:bg-cyan-700"
            >
              Book 20 minutes
            </a>
            <Link
              href="/enterprise#deployment"
              className="rounded-lg border border-gray-600 px-6 py-3 font-medium text-white transition-colors hover:border-gray-500 hover:bg-white/5"
            >
              See what&apos;s included
            </Link>
          </div>
        </div>
      </div>
    </section>
  )
}
