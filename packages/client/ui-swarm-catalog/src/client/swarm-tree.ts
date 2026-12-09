/**
 * Pure swarm-tree logic over the Session list state.
 *
 * The tab draws the subagent sessions around the Session on screen: the tree
 * root is the swarm parent, its direct children come from the Session list,
 * grouped by the basename of each child's working directory (the projected
 * `workingDirectory`, else the row's header directory). Everything here is a
 * pure function of a `SessionListState` snapshot, so component specs feed
 * props directly and this module stays render-free.
 */
import { selectSessionDirectory } from '@deepseek-ai/dsh-api-session-controller/client/directories'
import type { SessionListState, SessionProjectionMap } from '@deepseek-ai/dsh-api-session-controller/client'
import type {} from '@deepseek-ai/dsh-agent/types'
import type { SessionId } from '@deepseek-ai/dsh-session/types'
import type {} from '@deepseek-ai/dsh-subagent/client'

/** Coarse age of one row relative to the moment it renders. */
export interface SwarmAge {
  /** Whole minutes or whole hours the row is old. */
  readonly value: number
  /** The unit the value counts. */
  readonly unit: 'minutes' | 'hours'
}

/** One subagent session row the tree draws. */
export interface SwarmRow {
  readonly sessionId: SessionId
  /** Human-facing label of the child session. */
  readonly label: string
  readonly running: boolean
  /** Formatted `provider/model/effort` of the child, or undefined when the list holds no selection. */
  readonly model: string | undefined
  /** The row's list timestamp; the render-time age derives from it. */
  readonly updatedAt: number
  /**
   * Absolute working directory the row groups by — the projected
   * `workingDirectory`, else the header directory — or undefined when the
   * list carries none.
   */
  readonly cwd: string | undefined
}

/** One repository group of child rows; `cwd === undefined` is the no-directory group. */
export interface SwarmGroup {
  /** Stable group identity: the directory basename, or `''` for the no-directory group. */
  readonly key: string
  /** Absolute working directory the rows share, or undefined for the no-directory group. */
  readonly cwd: string | undefined
  /** Directory basename the group displays; the no-directory label is locale copy. */
  readonly label: string
  readonly rows: readonly SwarmRow[]
}

/**
 * The session the tree roots at, or undefined when the active session is in
 * no swarm. A child roots at its parent; a parent — by its own catalog or by
 * children visible in the list — roots at itself.
 * @param state - Session list snapshot.
 * @param sessionId - the active session the tab renders for.
 * @returns the root session id, or undefined when the session stands alone.
 */
export function swarmRootOf(state: SessionListState, sessionId: SessionId): SessionId | undefined {
  const row = state.byId[sessionId]
  if (row?.parentId !== undefined) return row.parentId
  const catalog = state.projectionsBySession[sessionId]?.values.subagentCatalog
  if (catalog !== undefined && catalog.length > 0) return sessionId
  for (const candidate of Object.values(state.byId)) {
    if (candidate.parentId === sessionId) return sessionId
  }
  return undefined
}

/**
 * Format one session's projected model selection as `provider/model`, with the
 * reasoning effort appended when present. `next` wins; the last used selection
 * fills in while no next one is recorded.
 * @param selection - the session's `modelSelection` projection value, or undefined when absent.
 * @returns the formatted selection, or undefined when neither value is present.
 */
export function formatModelSelection(
  selection: SessionProjectionMap['modelSelection'] | undefined,
): string | undefined {
  const chosen = selection?.next ?? selection?.lastUsed
  if (chosen === null || chosen === undefined) return undefined
  return chosen.reasoningEffort === undefined
    ? `${chosen.provider}/${chosen.model}`
    : `${chosen.provider}/${chosen.model}/${chosen.reasoningEffort}`
}

/**
 * The coarse age of one list row at a render moment: whole minutes below one
 * hour, whole hours otherwise. A row without a usable timestamp — the list
 * synthesizes catalog-only children with `updatedAt: 0` — has no age.
 * @param updatedAt - the row's list timestamp in epoch milliseconds.
 * @param now - the render moment in epoch milliseconds.
 * @returns minutes or hours, or undefined when the row carries no timestamp.
 */
export function swarmAgeOf(updatedAt: number, now: number): SwarmAge | undefined {
  if (updatedAt <= 0) return undefined
  const minutes = Math.floor(Math.max(0, now - updatedAt) / 60_000)
  return minutes < 60
    ? { value: minutes, unit: 'minutes' }
    : { value: Math.floor(minutes / 60), unit: 'hours' }
}

