'use client'

import CancelSubscriptionModal, {
  type CancelMode,
} from '@/components/app/CancelSubscriptionModal'
import TrialBanner from '@/components/app/TrialBanner'
import {
  cancelRepositorySubscription,
  resumeOrgSubscription,
  type GraphSubscriptionResponse,
} from '@robosystems/client'
import {
  ActiveSubscriptions,
  BrowseRepositories,
  openConsoleDrawer,
  PageLayout,
  useOrg,
  useToast,
} from '@robosystems/core'
import { isApiError, unwrapSdk } from '@robosystems/core/lib/sdk-errors'
import { useRouter } from 'next/navigation'
import { useRef, useState } from 'react'

export function SharedRepositoriesContent() {
  const router = useRouter()
  const { showSuccess, showError } = useToast()
  const { currentOrg } = useOrg()
  const keepingRef = useRef(false)
  const [subToCancel, setSubToCancel] =
    useState<GraphSubscriptionResponse | null>(null)
  const [cancelling, setCancelling] = useState(false)
  const [refreshKey, setRefreshKey] = useState(0)

  const handleCancelConfirm = async (mode: CancelMode) => {
    if (!subToCancel) return
    try {
      setCancelling(true)
      const response = await cancelRepositorySubscription({
        path: { graph_id: subToCancel.resource_id },
        body: {
          user_id: subToCancel.user_id ?? undefined,
          immediate: mode === 'immediate',
          confirm: mode === 'immediate' ? subToCancel.resource_id : undefined,
        },
      })
      if (response.error) {
        const detail =
          typeof response.error === 'object' && 'detail' in response.error
            ? String(response.error.detail)
            : 'Failed to cancel subscription'
        throw new Error(detail)
      }
      showSuccess(
        mode === 'immediate'
          ? `Subscription to ${subToCancel.resource_id.toUpperCase()} canceled. Access has ended.`
          : `Subscription to ${subToCancel.resource_id.toUpperCase()} will end at the close of your current billing period.`
      )
      setSubToCancel(null)
      // Force ActiveSubscriptions to re-fetch by remounting it.
      setRefreshKey((k) => k + 1)
    } catch (error) {
      console.error('Failed to cancel repo subscription:', error)
      showError(
        error instanceof Error
          ? error.message
          : 'Failed to cancel subscription. Please try again.'
      )
    } finally {
      setCancelling(false)
    }
  }

  const handleKeep = async (subscription: GraphSubscriptionResponse) => {
    if (!currentOrg?.id || keepingRef.current) return
    keepingRef.current = true
    try {
      unwrapSdk(
        await resumeOrgSubscription({
          path: { org_id: currentOrg.id, subscription_id: subscription.id },
        })
      )
      showSuccess('Cancellation taken back. The subscription renews as before.')
      setRefreshKey((k) => k + 1)
    } catch (error) {
      console.error('Failed to keep repo subscription:', error)
      showError(
        isApiError(error) && error.detail
          ? error.detail
          : 'Failed to keep the subscription. Please try again.'
      )
    } finally {
      keepingRef.current = false
    }
  }

  return (
    <PageLayout>
      <ActiveSubscriptions
        key={refreshKey}
        banner={<TrialBanner />}
        onOpenConsole={() => openConsoleDrawer()}
        onOpenUsage={() => router.push('/usage')}
        onGettingStarted={(repoId) =>
          router.push(`/repositories/${repoId}/getting-started`)
        }
        onBackups={() => router.push('/backups')}
        onBilling={() => router.push('/organization?tab=subscriptions')}
        onBrowse={() => router.push('/repositories/browse')}
        onCancel={(subscription) => setSubToCancel(subscription)}
        onKeep={handleKeep}
        emptyState={<BrowseRepositoriesContent />}
      />

      <CancelSubscriptionModal
        show={subToCancel !== null}
        onClose={() => setSubToCancel(null)}
        onConfirm={handleCancelConfirm}
        loading={cancelling}
        resourceType="repository"
        resourceName={subToCancel?.resource_id.toUpperCase() ?? ''}
        resourceId={subToCancel?.resource_id ?? ''}
        planLabel={subToCancel?.plan_display_name}
        priceCents={subToCancel?.base_price_cents}
        billingInterval={subToCancel?.billing_interval}
        currentPeriodEnd={subToCancel?.current_period_end ?? null}
        status={subToCancel?.status}
      />
    </PageLayout>
  )
}

function BrowseRepositoriesContent() {
  const router = useRouter()

  return (
    <BrowseRepositories
      onSubscribed={(repoType) =>
        router.push(`/repositories/${repoType}/getting-started`)
      }
      onViewSubscriptions={() => router.push('/repositories')}
    />
  )
}
