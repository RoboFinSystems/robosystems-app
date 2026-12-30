'use client'

import { GuideLink } from '@/components/docs/GuideLink'
import type { GraphInfo } from '@robosystems/client'
import {
  getCreditSummary,
  getDatabaseHealth,
  getGraphLimits,
  getGraphs,
  listCreditTransactions,
} from '@robosystems/client'
import {
  EmptyState,
  LoadingState,
  PageHeader,
  PageLayout,
  useGraphContext,
  useIsRepository,
} from '@robosystems/core'
import { isApiError, unwrapSdk } from '@robosystems/core/lib/sdk-errors'
import { Alert, Badge, Button, Card, Progress } from '@robosystems/core/ui'
import { useRouter } from 'next/navigation'
import { useEffect, useRef, useState } from 'react'
import {
  HiChartBar,
  HiCurrencyDollar,
  HiExclamationCircle,
  HiRefresh,
  HiServer,
  HiTrendingUp,
} from 'react-icons/hi'

interface CreditSummary {
  current_balance: number
  monthly_allocation: number
  consumed_this_month: number
  usage_percentage: number
  transaction_count: number
  graph_tier: string
}

/**
 * One piece of a graph's on-disk footprint, from `/limits` `instance.items`.
 * Types: graph, memory, subgraph, vectors, staging, transient (blue-green
 * build artifacts), orphan (leftovers of deleted subgraphs).
 */
interface StorageItem {
  type: string
  id: string
  bytes: number
}

/** One way of querying the graph, from `/limits`. */
interface SurfaceLimits {
  requests_per_minute: number
  /** Whether the budget is shared by the whole graph or belongs to the user. */
  counted_per: 'graph' | 'user'
  max_rows: number
  timeout_seconds: number
}

interface GraphLimits {
  subscription_tier: string
  graph_tier: string
  is_shared_repository: boolean
  // Null on a shared repository: no storage of the tenant's own applies.
  storage: {
    current_usage_gb: number
    max_storage_gb: number
    approaching_limit: boolean
  } | null
  instance?: {
    items?: StorageItem[]
  }
  queries: {
    max_rows_per_query: number
    max_timeout_seconds: number
    chunk_size: number
  }
  rate_limits: {
    requests_per_minute: number
    requests_per_hour: number
    burst_capacity: number
  }
  /** Absent from an API older than the field; `sql` is null on a repository. */
  query_surfaces?: {
    cypher: SurfaceLimits
    mcp: SurfaceLimits
    sql?: SurfaceLimits | null
  } | null
  credits?: {
    current_balance: number
    monthly_ai_credits: number
  }
  /**
   * Uploaded-document count against the tier cap, from `/limits`. Mirrors
   * upload enforcement: connection-synced documents don't count, and a null
   * cap means the tier is uncapped.
   */
  documents?: {
    current_count: number
    max_documents?: number | null
    approaching_limit: boolean
  } | null
  /**
   * Subgraph count against the tier cap, from `/limits`. A tier that reports
   * `max_allowed: 0` has no subgraph feature at all; null means uncapped.
   * Absent for shared repositories and for subgraphs, which don't nest.
   */
  subgraphs?: {
    current_count: number
    max_allowed?: number | null
    remaining?: number | null
    approaching_limit: boolean
  } | null
}

interface CreditTransaction {
  id: string
  amount: number
  transaction_type: string
  description: string
  created_at: string
}

/**
 * Instance CPU/memory, returned only for dedicated single-tenant instances.
 * Every field is null on shared repositories and packed tiers, so the card
 * is rendered only when the API actually reports a status.
 */
interface InstanceResources {
  cpu_usage_percent?: number | null
  memory_usage_percent?: number | null
  memory_usage_mb?: number | null
  resource_status?: string | null
}

interface UsageData {
  graphInfo: GraphInfo
  creditSummary?: CreditSummary
  graphLimits?: GraphLimits
  recentTransactions?: CreditTransaction[]
  instanceResources?: InstanceResources
  /** Sections whose read failed, named so the page can say so. */
  unavailable?: string[]
}

