import * as RoboClient from '@robosystems/client'
import { useGraphContext, useIsRepository } from '@robosystems/core'
import {
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react'
import { beforeEach, describe, expect, test, vi } from 'vitest'
import { DocumentsPageContent } from '../content'

// Stable references — showError is a dependency of the page's fetch callback,
// so fresh mocks per render would retrigger the fetch effect.
const mockShowSuccess = vi.fn()
const mockShowError = vi.fn()

vi.mock('@robosystems/core', () => ({
  useGraphContext: vi.fn(),
  useIsRepository: vi.fn(),
  PageLayout: ({ children }: any) => <div>{children}</div>,
  PageHeader: ({ title, subtitle, actions }: any) => (
    <div>
      <h1>{title}</h1>
      <div>{subtitle}</div>
      <div>{actions}</div>
    </div>
  ),
  EmptyState: ({ title, description }: any) => (
    <div data-testid="empty-state">
      <h3>{title}</h3>
      <p>{description}</p>
    </div>
  ),
  LoadingState: ({ message }: any) => <div>{message}</div>,
  ConfirmModal: ({ show, onConfirm, onClose, title, children }: any) =>
    show ? (
      <div data-testid="confirm-modal">
        <span>{title}</span>
        {children}
        <button data-testid="confirm-button" onClick={onConfirm}>
          Confirm
        </button>
        <button data-testid="cancel-button" onClick={onClose}>
          Cancel
        </button>
      </div>
    ) : null,
  MarkdownProse: ({ children }: any) => (
    <div data-testid="markdown-prose">{children}</div>
  ),
  TagInput: ({ tags, onChange, id }: any) => (
    <input
      data-testid="tag-input"
      id={id}
      value={tags.join(',')}
      onChange={(e: any) =>
        onChange(e.target.value ? e.target.value.split(',') : [])
      }
    />
  ),
  CategoryInput: ({ value, onChange, id }: any) => (
    <input
      data-testid="category-input"
      id={id}
      value={value}
      onChange={(e: any) => onChange(e.target.value)}
    />
  ),
}))

vi.mock('@robosystems/core/hooks/use-toast', () => ({
  useToast: () => ({
    showSuccess: mockShowSuccess,
    showError: mockShowError,
    ToastContainer: () => null,
  }),
}))

vi.mock('@robosystems/client', () => ({
  listDocuments: vi.fn(),
  getDocument: vi.fn(),
  getDocumentFile: vi.fn(),
  indexDocument: vi.fn(),
  deleteDocument: vi.fn(),
}))

vi.mock('@/components/editor/EditorModal', () => ({
  EditorModal: ({
    show,
    title,
    onSave,
    onClose,
    canSave,
    saving,
    saveLabel = 'Save',
    children,
  }: any) =>
    show ? (
      <div data-testid="editor-modal">
        <span>{title}</span>
        {children}
        <button onClick={onSave} disabled={saving || !canSave}>
          {saveLabel}
        </button>
        <button onClick={onClose}>Close Editor</button>
      </div>
    ) : null,
}))

vi.mock('@/components/editor/MarkdownEditor', () => ({
  MarkdownEditor: ({ value, onChange }: any) => (
    <textarea
      data-testid="markdown-editor"
      value={value}
      onChange={(e: any) => onChange(e.target.value)}
    />
  ),
}))

vi.mock('react-icons/hi', () => ({
  HiArrowLeft: () => <span>Icon</span>,
  HiDocumentAdd: () => <span>Icon</span>,
  HiDocumentText: () => <span>Icon</span>,
  HiDownload: () => <span>Icon</span>,
  HiExclamation: () => <span>Icon</span>,
  HiPaperClip: () => <span>Icon</span>,
  HiPencil: () => <span>Icon</span>,
  HiPlus: () => <span>Icon</span>,
  HiRefresh: () => <span>Icon</span>,
  HiTrash: () => <span>Icon</span>,
}))

vi.mock('@robosystems/core/ui', () => ({
  Badge: ({ children }: any) => <span data-testid="badge">{children}</span>,
  Button: ({ children, onClick, disabled }: any) => (
    <button onClick={onClick} disabled={disabled}>
      {children}
    </button>
  ),
  Card: ({ children, onClick }: any) =>
    onClick ? (
      <div
        data-testid="card"
        role="button"
        tabIndex={0}
        onClick={onClick}
        onKeyDown={(e: any) => {
          if (e.key === 'Enter') onClick(e)
        }}
      >
        {children}
      </div>
    ) : (
      <div data-testid="card">{children}</div>
    ),
  Label: ({ children }: any) => <label>{children}</label>,
  Spinner: () => <span>Spinner</span>,
  TextInput: ({ value, onChange, onKeyDown, placeholder, ...props }: any) => (
    <input
      type="text"
      value={value}
      onChange={onChange}
      onKeyDown={onKeyDown}
      placeholder={placeholder}
      {...props}
    />
  ),
  Tooltip: ({ content, children }: any) => (
    <div title={content}>{children}</div>
  ),
}))

const mockUseGraphContext = vi.mocked(useGraphContext)
const mockUseIsRepository = vi.mocked(useIsRepository)
const mockListDocuments = vi.mocked(RoboClient.listDocuments)
const mockGetDocument = vi.mocked(RoboClient.getDocument)
const mockIndexDocument = vi.mocked(RoboClient.indexDocument)
const mockDeleteDocument = vi.mocked(RoboClient.deleteDocument)
const mockGetDocumentFile = vi.mocked(RoboClient.getDocumentFile)

const DOC_LIST_ITEM = {
  id: 'doc_1',
  document_title: 'Revenue Policy',
  section_count: 2,
  source_type: 'uploaded_doc',
  folder: 'policies',
  tags: ['finance'],
  created_at: '2026-07-01T12:00:00Z',
  updated_at: '2026-07-02T12:00:00Z',
}

const DOC_DETAIL = {
  id: 'doc_1',
  graph_id: 'kg_test',
  user_id: 'user_1',
  title: 'Revenue Policy',
  content: '# Revenue\n\nRecognized when earned.',
  tags: ['finance'],
  folder: 'policies',
  external_id: null,
  source_type: 'uploaded_doc',
  source_provider: null,
  sections_indexed: 2,
  created_at: '2026-07-01T12:00:00Z',
  updated_at: '2026-07-02T12:00:00Z',
}

const STORED_FILE = {
  file_name: 'mercury-2026-10.pdf',
  content_type: 'application/pdf',
  size_bytes: 52_429,
  sha256: 'ab'.repeat(32),
}

const FILE_LIST_ITEM = {
  id: 'doc_file',
  document_title: 'Mercury Checking statement, October 2026',
  section_count: 0,
  source_type: 'uploaded_file',
  folder: 'statements',
  tags: ['statement'],
  file: STORED_FILE,
  created_at: '2026-11-01T12:00:00Z',
  updated_at: '2026-11-01T12:00:00Z',
}

const FILE_DETAIL = {
  id: 'doc_file',
  graph_id: 'kg_test',
  user_id: 'user_1',
  title: 'Mercury Checking statement, October 2026',
  content: '',
  tags: ['statement'],
  folder: 'statements',
  external_id: null,
  source_type: 'uploaded_file',
  source_provider: null,
  sections_indexed: 0,
  file: STORED_FILE,
  evidence_for: [],
  created_at: '2026-11-01T12:00:00Z',
  updated_at: '2026-11-01T12:00:00Z',
}

const CITING_EVENT = {
  event_id: 'evt_1',
  event_type: 'statement_balance',
  status: 'posted',
  occurred_at: '2026-10-31T00:00:00Z',
}

function setGraph(graphId: string | null, isRepository = false) {
  mockUseGraphContext.mockReturnValue({
    state: { currentGraphId: graphId },
  } as any)
  mockUseIsRepository.mockReturnValue({ isRepository } as any)
}

function mockListResponse(documents: any[], total = documents.length) {
  mockListDocuments.mockResolvedValue({
    data: { total, documents, graph_id: 'kg_test' },
    error: undefined,
  } as any)
}

describe('DocumentsPageContent', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    setGraph('kg_test')
    mockListResponse([])
    mockGetDocument.mockResolvedValue({
      data: DOC_DETAIL,
      error: undefined,
    } as any)
  })

  test('shows empty state and skips fetch when no graph is selected', async () => {
    setGraph(null)

    render(<DocumentsPageContent />)

    await waitFor(() => {
      expect(screen.getByText('No graph selected')).toBeInTheDocument()
    })
    expect(mockListDocuments).not.toHaveBeenCalled()
  })

  test('renders document cards from the list response', async () => {
    mockListResponse([DOC_LIST_ITEM])

    render(<DocumentsPageContent />)

    await waitFor(() => {
      expect(screen.getByText('Revenue Policy')).toBeInTheDocument()
    })
    expect(screen.getByText('Uploaded')).toBeInTheDocument()
    expect(screen.getByText('policies')).toBeInTheDocument()
    expect(screen.getByText('finance')).toBeInTheDocument()
    expect(screen.getByText('2 sections')).toBeInTheDocument()
  })

  test('shows the empty knowledge base state', async () => {
    render(<DocumentsPageContent />)

    await waitFor(() => {
      expect(screen.getByText('Knowledge base is empty')).toBeInTheDocument()
    })
  })

  test('opens the viewer-only detail with rendered markdown', async () => {
    mockListResponse([DOC_LIST_ITEM])

    render(<DocumentsPageContent />)

    await waitFor(() => {
      expect(screen.getByText('Revenue Policy')).toBeInTheDocument()
    })
    fireEvent.click(screen.getByText('Revenue Policy'))

    await waitFor(() => {
      expect(mockGetDocument).toHaveBeenCalledWith({
        path: { graph_id: 'kg_test', document_id: 'doc_1' },
      })
    })
    expect(screen.getByTestId('markdown-prose')).toHaveTextContent(
      'Recognized when earned.'
    )
    expect(screen.getByText('Back')).toBeInTheDocument()
  })

  test('creates a document via the editor modal', async () => {
    mockIndexDocument.mockResolvedValue({
      data: { result: { id: 'doc_new', sections_indexed: 3 } },
      error: undefined,
    } as any)

    render(<DocumentsPageContent />)

    await waitFor(() => {
      expect(screen.getByText('New Document')).toBeInTheDocument()
    })
    fireEvent.click(screen.getByText('New Document'))

    const editorModal = screen.getByTestId('editor-modal')
    expect(within(editorModal).getByText('New Document')).toBeInTheDocument()

    fireEvent.change(screen.getByPlaceholderText('Document title...'), {
      target: { value: 'Expense Policy' },
    })
    fireEvent.change(screen.getByTestId('markdown-editor'), {
      target: { value: '# Expenses' },
    })
    fireEvent.click(screen.getByText('Save'))

    await waitFor(() => {
      expect(mockIndexDocument).toHaveBeenCalledWith({
        path: { graph_id: 'kg_test' },
        body: {
          title: 'Expense Policy',
          content: '# Expenses',
          tags: null,
          folder: null,
        },
      })
    })
    expect(mockShowSuccess).toHaveBeenCalledWith(
      'Created "Expense Policy" (3 sections)',
      5000
    )
    // The created document is fetched and shown.
    await waitFor(() => {
      expect(mockGetDocument).toHaveBeenCalledWith({
        path: { graph_id: 'kg_test', document_id: 'doc_new' },
      })
    })
    // Initial fetch + refetch after create.
    expect(mockListDocuments).toHaveBeenCalledTimes(2)
  })

  test('edits a document via the editor modal, pre-filled from the record', async () => {
    mockListResponse([DOC_LIST_ITEM])
    mockIndexDocument.mockResolvedValue({
      data: { result: { id: 'doc_1', sections_indexed: 2 } },
      error: undefined,
    } as any)

    render(<DocumentsPageContent />)

    await waitFor(() => {
      expect(screen.getByText('Revenue Policy')).toBeInTheDocument()
    })

    const editTooltip = screen.getByTitle('Edit')
    fireEvent.click(within(editTooltip).getByRole('button'))

    await waitFor(() => {
      expect(screen.getByTestId('editor-modal')).toBeInTheDocument()
    })
    expect(screen.getByTestId('markdown-editor')).toHaveValue(
      '# Revenue\n\nRecognized when earned.'
    )
    expect(screen.getByPlaceholderText('Document title...')).toHaveValue(
      'Revenue Policy'
    )

    fireEvent.change(screen.getByTestId('markdown-editor'), {
      target: { value: '# Revenue v2' },
    })
    fireEvent.click(screen.getByText('Save'))

    await waitFor(() => {
      expect(mockIndexDocument).toHaveBeenCalledWith({
        path: { graph_id: 'kg_test' },
        body: {
          document_id: 'doc_1',
          title: 'Revenue Policy',
          content: '# Revenue v2',
          tags: ['finance'],
          folder: 'policies',
        },
      })
    })
    expect(mockShowSuccess).toHaveBeenCalledWith(
      'Saved "Revenue Policy" (2 sections)',
      5000
    )
  })

  test('deletes a document via the confirm modal', async () => {
    mockListResponse([DOC_LIST_ITEM])
    mockDeleteDocument.mockResolvedValue({
      data: { status: 'completed' },
      error: undefined,
    } as any)

    render(<DocumentsPageContent />)

    await waitFor(() => {
      expect(screen.getByText('Revenue Policy')).toBeInTheDocument()
    })

    const deleteTooltip = screen.getByTitle('Delete')
    fireEvent.click(within(deleteTooltip).getByRole('button'))

    await waitFor(() => {
      expect(screen.getByTestId('confirm-modal')).toBeInTheDocument()
    })
    fireEvent.click(screen.getByTestId('confirm-button'))

    await waitFor(() => {
      expect(mockDeleteDocument).toHaveBeenCalledWith({
        path: { graph_id: 'kg_test' },
        body: { document_id: 'doc_1' },
      })
    })
    expect(mockShowSuccess).toHaveBeenCalledWith(
      'Deleted "Revenue Policy"',
      5000
    )
  })

  describe('switching graphs', () => {
    test('abandons an open edit so a save cannot target the new graph', async () => {
      mockListResponse([DOC_LIST_ITEM])

      const { rerender } = render(<DocumentsPageContent />)

      await waitFor(() => {
        expect(screen.getByText('Revenue Policy')).toBeInTheDocument()
      })

      const editTooltip = screen.getByTitle('Edit')
      fireEvent.click(within(editTooltip).getByRole('button'))

      await waitFor(() => {
        expect(screen.getByTestId('editor-modal')).toBeInTheDocument()
      })

      // The user switches graphs with the editor still open. doc_1 is a row in
      // kg_test; without the reset the editor stayed open holding it and Save
      // posted document_id doc_1 against kg_other.
      setGraph('kg_other')
      mockListResponse([])
      rerender(<DocumentsPageContent />)

      // Wait for the new graph's list to settle before asserting. The page
      // returns a loading state while fetching, which unmounts the modal on its
      // own — asserting during that window would pass with or without the fix.
      await waitFor(() => {
        expect(screen.getByText('Knowledge base is empty')).toBeInTheDocument()
      })

      expect(screen.queryByTestId('editor-modal')).not.toBeInTheDocument()
      expect(mockIndexDocument).not.toHaveBeenCalled()
    })

    test('closes the delete confirm rather than deleting from the new graph', async () => {
      mockListResponse([DOC_LIST_ITEM])

      const { rerender } = render(<DocumentsPageContent />)

      await waitFor(() => {
        expect(screen.getByText('Revenue Policy')).toBeInTheDocument()
      })

      const deleteTooltip = screen.getByTitle('Delete')
      fireEvent.click(within(deleteTooltip).getByRole('button'))

      await waitFor(() => {
        expect(screen.getByTestId('confirm-modal')).toBeInTheDocument()
      })

      setGraph('kg_other')
      mockListResponse([])
      rerender(<DocumentsPageContent />)

      // Settled view, for the same reason as above.
      await waitFor(() => {
        expect(screen.getByText('Knowledge base is empty')).toBeInTheDocument()
      })

      expect(screen.queryByTestId('confirm-modal')).not.toBeInTheDocument()
      expect(mockDeleteDocument).not.toHaveBeenCalled()
    })

    test('drops a list response that arrives after the graph moved on', async () => {
      // kg_test's list is still in flight when the user switches to kg_other,
      // whose list returns first. The late response must not repopulate the
      // page with the previous graph's documents.
      let resolveSlow: (value: any) => void = () => {}
      mockListDocuments.mockReturnValueOnce(
        new Promise((resolve) => {
          resolveSlow = resolve
        }) as any
      )

      const { rerender } = render(<DocumentsPageContent />)

      setGraph('kg_other')
      mockListResponse([])
      rerender(<DocumentsPageContent />)

      await waitFor(() => {
        expect(screen.getByText('Knowledge base is empty')).toBeInTheDocument()
      })

      resolveSlow({
        data: { total: 1, documents: [DOC_LIST_ITEM], graph_id: 'kg_test' },
        error: undefined,
      })

      await waitFor(() => {
        expect(screen.getByText('Knowledge base is empty')).toBeInTheDocument()
      })
      expect(screen.queryByText('Revenue Policy')).not.toBeInTheDocument()
    })
  })

  describe('stored files', () => {
    async function openFile(detail: any = FILE_DETAIL) {
      mockListResponse([FILE_LIST_ITEM])
      mockGetDocument.mockResolvedValue({
        data: detail,
        error: undefined,
      } as any)
      render(<DocumentsPageContent />)
      await waitFor(() => {
        expect(
          screen.getByText(FILE_LIST_ITEM.document_title)
        ).toBeInTheDocument()
      })
      fireEvent.click(screen.getByText(FILE_LIST_ITEM.document_title))
      await waitFor(() => {
        expect(screen.getByText('mercury-2026-10.pdf')).toBeInTheDocument()
      })
    }

    test('lists a file as a File, deletable but not editable', async () => {
      mockListResponse([FILE_LIST_ITEM])

      render(<DocumentsPageContent />)

      await waitFor(() => {
        expect(
          screen.getByText(FILE_LIST_ITEM.document_title)
        ).toBeInTheDocument()
      })
      expect(screen.getByText('File')).toBeInTheDocument()
      expect(screen.queryByText('0 sections')).not.toBeInTheDocument()
      expect(screen.queryByTitle('Edit')).not.toBeInTheDocument()
      expect(screen.getByTitle('Delete')).toBeInTheDocument()
    })

    test('shows the file in place of a markdown body', async () => {
      await openFile()

      expect(screen.queryByTestId('markdown-prose')).not.toBeInTheDocument()
      expect(screen.getByText('application/pdf · 51.2 KB')).toBeInTheDocument()
      expect(screen.getByText(STORED_FILE.sha256)).toBeInTheDocument()
      expect(
        screen.getByText('No event on the books cites this file.')
      ).toBeInTheDocument()
      expect(screen.queryByText('Edit')).not.toBeInTheDocument()
    })

    test('downloads through a short-lived link', async () => {
      const assign = vi.fn()
      vi.stubGlobal('location', { ...window.location, assign })
      mockGetDocumentFile.mockResolvedValue({
        data: {
          document_id: 'doc_file',
          download_url: 'https://bucket.example/signed',
          expires_in: 300,
          file: STORED_FILE,
        },
        error: undefined,
      } as any)

      await openFile()
      fireEvent.click(screen.getByText('Download'))

      await waitFor(() => {
        expect(assign).toHaveBeenCalledWith('https://bucket.example/signed')
      })
      expect(mockGetDocumentFile).toHaveBeenCalledWith({
        path: { graph_id: 'kg_test', document_id: 'doc_file' },
      })
      vi.unstubAllGlobals()
    })

    test('shows the API detail when a download is refused', async () => {
      mockGetDocumentFile.mockResolvedValue({
        data: undefined,
        error: { detail: 'Document not found' },
      } as any)

      await openFile()
      fireEvent.click(screen.getByText('Download'))

      await waitFor(() => {
        expect(mockShowError).toHaveBeenCalledWith('Document not found', 8000)
      })
    })

    test('a file cited as evidence lists its events and cannot be deleted', async () => {
      await openFile({ ...FILE_DETAIL, evidence_for: [CITING_EVENT] })

      expect(screen.getByText('Statement balance')).toBeInTheDocument()
      expect(screen.getByText('posted')).toBeInTheDocument()
      expect(screen.getByText('2026-10-31')).toBeInTheDocument()
      expect(screen.getByText('Delete').closest('button')).toBeDisabled()
      expect(
        screen.getByTitle(/Evidence for 1 event on the books/)
      ).toBeInTheDocument()
    })

    test('an uncited file deletes from the viewer', async () => {
      mockDeleteDocument.mockResolvedValue({
        data: { status: 'completed' },
        error: undefined,
      } as any)

      await openFile()
      fireEvent.click(screen.getByText('Delete'))

      await waitFor(() => {
        expect(screen.getByTestId('confirm-modal')).toBeInTheDocument()
      })
      expect(
        screen.getByText('The stored file will be deleted')
      ).toBeInTheDocument()
      fireEvent.click(screen.getByTestId('confirm-button'))

      await waitFor(() => {
        expect(mockDeleteDocument).toHaveBeenCalledWith({
          path: { graph_id: 'kg_test' },
          body: { document_id: 'doc_file' },
        })
      })
    })

    test('deletes from the viewer a document the list does not carry yet', async () => {
      // A new document opens in the viewer straight from its create; the list
      // refetch here does not include it.
      mockIndexDocument.mockResolvedValue({
        data: { result: { id: 'doc_1', sections_indexed: 2 } },
        error: undefined,
      } as any)
      mockDeleteDocument.mockResolvedValue({
        data: { status: 'completed' },
        error: undefined,
      } as any)

      render(<DocumentsPageContent />)

      await waitFor(() => {
        expect(screen.getByText('New Document')).toBeInTheDocument()
      })
      fireEvent.click(screen.getByText('New Document'))
      fireEvent.change(screen.getByPlaceholderText('Document title...'), {
        target: { value: 'Revenue Policy' },
      })
      fireEvent.change(screen.getByTestId('markdown-editor'), {
        target: { value: '# Revenue' },
      })
      fireEvent.click(screen.getByText('Save'))

      await waitFor(() => {
        expect(screen.getByTestId('markdown-prose')).toBeInTheDocument()
      })
      fireEvent.click(screen.getByText('Delete'))

      await waitFor(() => {
        expect(screen.getByTestId('confirm-modal')).toBeInTheDocument()
      })
      fireEvent.click(screen.getByTestId('confirm-button'))

      await waitFor(() => {
        expect(mockDeleteDocument).toHaveBeenCalledWith({
          path: { graph_id: 'kg_test' },
          body: { document_id: 'doc_1' },
        })
      })
    })

    test('a delete the API refuses shows its reason', async () => {
      mockListResponse([FILE_LIST_ITEM])
      mockDeleteDocument.mockResolvedValue({
        data: undefined,
        error: {
          detail: 'Document doc_file is the evidence for live event evt_1',
        },
      } as any)

      render(<DocumentsPageContent />)

      await waitFor(() => {
        expect(screen.getByTitle('Delete')).toBeInTheDocument()
      })
      fireEvent.click(within(screen.getByTitle('Delete')).getByRole('button'))
      await waitFor(() => {
        expect(screen.getByTestId('confirm-modal')).toBeInTheDocument()
      })
      fireEvent.click(screen.getByTestId('confirm-button'))

      await waitFor(() => {
        expect(mockShowError).toHaveBeenCalledWith(
          'Document doc_file is the evidence for live event evt_1',
          8000
        )
      })
    })
  })

  test('hides authoring affordances on shared repositories', async () => {
    setGraph('sec', true)
    mockListResponse([DOC_LIST_ITEM])

    render(<DocumentsPageContent />)

    await waitFor(() => {
      expect(screen.getByText('Revenue Policy')).toBeInTheDocument()
    })
    expect(screen.queryByText('New Document')).not.toBeInTheDocument()
    expect(screen.queryByTitle('Edit')).not.toBeInTheDocument()
    expect(screen.queryByTitle('Delete')).not.toBeInTheDocument()
  })
})
