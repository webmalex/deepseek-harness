// Fork-owned (kb/dsh card `fork-origin-tag-coverage`): the `origin` channel tag
// of one browser-authored follow-up reaches the child's durable message source,
// and its omission leaves the source exactly as upstream writes it.

import { Context } from '@deepseek-ai/cordis'
import { brandString } from '@deepseek-ai/dsh-brand'
import type { MessageId } from '@deepseek-ai/dsh-llm'
import PersistedSessionDataService from '@deepseek-ai/dsh-session-data-persisted'
import type { SessionId } from '@deepseek-ai/dsh-session'
import SessionProjectionRegistry from '@deepseek-ai/dsh-session-projection'
import SubagentRuntime, { type SubagentPromptRequestId } from '@deepseek-ai/dsh-subagent'
import { describe, expect, it, vi } from 'vitest'
import { subagentManager } from './manager-internals.ts'
import { mountWorkingDirectoryFixture } from './working-directory-fixture.ts'

const PARENT = brandString<SessionId>('parent')
const CHILD = brandString<SessionId>('child')
const REQUEST_ID = 'origin-req-1' as SubagentPromptRequestId
const signal = new AbortController().signal

/** The runtime over one live idle tree root, child delivery observed instead of run. */
async function bench() {
  const ctx = new Context()
  await mountWorkingDirectoryFixture(ctx)
  await ctx.plugin(PersistedSessionDataService)
  if (ctx.get('sessionProjections') === undefined) await ctx.plugin(SessionProjectionRegistry)
  await ctx.plugin(SubagentRuntime)
  ctx.provide('agents', {
    get: (id: SessionId) => id === PARENT
      ? { status: 'idle', session: { header: { createdAt: 1 } } }
      : undefined,
  } as never)
  // The runtime binds its manager from an injected fiber that starts asynchronously.
  const delivery = await vi.waitFor(
    () => vi.spyOn(subagentManager(ctx), 'deliverPrompt').mockResolvedValue('m-origin' as MessageId),
  )
  return { subagents: ctx.subagents, delivery }
}

function promptRequest(origin?: 'human' | 'automation') {
  return {
    requestId: REQUEST_ID,
    childSessionId: CHILD,
    delivery: 'queue' as const,
    content: [{ type: 'text' as const, text: 'continue' }],
    ...origin === undefined ? {} : { origin },
  }
}

describe('subagent prompt origin tag', () => {
  it.each(['human', 'automation'] as const)('records origin %s on the follow-up source beside the browser zone', async (origin) => {
    const { subagents, delivery } = await bench()

    await expect(subagents.prompt({ ...promptRequest(origin), clientTimeZone: 'Asia/Shanghai' }, signal))
      .resolves.toEqual({ messageId: 'm-origin' })
    expect(delivery).toHaveBeenCalledWith(
      CHILD,
      [{ type: 'text', text: 'continue' }],
      { source: { kind: 'user', rpcId: REQUEST_ID, clientTimeZone: 'Asia/Shanghai', origin }, signal, delivery: 'queue' },
    )
  })

  it('writes no origin field when the caller sent none', async () => {
    const { subagents, delivery } = await bench()

    await expect(subagents.prompt(promptRequest(), signal)).resolves.toEqual({ messageId: 'm-origin' })
    expect(delivery.mock.calls[0]?.[2].source).toEqual({ kind: 'user', rpcId: REQUEST_ID })
    expect(delivery.mock.calls[0]?.[2].source).not.toHaveProperty('origin')
  })
})
