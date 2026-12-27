import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import AboutContent from '../content'

vi.mock('@/components/landing/Header', () => ({
  default: () => <header data-testid="header" />,
}))
vi.mock('@/components/landing/Footer', () => ({
  default: () => <footer data-testid="footer" />,
}))
vi.mock('@/components/landing/ContactModal', () => ({
  default: ({ isOpen }: { isOpen: boolean }) =>
    isOpen ? <div data-testid="contact-modal" /> : null,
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

describe('AboutContent', () => {
  it('names the founder and the operating company', () => {
    render(<AboutContent />)

    expect(
      screen.getByRole('heading', { level: 3, name: 'Joseph T. French' })
    ).toBeInTheDocument()
    expect(
      screen.getByText(/built and operated by RFS LLC/)
    ).toBeInTheDocument()
    expect(
      screen.getByRole('link', { name: 'Joseph T. French on LinkedIn' })
    ).toHaveAttribute('href', 'https://www.linkedin.com/in/josephtfrench')
    expect(
      screen.getByRole('link', { name: 'Joseph T. French on X' })
    ).toHaveAttribute('href', 'https://x.com/JosephTFrench')
    expect(
      screen.getByRole('link', { name: 'Harbinger FinLab' })
    ).toHaveAttribute('href', 'https://harbinger.finance')
  })

  it('states SOC 2 Type II as a report on the Security criteria, never as certified', () => {
    render(<AboutContent />)

    expect(
      screen.getByText(/SOC 2 Type II report on the Security criteria/i)
    ).toBeInTheDocument()
    expect(screen.queryAllByText(/SOC 2[^.]*in progress/i)).toHaveLength(0)
    expect(screen.queryByText(/certified/i)).not.toBeInTheDocument()
    expect(
      screen.getByRole('img', { name: 'Sensiba SOC 2 Type 2 badge' })
    ).toHaveAttribute(
      'src',
      expect.stringContaining('sensiba-soc2-type2-white-h.png')
    )
  })

  it('states ownership as a present fact, never as a promise not to raise', () => {
    render(<AboutContent />)

    expect(screen.getByText(/no outside investors/)).toBeInTheDocument()
    expect(screen.queryByText(/not raising/i)).not.toBeInTheDocument()
  })

  it('states RoboInvestor by what it does today and what is next', () => {
    render(<AboutContent />)

    expect(
      screen.getByText(/Equity research on public companies/)
    ).toBeInTheDocument()
    expect(screen.getByText(/Building next: /)).toBeInTheDocument()
    expect(screen.queryByText(/Early, and we say so/)).not.toBeInTheDocument()
  })

  it('leads with booking, and offers the contact form as the other way in', () => {
    render(<AboutContent />)

    expect(
      screen.getByRole('link', { name: 'Book 20 minutes' })
    ).toHaveAttribute('href', '/book')
    expect(
      screen.getByText(/Thursday or Friday afternoon not good\?/)
    ).toBeInTheDocument()
  })

  it('opens the contact modal', () => {
    render(<AboutContent />)

    expect(screen.queryByTestId('contact-modal')).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Talk to us' }))
    expect(screen.getByTestId('contact-modal')).toBeInTheDocument()
  })
})
