'use client'

import * as SDK from '@robosystems/client'
import {
  MONITORING_STOPPED,
  operationMonitor,
} from '@robosystems/core/task-monitoring/operationMonitor'
import { useCallback, useEffect, useRef, useState } from 'react'

export interface OperationNotice {
  id: string
  outcome: 'running' | 'completed' | 'empty' | 'failed' | 'unknown'
  message: string
}

interface FollowOptions {
  /** What is running, with the graph it runs on: "Ingestion into Acme". */
  label: string
  onCompleted?: () => void
}

/**
 * Notices about background work, one per operation, each kept until it is
 * dismissed. A message names its graph, so it still reads correctly after a
 * graph switch, and following one operation never drops another.
 */
export function useOperationNotices() {
  const [notices, setNotices] = useState<OperationNotice[]>([])
  const mountedRef = useRef(true)
  const followingRef = useRef(new Set<string>())

  useEffect(() => {
    const following = followingRef.current
    mountedRef.current = true
    return () => {
      mountedRef.current = false
      following.forEach((id) => operationMonitor.cancelOperation(id))
      following.clear()
    }
  }, [])

  const notify = useCallback((notice: OperationNotice) => {
    setNotices((current) =>
      current.some((n) => n.id === notice.id)
        ? current.map((n) => (n.id === notice.id ? notice : n))
        : [...current, notice]
    )
  }, [])

  const dismiss = useCallback((id: string) => {
    setNotices((current) => current.filter((n) => n.id !== id))
  }, [])

  const follow = useCallback(
    async (id: string, { label, onCompleted }: FollowOptions) => {
      if (followingRef.current.has(id)) return
      followingRef.current.add(id)
      notify({ id, outcome: 'running', message: `${label} is running.` })

      const end = await readEnd(id)
      if (!mountedRef.current || end.status === 'stopped') return
      followingRef.current.delete(id)

      if (end.status === 'completed') {
        const nothing = loadedNothing(end.result)
        notify({
          id,
          outcome: nothing ? 'empty' : 'completed',
          message: nothing
            ? `${label} ended without loading anything${end.result?.message ? `: ${end.result.message}` : '.'}`
            : `${label} finished.`,
        })
        onCompleted?.()
      } else if (end.status === 'failed' || end.status === 'cancelled') {
        notify({
          id,
          outcome: 'failed',
          message: `${label} ${end.status === 'failed' ? 'failed' : 'was cancelled'}${end.error ? `: ${end.error}` : '.'}`,
        })
      } else {
        notify({
          id,
          outcome: 'unknown',
          message: `${label} could not be followed to its end. It may still be running; check the data before starting it again.`,
        })
      }
    },
    [notify]
  )

  return { notices, notify, follow, dismiss }
}

interface OperationResult {
  status?: string
  message?: string
  tables_materialized?: unknown[]
}

interface OperationEnd {
  status: string
  result?: OperationResult | null
  error?: string | null
}

/** A run the server skipped, or one that found no table to load. */
function loadedNothing(result?: OperationResult | null): boolean {
  return (
    result?.status === 'skipped' || result?.tables_materialized?.length === 0
  )
}

async function readEnd(id: string): Promise<OperationEnd> {
  try {
    const seen = await operationMonitor.monitorOperation({ operationId: id })
    if (seen.error === MONITORING_STOPPED) return { status: 'stopped' }
    if (seen.status === 'completed') {
      return { status: 'completed', result: seen.result }
    }
  } catch {
    // Asked about below.
  }
  // A dropped stream ends the same way as a failed operation, so ask what
  // became of the operation before calling it failed.
  try {
    const response = await SDK.getOperationStatus({
      path: { operation_id: id },
    })
    const data = response.data as OperationEnd | undefined
    return data ?? { status: 'unknown' }
  } catch {
    return { status: 'unknown' }
  }
}
