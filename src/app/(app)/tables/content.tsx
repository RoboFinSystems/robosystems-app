'use client'

import { GuideLink } from '@/components/docs/GuideLink'
import '@/lib/monaco-loader'
import Editor from '@monaco-editor/react'
import * as SDK from '@robosystems/client'
import {
  ConfirmModal,
  EmptyState,
  PageHeader,
  PageLayout,
  useGraphContext,
} from '@robosystems/core'
import { isApiError, unwrapSdk } from '@robosystems/core/lib/sdk-errors'
import {
  Alert,
  Badge,
  Button,
  Card,
  Checkbox,
  Label,
  Modal,
  ModalBody,
  ModalFooter,
  ModalHeader,
  Select,
  Spinner,
  Tabs,
  TextInput,
} from '@robosystems/core/ui'
import { useCallback, useEffect, useRef, useState } from 'react'
import {
  HiChip,
  HiCloudUpload,
  HiDatabase,
  HiInformationCircle,
  HiPlay,
  HiTable,
  HiTrash,
} from 'react-icons/hi'
import type { FileInfo, QueryResult, TableInfo } from './types'
import { useOperationNotices } from './useOperationNotices'

const NOTICE_COLORS = {
  running: 'info',
  completed: 'success',
  empty: 'warning',
  failed: 'failure',
  unknown: 'warning',
} as const

