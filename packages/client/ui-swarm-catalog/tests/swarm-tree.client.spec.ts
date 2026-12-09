/**
 * Pure swarm-tree logic over Session list snapshots: rooting, grouping,
 * model formatting, ages, status keys, and ordering. Data goes in directly;
 * no render machinery participates.
 */
import { describe, expect, it } from 'vitest'
import type {
  SessionListState,
  SessionProjectionSnapshot,
  SessionSummary,
} from '@deepseek-ai/dsh-api-session-controller/client'
import { brandString } from '@deepseek-ai/dsh-brand'
import type {} from '@deepseek-ai/dsh-agent/types'
import type { ReasoningEffortId } from '@deepseek-ai/dsh-llm/types'
import type { SessionId } from '@deepseek-ai/dsh-session/types'
import type {} from '@deepseek-ai/dsh-subagent/client'
import {
  formatModelSelection,
  swarmAgeOf,
  swarmChildrenOf,
  swarmGroupsOf,
  swarmLabelOf,
  swarmRootOf,
  swarmStatusKey,
} from '../src/client/swarm-tree.ts'

const PARENT = 'parent' as SessionId
const CHILD_A = 'child-a' as SessionId
const CHILD_B = 'child-b' as SessionId
const CHILD_C = 'child-c' as SessionId
const PLAIN = 'plain' as SessionId

/** One list row; fields the swarm logic never reads stay at inert defaults. */
function summary(over: Partial<SessionSummary> & Pick<SessionSummary, 'id'>): SessionSummary {
  return {
    displayTitle: over.id,
    running: false,
    blank: false,
    updatedAt: 1_000,
    retainedBy: {},
    ...over,
  }
}

/** A ready projection snapshot holding exactly the given values. */
function projection(values: SessionProjectionSnapshot['values']): SessionProjectionSnapshot {
  return { values, state: 'ready', error: null }
}

/** A ready projection snapshot over declared values plus a `workingDirectory` key the client values type does not declare. */
function projectionWith(values: SessionProjectionSnapshot['values'], extra: Record<string, unknown>): SessionProjectionSnapshot {
  return projection(Object.assign({}, values, extra))
}

/** A list snapshot over the given rows, in the given order. */
function listState(
  rows: readonly SessionSummary[],
  projections: SessionListState['projectionsBySession'] = {},
): SessionListState {
  return {
    ids: rows.map(row => row.id),
    byId: Object.fromEntries(rows.map(row => [row.id, row])),
    phase: 'ready',
    projectionsBySession: projections,
  }
}

/** One swarm parent, two subagent children in different repositories, and one unrelated session. */
function swarmState(): SessionListState {
  return listState([
    summary({ id: PARENT, updatedAt: 5_000 }),
    summary({
      id: CHILD_A, parentId: PARENT, origin: 'subagent', displayTitle: 'worker',
      running: true, cwd: '/home/me/kb/duty', updatedAt: 3_000,
    }),
    summary({
      id: CHILD_B, parentId: PARENT, origin: 'subagent', displayTitle: 'reviewer',
      cwd: '/home/me/src2', updatedAt: 4_000,
    }),
    summary({ id: PLAIN, displayTitle: 'plain' }),
  ])
}

describe('swarmRootOf', () => {
  it('roots a child at its parent', () => {
    expect(swarmRootOf(swarmState(), CHILD_A)).toBe(PARENT)
  })

  it('roots a parent at itself by its listed children', () => {
    expect(swarmRootOf(swarmState(), PARENT)).toBe(PARENT)
  })

  it('roots a parent at itself by its subagent catalog alone', () => {
    const state = listState(
      [summary({ id: PARENT, updatedAt: 5_000 }), summary({ id: PLAIN })],
      { [PARENT]: projection({ subagentCatalog: [{ id: CHILD_A, mode: 'one-shot', createdAt: 0 }] }) },
    )
    expect(swarmRootOf(state, PARENT)).toBe(PARENT)
  })

  it('leaves a session without a swarm undefined: empty catalog, no listed children', () => {
    const state = listState(
      [summary({ id: PARENT }), summary({ id: PLAIN })],
      { [PARENT]: projection({ subagentCatalog: [] }) },
    )
    expect(swarmRootOf(state, PARENT)).toBeUndefined()
    expect(swarmRootOf(state, PLAIN)).toBeUndefined()
  })

  it('leaves a session missing from the list undefined', () => {
    expect(swarmRootOf(swarmState(), 'absent' as SessionId)).toBeUndefined()
  })
})

