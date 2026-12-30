'use client'

import * as SDK from '@robosystems/client'
import { useOperationMonitoring } from '@robosystems/core/task-monitoring/operationHooks'
import { useCallback, useEffect, useRef, useState } from 'react'

export interface FollowedOperation {
  outcome: 'running' | 'completed' | 'failed' | 'unknown'
  message: string
}

interface FollowOptions {
  /** What is running, with the graph it runs on: "Ingestion into Acme". */
  label: string
  onCompleted?: () => void
}

/**
 * Follows a background operation to its end and keeps the outcome, naming the
 * graph it ran on, so it still reads correctly after a graph switch.
 */
export function useFollowedOperation() {
  const { startMonitoring, isMonitoring } = useOperationMonitoring()
  const [followed, setFollowed] = useState<FollowedOperation | null>(null)
  const latestRef = useRef<string | null>(null)

  useEffect(
    () => () => {
      latestRef.current = null
    },
    []
  )

  const follow = useCallback(
    async (operationId: string, { label, onCompleted }: FollowOptions) => {
      latestRef.current = operationId
      const isLatest = () => latestRef.current === operationId
      const completed = () => {
        setFollowed({ outcome: 'completed', message: `${label} finished.` })
        onCompleted?.()
      }

      setFollowed({ outcome: 'running', message: `${label} is running.` })
      try {
        await startMonitoring(operationId)
        if (isLatest()) completed()
      } catch {
        if (!isLatest()) return
        // A dropped stream ends the same way as a failed operation, so ask
        // what became of it before calling it failed.
        const { status, reason } = await readStatus(operationId)
        if (!isLatest()) return
        if (status === 'completed') {
          completed()
        } else if (status === 'failed' || status === 'cancelled') {
          setFollowed({
            outcome: 'failed',
            message: `${label} ${status === 'failed' ? 'failed' : 'was cancelled'}${reason ? `: ${reason}` : '.'}`,
          })
        } else {
          setFollowed({
            outcome: 'unknown',
            message: `${label} could not be followed to its end. It may still be running; check the data before starting it again.`,
          })
        }
      }
    },
    [startMonitoring]
  )

  const dismiss = useCallback(() => setFollowed(null), [])

  return { followed, follow, dismiss, isFollowing: isMonitoring }
}

async function readStatus(
  operationId: string
): Promise<{ status?: string; reason?: string | null }> {
  try {
    const response = await SDK.getOperationStatus({
      path: { operation_id: operationId },
    })
    const data = response.data as
      { status?: string; error_message?: string | null } | undefined
    return { status: data?.status, reason: data?.error_message }
  } catch {
    return {}
  }
}
