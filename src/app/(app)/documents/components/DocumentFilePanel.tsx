'use client'

import type { DocumentEvidence, DocumentFileInfo } from '@robosystems/client'
import { Badge, Button } from '@robosystems/core/ui'
import { HiDownload, HiPaperClip } from 'react-icons/hi'
import { DocumentFileViewer } from './DocumentFileViewer'

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

function humanize(value: string): string {
  const spaced = value.replace(/_/g, ' ')
  return spaced.charAt(0).toUpperCase() + spaced.slice(1)
}

/**
 * A stored file (a statement PDF, a receipt photo) has no markdown body: it is
 * bytes in storage behind a short-lived link. This shows what identifies the
 * file, the link to download it, the file itself, and the events that cite it
 * as evidence.
 */
export function DocumentFilePanel({
  graphId,
  documentId,
  file,
  evidenceFor,
  downloading,
  onDownload,
}: {
  graphId: string
  documentId: string
  file: DocumentFileInfo
  evidenceFor: DocumentEvidence[]
  downloading: boolean
  onDownload: () => void
}) {
  return (
    <div className="space-y-6 px-6 py-4">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex min-w-0 items-center gap-3">
          <HiPaperClip className="h-6 w-6 flex-shrink-0 text-gray-400" />
          <div className="min-w-0">
            <p className="truncate font-medium text-gray-900 dark:text-white">
              {file.file_name}
            </p>
            <p className="text-xs text-gray-500 dark:text-gray-400">
              {file.content_type} · {formatBytes(file.size_bytes)}
            </p>
          </div>
        </div>
        <Button size="sm" onClick={onDownload} disabled={downloading}>
          <HiDownload className="mr-1 h-4 w-4" />
          {downloading ? 'Preparing…' : 'Download'}
        </Button>
      </div>

      <div>
        <p className="text-xs text-gray-500 dark:text-gray-400">SHA-256</p>
        <p className="font-mono text-xs break-all text-gray-700 dark:text-gray-300">
          {file.sha256}
        </p>
      </div>

      <DocumentFileViewer
        key={documentId}
        graphId={graphId}
        documentId={documentId}
        fileName={file.file_name}
        contentType={file.content_type}
      />

      <div>
        <h2 className="mb-2 text-sm font-semibold text-gray-900 dark:text-white">
          Evidence for
        </h2>
        {evidenceFor.length === 0 ? (
          <p className="text-sm text-gray-500 dark:text-gray-400">
            No event on the books cites this file.
          </p>
        ) : (
          <ul className="divide-y divide-gray-200 dark:divide-gray-700">
            {evidenceFor.map((event) => (
              <li
                key={event.event_id}
                className="flex items-center justify-between gap-4 py-2"
              >
                <span className="text-sm text-gray-900 dark:text-white">
                  {humanize(event.event_type)}
                </span>
                <div className="flex items-center gap-3">
                  <Badge color="gray" size="sm">
                    {event.status}
                  </Badge>
                  <span className="text-xs text-gray-500 dark:text-gray-400">
                    {event.occurred_at.slice(0, 10)}
                  </span>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  )
}