describe('swarmChildrenOf', () => {
  it('returns only the parent\'s subagent children, newest first', () => {
    expect(swarmChildrenOf(swarmState(), PARENT).map(row => row.sessionId)).toEqual([CHILD_B, CHILD_A])
  })

  it('keeps equal timestamps in ascending session-id order', () => {
    const state = listState([
      summary({ id: PARENT }),
      summary({ id: CHILD_B, parentId: PARENT, origin: 'subagent', updatedAt: 2_000 }),
      summary({ id: CHILD_A, parentId: PARENT, origin: 'subagent', updatedAt: 2_000 }),
    ])
    expect(swarmChildrenOf(state, PARENT).map(row => row.sessionId)).toEqual([CHILD_A, CHILD_B])
  })

  it('carries each row\'s label, running state, and directory', () => {
    const rows = swarmChildrenOf(swarmState(), PARENT)
    expect(rows.map(row => [row.label, row.running, row.cwd])).toEqual([
      ['reviewer', false, '/home/me/src2'],
      ['worker', true, '/home/me/kb/duty'],
    ])
  })

  it('reads each child model from its projection, next over lastUsed, then the row summary values', () => {
    const base = swarmState()
    const projected = listState(
      base.ids.map(id => base.byId[id]!),
      { [CHILD_A]: projection({ modelSelection: { next: { provider: 'deepseek', model: 'glm-5.3-flash' }, lastUsed: null } }) },
    )
    const rows = swarmChildrenOf(projected, PARENT)
    expect(rows.find(row => row.sessionId === CHILD_A)?.model).toBe('deepseek/glm-5.3-flash')
    expect(rows.find(row => row.sessionId === CHILD_B)?.model).toBeUndefined()

    const fromSummary = listState([
      summary({
        id: CHILD_A, parentId: PARENT, origin: 'subagent',
        projectionValues: { modelSelection: { next: null, lastUsed: { provider: 'openai', model: 'gpt-5' } } },
      }),
    ])
    expect(swarmChildrenOf(fromSummary, PARENT).map(row => row.model)).toEqual(['openai/gpt-5'])
  })

  it('rebuilds the same parent tree when the active session moves between sibling children', () => {
    const state = swarmState()
    const rootFromA = swarmRootOf(state, CHILD_A)
    expect(rootFromA).toBe(PARENT)
    const rootFromB = swarmRootOf(state, CHILD_B)
    expect(rootFromB).toBe(PARENT)
    const groups = swarmGroupsOf(swarmChildrenOf(state, rootFromB ?? PARENT))
    expect(groups.map(group => group.label)).toEqual(['duty', 'src2'])
    expect(groups.flatMap(group => group.rows.map(row => row.sessionId))).toEqual([CHILD_A, CHILD_B])
  })

  it('groups by each child\'s projected working directory over an identical header cwd', () => {
    const state = listState(
      [
        summary({ id: PARENT, cwd: '/home/me/kb/duty', updatedAt: 5_000 }),
        summary({
          id: CHILD_A, parentId: PARENT, origin: 'subagent', displayTitle: 'worker',
          cwd: '/home/me/kb/duty', updatedAt: 3_000,
        }),
        summary({
          id: CHILD_B, parentId: PARENT, origin: 'subagent', displayTitle: 'reviewer',
          cwd: '/home/me/kb/duty', updatedAt: 4_000,
        }),
        summary({
          id: CHILD_C, parentId: PARENT, origin: 'subagent', displayTitle: 'builder',
          cwd: '/home/me/src2/bin/dutyctl', updatedAt: 3_500,
        }),
      ],
      {
        [CHILD_A]: projectionWith({}, { workingDirectory: '/Users/malex/src2/forks/deepseek-harness-ui-swarm-catalog' }),
        [CHILD_B]: projectionWith({}, { workingDirectory: '/Users/malex/src2/forks/deepseek-harness' }),
      },
    )
    const groups = swarmGroupsOf(swarmChildrenOf(state, PARENT))
    expect(groups.map(group => [group.label, group.cwd])).toEqual([
      ['deepseek-harness', '/Users/malex/src2/forks/deepseek-harness'],
      ['deepseek-harness-ui-swarm-catalog', '/Users/malex/src2/forks/deepseek-harness-ui-swarm-catalog'],
      ['dutyctl', '/home/me/src2/bin/dutyctl'],
    ])
  })

  it('labels each row with the child\'s own description over the inherited parent title', () => {
    const state = listState(
      [
        summary({ id: PARENT, displayTitle: '!duty тик 12-08 10:31' }),
        summary({
          id: CHILD_A, parentId: PARENT, origin: 'subagent',
          displayTitle: '!duty тик 12-08 10:31', updatedAt: 3_000,
        }),
        summary({
          id: CHILD_B, parentId: PARENT, origin: 'subagent',
          displayTitle: '!duty тик 12-08 10:31 / Research subagent cwd context', updatedAt: 4_000,
        }),
        summary({ id: CHILD_C, parentId: PARENT, origin: 'subagent', displayTitle: '', updatedAt: 2_000 }),
      ],
      {
        [PARENT]: projection({
          subagentCatalog: [
            { id: CHILD_A, mode: 'one-shot', createdAt: 0, label: 'Research subagent cwd context' },
            { id: CHILD_B, mode: 'one-shot', createdAt: 0 },
            { id: CHILD_C, mode: 'one-shot', createdAt: 0 },
          ],
        }),
      },
    )
    const rows = swarmChildrenOf(state, PARENT)
    expect(rows.map(row => [row.sessionId, row.label])).toEqual([
      [CHILD_B, 'Research subagent cwd context'],
      [CHILD_A, 'Research subagent cwd context'],
      [CHILD_C, 'child-c'],
    ])
  })

  it('returns nothing when the root has no listed children', () => {
    expect(swarmChildrenOf(listState([summary({ id: PARENT })]), PARENT)).toEqual([])
  })
})

