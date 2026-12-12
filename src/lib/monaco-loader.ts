import { loader } from '@monaco-editor/react'

// The editor runtime is served by this app (scripts/copy-monaco.mjs copies it
// from node_modules into public/monaco/vs), never fetched from a CDN. Import
// this module wherever an <Editor> is rendered.
loader.config({ paths: { vs: '/monaco/vs' } })
