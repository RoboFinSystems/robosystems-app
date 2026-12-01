/**
 * MCP connector addressing.
 *
 * The MCP transport is URL-anchored: the graph id lives in the path and never
 * becomes a tool argument, so a connector reaches exactly one workspace. A
 * subgraph is addressed the same way — its id (`{parent}_{name}`) is a
 * complete address, not a modifier on the parent's, so every helper here takes
 * a workspace id and never assumes it is a top-level graph.
 */

export const MCP_API_URL = (
  process.env.NEXT_PUBLIC_ROBOSYSTEMS_API_URL || 'https://api.robosystems.ai'
).replace(/\/$/, '')

/**
 * Graph-agnostic OAuth endpoint. The graph is chosen on the consent screen
 * instead of in the URL, so one address serves every workspace — at the cost
 * of one authorization per workspace, since a grant still names one graph.
 */
export const MCP_OAUTH_URL = `${MCP_API_URL}/v1/mcp`

/**
 * Connector name for the graph-agnostic address — the same name the public
 * listings use (MCP registry, Claude directory). A per-workspace connector
 * always carries its id as a suffix, so the two can coexist in one client.
 */
export const MCP_CONNECTOR_NAME = 'robosystems'

/**
 * The RoboLedger address — the one the RoboLedger directory listings carry.
 * Graph-agnostic and OAuth-only like `MCP_OAUTH_URL`, but the consent screen
 * accepts only a graph `servesRoboLedgerMcp` admits, and the connection serves
 * the RoboLedger tool profile (no subgraph, admin, or destructive tools).
 */
export const MCP_ROBOLEDGER_URL = `${MCP_OAUTH_URL}/roboledger`

export const MCP_ROBOLEDGER_CONNECTOR_NAME = 'roboledger'

/**
 * Every graph an account-wide API key reaches, in one connection: four fixed
 * tools take the graph as an argument. It takes a key in `X-API-Key`, never a
 * sign-in and never a key scoped to one graph.
 */
export const MCP_GRAPHS_URL = `${MCP_OAUTH_URL}/graphs`

export const MCP_GRAPHS_CONNECTOR_NAME = 'robosystems-graphs'

/**
 * Mirrors the API's consent check for `/v1/mcp/roboledger`
 * (`graph_serves_product`): a top-level tenant graph with the RoboLedger
 * schema installed. Subgraphs and shared repositories are refused even when
 * they carry the extension.
 */
export const servesRoboLedgerMcp = (graph: {
  graphId: string
  isRepository?: boolean
  isSubgraph?: boolean
  schemaExtensions?: string[] | null
}) =>
  !graph.isRepository &&
  !graph.isSubgraph &&
  !isSubgraphId(graph.graphId) &&
  (graph.schemaExtensions ?? []).includes('roboledger')

/**
 * Per-workspace MCP endpoint — no credential in the URL. Accepts OAuth (the
 * consent screen shows this workspace locked in) as well as an `X-API-Key`
 * header; the `?token=` carriage was retired once OAuth landed.
 */
export const mcpEndpointFor = (workspaceId: string) =>
  `${MCP_API_URL}/v1/graphs/${workspaceId}/mcp`

/**
 * Connector names must be distinct per workspace, so the full id rides along.
 * Deriving this from the parent instead is what let a subgraph connector get
 * labeled with its parent's id.
 */
export const connectorNameFor = (workspaceId: string) =>
  `robosystems-${workspaceId}`

/** Mirrors the API's `construct_subgraph_id`. */
export const subgraphIdFor = (parentGraphId: string, name: string) =>
  `${parentGraphId}_${name}`

/** Subgraph ids are `{parent}_{name}`; a parent id never contains `_`. */
export const isSubgraphId = (workspaceId: string) => workspaceId.includes('_')

/**
 * The API's subgraph name rule (`CreateSubgraphRequest.validate_name` and
 * `SUBGRAPH_NAME_PATTERN`): alphanumeric only, 1–20 characters, normalized to
 * lowercase. Hyphens are rejected — the id parser splits on `_` and matches
 * `[a-zA-Z0-9]{1,20}` for the name half.
 */
export const SUBGRAPH_NAME_PATTERN = /^[a-z0-9]{1,20}$/
export const SUBGRAPH_NAME_MAX_LENGTH = 20

/** The API's id parser: the name half of `{parent}_{name}`. */
const SUBGRAPH_ID_NAME = /^[a-zA-Z0-9]{1,20}$/

/** Whether `workspaceId` is a well-formed subgraph id under `parentGraphId`. */
export const isSubgraphIdOf = (parentGraphId: string, workspaceId: string) =>
  workspaceId.startsWith(`${parentGraphId}_`) &&
  SUBGRAPH_ID_NAME.test(workspaceId.slice(parentGraphId.length + 1))