describe('swarmGroupsOf', () => {
  it('groups children by directory basename and lands the no-directory group last', () => {
    const state = listState([
      summary({ id: PARENT }),
      summary({ id: CHILD_C, parentId: PARENT, origin: 'subagent', updatedAt: 6_000 }),
      summary({ id: CHILD_A, parentId: PARENT, origin: 'subagent', cwd: '/home/me/kb/duty', updatedAt: 3_000 }),
      summary({ id: CHILD_B, parentId: PARENT, origin: 'subagent', cwd: '/home/me/src2', updatedAt: 4_000 }),
    ])
    const groups = swarmGroupsOf(swarmChildrenOf(state, PARENT))
    expect(groups.map(group => [group.label, group.cwd])).toEqual([
      ['duty', '/home/me/kb/duty'],
      ['src2', '/home/me/src2'],
      ['', undefined],
    ])
    expect(groups[2]?.rows.map(row => row.sessionId)).toEqual([CHILD_C])
  })

  it('merges rows over both path separators into one group per basename', () => {
    const state = listState([
      summary({ id: PARENT }),
      summary({ id: CHILD_A, parentId: PARENT, origin: 'subagent', cwd: '/home/me/kb/duty', updatedAt: 3_000 }),
      summary({ id: CHILD_C, parentId: PARENT, origin: 'subagent', cwd: 'C:\\repo\\duty', updatedAt: 3_500 }),
    ])
    const groups = swarmGroupsOf(swarmChildrenOf(state, PARENT))
    expect(groups.map(group => group.key)).toEqual(['duty'])
    expect(groups[0]?.rows.map(row => row.sessionId)).toEqual([CHILD_C, CHILD_A])
  })
})

describe('formatModelSelection', () => {
  it('prefers the pending selection over the last used one', () => {
    expect(formatModelSelection({
      next: { provider: 'deepseek', model: 'glm-5.3-flash' },
      lastUsed: { provider: 'openai', model: 'gpt-5' },
    })).toBe('deepseek/glm-5.3-flash')
  })

  it('falls back to the last used selection and omits a null pair', () => {
    expect(formatModelSelection({ next: null, lastUsed: { provider: 'openai', model: 'gpt-5' } }))
      .toBe('openai/gpt-5')
    expect(formatModelSelection({ next: null, lastUsed: null })).toBeUndefined()
    expect(formatModelSelection(undefined)).toBeUndefined()
  })

  it('appends the reasoning effort when the winner records one', () => {
    expect(formatModelSelection({
      next: { provider: 'deepseek', model: 'glm-5.3-flash', reasoningEffort: brandString<ReasoningEffortId>('high') },
      lastUsed: null,
    })).toBe('deepseek/glm-5.3-flash/high')
  })
})

describe('swarmAgeOf', () => {
  it('counts whole minutes below an hour and whole hours above', () => {
    expect(swarmAgeOf(1_000, 1_000)).toEqual({ value: 0, unit: 'minutes' })
    expect(swarmAgeOf(1_000, 1_000 + 59 * 60_000)).toEqual({ value: 59, unit: 'minutes' })
    expect(swarmAgeOf(1_000, 1_000 + 60 * 60_000)).toEqual({ value: 1, unit: 'hours' })
    expect(swarmAgeOf(1_000, 1_000 + 121 * 60_000)).toEqual({ value: 2, unit: 'hours' })
  })

  it('gives a row without a timestamp no age', () => {
    expect(swarmAgeOf(0, 1_000)).toBeUndefined()
  })
})

describe('swarmStatusKey', () => {
  it('maps the running state to its dictionary key', () => {
    expect(swarmStatusKey(true)).toBe('status.running')
    expect(swarmStatusKey(false)).toBe('status.inactive')
  })
})

describe('swarmLabelOf', () => {
  it('prefers the child\'s own catalog description', () => {
    expect(swarmLabelOf(CHILD_A, '!duty тик 12-08 10:31', 'Research subagent cwd context'))
      .toBe('Research subagent cwd context')
  })

  it('strips a composite display title after the last parent / child separator', () => {
    expect(swarmLabelOf(CHILD_B, '!duty тик 12-08 10:31 / Research subagent cwd context', undefined))
      .toBe('Research subagent cwd context')
    expect(swarmLabelOf(CHILD_B, 'a / b / c', undefined)).toBe('c')
    expect(swarmLabelOf(CHILD_B, 'plain title', undefined)).toBe('plain title')
  })

  it('falls back to the short session id when nothing carries a name', () => {
    expect(swarmLabelOf(CHILD_C, undefined, undefined)).toBe('child-c')
    expect(swarmLabelOf(CHILD_C, '', '')).toBe('child-c')
    expect(swarmLabelOf(CHILD_B, 'parent / ', undefined)).toBe('child-b')
  })
})
