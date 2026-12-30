'use client'

import * as SDK from '@robosystems/client'
import {
  PageLayout,
  SupportModal,
  useApiError,
  useGraphContext,
  useOrg,
  useToast,
} from '@robosystems/core'
import { Alert, Button, Card, Progress, Spinner } from '@robosystems/core/ui'
import { useRouter } from 'next/navigation'
import { useCallback, useEffect, useRef, useState } from 'react'
import {
  HiCheckCircle,
  HiExclamationCircle,
  HiRefresh,
  HiXCircle,
} from 'react-icons/hi'

interface CheckoutContentProps {
  sessionId: string
}

type CheckoutStatus =
  | 'pending_payment'
  | 'provisioning'
  | 'active'
  | 'payment_failed'
  | 'setup_failed'
  | 'canceled'
  | 'unknown'

// Graph and subgraph resource ids are `kg`-prefixed (e.g. `kg19ffe6c…`); shared
// repositories are short lowercase names (e.g. `sec`). The prior `!isUUID()`
// heuristic misread every `kg…` graph as a repository — graph ids were never
// UUIDs — and sent a paying owner to the shared-repo getting-started page
// instead of their own dashboard (F9).
const POLL_INTERVAL_MS = 3000
// Consecutive status-read failures before the page stops asking. A stale or
// foreign session link fails the same way every time.
const MAX_CONSECUTIVE_ERRORS = 5
// Provisioning normally finishes in a minute or two; past this the page stops
// polling and says so, rather than spinning for as long as the tab is open.
const MAX_POLL_MS = 10 * 60 * 1000

// A first invoice that fails after the redirect leaves the subscription unpaid
// or past due. Neither will become active without the user, so both end the
// wait as a failed payment.
const PAYMENT_FAILED_STATUSES = new Set(['unpaid', 'past_due'])

function toCheckoutStatus(raw: string): CheckoutStatus {
  if (PAYMENT_FAILED_STATUSES.has(raw)) return 'payment_failed'
  // `failed` is set only on an order whose checkout completed (paid, or a free
  // trial) and whose setup then stalled, never on a refused payment.
  if (raw === 'failed') return 'setup_failed'
  switch (raw) {
    case 'pending_payment':
    case 'provisioning':
    case 'active':
    case 'canceled':
      return raw
    default:
      return 'unknown'
  }
}

export const isRepositoryResource = (id: string | null): boolean =>
  !!id && !/^kg[0-9a-f]/i.test(id)