/**
 * Locale key of one row's status word. Kept pure so specs pin the mapping
 * without render machinery; the component resolves it through `t`.
 * @param running - the row's live running state from the Session list.
 * @returns the `status.*` dictionary key for the row.
 */
export function swarmStatusKey(running: boolean): 'status.running' | 'status.inactive' {
  return running ? 'status.running' : 'status.inactive'
}

/** Separator a listing row's composite `<parent> / <child>` display title carries. */
const TITLE_SEPARATOR = ' / '

/**
 * One row's label: the child's own description, never the inherited swarm
 * parent's title. The parent's catalog description wins; a composite display
 * title contributes its part after the last separator; anything else falls
 * back to the short session id.
 * @param sessionId - the child session's id, for the short-id fallback.
 * @param displayTitle - the listing row's display title, composite or plain.
 * @param description - the child's own description from the parent's catalog.
 * @returns the label the row displays.
 */
export function swarmLabelOf(
  sessionId: SessionId,
  displayTitle: string | undefined,
  description: string | undefined,
): string {
  if (description !== undefined && description !== '') return description
  if (displayTitle !== undefined && displayTitle !== '') {
    const cut = displayTitle.lastIndexOf(TITLE_SEPARATOR)
    if (cut < 0) return displayTitle
    const own = displayTitle.slice(cut + TITLE_SEPARATOR.length)
    return own === '' ? shortSessionId(sessionId) : own
  }
  return shortSessionId(sessionId)
}

/** The short id a row falls back to when no description survives. */
function shortSessionId(sessionId: SessionId): string {
  return sessionId.slice(0, 8)
}

/** The path's final segment over both separators; a root or bare path has none. */
function basenameOf(cwd: string): string {
  const cut = Math.max(cwd.lastIndexOf('/'), cwd.lastIndexOf('\\'))
  return cut < 0 ? cwd : cwd.slice(cut + 1)
}

/** Three-way ascending compare of two strings, as a sort tiebreaker. */
function compareStrings(left: string, right: string): number {
  return left < right ? -1 : left > right ? 1 : 0
}

/** Newest first, then by session id, so equal timestamps keep a stable order. */
function compareRows(left: SwarmRow, right: SwarmRow): number {
  const byTime = right.updatedAt - left.updatedAt
  return byTime !== 0 ? byTime : compareStrings(left.sessionId, right.sessionId)
}

/**
 * The direct subagent sessions of one root, read from the list rows, newest
 * first. Only rows the Host catalog marks `origin: 'subagent'` count.
 * @param state - Session list snapshot.
 * @param rootId - the swarm parent.
 * @returns one row per listed child, in descending update order.
 */
export function swarmChildrenOf(state: SessionListState, rootId: SessionId): readonly SwarmRow[] {
  const rows: SwarmRow[] = []
  const catalog = state.projectionsBySession[rootId]?.values.subagentCatalog
  for (const row of Object.values(state.byId)) {
    if (row.parentId !== rootId || row.origin !== 'subagent') continue
    const projected = state.projectionsBySession[row.id]?.values.modelSelection
      ?? row.projectionValues?.modelSelection
    const description = catalog?.find(entry => entry.id === row.id)?.label
    rows.push({
      sessionId: row.id,
      label: swarmLabelOf(row.id, row.displayTitle, description),
      running: row.running,
      model: formatModelSelection(projected),
      updatedAt: row.updatedAt,
      cwd: selectSessionDirectory(state, row.id),
    })
  }
  return rows.sort(compareRows)
}

/**
 * Group child rows by the basename of their working directory. Named groups
 * sort by basename; the no-directory group keeps its rows and lands last.
 * @param rows - the root's child rows.
 * @returns the groups in display order, each newest-first.
 */
export function swarmGroupsOf(rows: readonly SwarmRow[]): readonly SwarmGroup[] {
  const groups = new Map<string, { cwd: string | undefined; label: string; rows: SwarmRow[] }>()
  for (const row of rows) {
    const label = row.cwd === undefined || row.cwd === '' ? '' : basenameOf(row.cwd)
    const key = label === '' ? '' : label
    const group = groups.get(key)
    if (group === undefined) groups.set(key, { cwd: key === '' ? undefined : row.cwd, label, rows: [row] })
    else group.rows.push(row)
  }
  return [...groups.entries()]
    .sort(([left], [right]) => left === '' ? 1 : right === '' ? -1 : compareStrings(left, right))
    .map(([key, group]) => ({ key, cwd: group.cwd, label: group.label, rows: group.rows }))
}
