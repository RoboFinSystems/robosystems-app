import { LogoBadge } from '@robosystems/core/ui-components/Logo'

const SIDES = [
  {
    app: 'roboledger',
    name: 'RoboLedger',
    href: 'https://roboledger.ai',
    side: 'Inside the company',
    body: 'Reporting, planning and the close, on the ledger you already run or on ours. Every number opens to its entries.',
    card: 'border-secondary-500/30 from-secondary-900/20 to-primary-900/20 hover:border-secondary-500/60',
    accent: 'text-secondary-400',
  },
  {
    app: 'roboinvestor',
    name: 'RoboInvestor',
    href: 'https://roboinvestor.ai',
    side: 'Outside the company',
    body: 'Filings, PDFs and workbooks from other companies, read into your own taxonomy framework. Every number opens to the filing, page or cell it came from.',
    card: 'border-green-500/30 from-green-900/20 to-emerald-900/20 hover:border-green-500/60',
    accent: 'text-green-400',
  },
] as const

/** The platform's two domains: a company's own books, and other companies' reports. */
export default function InsideOutsideSection() {
  return (
    <section
      aria-labelledby="inside-outside"
      className="relative bg-black pb-16 sm:pb-24"
    >
      <div className="relative mx-auto max-w-5xl px-4 sm:px-6 lg:px-8">
        <h2
          id="inside-outside"
          className="font-heading mb-10 text-center text-3xl font-bold text-white sm:text-4xl"
        >
          One platform, inside the company and out
        </h2>
        <div className="grid gap-6 md:grid-cols-2">
          {SIDES.map((s) => (
            <a
              key={s.app}
              href={s.href}
              className={`node-card flex flex-col rounded-2xl border bg-linear-to-br p-6 transition-colors sm:p-8 ${s.card}`}
            >
              <p
                className={`mb-4 text-xs font-semibold tracking-wider uppercase ${s.accent}`}
              >
                {s.side}
              </p>
              <div className="mb-4 flex items-center gap-4">
                <LogoBadge app={s.app} className="h-12 w-12" />
                <h3 className="font-heading text-xl font-bold text-white sm:text-2xl">
                  {s.name}
                </h3>
              </div>
              <p className="flex-1 text-gray-300">{s.body}</p>
              <p className={`mt-6 text-sm font-medium ${s.accent}`}>
                See {s.name} <span aria-hidden="true">→</span>
              </p>
            </a>
          ))}
        </div>
      </div>
    </section>
  )
}