export function CheckoutContent({ sessionId }: CheckoutContentProps) {
  const router = useRouter()
  const { handleApiError } = useApiError()
  const { showError, showSuccess, ToastContainer } = useToast()
  const { refreshGraphs } = useGraphContext()
  const { currentOrg } = useOrg()
  const [supportOpen, setSupportOpen] = useState(false)
  const [status, setStatus] = useState<CheckoutStatus>('pending_payment')
  const [, setSubscriptionId] = useState<string | null>(null)
  const [resourceId, setResourceId] = useState<string | null>(null)
  const [operationId, setOperationId] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [pollingStopped, setPollingStopped] = useState<
    'errors' | 'timeout' | null
  >(null)
  const pollingRef = useRef<NodeJS.Timeout | null>(null)
  const pollStartedAtRef = useRef(Date.now())
  const consecutiveErrorsRef = useRef(0)
  // Status reads are fired on a fixed interval; a slow one must not let the
  // next start on top of it, or error counts and toasts double up.
  const inFlightRef = useRef(false)

  const stopPolling = useCallback(() => {
    if (pollingRef.current) {
      clearInterval(pollingRef.current)
      pollingRef.current = null
    }
  }, [])

  const checkStatus = useCallback(async () => {
    if (inFlightRef.current) return
    if (Date.now() - pollStartedAtRef.current > MAX_POLL_MS) {
      stopPolling()
      setPollingStopped('timeout')
      return
    }
    inFlightRef.current = true
    try {
      const response = await SDK.getCheckoutStatus({
        path: { session_id: sessionId },
      })

      if (response.error) {
        const errorMsg =
          typeof response.error === 'object' && 'detail' in response.error
            ? String(response.error.detail)
            : 'Failed to get checkout status'
        throw new Error(errorMsg)
      }

      consecutiveErrorsRef.current = 0

      if (response.data) {
        const checkoutStatus = toCheckoutStatus(response.data.status)
        setStatus(checkoutStatus)
        setSubscriptionId(response.data.subscription_id || null)
        const currentResourceId = response.data.resource_id || null
        setResourceId(currentResourceId)
        setOperationId(response.data.operation_id || null)
        setError(response.data.error || null)

        if (
          checkoutStatus === 'active' ||
          checkoutStatus === 'payment_failed' ||
          checkoutStatus === 'setup_failed' ||
          checkoutStatus === 'canceled'
        ) {
          stopPolling()

          if (checkoutStatus === 'active') {
            // Repositories (short lowercase names) get the getting-started
            // page; owned graphs (`kg…`) get the dashboard.
            const isRepository = isRepositoryResource(currentResourceId)

            // For repositories, refresh graphs and redirect (no select call needed)
            if (isRepository && currentResourceId) {
              const setupAndRedirect = async () => {
                try {
                  // Refresh graphs list to include new repository
                  await refreshGraphs()

                  // Small delay to ensure state updates
                  setTimeout(() => {
                    // eslint-disable-next-line @next/next/no-location-assign-relative-destination -- full reload is intentional: entitlements changed server-side, so client caches must not survive this navigation
                    window.location.href = `/repositories/${currentResourceId}/getting-started`
                  }, 500)
                } catch (err) {
                  console.error('Failed to set up repository context:', err)
                  // Fallback to getting started page anyway
                  // eslint-disable-next-line @next/next/no-location-assign-relative-destination -- full reload is intentional: entitlements changed server-side, so client caches must not survive this navigation
                  window.location.href = `/repositories/${currentResourceId}/getting-started`
                }
              }

              showSuccess(
                'Payment successful! Setting up your repository access...'
              )
              setupAndRedirect()
            } else {
              // Graph subscription - redirect to dashboard
              showSuccess('Payment successful! Redirecting to dashboard...')
              setTimeout(() => {
                // eslint-disable-next-line @next/next/no-location-assign-relative-destination -- full reload is intentional: entitlements changed server-side, so client caches must not survive this navigation
                window.location.href = '/dashboard'
              }, 2000)
            }
          } else if (checkoutStatus === 'payment_failed') {
            showError('Payment processing failed. Please try again.')
          }
        }
      }
    } catch (err) {
      console.error('Checkout status error:', err)
      consecutiveErrorsRef.current += 1
      // One toast for a run of failures, not one every poll.
      if (consecutiveErrorsRef.current === 1) {
        handleApiError(err, 'Failed to check payment status')
      }
      if (consecutiveErrorsRef.current >= MAX_CONSECUTIVE_ERRORS) {
        stopPolling()
        setPollingStopped('errors')
      }
    } finally {
      inFlightRef.current = false
      setLoading(false)
    }
  }, [
    sessionId,
    stopPolling,
    showSuccess,
    showError,
    handleApiError,
    refreshGraphs,
  ])

  useEffect(() => {
    pollStartedAtRef.current = Date.now()
    checkStatus()

    pollingRef.current = setInterval(checkStatus, POLL_INTERVAL_MS)

    return () => {
      stopPolling()
    }
    // Only run on mount — sessionId won't change
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sessionId])

  const getStatusMessage = () => {
    switch (status) {
      case 'pending_payment':
        return 'Waiting for payment confirmation...'
      case 'provisioning':
        return 'Payment confirmed! Setting up your resources...'
      case 'active':
        return 'All done! Your subscription is active.'
      case 'payment_failed':
        return 'Payment processing failed.'
      case 'setup_failed':
        return 'Your order was received, but setup did not finish.'
      case 'canceled':
        return 'Payment was canceled.'
      default:
        return 'Checking payment status...'
    }
  }

  const getProgressValue = () => {
    switch (status) {
      case 'pending_payment':
        return 25
      case 'provisioning':
        return 75
      case 'active':
        return 100
      default:
        return 0
    }
  }

  const getStatusIcon = () => {
    switch (status) {
      case 'active':
        return <HiCheckCircle className="h-16 w-16 text-green-500" />
      case 'payment_failed':
      case 'setup_failed':
      case 'canceled':
        return <HiXCircle className="h-16 w-16 text-red-500" />
      case 'provisioning':
        return <Spinner size="xl" />
      default:
        return <Spinner size="xl" />
    }
  }

  const handleRetry = () => {
    router.push('/organization?tab=billing')
  }

  const handleCancel = () => {
    // Determine redirect based on resource type
    const isRepository = isRepositoryResource(resourceId)
    window.location.href = isRepository ? '/console' : '/dashboard'
  }

  if (loading && status === 'pending_payment') {
    return (
      <PageLayout>
        <div className="mx-auto flex h-96 max-w-7xl items-center justify-center">
          <Spinner size="xl" />
        </div>
      </PageLayout>
    )
  }

  return (
    <PageLayout>
      <ToastContainer />
      <SupportModal
        isOpen={supportOpen}
        onClose={() => setSupportOpen(false)}
        metadata={{
          graphId: resourceId ?? undefined,
          orgId: currentOrg?.id,
          orgName: currentOrg?.name,
          orgType: currentOrg?.org_type,
        }}
      />

      <div className="mx-auto max-w-2xl">
        <Card>
          <div className="space-y-6 text-center">
            <div className="flex justify-center">{getStatusIcon()}</div>

            <div>
              <h1 className="mb-2 text-2xl font-bold text-gray-900 dark:text-white">
                {getStatusMessage()}
              </h1>
              {status === 'provisioning' && operationId && (
                <p className="text-sm text-gray-600 dark:text-gray-400">
                  This may take a few moments. You can safely close this page
                  and return later.
                </p>
              )}
            </div>

            {status !== 'active' &&
              status !== 'payment_failed' &&
              status !== 'setup_failed' &&
              status !== 'canceled' &&
              !pollingStopped && (
                <div className="space-y-2">
                  <Progress
                    progress={getProgressValue()}
                    size="lg"
                    color="blue"
                  />
                  <p className="text-xs text-gray-500 dark:text-gray-400">
                    {status === 'pending_payment'
                      ? 'Processing payment...'
                      : 'Provisioning resources...'}
                  </p>
                </div>
              )}

            {pollingStopped === 'errors' && (
              <Alert color="failure" icon={HiExclamationCircle}>
                We could not check this payment. If you completed checkout, your
                subscription will appear on the Organization page once it is
                ready.
              </Alert>
            )}

            {pollingStopped === 'timeout' && (
              <Alert color="warning" icon={HiExclamationCircle}>
                This is taking longer than expected. You can close this page;
                setup continues in the background and your subscription will
                appear on the Organization page once it is ready.
              </Alert>
            )}

            {status === 'setup_failed' && (
              <Alert color="warning" icon={HiExclamationCircle}>
                Please do not order again. Our team has been alerted; contact
                support and we will sort it out with you.
              </Alert>
            )}

            {error && status !== 'setup_failed' && (
              <Alert color="failure" icon={HiExclamationCircle}>
                <span className="font-medium">Error:</span> {error}
              </Alert>
            )}

            {resourceId && (
              <div className="rounded-lg bg-gray-50 p-4 text-left dark:bg-gray-800">
                <p className="text-xs text-gray-500 dark:text-gray-400">
                  Resource
                </p>
                <p className="font-mono text-sm text-gray-900 dark:text-white">
                  {isRepositoryResource(resourceId)
                    ? resourceId.toUpperCase()
                    : resourceId}
                </p>
              </div>
            )}

            {status === 'active' && (
              <Button
                color="blue"
                onClick={() => {
                  const isRepository = isRepositoryResource(resourceId)
                  window.location.href = isRepository
                    ? `/repositories/${resourceId}/getting-started`
                    : '/dashboard'
                }}
                className="w-full"
              >
                {isRepositoryResource(resourceId)
                  ? 'Get Started'
                  : 'Go to Dashboard'}
              </Button>
            )}

            {status === 'setup_failed' && (
              <Button
                color="blue"
                onClick={() => setSupportOpen(true)}
                className="w-full"
              >
                Contact Support
              </Button>
            )}

            {(status === 'payment_failed' || status === 'canceled') && (
              <div className="flex gap-3">
                <Button color="blue" onClick={handleRetry} className="flex-1">
                  <HiRefresh className="mr-2 h-5 w-5" />
                  Try Again
                </Button>
                <Button color="gray" onClick={handleCancel} className="flex-1">
                  Cancel
                </Button>
              </div>
            )}

            {status === 'provisioning' && (
              <Button color="gray" onClick={handleCancel}>
                Continue in Background
              </Button>
            )}
          </div>
        </Card>

        {status === 'provisioning' && operationId && (
          <Card className="mt-4">
            <div className="space-y-2">
              <h3 className="font-semibold text-gray-900 dark:text-white">
                What's happening?
              </h3>
              <ul className="space-y-1 text-sm text-gray-600 dark:text-gray-400">
                <li>✓ Payment confirmed</li>
                <li className="flex items-center">
                  <Spinner size="sm" className="mr-2" />
                  Setting up your graph database
                </li>
                <li className="text-gray-400">Initializing resources</li>
                <li className="text-gray-400">Configuring access</li>
              </ul>
            </div>
          </Card>
        )}
      </div>
    </PageLayout>
  )
}