export function TablesContent() {
  const { state: graphState } = useGraphContext()
  const graphId = graphState.currentGraphId
  const currentGraph = graphState.graphs.find((g) => g.graphId === graphId)
  const isEntityGraph = currentGraph?.graphType === 'entity'
  const graphLabel = currentGraph?.graphName || graphId

  // State
  const [tables, setTables] = useState<TableInfo[]>([])
  const [selectedTable, setSelectedTableState] = useState<TableInfo | null>(
    null
  )
  const [tableFiles, setTableFiles] = useState<FileInfo[]>([])
  const [sqlQuery, setSqlQuery] = useState(
    isEntityGraph ? 'SELECT * FROM Entity LIMIT 10' : ''
  )
  const [queryResult, setQueryResult] = useState<QueryResult | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [, setActiveTab] = useState(0)
  const [tablePreview, setTablePreview] = useState<QueryResult | null>(null)
  const [loadingPreview, setLoadingPreview] = useState(false)

  // Modal states
  const [showUploadModal, setShowUploadModal] = useState(false)
  const [showIngestModal, setShowIngestModal] = useState(false)

  // Upload state
  const [uploadFile, setUploadFile] = useState<File | null>(null)
  const [tableName, setTableName] = useState('')
  const [uploading, setUploading] = useState(false)
  // Shown inside the upload modal, which covers the page-level error.
  const [uploadError, setUploadError] = useState<string | null>(null)
  const [useExistingTable, setUseExistingTable] = useState(false)
  const [selectedExistingTable, setSelectedExistingTable] = useState('')

  // Ingest state
  const [ingesting, setIngesting] = useState(false)
  const [ingestOptions, setIngestOptions] = useState({
    rebuild: false,
  })
  // Shown inside the ingest modal, which covers the page-level error.
  const [ingestError, setIngestError] = useState<string | null>(null)
  const { notices, notify, follow, dismiss } = useOperationNotices()

  // Delete state
  const [showDeleteModal, setShowDeleteModal] = useState(false)
  const [fileToDelete, setFileToDelete] = useState<FileInfo | null>(null)
  const [deleting, setDeleting] = useState(false)
  const [deleteError, setDeleteError] = useState<string | null>(null)

  // The graph a request was issued for, readable from inside an in-flight call
  // so a response that arrives after a graph switch can be dropped.
  const loadedGraphIdRef = useRef(graphId)
  useEffect(() => {
    loadedGraphIdRef.current = graphId
  }, [graphId])

  // The graph the current table selection was made in. The files/preview effect
  // below re-runs the instant the graph changes — both fetchers depend on
  // graphId — and that happens in the same commit as any state reset, so state
  // alone cannot stop it firing once with the previous graph's table. This ref
  // lets that effect recognise a selection it should not act on. Deliberately
  // left pointing at the old graph by the reset below, and only moved forward
  // when a selection is actually made against the graph now current.
  const selectionGraphIdRef = useRef(graphId)

  const selectTable = (table: TableInfo | null) => {
    selectionGraphIdRef.current = graphId
    setSelectedTableState(table)
  }

  // Tables, files and query results all describe one graph's staging area.
  // Clearing them on a switch stops the previous graph's rows being shown
  // under the new graph's name while its own list loads, and drops a pending
  // file deletion whose file belongs to the graph being left.
  useEffect(() => {
    setTables([])
    // Cleared here as well as re-seeded in fetchTables. Note this uses the raw
    // setter: `selectionGraphIdRef` must keep pointing at the graph being left,
    // so the files/preview effect in this same commit — which still holds the
    // old selection — recognises it as stale and skips.
    setSelectedTableState(null)
    setTableFiles([])
    setTablePreview(null)
    setQueryResult(null)
    setShowDeleteModal(false)
    setFileToDelete(null)
    setDeleteError(null)
    setSelectedExistingTable('')
    setError(null)
    setShowIngestModal(false)
    setIngestError(null)
  }, [graphId])

  // Load tables
  const fetchTables = useCallback(async () => {
    // A callback from the graph just left must not touch the new one's state.
    if (!graphId || loadedGraphIdRef.current !== graphId) return

    try {
      setLoading(true)
      setError(null)

      const tablesData = unwrapSdk(
        await SDK.listTables({
          path: { graph_id: graphId },
        })
      )

      if (loadedGraphIdRef.current !== graphId) return

      if (tablesData) {
        const data = tablesData as any
        const tableList: TableInfo[] =
          data.tables?.map((t: any) => ({
            tableName: t.table_name,
            rowCount: t.row_count || 0,
            fileCount: t.file_count || 0,
            totalSizeBytes: t.total_size_bytes || 0,
          })) || []

        setTables(tableList)

        // Re-seed the selection from this graph's own list every load. The old
        // `if (!selectedTable)` guard only ever seeded an empty selection, so a
        // table carried over from another graph survived the switch and the
        // effect below then read its files and previewed it — `SELECT * FROM
        // <other graph's table>` — against the graph now selected. Keeping the
        // selection only when this graph has a table of that name also drops
        // `selectedTable` from the dependency list, which was re-running the
        // whole table list read on every selection change.
        selectionGraphIdRef.current = graphId
        setSelectedTableState((current) => {
          if (current) {
            const match = tableList.find(
              (t) => t.tableName === current.tableName
            )
            if (match) {
              // Same table: keep the existing object unless its counts actually
              // moved, so a routine list refresh doesn't re-trigger the files
              // and preview reads through a new object identity.
              const unchanged =
                match.rowCount === current.rowCount &&
                match.fileCount === current.fileCount &&
                match.totalSizeBytes === current.totalSizeBytes
              return unchanged ? current : match
            }
          }
          return tableList.find((t) => t.rowCount > 0) ?? tableList[0] ?? null
        })
      }
    } catch (err) {
      if (loadedGraphIdRef.current !== graphId) return
      console.error('Failed to fetch tables:', err)
      setError(
        isApiError(err) && err.detail
          ? `Failed to load tables: ${err.detail}`
          : 'Failed to load tables'
      )
    } finally {
      if (loadedGraphIdRef.current === graphId) setLoading(false)
    }
  }, [graphId])

  // Each selection gets a sequence number; a files or preview read that lands
  // after a newer selection is dropped rather than shown under that selection.
  const selectionSeqRef = useRef(0)

  // Load files for selected table
  const fetchTableFiles = useCallback(
    async (table: TableInfo, seq = selectionSeqRef.current) => {
      if (!graphId) return

      try {
        const response = await SDK.listFiles({
          path: { graph_id: graphId },
          query: { table_name: table.tableName },
        })

        if (loadedGraphIdRef.current !== graphId) return
        if (selectionSeqRef.current !== seq) return

        if (response.error || !response.data) {
          console.error('Failed to fetch table files:', response.error)
          setTableFiles([])
          return
        }
        const data = response.data as any
        setTableFiles(data.files || [])
      } catch (err) {
        if (selectionSeqRef.current !== seq) return
        console.error('Failed to fetch table files:', err)
        setTableFiles([])
      }
    },
    [graphId]
  )

  // Load preview data for selected table
  const fetchTablePreview = useCallback(
    async (table: TableInfo, seq = selectionSeqRef.current) => {
      if (!graphId) return

      const isCurrent = () =>
        loadedGraphIdRef.current === graphId && selectionSeqRef.current === seq

      try {
        setLoadingPreview(true)
        const response = await SDK.executeSql({
          path: { graph_id: graphId },
          body: { sql: `SELECT * FROM ${table.tableName} LIMIT 10` },
        })

        if (!isCurrent()) return

        if (response.error || !response.data) {
          console.error('Failed to fetch table preview:', response.error)
          setTablePreview(null)
          return
        }
        const data = response.data as any
        setTablePreview({
          columns: data.columns || [],
          rows: data.rows || [],
          executionTime: 0,
          rowCount: data.rows?.length || 0,
        })
      } catch (err) {
        if (!isCurrent()) return
        console.error('Failed to fetch table preview:', err)
        setTablePreview(null)
      } finally {
        if (isCurrent()) setLoadingPreview(false)
      }
    },
    [graphId]
  )

  // Execute SQL query
  const executeQuery = async () => {
    if (!graphId || !sqlQuery.trim()) return

    try {
      setLoading(true)
      setError(null)
      setQueryResult(null)

      const startTime = Date.now()
      const response = await SDK.executeSql({
        path: { graph_id: graphId },
        body: { sql: sqlQuery },
      })

      // Rows from the graph just left must not show under the new one's name.
      if (loadedGraphIdRef.current !== graphId) return

      const executionTime = Date.now() - startTime

      if (response.data) {
        const data = response.data as any
        setQueryResult({
          columns: data.columns || [],
          rows: data.rows || [],
          executionTime,
          rowCount: data.rows?.length || 0,
        })
      } else if (response.error) {
        setError('Query failed: ' + JSON.stringify(response.error))
      }
    } catch (err) {
      if (loadedGraphIdRef.current !== graphId) return
      console.error('Query execution failed:', err)
      setError('Failed to execute query')
    } finally {
      if (loadedGraphIdRef.current === graphId) setLoading(false)
    }
  }

  // Upload file
  const handleUpload = async () => {
    const finalTableName = useExistingTable ? selectedExistingTable : tableName
    if (!graphId || !uploadFile || !finalTableName.trim()) return

    try {
      setUploading(true)
      setError(null)
      setUploadError(null)

      // Step 1: Get upload URL (content op — presign is in the envelope result)
      const uploadUrlEnvelope = unwrapSdk(
        await SDK.createFileUpload({
          path: { graph_id: graphId },
          body: {
            table_name: finalTableName,
            file_name: uploadFile.name,
            content_type: 'application/x-parquet',
          },
        })
      )

      const uploadData = (uploadUrlEnvelope as any)?.result
      if (!uploadData?.upload_url) {
        throw new Error('Failed to get upload URL')
      }

      const uploadUrl = uploadData.upload_url
      const fileId = uploadData.file_id

      // Step 2: Upload to S3
      const fileBuffer = await uploadFile.arrayBuffer()
      const s3Response = await fetch(uploadUrl, {
        method: 'PUT',
        body: fileBuffer,
        headers: {
          'Content-Type': 'application/x-parquet',
        },
      })

      if (!s3Response.ok) {
        throw new Error('Failed to upload to S3')
      }

      // Step 3: Ingest the uploaded file (content op — file_id in the body)
      const ingestEnvelope = unwrapSdk(
        await SDK.ingestFile({
          path: { graph_id: graphId },
          body: {
            file_id: fileId,
          },
        })
      )

      // The file is stored either way; whether its rows reached the table is
      // in the result. Closing without saying so would leave them out of every
      // query and ingestion unnoticed.
      const ingested = ingestEnvelope?.result as
        | { staged?: boolean; duckdb_status?: string; operation_id?: string }
        | null
        | undefined
      const staged =
        ingested?.staged === true || ingested?.duckdb_status === 'staged'
      if (!staged && ingested?.operation_id) {
        void follow(ingested.operation_id, {
          label: `Loading ${uploadFile.name} into ${finalTableName} on ${graphLabel}`,
          onCompleted: () => fetchTables(),
        })
      } else if (!staged) {
        notify({
          id: fileId,
          outcome: 'failed',
          message: `${uploadFile.name} was stored on ${graphLabel}, but its rows could not be loaded into ${finalTableName}. Queries and ingestion will leave them out. Check that its columns match the table, then delete the file and upload it again.`,
        })
      }

      await fetchTables()
      setShowUploadModal(false)
      setUploadFile(null)
      setTableName('')
    } catch (err) {
      console.error('Upload failed:', err)
      // The API's reason (unknown table, bad file, graph busy) when it gave one.
      setUploadError(
        isApiError(err) && err.detail
          ? `Upload failed: ${err.detail}`
          : 'Failed to upload file'
      )
    } finally {
      setUploading(false)
    }
  }

  // Ingest tables
  const handleIngest = async () => {
    if (!graphId) return

    try {
      setIngesting(true)
      setIngestError(null)

      const envelope = unwrapSdk(
        await SDK.materialize({
          path: { graph_id: graphId },
          body: {
            rebuild: ingestOptions.rebuild,
            ...(isEntityGraph && { source: 'extensions' }),
          },
        })
      )

      setShowIngestModal(false)
      void follow(envelope.operationId, {
        label: isEntityGraph
          ? `Sync to ${graphLabel}`
          : `Ingestion into ${graphLabel}`,
      })
    } catch (err) {
      console.error('Ingest failed:', err)
      setIngestError(
        isApiError(err) && err.detail
          ? `Could not start: ${err.detail}`
          : 'Failed to start ingestion'
      )
    } finally {
      setIngesting(false)
    }
  }

  // Delete file
  const handleDeleteFile = async () => {
    if (!graphId || !fileToDelete || !selectedTable) return

    try {
      setDeleting(true)
      setDeleteError(null)

      const file = fileToDelete
      const table = selectedTable
      const envelope = unwrapSdk(
        await SDK.deleteFile({
          path: { graph_id: graphId },
          body: { file_id: file.file_id },
        })
      )

      // A large table is rebuilt without the file in the background; the file
      // is gone only when that finishes, and a failure leaves it in place.
      const deleted = envelope?.result as
        { status?: string; operation_id?: string | null } | null | undefined
      const refresh = async () => {
        await fetchTables()
        await fetchTableFiles(table)
      }
      if (deleted?.status === 'deleting' && deleted.operation_id) {
        void follow(deleted.operation_id, {
          label: `Removing ${file.file_name} from ${table.tableName} on ${graphLabel}`,
          onCompleted: () => void refresh(),
        })
      }

      setShowDeleteModal(false)
      setFileToDelete(null)
      await refresh()
    } catch (err) {
      console.error('Delete failed:', err)
      // The API's reason when it gave one: the file is still loading, its
      // rows could not be taken out of staging, it is already being deleted.
      setDeleteError(
        isApiError(err) && err.detail
          ? `Delete failed: ${err.detail}`
          : 'Failed to delete file'
      )
    } finally {
      setDeleting(false)
    }
  }

  // Initial load
  useEffect(() => {
    if (graphId) {
      fetchTables()
    }
  }, [graphId, fetchTables])

  // Load files and preview when table selected
  useEffect(() => {
    // Both fetchers are rebuilt when graphId changes, so this effect fires on a
    // graph switch while still holding the previous graph's table. Reading that
    // selection here would list files for — and run `SELECT * FROM` — a table
    // name belonging to another graph, against the graph now selected.
    if (selectionGraphIdRef.current !== graphId) return

    const seq = ++selectionSeqRef.current
    // Clear first: until this selection's own reads land, nothing on screen
    // belongs to it.
    setTableFiles([])
    setTablePreview(null)
    if (selectedTable) {
      fetchTableFiles(selectedTable, seq)
      if (selectedTable.rowCount > 0) {
        fetchTablePreview(selectedTable, seq)
      } else {
        setLoadingPreview(false)
      }
    }
  }, [selectedTable, graphId, fetchTableFiles, fetchTablePreview])

  // Format bytes
  const formatBytes = (bytes: number) => {
    if (bytes === 0) return '0 Bytes'
    const k = 1024
    const sizes = ['Bytes', 'KB', 'MB', 'GB']
    const i = Math.floor(Math.log(bytes) / Math.log(k))
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i]
  }

  // Sample queries. The SQL surface accepts SELECT/WITH statements only, so
  // DuckDB's SHOW and DESCRIBE forms run as subqueries. Aggregates stay
  // wrapped in SELECT * as well: the edge SQLi filter passes that shape and
  // rejects the bare projection.
  const listTablesSql = 'SELECT * FROM (SHOW ALL TABLES)'
  const sampleQueries = isEntityGraph
    ? [
        { label: 'List all tables', sql: listTablesSql },
        { label: 'Preview entity', sql: 'SELECT * FROM Entity LIMIT 10' },
        { label: 'Preview accounts', sql: 'SELECT * FROM Element LIMIT 10' },
        {
          label: 'Preview transactions',
          sql: 'SELECT * FROM Transaction LIMIT 10',
        },
      ]
    : [
        { label: 'List all tables', sql: listTablesSql },
        {
          label: 'Table info',
          sql: selectedTable
            ? `SELECT * FROM (DESCRIBE ${selectedTable.tableName})`
            : listTablesSql,
        },
        {
          label: 'Preview data',
          sql: selectedTable
            ? `SELECT * FROM ${selectedTable.tableName} LIMIT 10`
            : listTablesSql,
        },
        {
          label: 'Row count',
          sql: selectedTable
            ? `SELECT * FROM (SELECT COUNT(*) AS total FROM ${selectedTable.tableName})`
            : listTablesSql,
        },
      ]

  const openIngestModal = () => {
    setIngestError(null)
    setShowIngestModal(true)
  }

  const operationNotices = notices.map(({ id, outcome, message }) => (
    <Alert
      key={id}
      color={NOTICE_COLORS[outcome]}
      icon={HiInformationCircle}
      onDismiss={outcome === 'running' ? undefined : () => dismiss(id)}
    >
      {message}
    </Alert>
  ))

  if (!graphId) {
    return (
      <PageLayout className="space-y-0">
        <Alert color="warning" icon={HiInformationCircle}>
          Please select a graph to manage tables
        </Alert>
      </PageLayout>
    )
  }

  // Simplified view for entity graphs — just query editor + sync button
  if (isEntityGraph) {
    return (
      <PageLayout>
        {/* Header */}
        <PageHeader
          icon={HiTable}
          title="Data Lake"
          subtitle={
            <>
              Query staging tables and sync extensions data.{' '}
              <GuideLink href="/docs/guides/data-lake-and-subgraphs" />
            </>
          }
          actions={
            <Button color="green" onClick={openIngestModal}>
              <HiChip className="mr-2 h-4 w-4" />
              Sync to Graph
            </Button>
          }
        />

        {error && (
          <Alert color="failure" icon={HiInformationCircle}>
            {error}
          </Alert>
        )}
        {operationNotices}

        {/* Sample Queries */}
        <div className="flex flex-wrap gap-2">
          {sampleQueries.map((sample) => (
            <Button
              key={sample.label}
              size="xs"
              color="light"
              onClick={() => setSqlQuery(sample.sql)}
            >
              {sample.label}
            </Button>
          ))}
        </div>

        {/* SQL Editor */}
        <Card>
          <div className="mb-2 flex items-center justify-between">
            <h3 className="text-sm font-medium text-gray-900 dark:text-white">
              SQL Query (DuckDB)
            </h3>
            <Button
              size="sm"
              onClick={executeQuery}
              disabled={loading || !sqlQuery.trim()}
            >
              <HiPlay className="mr-2 h-4 w-4" />
              Execute
            </Button>
          </div>
          <Editor
            height="200px"
            defaultLanguage="sql"
            value={sqlQuery}
            onChange={(value) => setSqlQuery(value || '')}
            theme="robosystems"
            beforeMount={async (monaco) => {
              const { robosystemsTheme } = await import('@/lib/monaco-theme')
              monaco.editor.defineTheme('robosystems', robosystemsTheme)
              monaco.editor.setTheme('robosystems')
            }}
            options={{
              minimap: { enabled: false },
              fontSize: 14,
              lineNumbers: 'on',
              scrollBeyondLastLine: false,
              wordWrap: 'on',
              automaticLayout: true,
              padding: { top: 12, bottom: 12 },
              scrollbar: {
                verticalScrollbarSize: 10,
                horizontalScrollbarSize: 10,
              },
              renderLineHighlight: 'all',
              cursorBlinking: 'smooth',
              cursorSmoothCaretAnimation: 'on',
              smoothScrolling: true,
              fontLigatures: true,
            }}
          />
        </Card>

        {/* Query Results */}
        {loading && (
          <Card>
            <div className="flex items-center justify-center py-8">
              <Spinner />
              <span className="ml-2 text-gray-900 dark:text-white">
                Executing query...
              </span>
            </div>
          </Card>
        )}

        {queryResult && (
          <Card>
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-sm font-medium text-gray-900 dark:text-white">
                Results ({queryResult.rowCount} rows in{' '}
                {queryResult.executionTime}ms)
              </h3>
            </div>
            <div className="overflow-x-auto rounded-lg border border-gray-200 dark:border-gray-700">
              <table className="w-full text-left text-sm text-gray-500 dark:text-gray-400">
                <thead className="bg-gray-50 text-xs text-gray-700 uppercase dark:bg-gray-800 dark:text-gray-400">
                  <tr>
                    {queryResult.columns.map((col) => (
                      <th key={col} className="px-4 py-3 font-medium">
                        <div className="whitespace-nowrap">{col}</div>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {queryResult.rows.map((row, i) => (
                    <tr key={i} className="border-b dark:border-gray-700">
                      {row.map((cell, j) => (
                        <td key={j} className="px-4 py-3">
                          <div
                            className="max-w-[300px] min-w-[120px] truncate text-xs"
                            title={String(cell)}
                          >
                            {cell === null ? (
                              <span className="text-gray-400">NULL</span>
                            ) : typeof cell === 'object' ? (
                              JSON.stringify(cell)
                            ) : (
                              String(cell)
                            )}
                          </div>
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        )}

        {/* Ingest Modal */}
        <Modal
          show={showIngestModal}
          onClose={() => setShowIngestModal(false)}
          size="xl"
        >
          <form
            onSubmit={(e) => {
              e.preventDefault()
              handleIngest()
            }}
          >
            <ModalHeader>Sync Extensions to Graph</ModalHeader>
            <ModalBody>
              <div className="space-y-4">
                {ingestError && (
                  <Alert color="failure" icon={HiInformationCircle}>
                    {ingestError}
                  </Alert>
                )}
                <Alert color="info" icon={HiInformationCircle}>
                  This will sync data from the extensions database into the
                  graph. The operation runs in the background.
                </Alert>

                <div className="space-y-2">
                  <div className="flex items-center space-x-2">
                    <Checkbox
                      id="rebuild-entity"
                      checked={ingestOptions.rebuild}
                      onChange={(e) =>
                        setIngestOptions((prev) => ({
                          ...prev,
                          rebuild: e.target.checked,
                        }))
                      }
                      disabled={ingesting}
                    />
                    <Label htmlFor="rebuild-entity">Rebuild entire graph</Label>
                  </div>
                  <p className="ml-6 text-xs text-gray-500 dark:text-gray-400">
                    Clear all existing data before syncing (use with caution)
                  </p>
                </div>

                <div className="bg-primary-50 dark:bg-primary-900/20 rounded-lg p-3">
                  <p className="text-primary-800 dark:text-primary-200 text-xs">
                    <strong>Note:</strong> Sync may take several minutes
                    depending on data volume. This page shows the outcome while
                    it stays open.
                  </p>
                </div>
              </div>
            </ModalBody>
            <ModalFooter>
              <Button type="submit" color="green" disabled={ingesting}>
                {ingesting ? 'Starting...' : 'Start Sync'}
              </Button>
              <Button
                color="gray"
                onClick={() => setShowIngestModal(false)}
                disabled={ingesting}
              >
                Cancel
              </Button>
            </ModalFooter>
          </form>
        </Modal>
      </PageLayout>
    )
  }

  return (
    <PageLayout>
      {/* Header */}
      <PageHeader
        icon={HiTable}
        title="Data Lake"
        subtitle={
          <>
            {isEntityGraph
              ? 'View staging tables and sync extensions data. '
              : 'Manage staging tables and files. '}
            <GuideLink href="/docs/guides/data-lake-and-subgraphs" />
          </>
        }
        actions={
          <Button
            color="green"
            onClick={openIngestModal}
            disabled={tables.length === 0}
          >
            <HiChip className="mr-2 h-4 w-4" />
            {isEntityGraph ? 'Sync to Graph' : 'Ingest to Graph'}
          </Button>
        }
      />

      {error && (
        <Alert color="failure" icon={HiInformationCircle}>
          {error}
        </Alert>
      )}
      {operationNotices}

      {/* Overview Metrics */}
      <div className="grid grid-cols-2 gap-3 sm:gap-4 md:gap-6 lg:grid-cols-4">
        <Card>
          <div className="space-y-2">
            <div className="text-sm font-medium text-gray-500 dark:text-gray-400">
              Total Tables
            </div>
            <div className="text-2xl font-bold text-gray-900 dark:text-white">
              {tables.length}
            </div>
          </div>
        </Card>

        <Card>
          <div className="space-y-2">
            <div className="text-sm font-medium text-gray-500 dark:text-gray-400">
              Total Rows
            </div>
            <div className="text-2xl font-bold text-gray-900 dark:text-white">
              {tables.reduce((sum, t) => sum + t.rowCount, 0).toLocaleString()}
            </div>
          </div>
        </Card>

        <Card>
          <div className="space-y-2">
            <div className="text-sm font-medium text-gray-500 dark:text-gray-400">
              Total Files
            </div>
            <div className="text-2xl font-bold text-gray-900 dark:text-white">
              {tables.reduce((sum, t) => sum + t.fileCount, 0)}
            </div>
          </div>
        </Card>

        <Card>
          <div className="space-y-2">
            <div className="text-sm font-medium text-gray-500 dark:text-gray-400">
              Storage
            </div>
            <div className="text-2xl font-bold text-gray-900 dark:text-white">
              {formatBytes(
                tables.reduce((sum, t) => sum + t.totalSizeBytes, 0)
              )}
            </div>
          </div>
        </Card>
      </div>

      {/* Tabs */}
      <Tabs
        aria-label="Data Lake tabs"
        variant="underline"
        onActiveTabChange={(tab: number) => setActiveTab(tab)}
      >
        <Tabs.Item title="Browse Tables" icon={HiTable}>
          {/* Mobile/Tablet Dropdown - Show on small/medium screens */}
          <div className="mb-4 lg:hidden">
            <Card>
              <Label
                htmlFor="table-select"
                className="mb-2 block text-sm font-medium text-gray-900 dark:text-white"
              >
                Select Table ({tables.length})
              </Label>
              <Select
                id="table-select"
                value={selectedTable?.tableName || ''}
                onChange={(e) => {
                  const table = tables.find(
                    (t) => t.tableName === e.target.value
                  )
                  if (table) selectTable(table)
                }}
              >
                <option value="">Choose a table...</option>
                {tables.filter((t) => t.rowCount > 0).length > 0 && (
                  <optgroup
                    label={`Active (${tables.filter((t) => t.rowCount > 0).length})`}
                  >
                    {tables
                      .filter((t) => t.rowCount > 0)
                      .map((table) => (
                        <option key={table.tableName} value={table.tableName}>
                          {table.tableName} ({table.rowCount.toLocaleString()}{' '}
                          rows, {table.fileCount} files)
                        </option>
                      ))}
                  </optgroup>
                )}
                {tables.filter((t) => t.rowCount === 0).length > 0 && (
                  <optgroup
                    label={`Empty (${tables.filter((t) => t.rowCount === 0).length})`}
                  >
                    {tables
                      .filter((t) => t.rowCount === 0)
                      .map((table) => (
                        <option key={table.tableName} value={table.tableName}>
                          {table.tableName} (No data)
                        </option>
                      ))}
                  </optgroup>
                )}
              </Select>
            </Card>
          </div>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            {/* Table List Sidebar - Hide on small/medium, show on large screens */}
            <div className="hidden lg:col-span-4 lg:block">
              <Card>
                <h3 className="mb-4 text-lg font-semibold text-gray-900 dark:text-white">
                  Staging Tables ({tables.length})
                </h3>
                {loading && !tables.length ? (
                  <div className="flex justify-center py-8">
                    <Spinner />
                  </div>
                ) : tables.length === 0 ? (
                  <div className="text-center text-gray-500 dark:text-gray-400">
                    {isEntityGraph
                      ? 'No tables found. Sync extensions data to populate staging tables.'
                      : 'No tables found. Upload a file to get started.'}
                  </div>
                ) : (
                  <div className="space-y-4">
                    {/* Active Tables */}
                    {tables.filter((t) => t.rowCount > 0).length > 0 && (
                      <div>
                        <h4 className="mb-2 text-xs font-medium tracking-wider text-gray-500 uppercase dark:text-gray-400">
                          Active ({tables.filter((t) => t.rowCount > 0).length})
                        </h4>
                        <div className="space-y-1">
                          {tables
                            .filter((t) => t.rowCount > 0)
                            .map((table) => (
                              <button
                                key={table.tableName}
                                onClick={() => selectTable(table)}
                                className={`w-full rounded-lg border p-2.5 text-left transition-colors ${
                                  selectedTable?.tableName === table.tableName
                                    ? 'border-primary-500 bg-primary-50 dark:border-primary-600 dark:bg-primary-950'
                                    : 'border-gray-200 hover:bg-gray-50 dark:border-gray-700 dark:hover:bg-gray-800'
                                }`}
                              >
                                <div className="min-w-0 truncate font-medium text-gray-900 dark:text-white">
                                  {table.tableName}
                                </div>
                                <div className="mt-1 flex gap-3 text-xs text-gray-500 dark:text-gray-400">
                                  <span>
                                    {table.rowCount.toLocaleString()} rows
                                  </span>
                                  <span>{table.fileCount} files</span>
                                  <span>
                                    {formatBytes(table.totalSizeBytes)}
                                  </span>
                                </div>
                              </button>
                            ))}
                        </div>
                      </div>
                    )}

                    {/* Empty Tables */}
                    {tables.filter((t) => t.rowCount === 0).length > 0 && (
                      <div>
                        <h4 className="mb-2 text-xs font-medium tracking-wider text-gray-500 uppercase dark:text-gray-400">
                          Empty ({tables.filter((t) => t.rowCount === 0).length}
                          )
                        </h4>
                        <div className="space-y-1">
                          {tables
                            .filter((t) => t.rowCount === 0)
                            .slice(0, 5)
                            .map((table) => (
                              <button
                                key={table.tableName}
                                onClick={() => selectTable(table)}
                                className={`w-full rounded-lg border p-2.5 text-left transition-colors ${
                                  selectedTable?.tableName === table.tableName
                                    ? 'border-gray-300 bg-gray-100 dark:border-gray-600 dark:bg-gray-800'
                                    : 'border-gray-200 hover:bg-gray-50 dark:border-gray-700 dark:hover:bg-gray-800'
                                }`}
                              >
                                <div className="font-medium text-gray-500 dark:text-gray-400">
                                  {table.tableName}
                                </div>
                                <div className="mt-1 text-xs text-gray-400 dark:text-gray-500">
                                  No data
                                </div>
                              </button>
                            ))}
                          {tables.filter((t) => t.rowCount === 0).length >
                            5 && (
                            <div className="pt-1 text-center text-xs text-gray-400 dark:text-gray-500">
                              +{' '}
                              {tables.filter((t) => t.rowCount === 0).length -
                                5}{' '}
                              more
                            </div>
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </Card>
            </div>

            {/* Table Details - Full width on mobile/tablet, col-span-8 on large */}
            <div className="col-span-1 lg:col-span-8">
              {selectedTable ? (
                <div className="space-y-4">
                  {/* Compact Stats */}
                  <Card>
                    <div className="mb-3 text-lg font-semibold text-gray-900 dark:text-white">
                      {selectedTable.tableName}
                    </div>
                    <div className="flex gap-3">
                      <div className="flex-1 rounded-lg bg-gray-50 p-3 dark:bg-zinc-800">
                        <div className="text-sm text-gray-500 dark:text-gray-400">
                          Rows
                        </div>
                        <div className="text-xl font-bold text-gray-900 dark:text-white">
                          {selectedTable.rowCount.toLocaleString()}
                        </div>
                      </div>
                      <div className="flex-1 rounded-lg bg-gray-50 p-3 dark:bg-zinc-800">
                        <div className="text-sm text-gray-500 dark:text-gray-400">
                          Files
                        </div>
                        <div className="text-xl font-bold text-gray-900 dark:text-white">
                          {selectedTable.fileCount}
                        </div>
                      </div>
                      <div className="flex-1 rounded-lg bg-gray-50 p-3 dark:bg-zinc-800">
                        <div className="text-sm text-gray-500 dark:text-gray-400">
                          Size
                        </div>
                        <div className="text-xl font-bold text-gray-900 dark:text-white">
                          {formatBytes(selectedTable.totalSizeBytes)}
                        </div>
                      </div>
                    </div>
                  </Card>

                  {/* Data Preview */}
                  {selectedTable.rowCount > 0 && (
                    <Card>
                      <div className="mb-3 flex items-center justify-between">
                        <h4 className="font-medium text-gray-900 dark:text-white">
                          Data Preview
                        </h4>
                        <Button
                          size="xs"
                          color="light"
                          onClick={() => {
                            const query = `SELECT * FROM ${selectedTable.tableName} LIMIT 10`
                            setSqlQuery(query)
                            setTimeout(() => {
                              setActiveTab(1)
                              const tabs =
                                document.querySelectorAll('[role="tab"]')
                              const queryTab = Array.from(tabs).find((t) =>
                                t.textContent?.includes('Query Tables')
                              )
                              if (queryTab instanceof HTMLElement) {
                                queryTab.click()
                              }
                            }, 0)
                          }}
                        >
                          <HiPlay className="mr-1 h-3 w-3" />
                          Query Table
                        </Button>
                      </div>
                      {loadingPreview ? (
                        <div className="flex justify-center py-8">
                          <Spinner size="sm" />
                        </div>
                      ) : tablePreview && tablePreview.rows.length > 0 ? (
                        <>
                          <div className="overflow-x-auto rounded-lg border border-gray-200 dark:border-gray-700">
                            <table className="w-full text-left text-sm text-gray-500 dark:text-gray-400">
                              <thead className="bg-gray-50 text-xs text-gray-700 uppercase dark:bg-gray-800 dark:text-gray-400">
                                <tr>
                                  {tablePreview.columns.map((col) => (
                                    <th
                                      key={col}
                                      className="px-4 py-3 font-medium"
                                    >
                                      <div className="whitespace-nowrap">
                                        {col}
                                      </div>
                                    </th>
                                  ))}
                                </tr>
                              </thead>
                              <tbody>
                                {tablePreview.rows.slice(0, 5).map((row, i) => (
                                  <tr
                                    key={i}
                                    className="border-b dark:border-gray-700"
                                  >
                                    {row.map((cell, j) => (
                                      <td key={j} className="px-4 py-3">
                                        <div
                                          className="max-w-[300px] min-w-[120px] truncate text-xs"
                                          title={String(cell)}
                                        >
                                          {cell === null ? (
                                            <span className="text-gray-400">
                                              NULL
                                            </span>
                                          ) : typeof cell === 'object' ? (
                                            JSON.stringify(cell)
                                          ) : (
                                            String(cell)
                                          )}
                                        </div>
                                      </td>
                                    ))}
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>
                          <div className="mt-3 text-center text-xs text-gray-500 dark:text-gray-400">
                            Showing{' '}
                            {Math.min(5, tablePreview?.rows.length || 0)} of{' '}
                            {selectedTable.rowCount.toLocaleString()} rows
                          </div>
                        </>
                      ) : (
                        <div className="py-8 text-center text-sm text-gray-500 dark:text-gray-400">
                          No data available
                        </div>
                      )}
                    </Card>
                  )}

                  {/* Files — hidden for entity graphs (data comes from extensions DB) */}
                  {!isEntityGraph && (
                    <Card>
                      <div className="mb-3 flex items-center justify-between">
                        <h4 className="font-medium text-gray-900 dark:text-white">
                          Files ({tableFiles.length})
                        </h4>
                        <Button
                          size="sm"
                          color="blue"
                          onClick={() => {
                            setUseExistingTable(true)
                            setSelectedExistingTable(selectedTable.tableName)
                            setUploadError(null)
                            setShowUploadModal(true)
                          }}
                        >
                          <HiCloudUpload className="mr-2 h-4 w-4" />
                          Upload File
                        </Button>
                      </div>
                      {tableFiles.length === 0 ? (
                        <div className="py-8 text-center text-sm text-gray-500 dark:text-gray-400">
                          No files in this table
                        </div>
                      ) : (
                        <div className="overflow-x-auto rounded-lg border border-gray-200 dark:border-gray-700">
                          <table className="w-full text-left text-sm text-gray-500 dark:text-gray-400">
                            <thead className="bg-gray-50 text-xs text-gray-700 uppercase dark:bg-gray-800 dark:text-gray-400">
                              <tr>
                                <th className="px-4 py-3 font-medium">
                                  <div className="whitespace-nowrap">
                                    File Name
                                  </div>
                                </th>
                                <th className="hidden px-4 py-3 font-medium sm:table-cell">
                                  <div className="whitespace-nowrap">Rows</div>
                                </th>
                                <th className="hidden px-4 py-3 font-medium sm:table-cell">
                                  <div className="whitespace-nowrap">Size</div>
                                </th>
                                <th className="hidden px-4 py-3 font-medium md:table-cell">
                                  <div className="whitespace-nowrap">
                                    Status
                                  </div>
                                </th>
                                <th className="hidden px-4 py-3 font-medium md:table-cell">
                                  <div className="whitespace-nowrap">
                                    Uploaded
                                  </div>
                                </th>
                                <th className="px-4 py-3 font-medium">
                                  <div className="whitespace-nowrap">
                                    Actions
                                  </div>
                                </th>
                              </tr>
                            </thead>
                            <tbody>
                              {tableFiles.map((file) => (
                                <tr
                                  key={file.file_id}
                                  className="border-b dark:border-gray-700"
                                >
                                  <td className="px-4 py-3">
                                    <div
                                      className="max-w-[200px] truncate"
                                      title={file.file_name}
                                    >
                                      {file.file_name}
                                    </div>
                                  </td>
                                  <td className="hidden px-4 py-3 sm:table-cell">
                                    {file.row_count?.toLocaleString() || 'N/A'}
                                  </td>
                                  <td className="hidden px-4 py-3 sm:table-cell">
                                    {formatBytes(file.size_bytes || 0)}
                                  </td>
                                  <td className="hidden px-4 py-3 md:table-cell">
                                    <Badge
                                      color={
                                        file.upload_status === 'uploaded'
                                          ? 'success'
                                          : file.upload_status === 'failed'
                                            ? 'failure'
                                            : 'warning'
                                      }
                                    >
                                      {file.upload_status}
                                    </Badge>
                                  </td>
                                  <td className="hidden px-4 py-3 md:table-cell">
                                    {new Date(
                                      file.created_at
                                    ).toLocaleDateString()}
                                  </td>
                                  <td className="px-4 py-3">
                                    <Button
                                      size="xs"
                                      color="failure"
                                      onClick={() => {
                                        setFileToDelete(file)
                                        setDeleteError(null)
                                        setShowDeleteModal(true)
                                      }}
                                      title="Delete file"
                                    >
                                      <HiTrash className="h-4 w-4" />
                                    </Button>
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      )}
                    </Card>
                  )}
                </div>
              ) : (
                <Card>
                  <EmptyState
                    icon={HiDatabase}
                    title="Select a table to view details"
                  />
                </Card>
              )}
            </div>
          </div>
        </Tabs.Item>

        <Tabs.Item title="Query Tables" icon={HiPlay}>
          <div className="space-y-4">
            {/* Sample Queries */}
            <div className="flex gap-2">
              {sampleQueries.map((sample) => (
                <Button
                  key={sample.label}
                  size="xs"
                  color="light"
                  onClick={() => setSqlQuery(sample.sql)}
                >
                  {sample.label}
                </Button>
              ))}
            </div>

            {/* SQL Editor */}
            <Card>
              <div className="mb-2 flex items-center justify-between">
                <h3 className="text-sm font-medium text-gray-900 dark:text-white">
                  SQL Query (DuckDB)
                </h3>
                <Button
                  size="sm"
                  onClick={executeQuery}
                  disabled={loading || !sqlQuery.trim()}
                >
                  <HiPlay className="mr-2 h-4 w-4" />
                  Execute
                </Button>
              </div>
              <Editor
                height="200px"
                defaultLanguage="sql"
                value={sqlQuery}
                onChange={(value) => setSqlQuery(value || '')}
                theme="robosystems"
                beforeMount={async (monaco) => {
                  const { robosystemsTheme } =
                    await import('@/lib/monaco-theme')
                  monaco.editor.defineTheme('robosystems', robosystemsTheme)
                  monaco.editor.setTheme('robosystems')
                }}
                options={{
                  minimap: { enabled: false },
                  fontSize: 14,
                  lineNumbers: 'on',
                  scrollBeyondLastLine: false,
                  wordWrap: 'on',
                  automaticLayout: true,
                  padding: { top: 12, bottom: 12 },
                  scrollbar: {
                    verticalScrollbarSize: 10,
                    horizontalScrollbarSize: 10,
                  },
                  renderLineHighlight: 'all',
                  cursorBlinking: 'smooth',
                  cursorSmoothCaretAnimation: 'on',
                  smoothScrolling: true,
                  fontLigatures: true,
                }}
              />
            </Card>

            {/* Query Results */}
            {loading && (
              <Card>
                <div className="flex items-center justify-center py-8">
                  <Spinner />
                  <span className="ml-2 text-gray-900 dark:text-white">
                    Executing query...
                  </span>
                </div>
              </Card>
            )}

            {queryResult && (
              <Card>
                <div className="mb-4 flex items-center justify-between">
                  <h3 className="text-sm font-medium text-gray-900 dark:text-white">
                    Results ({queryResult.rowCount} rows in{' '}
                    {queryResult.executionTime}ms)
                  </h3>
                </div>
                <div className="overflow-x-auto rounded-lg border border-gray-200 dark:border-gray-700">
                  <table className="w-full text-left text-sm text-gray-500 dark:text-gray-400">
                    <thead className="bg-gray-50 text-xs text-gray-700 uppercase dark:bg-gray-800 dark:text-gray-400">
                      <tr>
                        {queryResult.columns.map((col) => (
                          <th key={col} className="px-4 py-3 font-medium">
                            <div className="whitespace-nowrap">{col}</div>
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {queryResult.rows.map((row, i) => (
                        <tr key={i} className="border-b dark:border-gray-700">
                          {row.map((cell, j) => (
                            <td key={j} className="px-4 py-3">
                              <div
                                className="max-w-[300px] min-w-[120px] truncate text-xs"
                                title={String(cell)}
                              >
                                {cell === null ? (
                                  <span className="text-gray-400">NULL</span>
                                ) : typeof cell === 'object' ? (
                                  JSON.stringify(cell)
                                ) : (
                                  String(cell)
                                )}
                              </div>
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </Card>
            )}
          </div>
        </Tabs.Item>
      </Tabs>

      {/* Upload Modal */}
      <Modal
        show={showUploadModal}
        onClose={() => setShowUploadModal(false)}
        size="xl"
      >
        <form
          onSubmit={(e) => {
            e.preventDefault()
            handleUpload()
          }}
        >
          <ModalHeader>Upload Parquet File</ModalHeader>
          <ModalBody>
            <div className="space-y-4">
              {uploadError && <Alert color="failure">{uploadError}</Alert>}
              <Alert color="info" icon={HiInformationCircle}>
                Upload Parquet files to staging tables. Files in the same table
                will be merged for querying and ingestion.
              </Alert>

              <div>
                <Label htmlFor="fileInput">Parquet File</Label>
                <input
                  id="fileInput"
                  type="file"
                  accept=".parquet"
                  onChange={(e) => setUploadFile(e.target.files?.[0] || null)}
                  className="block w-full cursor-pointer rounded-lg border border-gray-300 bg-gray-50 text-sm text-gray-900 focus:outline-none dark:border-gray-600 dark:bg-gray-700 dark:text-gray-400 dark:placeholder-gray-400"
                  disabled={uploading}
                  required
                />
              </div>

              {selectedExistingTable ? (
                <div>
                  <Label>Target Table</Label>
                  <div className="rounded-lg border border-gray-300 bg-gray-50 p-3 dark:border-gray-600 dark:bg-gray-700">
                    <p className="font-medium text-gray-900 dark:text-white">
                      {selectedExistingTable}
                    </p>
                    <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">
                      File will be added to this table
                    </p>
                  </div>
                </div>
              ) : (
                <>
                  <div className="space-y-2">
                    <div className="flex items-center space-x-2">
                      <Checkbox
                        id="useExisting"
                        checked={useExistingTable}
                        onChange={(e) => {
                          setUseExistingTable(e.target.checked)
                          if (!e.target.checked) setSelectedExistingTable('')
                        }}
                        disabled={uploading || tables.length === 0}
                      />
                      <Label htmlFor="useExisting">Add to existing table</Label>
                    </div>
                    <p className="ml-6 text-xs text-gray-500 dark:text-gray-400">
                      Append to an existing table or create a new one
                    </p>
                  </div>

                  {useExistingTable ? (
                    <div>
                      <Label htmlFor="tableSelect">Select Table</Label>
                      <Select
                        id="tableSelect"
                        value={selectedExistingTable}
                        onChange={(e) =>
                          setSelectedExistingTable(e.target.value)
                        }
                        disabled={uploading}
                        required
                      >
                        <option value="">Choose a table...</option>
                        {tables.map((table) => (
                          <option key={table.tableName} value={table.tableName}>
                            {table.tableName} ({table.fileCount} files,{' '}
                            {table.rowCount.toLocaleString()} rows)
                          </option>
                        ))}
                      </Select>
                    </div>
                  ) : (
                    <div>
                      <Label htmlFor="tableName">New Table Name</Label>
                      <TextInput
                        id="tableName"
                        placeholder="e.g., companies, transactions"
                        value={tableName}
                        onChange={(e) => setTableName(e.target.value)}
                        disabled={uploading}
                        required
                      />
                      <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">
                        Enter a name for the new staging table
                      </p>
                    </div>
                  )}
                </>
              )}
            </div>
          </ModalBody>
          <ModalFooter>
            <Button
              type="submit"
              color="blue"
              disabled={
                uploading ||
                !uploadFile ||
                (useExistingTable ? !selectedExistingTable : !tableName.trim())
              }
            >
              {uploading ? 'Uploading...' : 'Upload File'}
            </Button>
            <Button
              color="gray"
              onClick={() => setShowUploadModal(false)}
              disabled={uploading}
            >
              Cancel
            </Button>
          </ModalFooter>
        </form>
      </Modal>

      {/* Ingest Modal */}
      <Modal
        show={showIngestModal}
        onClose={() => setShowIngestModal(false)}
        size="xl"
      >
        <form
          onSubmit={(e) => {
            e.preventDefault()
            handleIngest()
          }}
        >
          <ModalHeader>
            {isEntityGraph
              ? 'Sync Extensions to Graph'
              : 'Ingest Tables to Graph'}
          </ModalHeader>
          <ModalBody>
            <div className="space-y-4">
              {ingestError && (
                <Alert color="failure" icon={HiInformationCircle}>
                  {ingestError}
                </Alert>
              )}
              <Alert color="info" icon={HiInformationCircle}>
                {isEntityGraph
                  ? 'This will sync data from the extensions database into the graph. The operation runs in the background.'
                  : 'This will load all staging tables into the graph database. The operation runs in the background.'}
              </Alert>

              <div className="space-y-2">
                <div className="flex items-center space-x-2">
                  <Checkbox
                    id="rebuild"
                    checked={ingestOptions.rebuild}
                    onChange={(e) =>
                      setIngestOptions((prev) => ({
                        ...prev,
                        rebuild: e.target.checked,
                      }))
                    }
                    disabled={ingesting}
                  />
                  <Label htmlFor="rebuild">Rebuild entire graph</Label>
                </div>
                <p className="ml-6 text-xs text-gray-500 dark:text-gray-400">
                  Clear all existing data before ingesting (use with caution)
                </p>
              </div>

              <div className="bg-primary-50 dark:bg-primary-900/20 rounded-lg p-3">
                <p className="text-primary-800 dark:text-primary-200 text-xs">
                  <strong>Note:</strong> {isEntityGraph ? 'Sync' : 'Ingestion'}{' '}
                  may take several minutes depending on data volume. This page
                  shows the outcome while it stays open.
                </p>
              </div>
            </div>
          </ModalBody>
          <ModalFooter>
            <Button type="submit" color="green" disabled={ingesting}>
              {ingesting
                ? 'Starting...'
                : isEntityGraph
                  ? 'Start Sync'
                  : 'Start Ingestion'}
            </Button>
            <Button
              color="gray"
              onClick={() => setShowIngestModal(false)}
              disabled={ingesting}
            >
              Cancel
            </Button>
          </ModalFooter>
        </form>
      </Modal>

      {/* Delete File Modal */}
      <ConfirmModal
        show={showDeleteModal}
        onClose={() => {
          setShowDeleteModal(false)
          setFileToDelete(null)
          setDeleteError(null)
        }}
        onConfirm={handleDeleteFile}
        loading={deleting}
        title="Delete File"
        confirmLabel="Delete File"
      >
        <div className="space-y-4">
          <div className="rounded-lg bg-red-50 p-3 dark:bg-red-900/30">
            <p className="text-sm text-red-800 dark:text-red-300">
              <strong>⚠️ Warning:</strong> This action cannot be undone. The
              file is removed and its rows leave the staging table. The graph
              keeps them until it is rebuilt.
            </p>
          </div>

          {fileToDelete && (
            <div>
              <Label className="mb-2 block text-sm font-medium text-gray-900 dark:text-white">
                File Details
              </Label>
              <div className="space-y-2 rounded-lg border border-zinc-200 bg-zinc-50 p-3 dark:border-zinc-700 dark:bg-zinc-800">
                <div className="flex justify-between">
                  <span className="text-sm font-medium text-zinc-500 dark:text-zinc-400">
                    Name:
                  </span>
                  <span className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                    {fileToDelete.file_name}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-sm font-medium text-zinc-500 dark:text-zinc-400">
                    Rows:
                  </span>
                  <span className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                    {fileToDelete.row_count?.toLocaleString() || 'N/A'}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-sm font-medium text-zinc-500 dark:text-zinc-400">
                    Size:
                  </span>
                  <span className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                    {formatBytes(fileToDelete.size_bytes || 0)}
                  </span>
                </div>
              </div>
            </div>
          )}

          {deleteError && (
            <Alert color="failure" icon={HiInformationCircle}>
              {deleteError}
            </Alert>
          )}
        </div>
      </ConfirmModal>
    </PageLayout>
  )
}
