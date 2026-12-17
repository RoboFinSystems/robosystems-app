import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import EngineerBand from '../EngineerBand'

describe('EngineerBand', () => {
  it('links to the full offer and to the booking page', () => {
    render(<EngineerBand />)

    expect(
      screen.getByRole('link', { name: "See what's included" })
    ).toHaveAttribute('href', '/enterprise#deployment')
    expect(
      screen.getByRole('link', { name: 'Book 20 minutes' })
    ).toHaveAttribute('href', '/book')
  })
})
