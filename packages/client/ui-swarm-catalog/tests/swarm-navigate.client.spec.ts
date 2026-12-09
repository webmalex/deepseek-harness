/**
 * The swarm row's navigation action over mock services: the session opens
 * first, then its swarm tab opens in that session. The full sibling scenario
 * composes the pure tree functions with the recorded calls.
 */
import { describe, expect, it } from 'vitest'
import type { SessionListState, SessionSummary } from '@deepseek-ai/dsh-api-session-controller/client'
import type { SessionId } from '@deepseek-ai/dsh-session/types'
import { SWARM_KIND } from '../src/client/definition.ts'
import { swarmOpenSession, type SwarmNavigationServices } from '../src/client/swarm-navigate.ts'
import { swarmChildrenOf, swarmGroupsOf, swarmRootOf } from '../src/client/swarm-tree.ts'

const PARENT = 'parent' as SessionId
const CHILD_A = 'child-a' as SessionId
const CHILD_B = 'child-b' as SessionId

/** One list row; fields the tree logic never reads stay at inert defaults. */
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

/** A parent with two subagent children whose working directories group apart. */
function swarmState(): SessionListState {
  return {
    ids: [PARENT, CHILD_A, CHILD_B],
    byId: {
      [PARENT]: summary({ id: PARENT, updatedAt: 5_000 }),
      [CHILD_A]: summary({
        id: CHILD_A, parentId: PARENT, origin: 'subagent', displayTitle: 'worker',
        cwd: '/home/me/kb/duty', updatedAt: 3_000,
      }),
      [CHILD_B]: summary({
        id: CHILD_B, parentId: PARENT, origin: 'subagent', displayTitle: 'reviewer',
        cwd: '/home/me/src2', updatedAt: 4_000,
      }),
    },
    phase: 'ready',
    projectionsBySession: {},
  }
}

describe('swarmOpenSession', () => {
  it('opens the child session, then its swarm tab in that session', () => {
    const calls: string[] = []
    const services: SwarmNavigationServices = {
      openSession: (sessionId) => { calls.push(`open ${sessionId}`) },
      openTabIn: (sessionId, kind) => { calls.push(`tab ${sessionId} ${kind}`) },
    }
    swarmOpenSession(services, CHILD_B, SWARM_KIND)
    expect(calls).toEqual([`open ${CHILD_B}`, `tab ${CHILD_B} ${SWARM_KIND}`])
  })

  it('navigates to a sibling the tree shows while a child is active', () => {
    const state = swarmState()
    expect(swarmRootOf(state, CHILD_A)).toBe(PARENT)
    const groups = swarmGroupsOf(swarmChildrenOf(state, PARENT))
    expect(groups.map(group => group.label)).toEqual(['duty', 'src2'])
    expect(groups.flatMap(group => group.rows.map(row => row.sessionId))).toEqual([CHILD_A, CHILD_B])
    const calls: string[] = []
    swarmOpenSession(
      {
        openSession: (sessionId) => { calls.push(`open ${sessionId}`) },
        openTabIn: (sessionId, kind) => { calls.push(`tab ${sessionId} ${kind}`) },
      },
      CHILD_B,
      SWARM_KIND,
    )
    expect(calls).toEqual([`open ${CHILD_B}`, `tab ${CHILD_B} ${SWARM_KIND}`])
  })
})
