import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { DocumentFileViewer } from '../DocumentFileViewer'

const getDocumentFile = vi.hoisted(() => vi.fn())
const openPdf = vi.hoisted(() => vi.fn())

vi.mock('@robosystems/client', () => ({ getDocumentFile }))
vi.mock('@/lib/documents/pdfFile', () => ({ openPdf }))

const pdfProps = {
  graphId: 'g1',
  documentId: 'doc_1',
  fileName: 'statements.pdf',
  contentType: 'application/pdf',
}

function fileResponse(status = 200): Response {
  return {
    ok: status < 400,
    status,
    arrayBuffer: async () => new Uint8Array([1, 2, 3]).buffer,
  } as unknown as Response
}

describe('DocumentFileViewer', () => {
  const draw = vi.fn()
  const close = vi.fn()

  beforeEach(() => {
    vi.clearAllMocks()
    draw.mockResolvedValue(undefined)
    close.mockResolvedValue(undefined)
    getDocumentFile.mockResolvedValue({
      data: { download_url: 'https://files.example.com/statements.pdf' },
    })
    openPdf.mockResolvedValue({ pages: 3, draw, close })
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(fileResponse()))
  })

  afterEach(() => vi.unstubAllGlobals())

  it('draws the first page of a stored PDF and steps through the rest', async () => {
    render(<DocumentFileViewer {...pdfProps} />)

    const canvas = await screen.findByRole('img', {
      name: 'Page 1 of statements.pdf',
    })
    expect(getDocumentFile).toHaveBeenCalledWith({
      path: { graph_id: 'g1', document_id: 'doc_1' },
    })
    expect(fetch).toHaveBeenCalledWith(
      'https://files.example.com/statements.pdf',
      { signal: expect.any(AbortSignal) }
    )
    await waitFor(() =>
      expect(draw).toHaveBeenCalledWith(1, canvas, expect.any(Function))
    )
    expect(screen.getByText(/of 3/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Previous page' })).toBeDisabled()

    fireEvent.click(screen.getByRole('button', { name: 'Next page' }))
    await waitFor(() =>
      expect(draw).toHaveBeenCalledWith(2, canvas, expect.any(Function))
    )

    fireEvent.change(screen.getByLabelText('Page number'), {
      target: { value: '3' },
    })
    await waitFor(() =>
      expect(draw).toHaveBeenCalledWith(3, canvas, expect.any(Function))
    )
    expect(screen.getByRole('button', { name: 'Next page' })).toBeDisabled()
  })

  it('ignores a page number the file does not have', async () => {
    render(<DocumentFileViewer {...pdfProps} />)
    await screen.findByRole('img', { name: 'Page 1 of statements.pdf' })
    await waitFor(() => expect(draw).toHaveBeenCalledTimes(1))

    fireEvent.change(screen.getByLabelText('Page number'), {
      target: { value: '9' },
    })
    expect(
      screen.getByRole('img', { name: 'Page 1 of statements.pdf' })
    ).toBeInTheDocument()
    expect(draw).toHaveBeenCalledTimes(1)
  })

  it('lets the page box be cleared and retyped', async () => {
    render(<DocumentFileViewer {...pdfProps} />)
    await screen.findByRole('img', { name: 'Page 1 of statements.pdf' })
    const box = screen.getByLabelText('Page number') as HTMLInputElement

    // Cleared: the box is empty and the page stays where it was.
    fireEvent.change(box, { target: { value: '' } })
    expect(box.value).toBe('')
    expect(
      screen.getByRole('img', { name: 'Page 1 of statements.pdf' })
    ).toBeInTheDocument()

    fireEvent.change(box, { target: { value: '2' } })
    expect(
      await screen.findByRole('img', { name: 'Page 2 of statements.pdf' })
    ).toBeInTheDocument()

    // Left holding a page the file does not have: it goes back to the page shown.
    fireEvent.change(box, { target: { value: '22' } })
    fireEvent.blur(box)
    expect(box.value).toBe('2')
  })

  it('stops a download it no longer needs', async () => {
    const { unmount } = render(<DocumentFileViewer {...pdfProps} />)
    await waitFor(() => expect(fetch).toHaveBeenCalled())
    const { signal } = vi.mocked(fetch).mock.calls[0][1] as {
      signal?: AbortSignal
    }
    unmount()
    expect(signal?.aborted).toBe(true)
  })

  it.each(['text/csv', 'image/tiff', 'application/octet-stream'])(
    'offers the download for a kind it does not show (%s)',
    async (contentType) => {
      render(
        <DocumentFileViewer
          {...pdfProps}
          fileName="other.bin"
          contentType={contentType}
        />
      )
      expect(
        screen.getByText(
          'A file of this kind is not shown here. Download it to read it.'
        )
      ).toBeInTheDocument()
      expect(getDocumentFile).not.toHaveBeenCalled()
      expect(fetch).not.toHaveBeenCalled()
    }
  )

  it('reads a media type through its parameters', async () => {
    render(
      <DocumentFileViewer
        {...pdfProps}
        contentType="Application/PDF; charset=binary"
      />
    )
    expect(
      await screen.findByRole('img', { name: 'Page 1 of statements.pdf' })
    ).toBeInTheDocument()
    expect(openPdf).toHaveBeenCalled()
  })

  it('lets go of the file when the viewer goes away', async () => {
    const { unmount } = render(<DocumentFileViewer {...pdfProps} />)
    await screen.findByRole('img', { name: 'Page 1 of statements.pdf' })
    unmount()
    expect(close).toHaveBeenCalled()
  })

  it('shows a stored photo whole', async () => {
    const createObjectURL = vi.fn().mockReturnValue('blob:receipt')
    const revokeObjectURL = vi.fn()
    vi.stubGlobal('URL', { ...URL, createObjectURL, revokeObjectURL })
    const { unmount } = render(
      <DocumentFileViewer
        {...pdfProps}
        fileName="receipt.png"
        contentType="image/png"
      />
    )

    const photo = await screen.findByRole('img', { name: 'receipt.png' })
    expect(photo).toHaveAttribute('src', 'blob:receipt')
    expect(openPdf).not.toHaveBeenCalled()
    unmount()
    expect(revokeObjectURL).toHaveBeenCalledWith('blob:receipt')
  })

  it('says so and points at the download when the file does not load', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(fileResponse(403)))
    render(<DocumentFileViewer {...pdfProps} />)

    expect(
      await screen.findByText(
        /This file cannot be shown here: the file did not load \(403\)\. Download it to read it\./
      )
    ).toBeInTheDocument()
    expect(openPdf).not.toHaveBeenCalled()
  })

  it('says so when the link is missing', async () => {
    getDocumentFile.mockResolvedValue({ error: { detail: 'gone' } })
    render(<DocumentFileViewer {...pdfProps} />)

    expect(
      await screen.findByText(/the file has no link to read it from\./)
    ).toBeInTheDocument()
    expect(fetch).not.toHaveBeenCalled()
  })
})
