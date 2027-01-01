import { sdkError, sdkOk } from '@/test-utils/sdk'
import * as RoboClient from '@robosystems/client'
import { useGraphContext } from '@robosystems/core'
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { TablesContent } from '../content'

vi.mock('@robosystems/core', () => ({
  useGraphContext: vi.fn(),
  PageLayout: ({ children }: any) => <div>{children}</div>,
  PageHeader: ({ title, actions }: any) => (
    <div>
      <h1>{title}</h1>
      <div>{actions}</div>
    </div>
  ),
  EmptyState: ({ title }: any) => <div data-testid="empty-state">{title}</div>,
  ConfirmModal: ({ show, children, onConfirm, confirmLabel }: any) =>
    show ? (
      <div data-testid="confirm-modal">
        {children}
        <button onClick={onConfirm}>Confirm {confirmLabel}</button>
      </div>
    ) : null,
}))

vi.mock('@robosystems/client', () => ({
  listTables: vi.fn(),
  listFiles: vi.fn(),
  executeSql: vi.fn(),
  deleteFile: vi.fn(),
  createFileUpload: vi.fn(),
  ingestFile: vi.fn(),
  ingestFiles: vi.fn(),
  uploadFile: vi.fn(),
  materialize: vi.fn(),
  getOperationStatus: vi.fn(),
}))

const { monitorOperation, cancelOperation } = vi.hoisted(() => ({
  monitorOperation: vi.fn(),
  cancelOperation: vi.fn(),
}))
vi.mock('@robosystems/core/task-monitoring/operationMonitor', () => ({
  MONITORING_STOPPED: 'Monitoring stopped',
  operationMonitor: { monitorOperation, cancelOperation },
}))

vi.mock('@monaco-editor/react', () => ({
  default: ({ value, onChange }: any) => (
    <textarea
      data-testid="sql-editor"
      value={value}
      onChange={(e) => onChange?.(e.target.value)}
    />
  ),
  loader: { config: () => {} },
}))

vi.mock('react-icons/hi', () => ({
  HiChip: () => <span>Icon</span>,
  HiCloudUpload: () => <span>Icon</span>,
  HiDatabase: () => <span>Icon</span>,
  HiInformationCircle: () => <span>Icon</span>,
  HiPlay: () => <span>Icon</span>,
  HiTable: () => <span>Icon</span>,
  HiTrash: () => <span>Icon</span>,
}))

vi.mock('@robosystems/core/ui', () => ({
  Alert: ({ children }: any) => <div>{children}</div>,
  Badge: ({ children }: any) => <span>{children}</span>,
  Button: ({ children, onClick, disabled }: any) => (
    <button onClick={onClick} disabled={disabled}>
      {children}
    </button>
  ),
  Card: ({ children }: any) => <div>{children}</div>,
  Checkbox: (props: any) => <input type="checkbox" {...props} />,
  Label: ({ children }: any) => <label>{children}</label>,
  Modal: ({ show, children }: any) => (show ? <div>{children}</div> : null),
  ModalBody: ({ children }: any) => <div>{children}</div>,
  ModalFooter: ({ children }: any) => <div>{children}</div>,
  ModalHeader: ({ children }: any) => <div>{children}</div>,
  Select: ({ children, ...props }: any) => (
    <select {...props}>{children}</select>
  ),
  Spinner: () => <span>Spinner</span>,
  Tabs: Object.assign(({ children }: any) => <div>{children}</div>, {
    Item: ({ children }: any) => <div>{children}</div>,
  }),
  TextInput: (props: any) => <input type="text" {...props} />,
}))

const mockUseGraphContext = vi.mocked(useGraphContext)
const mockListTables = vi.mocked(RoboClient.listTables)
const mockListFiles = vi.mocked(RoboClient.listFiles)
const mockExecuteSql = vi.mocked(RoboClient.executeSql)

function setGraph(graphId: string | null, graphType = 'entity') {
  mockUseGraphContext.mockReturnValue({
    state: {
      currentGraphId: graphId,
      graphs: [{ graphId, graphType }],
    },
  } as any)
}

