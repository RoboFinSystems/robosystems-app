/**
 * A PDF opened in the browser, drawn a page at a time.
 *
 * The library is loaded on first use, so a reader who never opens a stored
 * PDF never downloads it.
 */

import type * as PdfModule from 'pdfjs-dist'

/** The width a page is drawn at, in canvas pixels: sharp on a wide panel. */
const PAGE_PIXELS = 1600

type Pdf = typeof PdfModule

let library: Promise<Pdf> | null = null

function pdfjs(): Promise<Pdf> {
  library ??= import('pdfjs-dist').then((pdf) => {
    pdf.GlobalWorkerOptions.workerSrc = new URL(
      'pdfjs-dist/build/pdf.worker.min.mjs',
      import.meta.url
    ).toString()
    return pdf
  })
  return library
}

export interface OpenPdf {
  /** How many pages the file has. */
  pages: number
  /**
   * Draw `page` (from 1) onto `canvas`. The page is drawn off screen and
   * copied over when done; `wanted` is asked just before the copy, so a draw
   * that was overtaken by a later one leaves the canvas alone.
   */
  draw: (
    page: number,
    canvas: HTMLCanvasElement,
    wanted?: () => boolean
  ) => Promise<void>
  /** Let go of the file. */
  close: () => Promise<void>
}

/**
 * Open a PDF from its bytes. The bytes are copied first: the library takes
 * ownership of what it is given.
 */
export async function openPdf(file: Uint8Array): Promise<OpenPdf> {
  const pdf = await pdfjs()
  const loading = pdf.getDocument({ data: file.slice() })
  const document = await loading.promise
  return {
    pages: document.numPages,
    draw: async (page, canvas, wanted = () => true) => {
      const sheet = await document.getPage(page)
      const natural = sheet.getViewport({ scale: 1 })
      const viewport = sheet.getViewport({ scale: PAGE_PIXELS / natural.width })
      const drawn = canvas.ownerDocument.createElement('canvas')
      drawn.width = Math.round(viewport.width)
      drawn.height = Math.round(viewport.height)
      await sheet.render({ canvas: drawn, viewport }).promise
      if (!wanted()) return
      canvas.width = drawn.width
      canvas.height = drawn.height
      canvas.getContext('2d')?.drawImage(drawn, 0, 0)
    },
    close: async () => {
      await loading.destroy()
    },
  }
}
