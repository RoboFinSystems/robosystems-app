'use client'

import type { OpenPdf } from '@/lib/documents/pdfFile'
import { openPdf } from '@/lib/documents/pdfFile'
import { getDocumentFile } from '@robosystems/client'
import { Button } from '@robosystems/core/ui'
import { useEffect, useRef, useState } from 'react'
import { HiChevronLeft, HiChevronRight } from 'react-icons/hi'

type Loaded = { kind: 'pdf'; pdf: OpenPdf } | { kind: 'image'; url: string }

/**
 * A stored file shown where it is listed: a PDF a page at a time, a photo
 * whole. The bytes come from the same short-lived link the download uses and
 * are read once per file. A file that cannot be shown says so and leaves the
 * download as the way to read it.
 */
export function DocumentFileViewer({
  graphId,
  documentId,
  fileName,
  contentType,
}: {
  graphId: string
  documentId: string
  fileName: string
  contentType: string
}) {
  const [loaded, setLoaded] = useState<Loaded | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [page, setPage] = useState(1)
  const [drawing, setDrawing] = useState(false)
  const canvasRef = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    let current = true
    let opened: Loaded | null = null
    const release = (what: Loaded | null) => {
      if (what?.kind === 'pdf') void what.pdf.close()
      if (what?.kind === 'image') URL.revokeObjectURL(what.url)
    }
    setLoaded(null)
    setError(null)
    setPage(1)
    ;(async () => {
      const link = await getDocumentFile({
        path: { graph_id: graphId, document_id: documentId },
      })
      const url = link.data?.download_url
      if (!url) throw new Error('The file has no link to read it from.')
      const response = await fetch(url)
      if (!response.ok)
        throw new Error(`The file did not load (${response.status}).`)
      const bytes = new Uint8Array(await response.arrayBuffer())
      const next: Loaded =
        contentType === 'application/pdf'
          ? { kind: 'pdf', pdf: await openPdf(bytes) }
          : {
              kind: 'image',
              url: URL.createObjectURL(
                new Blob([bytes], { type: contentType })
              ),
            }
      if (!current) return release(next)
      opened = next
      setLoaded(next)
    })().catch((err: unknown) => {
      if (current)
        setError(err instanceof Error ? err.message : 'The file did not load.')
    })
    return () => {
      current = false
      release(opened)
    }
  }, [graphId, documentId, contentType])

  useEffect(() => {
    if (loaded?.kind !== 'pdf' || !canvasRef.current) return
    let current = true
    setDrawing(true)
    loaded.pdf
      .draw(page, canvasRef.current, () => current)
      .catch((err: unknown) => {
        if (current)
          setError(
            err instanceof Error ? err.message : 'The page could not be drawn.'
          )
      })
      .finally(() => {
        if (current) setDrawing(false)
      })
    return () => {
      current = false
    }
  }, [loaded, page])

  if (error) {
    return (
      <p className="text-sm text-gray-500 dark:text-gray-400" role="status">
        This file cannot be shown here: {error} Download it to read it.
      </p>
    )
  }
  if (!loaded) {
    return (
      <p className="text-sm text-gray-500 dark:text-gray-400" role="status">
        Opening {fileName}…
      </p>
    )
  }
  if (loaded.kind === 'image') {
    return (
      // A stored photo is user data behind a blob link, not a site asset.
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={loaded.url}
        alt={fileName}
        className="max-w-full rounded-lg border border-gray-200 dark:border-gray-700"
      />
    )
  }
  const pages = loaded.pdf.pages
  return (
    <div className="space-y-3">
      <div className="flex items-center gap-3">
        <Button
          size="xs"
          color="gray"
          aria-label="Previous page"
          disabled={page <= 1}
          onClick={() => setPage((p) => Math.max(1, p - 1))}
        >
          <HiChevronLeft className="h-4 w-4" />
        </Button>
        <label className="flex items-center gap-2 text-sm text-gray-700 dark:text-gray-300">
          Page
          <input
            type="number"
            min={1}
            max={pages}
            value={page}
            aria-label="Page number"
            onChange={(event) => {
              const wanted = Number(event.target.value)
              if (Number.isInteger(wanted) && wanted >= 1 && wanted <= pages)
                setPage(wanted)
            }}
            className="w-16 rounded-md border border-gray-300 bg-white px-2 py-1 text-sm text-gray-900 dark:border-gray-600 dark:bg-zinc-800 dark:text-white"
          />
          of {pages}
        </label>
        <Button
          size="xs"
          color="gray"
          aria-label="Next page"
          disabled={page >= pages}
          onClick={() => setPage((p) => Math.min(pages, p + 1))}
        >
          <HiChevronRight className="h-4 w-4" />
        </Button>
        {drawing && (
          <span className="text-xs text-gray-500 dark:text-gray-400">
            Drawing…
          </span>
        )}
      </div>
      <canvas
        ref={canvasRef}
        role="img"
        aria-label={`Page ${page} of ${fileName}`}
        className="w-full rounded-lg border border-gray-200 bg-white dark:border-gray-700"
      />
    </div>
  )
}