function mockTables(tables: Array<{ name: string; rows: number }>) {
  mockListTables.mockResolvedValue({
    data: {
      tables: tables.map((t) => ({
        table_name: t.name,
        row_count: t.rows,
        file_count: 1,
        total_size_bytes: 1024,
      })),
    },
    error: undefined,
  } as any)
}

describe('TablesContent', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    setGraph('kg_test')
    mockTables([{ name: 'Entity', rows: 10 }])
    mockListFiles.mockResolvedValue({
      data: { files: [] },
      error: undefined,
    } as any)
    mockExecuteSql.mockResolvedValue({
      data: { columns: [], rows: [] },
      error: undefined,
    } as any)
  })

  test('auto-selects the first table carrying rows', async () => {
    mockTables([
      { name: 'Empty', rows: 0 },
      { name: 'Entity', rows: 10 },
    ])

    render(<TablesContent />)

    await waitFor(() => {
      expect(mockListFiles).toHaveBeenCalledWith({
        path: { graph_id: 'kg_test' },
        query: { table_name: 'Entity' },
      })
    })
  })

  describe('switching graphs', () => {
    test('re-seeds the selection from the new graph instead of carrying it over', async () => {
      mockTables([{ name: 'Entity', rows: 10 }])

      const { rerender } = render(<TablesContent />)

      await waitFor(() => {
        expect(mockExecuteSql).toHaveBeenCalledWith({
          path: { graph_id: 'kg_test' },
          body: { sql: 'SELECT * FROM Entity LIMIT 10' },
        })
      })

      // The new graph has no table called Entity. Before the fix the selection
      // survived the switch, so the preview ran `SELECT * FROM Entity` — a
      // table name from the previous graph — against this one.
      mockExecuteSql.mockClear()
      setGraph('kg_other')
      mockTables([{ name: 'Transaction', rows: 5 }])
      rerender(<TablesContent />)

      await waitFor(() => {
        expect(mockExecuteSql).toHaveBeenCalledWith({
          path: { graph_id: 'kg_other' },
          body: { sql: 'SELECT * FROM Transaction LIMIT 10' },
        })
      })
      expect(mockExecuteSql).not.toHaveBeenCalledWith(
        expect.objectContaining({
          body: { sql: 'SELECT * FROM Entity LIMIT 10' },
        })
      )
    })

    test('keeps the selection when the new graph has a table of the same name', async () => {
      mockTables([{ name: 'Entity', rows: 10 }])

      const { rerender } = render(<TablesContent />)

      await waitFor(() => {
        expect(mockListFiles).toHaveBeenCalledWith({
          path: { graph_id: 'kg_test' },
          query: { table_name: 'Entity' },
        })
      })

      mockListFiles.mockClear()
      setGraph('kg_other')
      mockTables([{ name: 'Entity', rows: 7 }])
      rerender(<TablesContent />)

      // Same name, so the selection is preserved — but re-read against the
      // graph now selected, not the one it was chosen in.
      await waitFor(() => {
        expect(mockListFiles).toHaveBeenCalledWith({
          path: { graph_id: 'kg_other' },
          query: { table_name: 'Entity' },
        })
      })
    })

    test('clears the selection when the new graph has no tables at all', async () => {
      mockTables([{ name: 'Entity', rows: 10 }])

      const { rerender } = render(<TablesContent />)

      await waitFor(() => {
        expect(mockExecuteSql).toHaveBeenCalled()
      })

      mockExecuteSql.mockClear()
      mockListFiles.mockClear()
      setGraph('kg_other')
      mockTables([])
      rerender(<TablesContent />)

      await waitFor(() => {
        expect(mockListTables).toHaveBeenCalledWith({
          path: { graph_id: 'kg_other' },
        })
      })
      // Nothing to select, so nothing is read — in particular not the previous
      // graph's table under the new graph's id.
      expect(mockExecuteSql).not.toHaveBeenCalled()
      expect(mockListFiles).not.toHaveBeenCalled()
    })
  })

  describe('switching tables', () => {
    beforeEach(() => setGraph('kg_test', 'generic'))

    test("does not show the previous table's preview when the next one fails", async () => {
      mockTables([
        { name: 'Customers', rows: 10 },
        { name: 'Invoices', rows: 4 },
      ])
      mockExecuteSql.mockResolvedValueOnce({
        data: { columns: ['name'], rows: [['Acme Customer']] },
        error: undefined,
      } as any)

      render(<TablesContent />)
      expect(await screen.findByText('Acme Customer')).toBeInTheDocument()

      mockExecuteSql.mockResolvedValueOnce(sdkError(400, 'Invalid table'))
      mockListFiles.mockResolvedValueOnce(sdkError(500, 'boom'))
      fireEvent.click(screen.getAllByText('Invoices')[0])

      await waitFor(() =>
        expect(mockExecuteSql).toHaveBeenCalledWith(
          expect.objectContaining({
            body: { sql: 'SELECT * FROM Invoices LIMIT 10' },
          })
        )
      )
      await waitFor(() =>
        expect(screen.queryByText('Acme Customer')).not.toBeInTheDocument()
      )
    })

    test('drops a slower preview that lands after a newer selection', async () => {
      mockTables([
        { name: 'Customers', rows: 10 },
        { name: 'Invoices', rows: 4 },
      ])
      let resolveCustomers: (v: unknown) => void = () => {}
      mockExecuteSql.mockReturnValueOnce(
        new Promise((resolve) => {
          resolveCustomers = resolve
        }) as any
      )
      mockExecuteSql.mockResolvedValueOnce({
        data: { columns: ['number'], rows: [['INV-1']] },
        error: undefined,
      } as any)

      render(<TablesContent />)
      await waitFor(() => expect(mockExecuteSql).toHaveBeenCalledTimes(1))
      fireEvent.click(screen.getAllByText('Invoices')[0])
      expect(await screen.findByText('INV-1')).toBeInTheDocument()

      resolveCustomers({
        data: { columns: ['name'], rows: [['Acme Customer']] },
        error: undefined,
      })
      await new Promise((r) => setTimeout(r, 20))
      expect(screen.queryByText('Acme Customer')).not.toBeInTheDocument()
      expect(screen.getByText('INV-1')).toBeInTheDocument()
    })
  })

  describe('upload', () => {
    beforeEach(() => setGraph('kg_test', 'generic'))

    test('keeps the modal open and shows why when ingest is refused', async () => {
      mockTables([{ name: 'Customers', rows: 10 }])
      vi.mocked(RoboClient.createFileUpload).mockResolvedValue(
        sdkOk({
          operationId: 'op_1',
          status: 'completed',
          result: { upload_url: 'https://s3.test/put', file_id: 'f1' },
        })
      )
      vi.mocked(globalThis.fetch).mockResolvedValue(
        new Response(null, { status: 200 })
      )
      vi.mocked(RoboClient.ingestFile).mockResolvedValue(
        sdkError(409, 'Graph is busy; try again shortly')
      )

      render(<TablesContent />)
      fireEvent.click(await screen.findByText('Upload File'))
      const input = document.querySelector(
        'input[type="file"]'
      ) as HTMLInputElement
      const file = new File(['x'], 'data.parquet')
      Object.defineProperty(file, 'arrayBuffer', {
        value: async () => new ArrayBuffer(1),
      })
      fireEvent.change(input, { target: { files: [file] } })
      fireEvent.submit(input.closest('form')!)

      expect(
        await screen.findByText(/Graph is busy; try again shortly/)
      ).toBeInTheDocument()
      expect(RoboClient.ingestFile).toHaveBeenCalled()
      expect(screen.getByText('Upload Parquet File')).toBeInTheDocument()
    })
  })
})

