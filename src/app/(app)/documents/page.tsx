import type { Metadata } from 'next'
import { DocumentsPageContent } from './content'

export const metadata: Metadata = {
  title: 'Documents | RoboSystems',
  description: 'Upload and manage the documents on your graph',
}

export default function DocumentsPage() {
  return <DocumentsPageContent />
}
