import { sdkError, sdkOk } from '@/test-utils/sdk'
import { resumeOrgSubscription } from '@robosystems/client'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const showSuccess = vi.fn()
const showError = vi.fn()
const mounted = vi.fn()

vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn() }) }))
vi.mock('@/components/app/TrialBanner', () => ({ default: () => null }))
vi.mock('@/components/app/CancelSubscriptionModal', () => ({
  default: () => null,
}))
vi.mock('@robosystems/core', async () => {
  const { useEffect } = await import('react')
  return {
    ActiveSubscriptions: ({ onKeep }: any) => {
      useEffect(() => {
        mounted()
      }, [])
      return <button onClick={() => onKeep({ id: 'sub_1' })}>keep</button>
    },
    BrowseRepositories: () => null,
    openConsoleDrawer: vi.fn(),
    PageLayout: ({ children }: any) => <div>{children}</div>,
    useOrg: () => ({ currentOrg: { id: 'org_1' } }),
    useToast: () => ({ showSuccess, showError }),
  }
})

import { SharedRepositoriesContent } from '../content'

describe('keeping a repository subscription that is ending', () => {
  beforeEach(() => vi.clearAllMocks())

  it('takes the cancellation back once and reloads the list', async () => {
    vi.mocked(resumeOrgSubscription).mockResolvedValue(sdkOk({}))
    render(<SharedRepositoriesContent />)
    fireEvent.click(screen.getByText('keep'))
    fireEvent.click(screen.getByText('keep'))
    await waitFor(() => expect(mounted).toHaveBeenCalledTimes(2))
    expect(resumeOrgSubscription).toHaveBeenCalledTimes(1)
    expect(resumeOrgSubscription).toHaveBeenCalledWith({
      path: { org_id: 'org_1', subscription_id: 'sub_1' },
    })
    expect(showSuccess).toHaveBeenCalled()
  })

  it('shows why it could not be kept', async () => {
    vi.mocked(resumeOrgSubscription).mockResolvedValue(
      sdkError(409, 'The period has ended.')
    )
    render(<SharedRepositoriesContent />)
    fireEvent.click(screen.getByText('keep'))
    await waitFor(() =>
      expect(showError).toHaveBeenCalledWith('The period has ended.')
    )
    expect(mounted).toHaveBeenCalledTimes(1)
  })
})
