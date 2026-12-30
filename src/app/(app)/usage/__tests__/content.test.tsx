import { sdkOk } from '@/test-utils/sdk'
import {
  getCreditSummary,
  getDatabaseHealth,
  getGraphLimits,
  getGraphs,
  listCreditTransactions,
} from '@robosystems/client'
import { useIsRepository } from '@robosystems/core'
import { render, screen, within } from '@testing-library/react'
import { beforeEach, describe, expect, test, vi } from 'vitest'
import { UsageContent } from '../content'

vi.mock('@robosystems/client', () => ({
  getCreditSummary: vi.fn(),
  getDatabaseHealth: vi.fn(),
  getGraphLimits: vi.fn(),
  getGraphs: vi.fn(),
  listCreditTransactions: vi.fn(),
}))

vi.mock('@robosystems/core', () => ({
  useGraphContext: () => ({ state: { currentGraphId: 'kg1' } }),
  useIsRepository: vi.fn(),
  PageLayout: ({ children }: any) => <div>{children}</div>,
  PageHeader: ({ title }: any) => <h1>{title}</h1>,
  EmptyState: ({ title }: any) => <div>{title}</div>,
  LoadingState: () => <div>Loading</div>,
}))

vi.mock('@robosystems/core/ui', () => ({
  Alert: ({ children }: any) => <div role="alert">{children}</div>,
  Badge: ({ children }: any) => <span>{children}</span>,
  Button: ({ children }: any) => <button>{children}</button>,
  Card: ({ children }: any) => <div>{children}</div>,
  Progress: () => <div />,
}))

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn() }),
}))

const limits = {
  subscription_tier: 'ladybug-standard',
  graph_tier: 'ladybug-standard',
  is_shared_repository: false,
  storage: null,
  queries: {
    max_rows_per_query: 10000,
    max_timeout_seconds: 30,
    chunk_size: 500,
  },
  rate_limits: { requests_per_minute: 60 },
}

const surface = (requests_per_minute: number, max_rows: number) => ({
  requests_per_minute,
  max_rows,
  timeout_seconds: 30,
})

const surfaces = {
  cypher: surface(60, 10000),
  mcp: surface(30, 1000),
  sql: surface(30, 10000),
}

async function renderRows(graphLimits: object, isRepository = false) {
  vi.mocked(useIsRepository).mockReturnValue({ isRepository } as never)
  vi.mocked(getGraphs).mockResolvedValue(
    sdkOk({ graphs: [{ graphId: 'kg1', isRepository }] })
  )
  vi.mocked(getGraphLimits).mockResolvedValue(sdkOk(graphLimits))
  render(<UsageContent />)
  const table = await screen.findByRole('table')
  return within(table)
    .getAllByRole('row')
    .slice(1)
    .map((row) => Array.from(row.children).map((cell) => cell.textContent))
}

describe('Usage query limits', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(getCreditSummary).mockResolvedValue(sdkOk(undefined))
    vi.mocked(listCreditTransactions).mockResolvedValue(
      sdkOk({ transactions: [] })
    )
    vi.mocked(getDatabaseHealth).mockResolvedValue(sdkOk({}))
  })

  test('shows a row for each way of querying a graph', async () => {
    const rows = await renderRows({ ...limits, query_surfaces: surfaces })
    expect(rows).toEqual([
      ['Cypher', '60', '10,000', '30s'],
      ['MCP', '30', '1,000', '30s'],
      ['SQL', '30', '10,000', '30s'],
    ])
    expect(screen.getByText(/shared by everyone on the graph/)).toBeVisible()
  })

  test('leaves SQL out on a repository, where requests are per user', async () => {
    const rows = await renderRows(
      { ...limits, query_surfaces: { ...surfaces, sql: null } },
      true
    )
    expect(rows.map(([label]) => label)).toEqual(['Cypher', 'MCP'])
    expect(screen.getByText(/counted per user/)).toBeVisible()
    expect(screen.queryByText('Subscription')).toBeNull()
  })

  test('shows the Cypher limits alone when the API has no surfaces', async () => {
    const rows = await renderRows(limits)
    expect(rows).toEqual([['Cypher', '60', '10,000', '30s']])
  })

  test('lists the engine above the tier', async () => {
    await renderRows({ ...limits, query_surfaces: surfaces })
    const engine = screen.getByText('Engine')
    expect(
      engine.compareDocumentPosition(screen.getByText('Tier')) &
        Node.DOCUMENT_POSITION_FOLLOWING
    ).toBeTruthy()
  })
})
