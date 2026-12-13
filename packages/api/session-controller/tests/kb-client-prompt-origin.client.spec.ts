// Fork-owned (kb/dsh card `fork-origin-tag-coverage`): the composer speaks for
// the owner at the keyboard, so both prompt routes of the client Session carry
// the explicit `human` channel tag — an ordinary prompt, its empty retry, and a
// continuation routed to an addressed child.

import { describe, expect } from 'vitest'
import type { SessionId } from '@deepseek-ai/dsh-api-remotes/client'
import { createClientTest, webApp } from '@deepseek-ai/dsh-client-test-runtime/src/assembly/index.ts'
import { sessionBench } from './remote/bench.client.ts'

/** A Session talks through the Gateway client; its dependency cone is the Typert registry and the Connection. */
const API_ROSTER = webApp.closure(['@deepseek-ai/dsh-api-gateway'])
const it = createClientTest({ roster: API_ROSTER })
const SID = 'kb-origin-s1' as SessionId
const CHILD = {
  parentSessionId: 'kb-origin-parent' as SessionId,
  childSessionId: SID,
  mode: 'continuable',
} as const

describe('client prompt origin tag', () => {
  it('tags a session prompt and its empty retry as typed by the owner', async ({ mock, start }) => {
    const session = await sessionBench(mock, start, SID)

    await expect(session.prompt([{ type: 'text', text: 'заноси' }], 'queue')).resolves.toEqual({ ok: true, value: { accepted: true } })
    await expect(session.prompt([], 'queue')).resolves.toEqual({ ok: true, value: { accepted: true } })

    expect(mock.log.requests('session/prompt')).toEqual([
      expect.objectContaining({ sessionId: SID, mode: 'queue', content: [{ type: 'text', text: 'заноси' }], origin: 'human' }),
      expect.objectContaining({ sessionId: SID, mode: 'queue', content: [], origin: 'human' }),
    ])
  })

  it('tags a continuation prompt routed to an addressed child as typed by the owner', async ({ mock, start }) => {
    const session = await sessionBench(mock, start, SID, { address: CHILD })
    await session.open()

    await expect(session.prompt([{ type: 'text', text: 'продолжай' }], 'steer')).resolves.toEqual({ ok: true, value: { accepted: true } })

    expect(mock.log.requests('subagents/prompt')).toEqual([
      expect.objectContaining({
        childSessionId: SID,
        delivery: 'steer',
        content: [{ type: 'text', text: 'продолжай' }],
        origin: 'human',
      }),
    ])
  })
})
