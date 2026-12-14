import { beforeEach, describe, expect, it, vi } from 'vitest'
import { openPdf } from '../pdfFile'

const getDocument = vi.hoisted(() => vi.fn())
const worker = vi.hoisted(() => ({ workerSrc: '' }))

vi.mock('pdfjs-dist', () => ({
  getDocument,
  GlobalWorkerOptions: worker,
}))

describe('openPdf', () => {
  const render = vi.fn()
  const destroy = vi.fn()
  const getPage = vi.fn()

  beforeEach(() => {
    vi.clearAllMocks()
    render.mockReturnValue({ promise: Promise.resolve() })
    destroy.mockResolvedValue(undefined)
    getPage.mockResolvedValue({
      getViewport: ({ scale }: { scale: number }) => ({
        width: 800 * scale,
        height: 1000 * scale,
      }),
      render,
    })
    getDocument.mockReturnValue({
      promise: Promise.resolve({ numPages: 3, getPage }),
      destroy,
    })
  })

  it('opens a copy of the bytes and says how many pages there are', async () => {
    const bytes = new Uint8Array([1, 2, 3])
    const pdf = await openPdf(bytes)

    expect(pdf.pages).toBe(3)
    const given = getDocument.mock.calls[0][0].data as Uint8Array
    expect(Array.from(given)).toEqual([1, 2, 3])
    // The library takes ownership of what it is given: never the caller's own.
    expect(given).not.toBe(bytes)
    expect(worker.workerSrc).toContain('pdf.worker')
  })

  it('draws a page off screen, then onto the canvas at full width', async () => {
    const pdf = await openPdf(new Uint8Array([1]))
    const canvas = document.createElement('canvas')

    await pdf.draw(2, canvas)

    expect(getPage).toHaveBeenCalledWith(2)
    const drawnOn = render.mock.calls[0][0].canvas as HTMLCanvasElement
    expect(drawnOn).not.toBe(canvas)
    expect(canvas.width).toBe(1600)
    expect(canvas.height).toBe(2000)
  })

  it('leaves the canvas alone when the draw was overtaken', async () => {
    const pdf = await openPdf(new Uint8Array([1]))
    const canvas = document.createElement('canvas')
    canvas.width = 10

    await pdf.draw(1, canvas, () => false)

    expect(render).toHaveBeenCalled()
    expect(canvas.width).toBe(10)
  })

  it('lets go of the file on close', async () => {
    const pdf = await openPdf(new Uint8Array([1]))
    await pdf.close()
    expect(destroy).toHaveBeenCalledTimes(1)
  })
})