/**
 * One count-based cap, metered on the Capacity card.
 *
 * These are enforced as counts rather than bytes, which is why they can't fold
 * into the storage card: documents live in the platform database, and subgraphs
 * are refused at the tier cap regardless of how small they are.
 */
interface CapacityRow {
  key: string
  label: string
  /** Singular form, for the approaching-limit warning. */
  noun: string
  current: number
  max: number | null
  approaching: boolean
  remediation: string
}

/**
 * Tier strings from the API are `<engine>-<size>` composites
 * (e.g. "ladybug-standard"). Display names match the billing config
 * and the pricing page; unknown values fall through raw.
 */
const TIER_DISPLAY_NAMES: Record<string, string> = {
  'ladybug-standard': 'Standard',
  'ladybug-large': 'Large',
  'ladybug-xlarge': 'XLarge',
  'ladybug-shared': 'Shared',
}

const formatTierName = (tier: string) => TIER_DISPLAY_NAMES[tier] ?? tier

const formatEngineName = (tier: string) =>
  tier.startsWith('ladybug') ? 'LadybugDB' : tier

export function UsageContent() {
  const router = useRouter()
  const { state: graphState } = useGraphContext()
  const graphId = graphState.currentGraphId
  const { isRepository } = useIsRepository()
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [data, setData] = useState<UsageData | null>(null)

  // The graph a request was issued for, readable from inside an in-flight call
  // so a response that arrives after a graph switch can be dropped. Without it
  // two reads race on a switch and whichever finishes last renders — here that
  // means credit balances and storage attributed to the wrong graph.
  const loadedGraphIdRef = useRef(graphId)
  useEffect(() => {
    loadedGraphIdRef.current = graphId
    setData(null)
  }, [graphId])

  useEffect(() => {
    if (graphId) {
      fetchUsageData()
    } else {
      setLoading(false)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [graphId])

  const fetchUsageData = async () => {
    if (!graphId) return
    const requestedGraphId = graphId
    setLoading(true)
    setError(null)

    try {
      // Get basic graph info
      // A refused read throws (caught below as a load failure), so it is never
      // mistaken for "this graph does not exist".
      const graphsData = unwrapSdk(await getGraphs())
      const graphInfo = graphsData?.graphs?.find(
        (g: GraphInfo) => g.graphId === graphId
      )

      if (loadedGraphIdRef.current !== requestedGraphId) return

      if (!graphInfo) {
        setError('Graph or repository not found')
        setLoading(false)
        return
      }

      const usageData: UsageData = { graphInfo }

      // Fetch all usage data in parallel. Subgraph capacity rides on
      // `/limits` — it used to be a fifth call to a dedicated quota endpoint
      // that no route ever reached.
      const [limitsRes, creditRes, transactionsRes, healthRes] =
        await Promise.allSettled([
          getGraphLimits({ path: { graph_id: graphId } }).then(unwrapSdk),
          getCreditSummary({ path: { graph_id: graphId } }).then(unwrapSdk),
          listCreditTransactions({
            path: { graph_id: graphId },
            query: { limit: 10 },
          }).then(unwrapSdk),
          // Instance health is shown only for owned graphs.
          graphInfo.isRepository
            ? Promise.resolve(null)
            : getDatabaseHealth({ path: { graph_id: graphId } }).then(
                unwrapSdk
              ),
        ])

      // A refused read rejects (unwrapSdk), so a section that could not be
      // loaded is reported as such instead of silently missing.
      const unavailable: string[] = []

      // Process limits (includes instance storage usage)
      if (limitsRes.status === 'fulfilled') {
        usageData.graphLimits = limitsRes.value as unknown as GraphLimits
      } else {
        unavailable.push('limits')
      }

      // Process credits (available for both graphs and repositories)
      if (creditRes.status === 'fulfilled') {
        usageData.creditSummary = creditRes.value as unknown as CreditSummary
      } else if (!(
        isApiError(creditRes.reason) && creditRes.reason.status === 404
      )) {
        // A 404 means no credit pool applies (e.g. a repository without one).
        unavailable.push('credits')
      }

      // Process transactions
      if (transactionsRes.status === 'fulfilled') {
        const txData = transactionsRes.value as any
        usageData.recentTransactions = txData?.transactions || []
      } else {
        unavailable.push('recent activity')
      }

      // Process instance resources. The API omits these unless the instance
      // is dedicated, so an absent status simply means "not applicable here".
      if (healthRes.status === 'fulfilled') {
        const health = healthRes.value as unknown as InstanceResources
        if (health?.resource_status) {
          usageData.instanceResources = health
        }
      } else {
        unavailable.push('instance health')
      }
      usageData.unavailable = unavailable

      if (loadedGraphIdRef.current !== requestedGraphId) return

      setData(usageData)
    } catch (err) {
      if (loadedGraphIdRef.current !== requestedGraphId) return
      console.error('Failed to fetch usage data:', err)
      setError(
        isApiError(err) && err.detail ? err.detail : 'Failed to load usage data'
      )
    } finally {
      if (loadedGraphIdRef.current === requestedGraphId) setLoading(false)
    }
  }

  // Loading state
  if (loading) {
    return (
      <PageLayout>
        <LoadingState message="Loading usage data..." />
      </PageLayout>
    )
  }

  // No graph selected
  if (!graphId) {
    return (
      <PageLayout>
        <div className="flex items-center justify-between">
          <div>
            <h1 className="font-heading text-3xl font-bold text-gray-900 dark:text-white">
              Usage
            </h1>
            <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
              View usage and analytics
            </p>
          </div>
        </div>

        <Card>
          <EmptyState
            icon={HiChartBar}
            title="No graph selected"
            description="Please select a graph or repository to view usage data."
            action={
              <Button onClick={() => router.push('/home')}>Select Graph</Button>
            }
          />
        </Card>
      </PageLayout>
    )
  }

  // Error state
  if (error || !data) {
    return (
      <PageLayout>
        <div className="flex items-center justify-between">
          <div>
            <h1 className="font-heading text-3xl font-bold text-gray-900 dark:text-white">
              Usage
            </h1>
            <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
              View usage and analytics
            </p>
          </div>
        </div>

        <Alert color="failure" icon={HiExclamationCircle}>
          <span className="font-medium">Error loading usage data</span>
          <p className="mt-1 text-sm">{error || 'No data available'}</p>
        </Alert>

        <div className="flex gap-4">
          <Button onClick={fetchUsageData}>
            <HiRefresh className="mr-2 h-4 w-4" />
            Retry
          </Button>
          <Button color="gray" onClick={() => router.push('/home')}>
            Go to Home
          </Button>
        </div>
      </PageLayout>
    )
  }

  const formatNumber = (num: number) => {
    return new Intl.NumberFormat('en-US', {
      maximumFractionDigits: 2,
      minimumFractionDigits: 0,
    }).format(num)
  }

  const formatDate = (dateStr: string) => {
    return new Date(dateStr).toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    })
  }

  const getProgressColor = (percentage: number) => {
    if (percentage >= 90) return 'red'
    if (percentage >= 75) return 'yellow'
    return 'blue'
  }

  /**
   * Scale a GB figure to a unit that can actually show it.
   *
   * Real graphs start in the megabytes against a 20 GB cap, so rendering the
   * numerator as GB-with-2-decimals prints "0.00 GB" for a graph that plainly
   * has data in it — the number is right and the display destroys it. The cap
   * stays in GB because that is the unit the plan is sold in.
   */
  const formatBytes = (bytes: number) => {
    if (bytes < 1024) return `${Math.round(bytes)} B`
    if (bytes < 1024 ** 2) return `${(bytes / 1024).toFixed(1)} KB`
    if (bytes < 1024 ** 3) return `${(bytes / 1024 ** 2).toFixed(1)} MB`
    return `${(bytes / 1024 ** 3).toFixed(2)} GB`
  }

  const formatStorage = (gb: number) => formatBytes(gb * 1024 ** 3)

  /**
   * Collapse the itemized footprint to one row per type.
   *
   * A graph can contribute several items of the same type — a vector index per
   * subgraph, one per memory database — and the per-item detail is noise at
   * this altitude. What the tenant needs is which *kind* of storage is large,
   * because that determines what they can do about it: staging is transient
   * and clearable, the graph itself is not.
   */
  const summarizeStorage = (items: StorageItem[]) => {
    const labels: Record<string, string> = {
      graph: 'Graph',
      memory: 'Memory',
      subgraph: 'Subgraphs',
      vectors: 'Vector indexes',
      staging: 'Staging',
      // Neither of these belongs to anything the tenant can see listed. Kept
      // out of the `subgraph` row on purpose: it is the row the Subgraphs page
      // is reconciled against, and folding leftovers into it is what made the
      // two pages report different footprints for the same subgraph.
      transient: 'Build artifacts',
      orphan: 'Unreferenced data',
    }

    const byType = new Map<string, number>()
    for (const item of items) {
      byType.set(item.type, (byType.get(item.type) ?? 0) + item.bytes)
    }

    return [...byType.entries()]
      .filter(([, bytes]) => bytes > 0)
      .sort((a, b) => b[1] - a[1])
      .map(([type, bytes]) => ({
        type,
        bytes,
        label: labels[type] ?? type,
      }))
  }

  /**
   * Present `resource_status` rather than raw percentages, because high memory
   * is usually the engine working as intended: materialization deliberately
   * boosts toward the whole instance during syncs and period close. The API
   * only reports "constrained" once load passes the point where the node
   * starts shedding work, so that is the sole state worth acting on.
   */
  const getResourceStatusDisplay = (status: string) => {
    switch (status) {
      case 'idle':
        return {
          label: 'Idle',
          badge: 'gray' as const,
          bar: 'blue',
          description: 'Plenty of headroom available.',
        }
      case 'busy':
        return {
          label: 'Busy',
          badge: 'info' as const,
          bar: 'blue',
          description:
            'Working normally. Expect this during data syncs and period close.',
        }
      case 'constrained':
        return {
          label: 'Constrained',
          badge: 'warning' as const,
          bar: 'yellow',
          description:
            'Sustained pressure on this instance. If it persists outside of syncs, consider upgrading your tier.',
        }
      default:
        return {
          label: status,
          badge: 'gray' as const,
          bar: 'blue',
          description: '',
        }
    }
  }

  /**
   * Everything the tier caps by count, in one meter per resource.
   *
   * A resource is listed only once the API reports it: a tier with no subgraph
   * allowance returns `max_allowed: 0` and gets no meter, rather than a bar
   * pinned at a limit of zero.
   */
  const buildCapacityRows = (): CapacityRow[] => {
    const rows: CapacityRow[] = []

    const docs = data.graphLimits?.documents
    if (docs) {
      rows.push({
        key: 'documents',
        label: 'Documents',
        noun: 'document',
        current: docs.current_count,
        max: docs.max_documents ?? null,
        approaching: docs.approaching_limit,
        remediation: 'Remove unused documents or upgrade to a higher tier.',
      })
    }

    const subgraphs = data.graphLimits?.subgraphs
    if (subgraphs && subgraphs.max_allowed !== 0) {
      rows.push({
        key: 'subgraphs',
        label: 'Subgraphs',
        noun: 'subgraph',
        current: subgraphs.current_count,
        max: subgraphs.max_allowed ?? null,
        approaching: subgraphs.approaching_limit,
        remediation: 'Delete unused subgraphs or upgrade to a higher tier.',
      })
    }

    return rows
  }

  const capacityRows = buildCapacityRows()

  /**
   * The storage meter is a cap meter, and the cap is enforced on durable bytes
   * only: blue-green build artifacts (`transient` items) are reclaimed by the
   * next successful materialization and excluded by the API's own enforcement.
   * Counting them here would spike the bar toward 2x during every rebuild
   * while the approaching-limit color (durable-based) stayed calm. They remain
   * visible as their own "Build artifacts" row in the breakdown.
   */
  const transientBytes = (data.graphLimits?.instance?.items ?? [])
    .filter((item) => item.type === 'transient')
    .reduce((sum, item) => sum + item.bytes, 0)
  const storage = data.graphLimits?.storage

  const surfaces = data.graphLimits?.query_surfaces
  const surfaceRows: { label: string; limits: SurfaceLimits }[] = []
  if (surfaces) {
    surfaceRows.push(
      { label: 'Cypher', limits: surfaces.cypher },
      { label: 'MCP', limits: surfaces.mcp }
    )
    if (surfaces.sql) surfaceRows.push({ label: 'SQL', limits: surfaces.sql })
  } else if (data.graphLimits) {
    // An API without the field reports only the Cypher limits.
    const { queries, rate_limits } = data.graphLimits
    surfaceRows.push({
      label: 'Cypher',
      limits: {
        requests_per_minute: rate_limits.requests_per_minute,
        counted_per: isRepository ? 'user' : 'graph',
        max_rows: queries.max_rows_per_query,
        timeout_seconds: queries.max_timeout_seconds,
      },
    })
  }
  const durableUsageGb = storage
    ? Math.max(storage.current_usage_gb - transientBytes / 1024 ** 3, 0)
    : 0
  const storageUsagePct =
    storage && storage.max_storage_gb > 0
      ? (durableUsageGb / storage.max_storage_gb) * 100
      : 0

  return (
    <PageLayout>
      {/* Header */}
      <PageHeader
        icon={HiChartBar}
        title="Usage & Credits"
        subtitle={
          <>
            Monitor credit consumption and activity.{' '}
            <GuideLink href="/docs/guides/graphs-tiers-and-credits" />
          </>
        }
        actions={
          isRepository && (
            <div className="flex flex-wrap gap-2">
              <Badge color="info">Shared Repository</Badge>
            </div>
          )
        }
      />

      {data.unavailable && data.unavailable.length > 0 && (
        <Alert color="warning" icon={HiExclamationCircle}>
          Some usage data could not be loaded ({data.unavailable.join(', ')}).
          Refresh to try again.
        </Alert>
      )}

      {/* Credit Balance - For both graphs and repositories */}
      {data.creditSummary && (
        <Card>
          <div className="space-y-4">
            <h3 className="font-heading text-lg font-semibold text-gray-900 dark:text-white">
              {isRepository ? 'Repository Credits' : 'Credit Balance'}
            </h3>

            <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
              {/* Current Balance */}
              <div className="space-y-3">
                <div className="flex items-center gap-2">
                  <HiCurrencyDollar className="text-primary-600 dark:text-primary-400 h-5 w-5" />
                  <span className="text-sm font-medium text-gray-700 dark:text-gray-300">
                    Current Balance
                  </span>
                </div>
                <p className="text-3xl font-bold text-gray-900 dark:text-white">
                  {formatNumber(data.creditSummary.current_balance)}
                </p>
                <p className="text-sm text-gray-500 dark:text-gray-400">
                  credits available
                </p>
              </div>

              {/* Monthly Allocation */}
              <div className="space-y-3">
                <div className="flex items-center gap-2">
                  <HiTrendingUp className="h-5 w-5 text-green-600 dark:text-green-400" />
                  <span className="text-sm font-medium text-gray-700 dark:text-gray-300">
                    Monthly Usage
                  </span>
                </div>
                <div className="space-y-2">
                  <div className="flex justify-between text-sm">
                    <span className="text-gray-600 dark:text-gray-400">
                      {formatNumber(data.creditSummary.consumed_this_month)} of{' '}
                      {formatNumber(data.creditSummary.monthly_allocation)} used
                    </span>
                    <span className="font-medium text-gray-900 dark:text-white">
                      {data.creditSummary.usage_percentage.toFixed(1)}%
                    </span>
                  </div>
                  <Progress
                    progress={data.creditSummary.usage_percentage}
                    size="lg"
                    color={getProgressColor(
                      data.creditSummary.usage_percentage
                    )}
                  />
                </div>
              </div>
            </div>

            {data.creditSummary.usage_percentage >= 75 && (
              <Alert
                color={
                  data.creditSummary.usage_percentage >= 90
                    ? 'failure'
                    : 'warning'
                }
              >
                <span className="font-medium">
                  {data.creditSummary.usage_percentage >= 90
                    ? 'Credit allocation nearly exhausted'
                    : 'High credit usage this month'}
                </span>
                <p className="mt-1 text-sm">
                  You've used {data.creditSummary.usage_percentage.toFixed(1)}%
                  of your monthly allocation. Consider purchasing additional
                  credits or upgrading your plan.
                </p>
              </Alert>
            )}
          </div>
        </Card>
      )}

      {/* Storage Usage - Only for user graphs, not repositories */}
      {!isRepository && storage && (
        <Card>
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-heading text-lg font-semibold text-gray-900 dark:text-white">
                Storage Usage
              </h3>
              <Badge color="gray">Included in plan</Badge>
            </div>

            <div className="space-y-3">
              <div className="flex justify-between text-sm">
                <span className="text-gray-600 dark:text-gray-400">
                  {formatStorage(durableUsageGb)} of{' '}
                  {formatNumber(storage.max_storage_gb)} GB used
                </span>
                <span className="font-medium text-gray-900 dark:text-white">
                  {storageUsagePct.toFixed(1)}%
                </span>
              </div>
              <Progress
                progress={storageUsagePct}
                size="lg"
                color={storage.approaching_limit ? 'yellow' : 'blue'}
              />
            </div>

            {/* Where the storage went. Answers "what can I do about it?" —
                staging is transient, the graph itself is not. */}
            {(() => {
              const items = data.graphLimits?.instance?.items ?? []
              const breakdown = summarizeStorage(items)
              if (breakdown.length === 0) return null

              return (
                <div className="space-y-2 border-t border-gray-200 pt-4 dark:border-zinc-700">
                  <p className="text-xs font-medium tracking-wide text-gray-500 uppercase dark:text-gray-400">
                    Breakdown
                  </p>
                  <ul className="space-y-1.5">
                    {breakdown.map(({ type, label, bytes }) => (
                      <li
                        key={type}
                        className="flex items-center justify-between text-sm"
                      >
                        <span className="text-gray-600 dark:text-gray-400">
                          {label}
                        </span>
                        <span className="font-medium text-gray-900 tabular-nums dark:text-white">
                          {formatBytes(bytes)}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              )
            })()}

            {storage.approaching_limit && (
              <Alert color="warning" icon={HiExclamationCircle}>
                <span className="font-medium">Approaching storage limit</span>
                <p className="mt-1 text-sm">
                  You're nearing your storage capacity. Consider cleaning up old
                  data or upgrading to a higher tier.
                </p>
              </Alert>
            )}
          </div>
        </Card>
      )}

      {/* Capacity - the tier's count-based caps, one meter per resource.
          Separate from storage because these are enforced as counts: documents
          live in the platform database rather than the instance volume, and a
          subgraph is refused at the cap however small it is. */}
      {!isRepository && capacityRows.length > 0 && (
        <Card>
          <div className="space-y-4">
            <h3 className="font-heading text-lg font-semibold text-gray-900 dark:text-white">
              Capacity
            </h3>

            <div className="space-y-4">
              {capacityRows.map((row) => {
                const pct =
                  row.max !== null && row.max > 0
                    ? (row.current / row.max) * 100
                    : null

                return (
                  <div key={row.key} className="space-y-2">
                    <div className="flex justify-between text-sm">
                      <span className="font-medium text-gray-900 dark:text-white">
                        {row.label}
                      </span>
                      <span className="text-gray-600 tabular-nums dark:text-gray-400">
                        {pct === null
                          ? `${formatNumber(row.current)} used · no limit`
                          : `${formatNumber(row.current)} of ${formatNumber(row.max!)} used`}
                      </span>
                    </div>
                    {pct !== null && (
                      <Progress
                        progress={pct}
                        size="lg"
                        color={row.approaching ? 'yellow' : 'blue'}
                      />
                    )}
                  </div>
                )
              })}
            </div>

            {capacityRows
              .filter((row) => row.approaching)
              .map((row) => (
                <Alert
                  key={row.key}
                  color="warning"
                  icon={HiExclamationCircle}
                  className="mt-2"
                >
                  <span className="font-medium">
                    Approaching {row.noun} limit
                  </span>
                  <p className="mt-1 text-sm">
                    You're nearing your {row.noun} capacity. {row.remediation}
                  </p>
                </Alert>
              ))}
          </div>
        </Card>
      )}

      {/* Instance Resources - dedicated single-tenant instances only */}
      {!isRepository && data.instanceResources?.resource_status && (
        <Card>
          {(() => {
            const resources = data.instanceResources!
            const display = getResourceStatusDisplay(resources.resource_status!)
            return (
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <h3 className="font-heading text-lg font-semibold text-gray-900 dark:text-white">
                    Instance Resources
                  </h3>
                  <Badge color={display.badge}>{display.label}</Badge>
                </div>

                <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
                  {typeof resources.cpu_usage_percent === 'number' && (
                    <div className="space-y-2">
                      <div className="flex justify-between text-sm">
                        <span className="text-gray-600 dark:text-gray-400">
                          CPU
                        </span>
                        <span className="font-medium text-gray-900 dark:text-white">
                          {resources.cpu_usage_percent.toFixed(1)}%
                        </span>
                      </div>
                      <Progress
                        progress={resources.cpu_usage_percent}
                        size="lg"
                        color={display.bar}
                      />
                    </div>
                  )}

                  {typeof resources.memory_usage_percent === 'number' && (
                    <div className="space-y-2">
                      <div className="flex justify-between text-sm">
                        <span className="text-gray-600 dark:text-gray-400">
                          Memory
                          {typeof resources.memory_usage_mb === 'number' && (
                            <>
                              {' '}
                              &middot;{' '}
                              {formatNumber(
                                resources.memory_usage_mb / 1024
                              )}{' '}
                              GB in use
                            </>
                          )}
                        </span>
                        <span className="font-medium text-gray-900 dark:text-white">
                          {resources.memory_usage_percent.toFixed(1)}%
                        </span>
                      </div>
                      <Progress
                        progress={resources.memory_usage_percent}
                        size="lg"
                        color={display.bar}
                      />
                    </div>
                  )}
                </div>

                <div className="rounded-lg bg-gray-50 p-4 dark:bg-zinc-800">
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="text-sm text-gray-500 dark:text-gray-400">
                        Dedicated instance
                      </p>
                      <p className="mt-1 text-sm text-gray-600 dark:text-gray-300">
                        {display.description}
                      </p>
                    </div>
                    <HiServer className="h-8 w-8 text-gray-400" />
                  </div>
                </div>

                {resources.resource_status === 'constrained' && (
                  <Alert color="warning" icon={HiExclamationCircle}>
                    <span className="font-medium">
                      Instance under sustained load
                    </span>
                    <p className="mt-1 text-sm">
                      Heavy use during a data sync or period close is expected
                      and clears on its own. If this persists while the graph is
                      idle, consider upgrading to a higher tier.
                    </p>
                  </Alert>
                )}
              </div>
            )
          })()}
        </Card>
      )}

      {/* Graph Limits & Quotas */}
      {data.graphLimits && (
        <Card>
          <h3 className="font-heading mb-4 text-lg font-semibold text-gray-900 dark:text-white">
            {isRepository ? 'Repository' : 'Graph'} Limits & Quotas
          </h3>
          <div
            className={`grid grid-cols-1 gap-6 ${isRepository ? '' : 'lg:grid-cols-3'}`}
          >
            {/* Query Limits, one row per way of querying */}
            <div
              className={`rounded-lg bg-gray-50 p-4 dark:bg-zinc-800 ${isRepository ? '' : 'lg:col-span-2'}`}
            >
              <div className="mb-3 flex items-center gap-2">
                <HiServer className="text-secondary-600 dark:text-secondary-400 h-5 w-5" />
                <h4 className="font-medium text-gray-900 dark:text-white">
                  Query Limits
                </h4>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="align-bottom text-gray-600 dark:text-gray-400">
                      <th scope="col" className="pb-2 text-left font-normal">
                        <span className="sr-only">Query method</span>
                      </th>
                      <th
                        scope="col"
                        className="pb-2 pl-4 text-right font-normal"
                      >
                        Requests / min
                      </th>
                      <th
                        scope="col"
                        className="pb-2 pl-4 text-right font-normal"
                      >
                        Max Rows
                      </th>
                      <th
                        scope="col"
                        className="pb-2 pl-4 text-right font-normal"
                      >
                        Timeout
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {surfaceRows.map(({ label, limits }) => (
                      <tr key={label}>
                        <th
                          scope="row"
                          className="py-1 text-left font-normal text-gray-600 dark:text-gray-400"
                        >
                          {label}
                        </th>
                        <td className="py-1 pl-4 text-right font-medium text-gray-900 dark:text-white">
                          {formatNumber(limits.requests_per_minute)}
                        </td>
                        <td className="py-1 pl-4 text-right font-medium text-gray-900 dark:text-white">
                          {formatNumber(limits.max_rows)}
                        </td>
                        <td className="py-1 pl-4 text-right font-medium text-gray-900 dark:text-white">
                          {limits.timeout_seconds}s
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {surfaces && (
                <p className="mt-3 text-xs text-gray-500 dark:text-gray-400">
                  {isRepository
                    ? 'Requests are counted per user, and your plan’s own limits also apply.'
                    : 'Cypher and MCP requests are shared by everyone on the graph; SQL requests are counted per user.'}{' '}
                  The MCP budget covers every tool; its rows and timeout apply
                  to Cypher run through MCP.
                </p>
              )}
            </div>

            {/* Tier Information - only show for user graphs, not shared repositories */}
            {!isRepository && (
              <div className="rounded-lg bg-gray-50 p-4 dark:bg-zinc-800">
                <div className="mb-3 flex items-center gap-2">
                  <HiTrendingUp className="h-5 w-5 text-green-600 dark:text-green-400" />
                  <h4 className="font-medium text-gray-900 dark:text-white">
                    Subscription
                  </h4>
                </div>
                <div className="space-y-2 text-sm">
                  <div className="flex justify-between">
                    <span className="text-gray-600 dark:text-gray-400">
                      Engine
                    </span>
                    <Badge color="gray">
                      {formatEngineName(data.graphLimits.graph_tier)}
                    </Badge>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-gray-600 dark:text-gray-400">
                      Tier
                    </span>
                    <Badge color="purple">
                      {formatTierName(data.graphLimits.subscription_tier)}
                    </Badge>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-gray-600 dark:text-gray-400">
                      Access
                    </span>
                    <span className="font-medium text-gray-900 dark:text-white">
                      Full
                    </span>
                  </div>
                </div>
              </div>
            )}
          </div>
        </Card>
      )}

      {/* Recent Transactions */}
      {data.recentTransactions && data.recentTransactions.length > 0 && (
        <Card>
          <div className="mb-4">
            <h3 className="font-heading text-lg font-semibold text-gray-900 dark:text-white">
              Recent Credit Transactions
            </h3>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="border-b border-gray-200 dark:border-gray-700">
                <tr className="text-left">
                  <th className="pb-3 font-medium text-gray-700 dark:text-gray-300">
                    Date
                  </th>
                  <th className="pb-3 font-medium text-gray-700 dark:text-gray-300">
                    Description
                  </th>
                  <th className="pb-3 text-right font-medium text-gray-700 dark:text-gray-300">
                    Amount
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-200 dark:divide-gray-700">
                {data.recentTransactions.slice(0, 5).map((tx) => (
                  <tr key={tx.id}>
                    <td className="py-3 text-gray-600 dark:text-gray-400">
                      {formatDate(tx.created_at)}
                    </td>
                    <td className="py-3 text-gray-900 dark:text-white">
                      {tx.description}
                    </td>
                    <td
                      className={`py-3 text-right font-medium ${
                        tx.amount > 0
                          ? 'text-green-600 dark:text-green-400'
                          : 'text-red-600 dark:text-red-400'
                      }`}
                    >
                      {tx.amount > 0 ? '+' : ''}
                      {formatNumber(tx.amount)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}
    </PageLayout>
  )
}
