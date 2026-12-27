'use client'

import { PRODUCT_PAGES } from '@/lib/product-pages'
import { LandingFooter } from '@robosystems/core'
import ContactModal from './ContactModal'
import { SOC2_BADGE } from './Soc2Badge'

export default function Footer() {
  return (
    <LandingFooter
      tagline="The open-source knowledge graph for finance. The knowledge layer for finance AI, inside a company or out, with every number traced to its source."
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
      attestation={{
        ...SOC2_BADGE,
        caption: 'SOC 2 Type II report (Security criteria)',
        href: 'https://trust.robosystems.ai',
      }}
    />
  )
}
