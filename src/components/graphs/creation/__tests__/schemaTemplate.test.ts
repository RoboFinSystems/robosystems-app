import { describe, expect, it } from 'vitest'
import {
  parseGraphSchema,
  SchemaInputError,
  STARTER_SCHEMA,
  STARTER_SCHEMA_JSON,
} from '../schemaTemplate'

describe('parseGraphSchema', () => {
  it('accepts the starter schema', () => {
    expect(parseGraphSchema(STARTER_SCHEMA_JSON)).toEqual(STARTER_SCHEMA)
  })

  it('accepts a schema that extends base with no nodes of its own', () => {
    expect(parseGraphSchema('{"name":"scratch","extends":"base"}')).toEqual({
      name: 'scratch',
      extends: 'base',
    })
  })

  it.each([
    ['empty text', ''],
    ['invalid JSON', '{'],
    ['an array', '[]'],
    ['no nodes', '{"name":"scratch"}'],
    ['an empty node list', '{"name":"scratch","nodes":[]}'],
    ['another parent', '{"name":"scratch","extends":"roboledger"}'],
  ])('refuses %s', (_label, text) => {
    expect(() => parseGraphSchema(text)).toThrow(SchemaInputError)
  })
})