describe('background work on the tables page', () => {
  const OPERATION = '11111111-2222-3333-4444-555555555555'

  beforeEach(() => {
    vi.clearAllMocks()
    setGraph('kg_a', 'generic')
    mockTables([{ name: 'Item', rows: 2 }])
    mockListFiles.mockResolvedValue(sdkOk({ files: [] }))
    mockExecuteSql.mockResolvedValue(sdkOk({ columns: [], rows: [] }))
    monitorOperation.mockResolvedValue({ status: 'completed', result: {} })
    vi.mocked(RoboClient.createFileUpload).mockResolvedValue(
      sdkOk({ result: { upload_url: 'https://s3.test/', file_id: 'gf_2' } })
    )
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true }))
  })
  afterEach(() => vi.unstubAllGlobals())

  async function sendFile(container: HTMLElement, name: string) {
    fireEvent.click(screen.getByText('Upload File'))
    const file = new File(['x'], name)
    file.arrayBuffer = async () => new ArrayBuffer(1)
    fireEvent.change(container.querySelector('input[type=file]')!, {
      target: { files: [file] },
    })
    const tableInput = screen.queryByPlaceholderText(/table/i)
    if (tableInput) {
      fireEvent.change(tableInput, { target: { value: 'Item' } })
    }
    fireEvent.submit(container.querySelector('form')!)
    await waitFor(() =>
      expect(screen.queryByText('Upload Parquet File')).toBeNull()
    )
  }

  async function upload(result: Record<string, unknown>) {
    vi.mocked(RoboClient.ingestFile).mockResolvedValue(sdkOk({ result }))
    const { container } = render(<TablesContent />)
    await waitFor(() => expect(mockListFiles).toHaveBeenCalled())
    await sendFile(container, 'q2.parquet')
  }

  test('says so when an uploaded file was stored but its rows were not loaded', async () => {
    await upload({ status: 'success', upload_status: 'uploaded' })
    expect(
      screen.getByText(/q2\.parquet was stored on kg_a, but its rows could not/)
    ).toBeInTheDocument()
    expect(monitorOperation).not.toHaveBeenCalled()
  })

  test('says nothing when the rows were loaded', async () => {
    await upload({ staged: true, duckdb_status: 'staged' })
    expect(screen.queryByText(/could not be loaded/)).toBeNull()
  })

  test('follows a file that is loaded in the background', async () => {
    monitorOperation.mockResolvedValue({
      status: 'failed',
      error: 'SSE stream closed',
    })
    vi.mocked(RoboClient.getOperationStatus).mockResolvedValue(
      sdkOk({ status: 'failed', error: 'Column type mismatch' })
    )
    await upload({ staged: false, operation_id: OPERATION })
    expect(monitorOperation).toHaveBeenCalledWith({ operationId: OPERATION })
    expect(
      await screen.findByText(/Loading q2\.parquet .* failed: Column type/)
    ).toBeInTheDocument()
  })

  async function deleteTheFile() {
    mockListFiles.mockResolvedValue(
      sdkOk({
        files: [
          {
            file_id: 'gf_1',
            file_name: 'q1.parquet',
            row_count: 2,
            size_bytes: 10,
            upload_status: 'uploaded',
            created_at: '2026-12-01T00:00:00Z',
          },
        ],
      })
    )
    render(<TablesContent />)
    const row = (await screen.findByText('q1.parquet')).closest('tr')!
    fireEvent.click(within(row).getByRole('button'))
    fireEvent.click(screen.getByText('Confirm Delete File'))
  }

  test('a delete sends the file alone and closes on success', async () => {
    vi.mocked(RoboClient.deleteFile).mockResolvedValue(
      sdkOk({ result: { status: 'deleted', operation_id: null } })
    )
    await deleteTheFile()
    await waitFor(() =>
      expect(screen.queryByTestId('confirm-modal')).toBeNull()
    )
    expect(vi.mocked(RoboClient.deleteFile).mock.calls[0][0]).toMatchObject({
      path: { graph_id: 'kg_a' },
      body: { file_id: 'gf_1' },
    })
    expect(monitorOperation).not.toHaveBeenCalled()
  })

  test('follows a delete that rebuilds a large table in the background', async () => {
    vi.mocked(RoboClient.deleteFile).mockResolvedValue(
      sdkOk({ result: { status: 'deleting', operation_id: OPERATION } })
    )
    await deleteTheFile()
    await waitFor(() =>
      expect(monitorOperation).toHaveBeenCalledWith({ operationId: OPERATION })
    )
    expect(screen.queryByTestId('confirm-modal')).toBeNull()
  })

  test.each([
    [
      409,
      'File gf_1 is still being loaded. Delete it once the load has finished.',
    ],
    [
      503,
      'The file was not deleted: its rows could not be removed from staging.',
    ],
  ])(
    'keeps the dialog open and gives the reason on a %i',
    async (status, detail) => {
      vi.mocked(RoboClient.deleteFile).mockResolvedValue(
        sdkError(status, detail)
      )
      await deleteTheFile()
      expect(
        await screen.findByText(`Delete failed: ${detail}`)
      ).toBeInTheDocument()
      expect(screen.getByTestId('confirm-modal')).toBeInTheDocument()
    }
  )

  test('the dialog says the graph keeps the rows until a rebuild', async () => {
    vi.mocked(RoboClient.deleteFile).mockReturnValue(
      new Promise(() => {}) as never
    )
    await deleteTheFile()
    expect(
      screen.getByText(/The graph\s+keeps them until it is rebuilt/)
    ).toBeInTheDocument()
  })

  async function ingest() {
    render(<TablesContent />)
    await waitFor(() => expect(mockListFiles).toHaveBeenCalled())
    fireEvent.click(screen.getByText('Ingest to Graph'))
    fireEvent.submit(
      screen.getByText('Ingest Tables to Graph').closest('form')!
    )
  }
  const accepted = () =>
    vi
      .mocked(RoboClient.materialize)
      .mockResolvedValue(
        sdkOk({ operationId: OPERATION, status: 'pending' }, 202)
      )

  test('reports the end of an ingestion', async () => {
    accepted()
    await ingest()
    expect(
      await screen.findByText('Ingestion into kg_a finished.')
    ).toBeInTheDocument()
    expect(monitorOperation).toHaveBeenCalledWith({ operationId: OPERATION })
  })

  test('reports an ingestion that failed, with the reason', async () => {
    accepted()
    monitorOperation.mockResolvedValue({
      status: 'failed',
      error: 'Operation failed',
    })
    vi.mocked(RoboClient.getOperationStatus).mockResolvedValue(
      sdkOk({ status: 'failed', error: 'Table Item is invalid' })
    )
    await ingest()
    expect(
      await screen.findByText(
        'Ingestion into kg_a failed: Table Item is invalid'
      )
    ).toBeInTheDocument()
  })

  test('does not call an ingestion failed because its stream dropped', async () => {
    accepted()
    monitorOperation.mockResolvedValue({
      status: 'failed',
      error: 'SSE stream closed',
    })
    vi.mocked(RoboClient.getOperationStatus).mockResolvedValue(
      sdkOk({ status: 'running' })
    )
    await ingest()
    expect(
      await screen.findByText(/It may still be running/)
    ).toBeInTheDocument()
    expect(screen.queryByText(/failed/)).toBeNull()
  })

  test('shows a refused ingestion inside its modal', async () => {
    vi.mocked(RoboClient.materialize).mockResolvedValue(
      sdkError(409, 'Another write is in progress')
    )
    await ingest()
    expect(
      await screen.findByText('Could not start: Another write is in progress')
    ).toBeInTheDocument()
    expect(screen.getByText('Ingest Tables to Graph')).toBeInTheDocument()
  })

  test('shows what to do about a graph that needs a rebuild', async () => {
    vi.mocked(RoboClient.materialize).mockResolvedValue(
      sdkError(409, {
        error: 'This graph already contains materialized data.',
        resolution: 'Pass rebuild=true to rebuild the graph.',
      })
    )
    await ingest()
    expect(await screen.findByText(/Pass rebuild=true/)).toBeInTheDocument()
  })

  test('drops a query answered after the graph was switched', async () => {
    let answer: (value: unknown) => void = () => {}
    const { rerender } = render(<TablesContent />)
    await waitFor(() => expect(mockListFiles).toHaveBeenCalled())
    fireEvent.change(screen.getByTestId('sql-editor'), {
      target: { value: 'SELECT name FROM Item' },
    })
    mockExecuteSql.mockImplementation(((options: any) =>
      options.body.sql === 'SELECT name FROM Item'
        ? new Promise((resolve) => (answer = resolve))
        : Promise.resolve(sdkOk({ columns: [], rows: [] }))) as any)
    fireEvent.click(screen.getByText('Execute'))

    setGraph('kg_b', 'generic')
    rerender(<TablesContent />)
    await waitFor(() =>
      expect(mockListTables).toHaveBeenLastCalledWith({
        path: { graph_id: 'kg_b' },
      })
    )
    await act(async () =>
      answer(sdkOk({ columns: ['name'], rows: [['ROW OF A']] }))
    )
    expect(screen.queryByText('ROW OF A')).toBeNull()
    expect(screen.queryByText(/^Results/)).toBeNull()
  })

  test('does not say finished when nothing was loaded', async () => {
    accepted()
    monitorOperation.mockResolvedValue({
      status: 'completed',
      result: {
        status: 'success',
        tables_materialized: [],
        message: 'No tables with staged data to materialize',
      },
    })
    await ingest()
    expect(
      await screen.findByText(/ended without loading anything: No tables/)
    ).toBeInTheDocument()
    expect(screen.queryByText(/finished/)).toBeNull()
  })

  test('keeps the notice of a graph after work starts on another', async () => {
    const ends: Record<string, (end: unknown) => void> = {}
    monitorOperation.mockImplementation(
      ({ operationId }: any) =>
        new Promise((resolve) => (ends[operationId] = resolve))
    )
    const start = async () => {
      fireEvent.click(screen.getByText('Ingest to Graph'))
      fireEvent.submit(
        screen.getByText('Ingest Tables to Graph').closest('form')!
      )
      await waitFor(() =>
        expect(screen.queryByText('Ingest Tables to Graph')).toBeNull()
      )
    }
    accepted()
    const { rerender } = render(<TablesContent />)
    await waitFor(() => expect(mockListFiles).toHaveBeenCalled())
    await start()

    setGraph('kg_b', 'generic')
    rerender(<TablesContent />)
    await waitFor(() =>
      expect(screen.getByText('Ingest to Graph')).toBeEnabled()
    )
    vi.mocked(RoboClient.materialize).mockResolvedValue(
      sdkOk({ operationId: 'op_b', status: 'pending' }, 202)
    )
    await start()

    vi.mocked(RoboClient.getOperationStatus).mockResolvedValue(
      sdkOk({ status: 'failed', error: 'Table Item is invalid' })
    )
    await act(async () => ends[OPERATION]({ status: 'failed', error: 'x' }))
    expect(
      await screen.findByText(
        'Ingestion into kg_a failed: Table Item is invalid'
      )
    ).toBeInTheDocument()
    expect(
      screen.getByText('Ingestion into kg_b is running.')
    ).toBeInTheDocument()
  })

  test('a background load that ends after a graph switch leaves the new graph usable', async () => {
    let end: (value: unknown) => void = () => {}
    monitorOperation.mockReturnValue(new Promise((resolve) => (end = resolve)))
    vi.mocked(RoboClient.ingestFile).mockResolvedValue(
      sdkOk({ result: { staged: false, operation_id: OPERATION } })
    )
    const { container, rerender } = render(<TablesContent />)
    await waitFor(() => expect(mockListFiles).toHaveBeenCalled())
    await sendFile(container, 'big.parquet')

    setGraph('kg_b', 'generic')
    rerender(<TablesContent />)
    await waitFor(() =>
      expect(screen.queryByText('Executing query...')).toBeNull()
    )
    await act(async () => end({ status: 'completed', result: {} }))
    expect(screen.queryByText('Executing query...')).toBeNull()
  })

  test('keeps the warning about one file when a later one loads', async () => {
    vi.mocked(RoboClient.ingestFile).mockResolvedValueOnce(
      sdkOk({ result: { status: 'success' } })
    )
    const { container } = render(<TablesContent />)
    await waitFor(() => expect(mockListFiles).toHaveBeenCalled())
    await sendFile(container, 'bad.parquet')
    vi.mocked(RoboClient.createFileUpload).mockResolvedValue(
      sdkOk({ result: { upload_url: 'https://s3.test/', file_id: 'gf_3' } })
    )
    vi.mocked(RoboClient.ingestFile).mockResolvedValue(
      sdkOk({ result: { staged: true } })
    )
    await sendFile(container, 'good.parquet')
    expect(screen.getByText(/bad\.parquet was stored/)).toBeInTheDocument()
    expect(screen.queryByText(/good\.parquet was stored/)).toBeNull()
  })
})
