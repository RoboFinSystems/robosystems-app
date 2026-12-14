'use client'

import { GuideLink } from '@/components/docs/GuideLink'
import type {
  DocumentDetailResponse,
  DocumentListItem,
} from '@robosystems/client'
import {
  deleteDocument,
  getDocument,
  getDocumentFile,
  indexDocument,
  listDocuments,
} from '@robosystems/client'
import {
  ConfirmModal,
  EmptyState,
  LoadingState,
  MarkdownProse,
  PageHeader,
  PageLayout,
  useGraphContext,
  useIsRepository,
} from '@robosystems/core'
import { useToast } from '@robosystems/core/hooks/use-toast'
import {
  Badge,
  Button,
  Card,
  Label,
  Spinner,
  Tooltip,
} from '@robosystems/core/ui'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  HiArrowLeft,
  HiDocumentAdd,
  HiDocumentText,
  HiExclamation,
  HiPencil,
  HiPlus,
  HiRefresh,
  HiTrash,
} from 'react-icons/hi'

import type { DocumentFormValues } from './components/DocumentEditorModal'
import { DocumentEditorModal } from './components/DocumentEditorModal'
import { DocumentFilePanel } from './components/DocumentFilePanel'

// Text documents are edited in place; a stored file never changes, so it can
// only be downloaded or deleted.
const TEXT_SOURCE_TYPE = 'uploaded_doc'
const FILE_SOURCE_TYPE = 'uploaded_file'

function isDeletable(sourceType: string): boolean {
  return sourceType === TEXT_SOURCE_TYPE || sourceType === FILE_SOURCE_TYPE
}

/**
 * The open document as the delete confirm takes it. Built from the detail
 * itself, so deleting from the viewer never depends on the document also
 * being in the loaded list.
 */
function asListItem(doc: DocumentDetailResponse): DocumentListItem {
  return {
    id: doc.id,
    document_title: doc.title,
    section_count: doc.sections_indexed,
    source_type: doc.source_type,
    folder: doc.folder,
    tags: doc.tags,
    file: doc.file,
    created_at: doc.created_at,
    updated_at: doc.updated_at,
  }
}

/** The API's `detail` when it sent one, so a refusal reads as a sentence. */
function errorMessage(error: unknown, fallback: string): string {
  const detail = (error as { detail?: unknown } | null)?.detail
  if (typeof detail === 'string' && detail) return detail
  return error ? JSON.stringify(error) : fallback
}

// --- Source Type Badge ---

function SourceBadge({ sourceType }: { sourceType: string }) {
  const colors: Record<string, string> = {
    uploaded_doc: 'info',
    uploaded_file: 'indigo',
    memory: 'purple',
    xbrl_textblock: 'success',
    narrative_section: 'success',
    ixbrl_disclosure: 'success',
    connection_doc: 'warning',
  }
  const labels: Record<string, string> = {
    uploaded_doc: 'Uploaded',
    uploaded_file: 'File',
    memory: 'Memory',
    xbrl_textblock: 'XBRL',
    narrative_section: 'Narrative',
    ixbrl_disclosure: 'iXBRL',
    connection_doc: 'Connection',
  }
  return (
    <Badge color={colors[sourceType] || 'gray'} size="sm">
      {labels[sourceType] || sourceType}
    </Badge>
  )
}

/** Create/edit happens in a modal over whichever view is active. */
type EditorState = { open: boolean; doc?: DocumentDetailResponse }

// --- Main Component ---

