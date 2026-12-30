// Site-wide Schema.org structured data. The Organization block is rendered in the root
// layout so every page carries publisher identity; the SoftwareApplication block is rendered
// on the homepage. `sameAs` mirrors the real social profiles linked from the footer.
//
// The two `@id`s are the identity every Robo* site points at: roboledger.ai and
// roboinvestor.ai reference this Organization as their publisher, so the family reads as one
// company and one founder, whose credentials live on /about.

export const ORGANIZATION_ID = 'https://robosystems.ai/#organization'
export const FOUNDER_ID = 'https://robosystems.ai/about#founder'

export const organizationJsonLd = {
  '@context': 'https://schema.org',
  '@type': 'Organization',
  '@id': ORGANIZATION_ID,
  name: 'RoboSystems',
  legalName: 'RFS LLC',
  url: 'https://robosystems.ai',
  logo: 'https://robosystems.ai/images/logos/robosystems-icon.png',
  description:
    "The open-source knowledge graph for finance: a company's own books, or the reports a firm receives from other companies, on one ontology its AI reads, every number traced to its source.",
  sameAs: [
    'https://github.com/RoboFinSystems',
    'https://x.com/robofinsystems',
    'https://www.linkedin.com/company/robosystems',
    'https://www.youtube.com/@RoboSystems',
  ],
  founder: {
    '@type': 'Person',
    '@id': FOUNDER_ID,
    name: 'Joseph T. French',
    jobTitle: 'Founder & Principal Forward Deployed Engineer',
    url: 'https://robosystems.ai/about',
    image: 'https://robosystems.ai/images/joseph-t-french.webp',
    sameAs: [
      'https://www.linkedin.com/in/josephtfrench',
      'https://x.com/JosephTFrench',
    ],
  },
}

export const softwareJsonLd = {
  '@context': 'https://schema.org',
  '@type': 'SoftwareApplication',
  name: 'RoboSystems',
  applicationCategory: 'FinanceApplication',
  operatingSystem: 'Web',
  // The software itself is free (Apache 2.0 and MIT, self-hostable); the managed
  // plans on /pricing run $29–$599/month. A bare price of 0 read as "the
  // service is free", so state the range.
  offers: {
    '@type': 'AggregateOffer',
    lowPrice: '0',
    highPrice: '599',
    priceCurrency: 'USD',
  },
  description:
    'An open-source knowledge graph for financial data: your own ledger, bank feeds and the systems around them, or the reports you receive from other companies, on one ontology your AI reads over MCP. Free to self-host in your own cloud, or run by us.',
  screenshot: 'https://robosystems.ai/images/og-preview.png',
  featureList: [
    'Knowledge graph database',
    'AI agent integration',
    'SEC XBRL repository',
    'Document search',
    'Semantic memory',
    'General ledger (RoboLedger)',
    'Graphs from your own schema',
    'Open source',
  ],
  url: 'https://robosystems.ai',
  publisher: { '@id': ORGANIZATION_ID },
}
