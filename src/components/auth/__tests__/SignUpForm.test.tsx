import { getAuthProviders, registerUser } from '@robosystems/client'
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { SignUpForm } from '../SignUpForm'

const mockedRegisterUser = vi.mocked(registerUser)
const mockedGetAuthProviders = vi.mocked(getAuthProviders)

const mockUser = {
  id: 'user-1',
  email: 'joey@example.com',
  name: 'Joey',
}

const originalLocation = window.location

function fakeLocation(search: string) {
  delete (window as { location?: Location }).location
  ;(window as { location: unknown }).location = {
    href: `http://localhost/register${search}`,
    origin: 'http://localhost',
    pathname: '/register',
    search,
    replace: vi.fn(),
    assign: vi.fn(),
  }
}

function fillAndSubmit() {
  fireEvent.change(screen.getByPlaceholderText('Full name'), {
    target: { value: 'Joey' },
  })
  fireEvent.change(screen.getByPlaceholderText('Email address'), {
    target: { value: 'joey@example.com' },
  })
  fireEvent.change(screen.getByPlaceholderText('Password'), {
    target: { value: 'correct-horse-battery' },
  })
  fireEvent.change(screen.getByPlaceholderText('Confirm password'), {
    target: { value: 'correct-horse-battery' },
  })
  fireEvent.click(screen.getByRole('button', { name: 'Create account' }))
}

describe('SignUpForm (login home fork)', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    sessionStorage.clear()
    // Providers posture: unreachable → default posture (core client fails open)
    mockedGetAuthProviders.mockRejectedValue(new Error('no network'))
  })

  afterEach(() => {
    ;(window as { location: unknown }).location = originalLocation
  })

  it('sends the originating app as X-App-Source and routes back through /login', async () => {
    fakeLocation('?return_to=roboledger')
    mockedRegisterUser.mockResolvedValue({
      data: { user: mockUser, message: 'ok' },
    } as never)

    render(<SignUpForm apiUrl="http://localhost:8000" />)

    await waitFor(() => {
      expect(
        screen.getByText('Create your RoboSystems account')
      ).toBeInTheDocument()
    })
    fillAndSubmit()

    await waitFor(() => {
      expect(mockedRegisterUser).toHaveBeenCalledWith(
        expect.objectContaining({
          headers: { 'X-App-Source': 'roboledger' },
        })
      )
    })
    await waitFor(() => {
      expect(String(window.location.href)).toBe('/login?return_to=roboledger')
    })
  })

  it('registers without the header and lands on the default redirect', async () => {
    fakeLocation('')
    mockedRegisterUser.mockResolvedValue({
      data: { user: mockUser, message: 'ok' },
    } as never)

    render(<SignUpForm apiUrl="http://localhost:8000" />)

    await waitFor(() => {
      expect(
        screen.getByText('Create your RoboSystems account')
      ).toBeInTheDocument()
    })
    fillAndSubmit()

    await waitFor(() => {
      expect(mockedRegisterUser).toHaveBeenCalledWith(
        expect.objectContaining({ headers: undefined })
      )
    })
    await waitFor(() => {
      expect(String(window.location.href)).toBe('/login')
    })
  })

  it('offers the SEC trial on a direct signup, not on one bound for RoboLedger', async () => {
    fakeLocation('')
    const { unmount } = render(<SignUpForm apiUrl="http://localhost:8000" />)
    expect(
      await screen.findByText(/try the SEC repository free for 14 days/)
    ).toBeInTheDocument()
    unmount()

    fakeLocation('?return_to=roboledger')
    render(<SignUpForm apiUrl="http://localhost:8000" />)
    await screen.findByText('Create your RoboSystems account')
    expect(
      screen.queryByText(/try the SEC repository free for 14 days/)
    ).not.toBeInTheDocument()
  })

  it('carries return_to and invite through the sign-in toggle', async () => {
    fakeLocation('?return_to=roboledger&invite=tok123')

    render(<SignUpForm apiUrl="http://localhost:8000" />)

    await waitFor(() => {
      const link = screen.getByText('Already have an account? Sign in')
      expect(link.getAttribute('href')).toBe(
        '/login?return_to=roboledger&invite=tok123'
      )
    })
  })

  it('renders the invitation-only notice when registration is closed', async () => {
    fakeLocation('')
    mockedGetAuthProviders.mockResolvedValue({
      data: {
        password_auth: true,
        oidc: { enabled: false },
        registration: false,
        passkeys: false,
      },
    } as never)

    render(<SignUpForm apiUrl="http://localhost:8000" />)

    await waitFor(() => {
      expect(
        screen.getByText('Registration is by invitation')
      ).toBeInTheDocument()
    })
    expect(screen.queryByPlaceholderText('Full name')).not.toBeInTheDocument()
  })
})

