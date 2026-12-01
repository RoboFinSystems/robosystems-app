import { TextInput } from '@robosystems/core/ui'
import { useEffect, useRef, useState } from 'react'

export const parseTags = (text: string) =>
  text
    .split(',')
    .map((t) => t.trim())
    .filter((t) => t)

const sameTags = (a: string[], b: string[]) =>
  a.length === b.length && a.every((t, i) => t === b[i])

/**
 * A comma-separated tag field. The text is kept as typed, so a trailing comma or
 * space survives the keystroke; only the parsed tags go up. A change to `tags` from
 * outside (a reset) rewrites the text.
 */
export function TagsInput({
  id,
  placeholder,
  tags,
  onTagsChange,
}: {
  id: string
  placeholder?: string
  tags: string[]
  onTagsChange: (tags: string[]) => void
}) {
  const [text, setText] = useState(() => tags.join(', '))
  const sent = useRef(tags)

  useEffect(() => {
    if (!sameTags(tags, sent.current)) {
      sent.current = tags
      setText(tags.join(', '))
    }
  }, [tags])

  return (
    <TextInput
      id={id}
      type="text"
      placeholder={placeholder}
      value={text}
      onChange={(e) => {
        const next = parseTags(e.target.value)
        setText(e.target.value)
        sent.current = next
        onTagsChange(next)
      }}
    />
  )
}
