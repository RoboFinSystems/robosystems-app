import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import EnterpriseContent from '../content'

vi.mock('@/components/landing/Header', () => ({
  default: () => <header data-testid="header" />,
}))
vi.mock('@/components/landing/Footer', () => ({
  default: () => <footer data-testid="footer" />,
}))
vi.mock('@/components/landing/SalesContactModal', () => ({
  default: ({ isOpen, variant }: { isOpen: boolean; variant: string }) =>
    isOpen ? <div data-testid="sales-modal">{variant}</div> : null,
}))
vi.mock('@/components/landing/ContactModal', () => ({
  default: () => null,
}))
vi.mock('next/link', () => ({
  default: ({
    children,
    href,
  }: {
    children: React.ReactNode
    href: string
  }) => <a href={href}>{children}</a>,
}))

describe('EnterpriseContent', () => {
  it('presents all three delivery modes', () => {
    render(<EnterpriseContent />)

    for (const mode of [
      'Managed Platform',
      'Dedicated Deployment',
      'Self-Hosted',
    ]) {
      expect(
        screen.getByRole('heading', { level: 3, name: mode })
      ).toBeInTheDocument()
    }
  })

  it('scopes SSO and SCIM to dedicated deployments and names the verified IdP', () => {
    render(<EnterpriseContent />)

    expect(
      screen.getByText(/verified end-to-end against Okta/i)
    ).toBeInTheDocument()
    expect(
      screen.getByText(/aren't offered on the managed platform/i)
    ).toBeInTheDocument()
    // Never claim SAML: it is not built.
    expect(screen.queryByText(/SAML/)).not.toBeInTheDocument()
  })

  it('states SOC 2 Type II as an issued report with its criteria and period, never as certified', () => {
    render(<EnterpriseContent />)

    expect(
      screen.getAllByText(
        /SOC 2 Type II report (issued )?on the Security criteria/i
      ).length
    ).toBeGreaterThan(0)
    expect(
      screen.getAllByText(/August 15 to November 14, 2026/).length
    ).toBeGreaterThan(0)
    expect(
      screen.queryAllByText(/SOC 2 Type II compliance (is )?in progress/i)
    ).toHaveLength(0)
    expect(screen.queryByText(/SOC 2 certified/i)).not.toBeInTheDocument()
    expect(screen.queryByText(/completed audit/i)).not.toBeInTheDocument()
  })

  it('never calls the transfer an exit fee', () => {
    render(<EnterpriseContent />)

    expect(screen.getByText('Account Transfer engagement')).toBeInTheDocument()
    expect(screen.queryByText(/exit fee/i)).not.toBeInTheDocument()
    expect(screen.queryByText(/termination fee/i)).not.toBeInTheDocument()
  })

  it('opens the dedicated-deployment sales modal from the hero', () => {
    render(<EnterpriseContent />)

    expect(screen.queryByTestId('sales-modal')).not.toBeInTheDocument()
    fireEvent.click(
      screen.getAllByRole('button', {
        name: 'Talk to us about a Dedicated Deployment',
      })[0]
    )
    expect(screen.getByTestId('sales-modal')).toHaveTextContent(
      'dedicated_deployment'
    )
  })

  it('sends self-hosters to the bootstrap guide, not the marketing page', () => {
    render(<EnterpriseContent />)

    // The Self-Hosted card is the positioning; the bootstrap guide in the
    // technical docs is what someone who has already chosen it needs.
    expect(
      screen.getByRole('link', { name: 'Bootstrap guide' })
    ).toHaveAttribute('href', '/docs/technical/bootstrap-guide')
  })

  it('offers the Finance AI Deployment and Book 20 minutes before the Dedicated ask', () => {
    render(<EnterpriseContent />)

    expect(
      screen.getByRole('heading', {
        name: 'A forward-deployed engineer for finance',
      })
    ).toBeInTheDocument()
    expect(
      screen.getAllByRole('link', { name: 'Book 20 minutes' })[0]
    ).toHaveAttribute('href', '/book')
  })

  it('links procurement to the hosted MSA and the Trust Center', () => {
    render(<EnterpriseContent />)

    expect(
      screen.getAllByRole('link', { name: 'Read the MSA' })[0]
    ).toHaveAttribute('href', '/pages/msa')
    expect(
      screen.getByRole('link', { name: 'Request the report' })
    ).toHaveAttribute('href', 'https://trust.robosystems.ai')
  })

  it('shows the auditor badge as issued, beside the scope of the report', () => {
    render(<EnterpriseContent />)

    expect(
      screen.getByRole('img', { name: 'Sensiba SOC 2 Type 2 badge' })
    ).toHaveAttribute(
      'src',
      expect.stringContaining('sensiba-soc2-type2-white-h.png')
    )
    expect(
      screen.getByText(/Available under NDA through the Trust Center/)
    ).toBeInTheDocument()
    // The pre-report wording must not come back.
    expect(screen.queryAllByText(/in progress/i)).toHaveLength(0)
  })
})
