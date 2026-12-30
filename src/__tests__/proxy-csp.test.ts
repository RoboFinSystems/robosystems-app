import { NextRequest } from 'next/server'
import { afterEach, describe, expect, it, vi } from 'vitest'

function connectSrc(csp: string | null): string[] {
  const directive = (csp ?? '')
    .split(';')
    .map((d) => d.trim())
    .find((d) => d.startsWith('connect-src'))
  return directive ? directive.split(/\s+/).slice(1) : []
}

async function productionConnectSrc() {
  const { proxy } = await import('../proxy')
  const response = proxy(new NextRequest('https://robosystems.ai/tables'))
  return connectSrc(response.headers.get('Content-Security-Policy'))
}

describe('proxy CSP connect-src (production host)', () => {
  afterEach(() => {
    vi.unstubAllEnvs()
    vi.resetModules()
  })

  it('allows the Data Lake upload PUT to the presigned S3 URL, in both host forms', async () => {
    const sources = await productionConnectSrc()
    expect(sources).toContain('https://*.s3.amazonaws.com')
    expect(sources).toContain('https://*.s3.us-east-1.amazonaws.com')
  })

  it('allows the configured API origin, not only the hosted ones', async () => {
    vi.stubEnv('NEXT_PUBLIC_ROBOSYSTEMS_API_URL', 'https://api.corp.example/')
    const sources = await productionConnectSrc()
    expect(sources).toContain('https://api.corp.example')
    expect(sources).toContain('https://api.robosystems.ai')
  })

  it('allows the configured storage endpoint, where presigned links point off AWS', async () => {
    vi.stubEnv('NEXT_PUBLIC_S3_ENDPOINT_URL', 'http://localhost:8333')
    const sources = await productionConnectSrc()
    expect(sources).toContain('http://localhost:8333')
    expect(sources).toContain('https://*.s3.amazonaws.com')
  })

  it('adds nothing for a storage endpoint that is unset or a placeholder', async () => {
    vi.stubEnv('NEXT_PUBLIC_S3_ENDPOINT_URL', '')
    const unset = await productionConnectSrc()
    vi.resetModules()
    vi.stubEnv('NEXT_PUBLIC_S3_ENDPOINT_URL', '__PLACEHOLDER_S3_ENDPOINT_URL__')
    const placeholder = await productionConnectSrc()
    expect(placeholder).toEqual(unset)
    expect(placeholder.some((s) => s.includes('PLACEHOLDER'))).toBe(false)
  })

  it('ignores an API URL that is not a URL', async () => {
    vi.stubEnv('NEXT_PUBLIC_ROBOSYSTEMS_API_URL', '__PLACEHOLDER__')
    const sources = await productionConnectSrc()
    expect(sources.some((s) => s.includes('PLACEHOLDER'))).toBe(false)
  })
})

describe('proxy CSP connect-src (as the deployed server receives the request)', () => {
  afterEach(() => {
    vi.unstubAllEnvs()
    vi.resetModules()
  })

  // A production server reports its own listen address in nextUrl, whatever
  // Host the browser sent, so the hostname cannot mean "running locally".
  it('serves the production policy to a request that reaches it as localhost', async () => {
    vi.stubEnv('NODE_ENV', 'production')
    const { proxy } = await import('../proxy')
    const response = proxy(
      new NextRequest('http://localhost:3000/tables', {
        headers: { host: 'robosystems.ai' },
      })
    )
    const sources = connectSrc(response.headers.get('Content-Security-Policy'))
    expect(sources).toContain('https://*.s3.amazonaws.com')
    expect(sources).not.toContain('http://localhost:*')
  })
})

describe.each(['production', 'development'])('the %s policy', (env) => {
  afterEach(() => vi.unstubAllEnvs())

  const directives = async (): Promise<Record<string, string[]>> => {
    vi.stubEnv('NODE_ENV', env)
    const { proxy } = await import('../proxy')
    const csp =
      proxy(new NextRequest('https://app.example.test/home')).headers.get(
        'content-security-policy'
      ) ?? ''
    return Object.fromEntries(
      csp.split(';').map((directive) => {
        const [name, ...sources] = directive.trim().split(/\s+/)
        return [name, sources]
      })
    )
  }

  it('loads images only from our own hosts', async () => {
    expect((await directives())['img-src']).toEqual([
      "'self'",
      'data:',
      'blob:',
      'https://assets.robosystems.ai',
    ])
  })

  it('names no host that nothing in the app uses', async () => {
    const policy = JSON.stringify(await directives())
    expect(policy).not.toMatch(
      /google|gstatic|unsplash|github(usercontent)?\.com/
    )
  })

  it('keeps the hosts the app does use', async () => {
    const policy = await directives()
    expect(policy['script-src']).toContain('https://challenges.cloudflare.com')
    expect(policy['script-src']).toContain(
      'https://static.cloudflareinsights.com'
    )
    expect(policy['connect-src']).toContain('https://cloudflareinsights.com')
    expect(policy['frame-src']).toContain('https://challenges.cloudflare.com')
    expect(policy['frame-src']).toContain('https://www.youtube.com')
    expect(policy['media-src']).toContain('https://assets.robosystems.ai')
  })
})