describe('SignUpForm CAPTCHA', () => {
  const renderWidget = vi.fn()
  const script = document.createElement('script')

  // Cloudflare calls back with a token some time after each draw.
  const solveLatest = (token: string) =>
    act(() => renderWidget.mock.lastCall?.[1].callback(token))

  beforeEach(() => {
    vi.clearAllMocks()
    sessionStorage.clear()
    mockedGetAuthProviders.mockRejectedValue(new Error('no network'))
    fakeLocation('')
    // The widget skips loading the script when its tag is already there.
    script.setAttribute(
      'src',
      'https://challenges.cloudflare.com/turnstile/v0/api.js'
    )
    script.type = 'text/plain'
    document.head.appendChild(script)
    renderWidget.mockReturnValue('widget-1')
    window.turnstile = {
      render: renderWidget,
      reset: vi.fn(),
      remove: vi.fn(),
      getResponse: vi.fn(),
    }
  })

  afterEach(() => {
    script.remove()
    delete window.turnstile
    ;(window as { location: unknown }).location = originalLocation
  })

  it('never resends a used token after a refused registration', async () => {
    mockedRegisterUser.mockRejectedValue(new Error('Email already registered'))
    render(
      <SignUpForm apiUrl="http://localhost:8000" turnstileSiteKey="site-key" />
    )
    await waitFor(() => expect(renderWidget).toHaveBeenCalledTimes(1))
    solveLatest('token-1')
    fillAndSubmit()
    await screen.findByText(/Email already registered/)
    expect(mockedRegisterUser).toHaveBeenCalledTimes(1)

    // Before the redrawn widget is solved, there is no token to send.
    const submit = screen.getByRole('button', { name: 'Create account' })
    expect(submit).toBeDisabled()
    fireEvent.click(submit)
    expect(mockedRegisterUser).toHaveBeenCalledTimes(1)

    await waitFor(() => expect(renderWidget).toHaveBeenCalledTimes(2))
    solveLatest('token-2')
    expect(submit).toBeEnabled()
    fireEvent.click(submit)
    await waitFor(() => expect(mockedRegisterUser).toHaveBeenCalledTimes(2))
    expect(JSON.stringify(mockedRegisterUser.mock.calls[0])).toContain(
      'token-1'
    )
    const second = JSON.stringify(mockedRegisterUser.mock.calls[1])
    expect(second).toContain('token-2')
    expect(second).not.toContain('token-1')
  })
})

describe('SignUpForm auth client', () => {
  it('builds one auth client across re-renders', async () => {
    const core = await import('@robosystems/core/auth-core/client')
    const construct = vi.fn()
    const Original = core.RoboSystemsAuthClient
    class Counting extends Original {
      constructor(apiUrl: string) {
        super(apiUrl)
        construct()
      }
    }
    vi.spyOn(core, 'RoboSystemsAuthClient', 'get').mockReturnValue(
      Counting as never
    )
    const { rerender } = render(<SignUpForm apiUrl="http://localhost:8000" />)
    for (let i = 0; i < 3; i += 1) {
      rerender(<SignUpForm apiUrl="http://localhost:8000" />)
    }
    expect(construct).toHaveBeenCalledTimes(1)
  })
})
