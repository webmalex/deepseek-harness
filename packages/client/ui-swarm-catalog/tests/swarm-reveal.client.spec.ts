/**
 * The swarm row's deferred navigation over mock services: the session opens
 * first, its swarm tab reveals once the child session is the one on screen,
 * and the reveal survives the mount race with bounded retries. The full
 * sibling scenario composes the pure tree functions with the recorded calls.
 */
import { describe, expect, it, vi } from 'vitest'
import type { SessionListState, SessionSummary } from '@deepseek-ai/dsh-api-session-controller/client'
import type { SessionId } from '@deepseek-ai/dsh-session/types'
import { SWARM_KIND } from '../src/client/definition.ts'
import { swarmReveal } from '../src/client/swarm-reveal.ts'
import { swarmChildrenOf, swarmGroupsOf, swarmRootOf } from '../src/client/swarm-tree.ts'

const PARENT = 'parent' as SessionId
const CHILD_A = 'child-a' as SessionId
const CHILD_B = 'child-b' as SessionId
const NOT_MOUNTED = 'sidebarRight: no session surface is mounted'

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

/** A reveal over mocks: `mounted` is a manual field, `schedule` a manual frame queue, `openTab` records attempts. */
function revealHarness() {
  let onScreen: SessionId | undefined
  let openTabError: Error | undefined
  const listeners = new Set<() => void>()
  const calls: string[] = []
  const frames: Array<() => void> = []
  const controller = swarmReveal({
    openSession: (sessionId) => { calls.push(`open ${sessionId}`) },
    mounted: {
      getSnapshot: () => onScreen,
      subscribe: (fn) => { listeners.add(fn); return () => { listeners.delete(fn) } },
    },
    openTab: (kind) => {
      calls.push(`tab ${kind}`)
      if (openTabError === undefined) return
      const error = openTabError
      openTabError = undefined
      throw error
    },
    schedule: (fn) => { frames.push(fn) },
  })
  return {
    controller,
    calls,
    /** Run every frame queued so far, in order. */
    flush(): void {
      for (const fn of frames.splice(0)) fn()
    },
    /** Move the on-screen session and notify the reveal. */
    setOnScreen(sessionId: SessionId | undefined): void {
      onScreen = sessionId
      for (const fn of [...listeners]) fn()
    },
    /** Make the next `openTab` attempt throw the not-mounted error. */
    failNextOpenTab(): void { openTabError = new Error(NOT_MOUNTED) },
  }
}

describe('swarmReveal', () => {
  it('opens the child session, then reveals its swarm tab once the child is on screen', () => {
    const reveal = revealHarness()
    reveal.setOnScreen(PARENT)
    reveal.controller.openRow(CHILD_B, SWARM_KIND)
    expect(reveal.calls).toEqual([`open ${CHILD_B}`])
    reveal.setOnScreen(CHILD_B)
    expect(reveal.calls).toEqual([`open ${CHILD_B}`])
    reveal.flush()
    expect(reveal.calls).toEqual([`open ${CHILD_B}`, `tab ${SWARM_KIND}`])
  })

  it('reveals on the next frame when the row session is already on screen', () => {
    const reveal = revealHarness()
    reveal.setOnScreen(CHILD_A)
    reveal.controller.openRow(CHILD_A, SWARM_KIND)
    expect(reveal.calls).toEqual([`open ${CHILD_A}`])
    reveal.flush()
    expect(reveal.calls).toEqual([`open ${CHILD_A}`, `tab ${SWARM_KIND}`])
  })

  it('retries on the next frame when the surface is not mounted yet', () => {
    const reveal = revealHarness()
    reveal.controller.openRow(CHILD_B, SWARM_KIND)
    reveal.setOnScreen(CHILD_B)
    reveal.failNextOpenTab()
    reveal.flush()
    expect(reveal.calls).toEqual([`open ${CHILD_B}`, `tab ${SWARM_KIND}`])
    reveal.flush()
    expect(reveal.calls).toEqual([`open ${CHILD_B}`, `tab ${SWARM_KIND}`, `tab ${SWARM_KIND}`])
  })

  it('drops the reveal when the on-screen session moves elsewhere first', () => {
    const reveal = revealHarness()
    reveal.controller.openRow(CHILD_A, SWARM_KIND)
    reveal.setOnScreen(CHILD_B)
    reveal.flush()
    reveal.setOnScreen(CHILD_A)
    reveal.flush()
    expect(reveal.calls).toEqual([`open ${CHILD_A}`])
  })

  it('stops after ten failed attempts without looping', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const reveal = revealHarness()
    reveal.controller.openRow(CHILD_B, SWARM_KIND)
    reveal.setOnScreen(CHILD_B)
    for (let attempt = 0; attempt < 10; attempt += 1) {
      reveal.failNextOpenTab()
      reveal.flush()
    }
    expect(reveal.calls).toEqual([`open ${CHILD_B}`, ...Array.from({ length: 10 }, () => `tab ${SWARM_KIND}`)])
    expect(warn).toHaveBeenCalledTimes(1)
    reveal.flush()
    expect(reveal.calls).toHaveLength(11)
    warn.mockRestore()
  })

  it('drops the pending reveal on dispose', () => {
    const reveal = revealHarness()
    reveal.controller.openRow(CHILD_A, SWARM_KIND)
    reveal.controller.dispose()
    reveal.setOnScreen(CHILD_A)
    reveal.flush()
    expect(reveal.calls).toEqual([`open ${CHILD_A}`])
  })

  it('navigates to a sibling the tree shows while a child is active', () => {
    const state = swarmState()
    expect(swarmRootOf(state, CHILD_A)).toBe(PARENT)
    const groups = swarmGroupsOf(swarmChildrenOf(state, PARENT))
    expect(groups.map(group => group.label)).toEqual(['duty', 'src2'])
    expect(groups.flatMap(group => group.rows.map(row => row.sessionId))).toEqual([CHILD_A, CHILD_B])
    const reveal = revealHarness()
    reveal.controller.openRow(CHILD_B, SWARM_KIND)
    reveal.setOnScreen(CHILD_B)
    reveal.flush()
    expect(reveal.calls).toEqual([`open ${CHILD_B}`, `tab ${SWARM_KIND}`])
  })
})
