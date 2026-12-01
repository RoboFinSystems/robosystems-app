'use client'

import { PRODUCT_PAGES } from '@/lib/product-pages'
import { LandingFooter } from '@robosystems/core'
import ContactModal from './ContactModal'

export default function Footer() {
  return (
    <LandingFooter
      tagline="The open-source knowledge graph for finance. Your company's financial data, the ledger, the bank feeds and the systems around them, on one ontology your AI reads, every number traced to its source. Run it on our platform, or in your own cloud, with the AI inside it."
      productLinks={[
        { label: 'Platform', href: '/platform' },
        { label: 'Enterprise', href: '/enterprise' },
        { label: 'Applications', href: '/#applications' },
        { label: 'Pricing', href: '/pricing' },
        { label: 'Docs', href: '/docs' },
        ...PRODUCT_PAGES.map((page) => ({
          label: page.navLabel,
          href: page.path,
        })),
      ]}
      contactModal={ContactModal}
    />
  )
}