export function DocumentsPageContent() {
  const { state: graphState } = useGraphContext()
  const selectedGraphId = graphState.currentGraphId
  const { isRepository } = useIsRepository()
  const { showSuccess, showError, ToastContainer } = useToast()

  // Document list state
  const [documents, setDocuments] = useState<DocumentListItem[]>([])
  const [totalDocuments, setTotalDocuments] = useState(0)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  // Detail (viewer) state
  const [selectedDoc, setSelectedDoc] = useState<DocumentDetailResponse | null>(
    null
  )
  const [detailLoading, setDetailLoading] = useState(false)
  const [downloading, setDownloading] = useState(false)

  // Editor modal state
  const [editor, setEditor] = useState<EditorState>({ open: false })
  const [saving, setSaving] = useState(false)

  // Delete confirm state
  const [showDeleteModal, setShowDeleteModal] = useState(false)
  const [deleteTarget, setDeleteTarget] = useState<DocumentListItem | null>(
    null
  )
  const [deleting, setDeleting] = useState(false)

  // --- Computed ---

  const isInDetailView = selectedDoc !== null || detailLoading
  const canEdit = !isRepository && selectedDoc?.source_type === TEXT_SOURCE_TYPE
  const canDelete =
    !isRepository &&
    selectedDoc !== null &&
    isDeletable(selectedDoc.source_type)
  // The API refuses to delete a document a live event cites as its evidence;
  // say so here rather than offer a button that can only fail.
  const citedBy = selectedDoc?.evidence_for ?? []

  // Suggestions come from the already-loaded document list.
  const folderSuggestions = useMemo(
    () =>
      Array.from(
        new Set(
          documents.map((d) => d.folder).filter((f): f is string => Boolean(f))
        )
      ),
    [documents]
  )
  const tagSuggestions = useMemo(
    () => Array.from(new Set(documents.flatMap((d) => d.tags ?? []))),
    [documents]
  )

  // --- Data Fetching ---

  // The graph a request was issued for, readable from inside an in-flight call
  // so a response that arrives after a graph switch can be dropped.
  const loadedGraphIdRef = useRef(selectedGraphId)
  useEffect(() => {
    loadedGraphIdRef.current = selectedGraphId
  }, [selectedGraphId])

  // Documents are per-graph rows, so every id here belongs to the graph it was
  // read from. Carrying a selection across a switch pointed the viewer, the
  // editor and the delete confirm at ids the new graph does not contain — the
  // API scopes each id to its graph, so those requests fail rather than touch
  // the wrong record, but the user saw another graph's document and got an
  // unexplained error on save or delete.
  useEffect(() => {
    setSelectedDoc(null)
    setDetailLoading(false)
    setEditor({ open: false })
    setShowDeleteModal(false)
    setDeleteTarget(null)
    setDocuments([])
    setTotalDocuments(0)
    setError(null)
  }, [selectedGraphId])

  const fetchDocuments = useCallback(
    async (showSpinner = false) => {
      if (!selectedGraphId) {
        setLoading(false)
        return
      }

      try {
        if (showSpinner) setLoading(true)
        setError(null)

        const response = await listDocuments({
          path: { graph_id: selectedGraphId },
        })

        if (loadedGraphIdRef.current !== selectedGraphId) return

        if (!response.data) {
          throw new Error('Failed to fetch documents')
        }

        setDocuments(response.data.documents || [])
        setTotalDocuments(response.data.total || 0)
      } catch (err) {
        if (loadedGraphIdRef.current !== selectedGraphId) return
        const msg =
          err instanceof Error ? err.message : 'Failed to load documents'
        setError(msg)
        showError(msg, 8000)
      } finally {
        if (loadedGraphIdRef.current === selectedGraphId) setLoading(false)
      }
    },
    [selectedGraphId, showError]
  )

  useEffect(() => {
    fetchDocuments(true)
  }, [fetchDocuments])

  // --- Navigation ---

  const goBackToList = () => {
    setSelectedDoc(null)
  }

  const fetchDocumentDetail = async (
    documentId: string
  ): Promise<DocumentDetailResponse | null> => {
    if (!selectedGraphId) return null
    try {
      const response = await getDocument({
        path: { graph_id: selectedGraphId, document_id: documentId },
      })
      // The read was issued against a graph that is no longer selected; its
      // result must not open a viewer or seed the editor under the new one.
      if (loadedGraphIdRef.current !== selectedGraphId) return null
      if (!response.data) {
        throw new Error('Failed to load document')
      }
      return response.data
    } catch (err) {
      if (loadedGraphIdRef.current !== selectedGraphId) return null
      const msg = err instanceof Error ? err.message : 'Failed to load document'
      showError(msg, 5000)
      return null
    }
  }

  const handleSelectDocument = async (doc: DocumentListItem) => {
    setDetailLoading(true)
    const detail = await fetchDocumentDetail(doc.id)
    if (detail) {
      setSelectedDoc(detail)
    }
    setDetailLoading(false)
  }

  // --- File download ---

  const handleDownload = async () => {
    if (!selectedGraphId || !selectedDoc) return
    try {
      setDownloading(true)
      const response = await getDocumentFile({
        path: { graph_id: selectedGraphId, document_id: selectedDoc.id },
      })
      if (!response.data?.download_url) {
        throw new Error(errorMessage(response.error, 'Download failed'))
      }
      window.location.assign(response.data.download_url)
    } catch (err) {
      showError(err instanceof Error ? err.message : 'Download failed', 8000)
    } finally {
      setDownloading(false)
    }
  }

  // --- Editor entry points ---

  const handleNewDocument = () => {
    setEditor({ open: true })
  }

  const handleEditFromList = async (doc: DocumentListItem) => {
    const detail = await fetchDocumentDetail(doc.id)
    if (detail) {
      setEditor({ open: true, doc: detail })
    }
  }

  // --- Save Handler (create or update) ---

  const handleSave = async (values: DocumentFormValues) => {
    if (!selectedGraphId) return
    const editingDoc = editor.doc

    try {
      setSaving(true)

      const response = await indexDocument({
        path: { graph_id: selectedGraphId },
        body: {
          ...(editingDoc ? { document_id: editingDoc.id } : {}),
          title: values.title,
          content: values.content,
          tags: values.tags.length > 0 ? values.tags : null,
          folder: values.folder || null,
        },
      })

      if (!response.data) {
        throw new Error(
          response.error ? JSON.stringify(response.error) : 'Save failed'
        )
      }

      const result = (response.data as any).result
      showSuccess(
        `${editingDoc ? 'Saved' : 'Created'} "${values.title}" (${result.sections_indexed} sections)`,
        5000
      )
      setEditor({ open: false })

      // Show the created document, or refresh the open detail view.
      if (!editingDoc) {
        const created = await fetchDocumentDetail(result.id)
        if (created) setSelectedDoc(created)
      } else if (selectedDoc?.id === editingDoc.id) {
        const refreshed = await fetchDocumentDetail(editingDoc.id)
        if (refreshed) setSelectedDoc(refreshed)
      }

      fetchDocuments()
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Save failed'
      showError(msg, 8000)
    } finally {
      setSaving(false)
    }
  }

  // --- Delete Handler ---

  const handleDelete = async () => {
    if (!selectedGraphId || !deleteTarget) return

    try {
      setDeleting(true)

      const response = await deleteDocument({
        path: { graph_id: selectedGraphId },
        body: { document_id: deleteTarget.id },
      })

      if (response.data) {
        showSuccess(`Deleted "${deleteTarget.document_title}"`, 5000)
        setShowDeleteModal(false)
        setDeleteTarget(null)

        if (selectedDoc?.id === deleteTarget.id) {
          setSelectedDoc(null)
        }

        fetchDocuments()
      } else if (response.error) {
        throw new Error(errorMessage(response.error, 'Delete failed'))
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Delete failed'
      showError(msg, 8000)
    } finally {
      setDeleting(false)
    }
  }

  // --- Editor Modal (rendered in both list and detail views) ---

  const editorModal = (
    <DocumentEditorModal
      show={editor.open}
      initial={editor.doc}
      saving={saving}
      folderSuggestions={folderSuggestions}
      tagSuggestions={tagSuggestions}
      onSubmit={handleSave}
      onClose={() => setEditor({ open: false })}
    />
  )

  // --- Loading State ---

  if (loading) {
    return (
      <PageLayout>
        <LoadingState message="Loading documents..." />
      </PageLayout>
    )
  }

  // --- No Graph Selected ---

  if (!selectedGraphId) {
    return (
      <PageLayout>
        <Card>
          <EmptyState
            icon={HiDocumentText}
            title="No graph selected"
            description="Please select a graph to manage your knowledge base."
          />
        </Card>
      </PageLayout>
    )
  }

  // --- Error State ---

  if (error) {
    return (
      <PageLayout>
        <Card>
          <div className="py-12 text-center">
            <HiExclamation className="mx-auto h-12 w-12 text-red-400" />
            <h3 className="mt-2 text-sm font-medium text-gray-900 dark:text-white">
              Error loading documents
            </h3>
            <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
              {error}
            </p>
            <Button
              onClick={() => fetchDocuments(true)}
              className="mx-auto mt-4"
            >
              <HiRefresh className="mr-2 h-4 w-4" />
              Retry
            </Button>
          </div>
        </Card>
      </PageLayout>
    )
  }

  // --- Document Detail (Viewer) View ---

  if (isInDetailView) {
    return (
      <div className="mx-auto flex h-[calc(100vh-64px)] max-w-7xl flex-col gap-4 overflow-hidden p-6">
        {/* Header */}
        <div className="flex items-center justify-between gap-4">
          <div className="flex min-w-0 flex-1 items-center gap-3">
            <Button
              size="sm"
              color="gray"
              onClick={goBackToList}
              className="flex-shrink-0"
            >
              <HiArrowLeft className="mr-1 h-4 w-4" />
              Back
            </Button>
            <h1 className="min-w-0 flex-1 text-2xl font-bold text-gray-900 dark:text-white">
              {selectedDoc?.title || ''}
            </h1>
          </div>
          {selectedDoc && (canEdit || canDelete) && (
            <div className="flex flex-shrink-0 items-center gap-2">
              {canEdit && (
                <Button
                  size="sm"
                  color="gray"
                  onClick={() => setEditor({ open: true, doc: selectedDoc })}
                >
                  <HiPencil className="mr-1 h-4 w-4" />
                  Edit
                </Button>
              )}
              {canDelete && (
                <Tooltip
                  content={
                    citedBy.length > 0
                      ? `Evidence for ${citedBy.length} event${citedBy.length !== 1 ? 's' : ''} on the books. Point ${citedBy.length !== 1 ? 'them' : 'it'} at another document, or void ${citedBy.length !== 1 ? 'them' : 'it'}, first.`
                      : 'Delete'
                  }
                >
                  <Button
                    size="sm"
                    color="gray"
                    disabled={citedBy.length > 0}
                    onClick={() => {
                      setDeleteTarget(asListItem(selectedDoc))
                      setShowDeleteModal(true)
                    }}
                  >
                    <HiTrash className="mr-1 h-4 w-4 text-red-500" />
                    Delete
                  </Button>
                </Tooltip>
              )}
            </div>
          )}
        </div>

        {/* Properties Bar */}
        {selectedDoc && (
          <div className="space-y-2 rounded-lg border border-gray-200 bg-gray-50 px-4 py-3 dark:border-gray-700 dark:bg-zinc-800/50">
            {/* Row 1: Folder */}
            <div className="flex items-center gap-4">
              <span className="w-12 flex-shrink-0 text-xs text-gray-500 dark:text-gray-400">
                Folder
              </span>
              {selectedDoc.folder ? (
                <Badge color="gray" size="sm">
                  {selectedDoc.folder}
                </Badge>
              ) : (
                <span className="text-xs text-gray-400">none</span>
              )}
              <div className="flex-1" />
              <SourceBadge sourceType={selectedDoc.source_type} />
              {!selectedDoc.file && (
                <span className="text-xs text-gray-500 dark:text-gray-400">
                  {selectedDoc.sections_indexed} section
                  {selectedDoc.sections_indexed !== 1 ? 's' : ''}
                </span>
              )}
            </div>
            {/* Row 2: Tags */}
            <div className="flex flex-wrap items-center gap-4">
              <span className="w-12 flex-shrink-0 text-xs text-gray-500 dark:text-gray-400">
                Tags
              </span>
              {selectedDoc.tags && selectedDoc.tags.length > 0 ? (
                selectedDoc.tags.map((tag) => (
                  <Badge
                    key={tag}
                    color="gray"
                    size="sm"
                    className="whitespace-nowrap"
                  >
                    {tag}
                  </Badge>
                ))
              ) : (
                <span className="text-xs text-gray-400">none</span>
              )}
            </div>
          </div>
        )}

        {/* Content Area */}
        <Card className="min-h-0 flex-1">
          {detailLoading ? (
            <div className="flex h-full items-center justify-center">
              <Spinner size="lg" />
            </div>
          ) : selectedDoc?.file && selectedGraphId ? (
            <div className="h-full overflow-y-auto">
              <DocumentFilePanel
                graphId={selectedGraphId}
                documentId={selectedDoc.id}
                file={selectedDoc.file}
                evidenceFor={citedBy}
                downloading={downloading}
                onDownload={handleDownload}
              />
            </div>
          ) : selectedDoc ? (
            <div className="h-full overflow-y-auto">
              <MarkdownProse className="px-6 py-4">
                {selectedDoc.content}
              </MarkdownProse>
            </div>
          ) : null}
        </Card>

        {/* Delete Confirmation Modal */}
        <ConfirmModal
          show={showDeleteModal}
          onClose={() => setShowDeleteModal(false)}
          onConfirm={handleDelete}
          loading={deleting}
          title="Delete Document"
          confirmLabel="Delete"
          confirmIcon={HiTrash}
        >
          <div className="space-y-4">
            <div className="rounded-lg bg-red-50 p-4 dark:bg-red-900/20">
              <div className="flex gap-2">
                <HiExclamation className="h-5 w-5 text-red-600" />
                <div>
                  <h4 className="font-medium text-red-800 dark:text-red-300">
                    This action cannot be undone
                  </h4>
                  <p className="mt-1 text-sm text-red-700 dark:text-red-400">
                    This document will be permanently removed.
                  </p>
                </div>
              </div>
            </div>
            {deleteTarget && (
              <div>
                <Label>Document</Label>
                <p className="mt-1 text-sm font-medium text-gray-900 dark:text-white">
                  {deleteTarget.document_title}
                </p>
                <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">
                  {deleteTarget.file
                    ? 'The stored file will be deleted'
                    : `${deleteTarget.section_count} section${deleteTarget.section_count !== 1 ? 's' : ''} will be deleted`}
                </p>
              </div>
            )}
          </div>
        </ConfirmModal>

        {editorModal}
        <ToastContainer />
      </div>
    )
  }

  // --- Document List View ---

  return (
    <PageLayout>
      {/* Header */}
      <PageHeader
        icon={HiDocumentText}
        title="Knowledge Base"
        subtitle={
          <>
            {totalDocuments} document{totalDocuments !== 1 ? 's' : ''} indexed.{' '}
            <GuideLink href="/docs/guides/documents-and-memory" />
          </>
        }
        actions={
          !isRepository && (
            <Button onClick={handleNewDocument}>
              <HiPlus className="mr-2 h-4 w-4" />
              New Document
            </Button>
          )
        }
      />

      {/* Document List */}
      {documents.length === 0 ? (
        <Card>
          <EmptyState
            icon={HiDocumentAdd}
            title="Knowledge base is empty"
            description={
              isRepository
                ? 'No documents have been indexed yet.'
                : 'Upload policies, procedures, or reference documents to build your knowledge base.'
            }
          />
        </Card>
      ) : (
        <div className="grid gap-3">
          {documents.map((doc) => (
            <Card
              key={doc.id}
              className="cursor-pointer transition-colors hover:bg-gray-50 dark:hover:bg-zinc-700"
              onClick={() => handleSelectDocument(doc)}
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <HiDocumentText className="h-5 w-5 flex-shrink-0 text-gray-400" />
                  <div>
                    <h3 className="font-medium text-gray-900 dark:text-white">
                      {doc.document_title}
                    </h3>
                    <div className="mt-1 flex items-center gap-2">
                      <SourceBadge sourceType={doc.source_type} />
                      {doc.folder && (
                        <Badge color="gray" size="sm">
                          {doc.folder}
                        </Badge>
                      )}
                      {doc.tags?.slice(0, 3).map((tag) => (
                        <Badge key={tag} color="gray" size="sm">
                          {tag}
                        </Badge>
                      ))}
                      {doc.tags && doc.tags.length > 3 && (
                        <span className="text-xs text-gray-400">
                          +{doc.tags.length - 3} more
                        </span>
                      )}
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-3">
                  {!doc.file && (
                    <span className="text-xs text-gray-500 dark:text-gray-400">
                      {doc.section_count} section
                      {doc.section_count !== 1 ? 's' : ''}
                    </span>
                  )}
                  {!isRepository && isDeletable(doc.source_type) && (
                    <div
                      role="toolbar"
                      aria-label="Document actions"
                      className="flex gap-1"
                      onClick={(e) => e.stopPropagation()}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.stopPropagation()
                        }
                      }}
                    >
                      {doc.source_type === TEXT_SOURCE_TYPE && (
                        <Tooltip content="Edit">
                          <Button
                            size="xs"
                            color="gray"
                            onClick={() => handleEditFromList(doc)}
                          >
                            <HiPencil className="h-3.5 w-3.5" />
                          </Button>
                        </Tooltip>
                      )}
                      <Tooltip content="Delete">
                        <Button
                          size="xs"
                          color="gray"
                          onClick={() => {
                            setDeleteTarget(doc)
                            setShowDeleteModal(true)
                          }}
                        >
                          <HiTrash className="h-3.5 w-3.5 text-red-500" />
                        </Button>
                      </Tooltip>
                    </div>
                  )}
                </div>
              </div>
            </Card>
          ))}
        </div>
      )}

      {/* Delete Confirmation Modal */}
      <ConfirmModal
        show={showDeleteModal}
        onClose={() => setShowDeleteModal(false)}
        onConfirm={handleDelete}
        loading={deleting}
        title="Delete Document"
        confirmLabel="Delete"
        confirmIcon={HiTrash}
      >
        <div className="space-y-4">
          <div className="rounded-lg bg-red-50 p-4 dark:bg-red-900/20">
            <div className="flex gap-2">
              <HiExclamation className="h-5 w-5 text-red-600" />
              <div>
                <h4 className="font-medium text-red-800 dark:text-red-300">
                  This action cannot be undone
                </h4>
                <p className="mt-1 text-sm text-red-700 dark:text-red-400">
                  This document will be permanently removed.
                </p>
              </div>
            </div>
          </div>
          {deleteTarget && (
            <div>
              <Label>Document</Label>
              <p className="mt-1 text-sm font-medium text-gray-900 dark:text-white">
                {deleteTarget.document_title}
              </p>
              <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">
                {deleteTarget.file
                  ? 'The stored file will be deleted'
                  : `${deleteTarget.section_count} section${deleteTarget.section_count !== 1 ? 's' : ''} will be deleted`}
              </p>
            </div>
          )}
        </div>
      </ConfirmModal>

      {editorModal}
      <ToastContainer />
    </PageLayout>
  )
}
