import { executeToolFixture } from '@deepseek-ai/dsh-tool-testkit'
import * as NativeToolRegistry from '@deepseek-ai/dsh-tool-registry-native'
import SessionProjectionRegistry from '@deepseek-ai/dsh-session-projection'
import { spawn } from 'node:child_process'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createInboxStub, createUnpublishedSession, MemorySessionDataService, unsupportedModel, provideWorkingDirectoryFixture } from '@deepseek-ai/dsh-agent-loop-testkit'
import { Context } from '@deepseek-ai/cordis'
import { brandString } from '@deepseek-ai/dsh-brand'
import AgentRegistry from '@deepseek-ai/dsh-agent'
import type { Agent } from '@deepseek-ai/dsh-agent'
import type { ToolCallId } from '@deepseek-ai/dsh-llm'
import LocalJobRegistry from '@deepseek-ai/dsh-jobs-local'
import * as ToolJobs from '@deepseek-ai/dsh-tool-jobs'
import { type SessionId } from '@deepseek-ai/dsh-session'
import SystemPrompt from '@deepseek-ai/dsh-system-prompt'
import TerminalSessionService from '@deepseek-ai/dsh-terminal'
import type { TerminalBackend, TerminalBackendSession, TerminalSendOperation, TerminalSendRequest, TerminalSendResult, TerminalSessionStatus, TerminalSignal } from '@deepseek-ai/dsh-terminal'
import ToolRuntime from '@deepseek-ai/dsh-tools'
import * as ToolPty from '@deepseek-ai/dsh-tool-terminal'
import { settleBackgroundSend } from '../src/background.ts'
import { foregroundChildren, waitForForegroundExit } from '../src/foreground-exit.ts'
import type { ForegroundExitProbe } from '../src/foreground-exit.ts'

// Tool-level tests must not depend on the host process tree behind the stub
// session's pid, so each test scripts the pgrep outcome; unset overrides fall
// through to the real probe.
const probeOverride = vi.hoisted(() => ({ children: undefined as undefined | ((pid: number) => boolean | undefined) }))
vi.mock('../src/foreground-exit.ts', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../src/foreground-exit.ts')>()
  return {
    ...actual,
    foregroundChildren: (pid: number): boolean | undefined =>
      probeOverride.children !== undefined ? probeOverride.children(pid) : actual.foregroundChildren(pid),
  }
})

beforeEach(() => { probeOverride.children = undefined })

class SettlingSession implements TerminalBackendSession {
  readonly motd = 'kb stub prompt'
  readonly pid = 42
  statusValue: TerminalSessionStatus = { kind: 'running' }

  startSend(_request: TerminalSendRequest): TerminalSendOperation {
    let settle!: () => void
    const done = new Promise<void>((resolve) => { settle = resolve }).then((): TerminalSendResult => ({
      viewport: 'kb output',
      waitReason: 'stdin_read',
      sessionStatus: this.statusValue,
      truncated: false,
    }))
    queueMicrotask(settle)
    return {
      done,
      readOutput: () => ({ delta: '', truncated: false }),
      cancel: () => {
        settle()
        return true
      },
    }
  }

  read() {
    return { text: '', totalLines: 0, lineBegin: 0, lineEnd: 0, truncated: false }
  }

  async signal(_signal: TerminalSignal) {
    return { delivered: true as const, targetPgid: 10 }
  }

  status() { return this.statusValue }

  async close() {
    this.statusValue = { kind: 'exited', exitCode: 0, signal: null }
  }
}

function stubBackend() {
  const sessions: SettlingSession[] = []
  const backend: TerminalBackend = {
    type: 'stub',
    async spawn() {
      const session = new SettlingSession()
      sessions.push(session)
      return session
    },
  }
  return { backend, sessions }
}

async function setup(config: ToolPty.Config = {}) {
  const ctx = new Context()
  provideWorkingDirectoryFixture(ctx)
  await ctx.plugin(MemorySessionDataService)
  await ctx.plugin(SessionProjectionRegistry)
  await ctx.plugin(SystemPrompt)
  await ctx.plugin(ToolRuntime)
  await ctx.plugin(NativeToolRegistry)
  await ctx.plugin(AgentRegistry)
  await ctx.plugin(TerminalSessionService)
  await ctx.plugin(LocalJobRegistry)
  await ctx.plugin(ToolJobs)
  const stub = stubBackend()
  ctx.terminals.registerBackend(stub.backend)
  await ctx.plugin(ToolPty, config)
  const scope = ctx.plugin(() => {})
  const id = brandString<SessionId>('kb-ptybg-agent')
  const session = await createUnpublishedSession(ctx, { id })
  const agent: Agent = {
    id, options: {}, session, model: unsupportedModel(),
    inbox: createInboxStub(),
    status: 'idle',
    ctx: scope.ctx,
    send: () => {},
    followup: () => {}, steer: () => {}, inject: () => {}, cancel() {},
    runMaintenance: job => job(new AbortController().signal),
    whenIdle: () => Promise.resolve(),
  }
  await ctx.agents.register(agent)
  return { ctx, stub, agent }
}

let callNumber = 0
function call(ctx: Context, name: string, args: unknown, agent: Agent) {
  return executeToolFixture(ctx, {
    signal: new AbortController().signal,
    callId: brandString<ToolCallId>(`kb-ptybg-${++callNumber}`),
    name,
    arguments: args,
    agent,
  })
}

function text(result: { content: { type: string; text?: string }[] }): string {
  return result.content.filter(block => block.type === 'text').map(block => block.text).join('')
}

function backgroundJobId(result: Awaited<ReturnType<typeof call>>): string {
  if (!('value' in result)) throw new Error('missing background job result')
  const value = result.value
  if (typeof value !== 'object' || value === null || !('jobId' in value) || typeof value.jobId !== 'string') {
    throw new Error('missing background job id')
  }
  expect(value.jobId).toMatch(/^pty-send-[0-9a-f]{16}$/)
  return value.jobId
}

function settledSend(over: Partial<TerminalSendResult> = {}): TerminalSendResult {
  return { viewport: 'kb output', waitReason: 'stdin_read', sessionStatus: { kind: 'running' }, truncated: false, ...over }
}

/**
 * A probe that scripts one poll per interval: `children` receives the current
 * poll number, `snapshot` stops publishing after `snapshots` polls, and
 * `cancelled` flips on after `cancelledAfter` polls.
 */
function scriptedProbe(
  children: (poll: number) => boolean | undefined,
  opts: { snapshots?: number; exposePid?: boolean; cancelledAfter?: number } = {},
) {
  let polls = 0
  const childPids: number[] = []
  const probe: ForegroundExitProbe = {
    intervalMs: 1,
    snapshot: () => {
      polls += 1
      if (polls > (opts.snapshots ?? Number.POSITIVE_INFINITY)) return undefined
      return { pid: opts.exposePid === false ? undefined : 7 }
    },
    children: (pid) => {
      childPids.push(pid)
      return children(polls)
    },
  }
  return { probe, polls: () => polls, childPids, cancelled: () => polls >= (opts.cancelledAfter ?? Number.POSITIVE_INFINITY) }
}

describe('waitForForegroundExit (kb-dsh:ptybg-fact-check)', () => {
  it('polls until children stay gone for the debounce, resetting on live children', async () => {
    // Alive, alive, one miss, alive again, then the three childless polls that confirm.
    const seq: boolean[] = [true, true, false, true, false, false, false]
    const run = scriptedProbe(poll => seq[poll - 1] ?? false)
    await waitForForegroundExit(run.probe, run.cancelled)
    expect(run.polls()).toBe(7)
  })

  it('confirms an exit without ever seeing children only at the full budget', async () => {
    const run = scriptedProbe(() => false)
    await waitForForegroundExit(run.probe, run.cancelled)
    expect(run.polls()).toBe(15)
  })

  it('ends as soon as the session snapshot leaves the running state', async () => {
    const run = scriptedProbe(() => true, { snapshots: 2 })
    await waitForForegroundExit(run.probe, run.cancelled)
    expect(run.polls()).toBe(3)
  })

  it('does not count polls whose child check could not run', async () => {
    // Unavailable evidence must not reach the 15-poll budget: the wait ends
    // only through cancellation, after all 20 scripted polls.
    const run = scriptedProbe(() => undefined, { cancelledAfter: 20 })
    await waitForForegroundExit(run.probe, run.cancelled)
    expect(run.polls()).toBe(20)
  })

  it('keeps waiting without a pid to inspect and never probes children', async () => {
    const run = scriptedProbe(() => true, { exposePid: false, cancelledAfter: 5 })
    await waitForForegroundExit(run.probe, run.cancelled)
    expect(run.polls()).toBe(5)
    expect(run.childPids).toEqual([])
  })

  it('returns before the first poll on immediate cancellation', async () => {
    const run = scriptedProbe(() => true, { cancelledAfter: 0 })
    await waitForForegroundExit(run.probe, run.cancelled)
    expect(run.polls()).toBe(0)
  })
})

describe('settleBackgroundSend', () => {
  it('completes on the settle facts when the fact-check is disabled', async () => {
    const settle = await settleBackgroundSend(settledSend(), undefined, () => false)
    expect(settle).toEqual({ status: 'completed', detail: 'wait: stdin_read' })
  })

  it('holds the settle until the confirmed exit and appends the pty-bg detail', async () => {
    const seq: boolean[] = [true, true, false, false, false]
    const run = scriptedProbe(poll => seq[poll - 1])
    const settle = await settleBackgroundSend(settledSend(), run.probe, run.cancelled)
    expect(settle.status).toBe('completed')
    expect(settle.detail).toBe('wait: stdin_read\n[pty-bg: settled on stdin_read; completed after confirmed foreground exit]')
  })

  it('accepts a session_exit settle without polling', async () => {
    const run = scriptedProbe(() => true)
    const settle = await settleBackgroundSend(
      settledSend({ waitReason: 'session_exit', sessionStatus: { kind: 'exited', exitCode: null, signal: null } }),
      run.probe,
      run.cancelled,
    )
    expect(settle).toEqual({ status: 'completed', detail: 'session exited: unknown' })
    expect(run.polls()).toBe(0)
  })

  it('reports killed with the wait detail when cancelled during the wait', async () => {
    const run = scriptedProbe(() => true, { cancelledAfter: 3 })
    const settle = await settleBackgroundSend(settledSend(), run.probe, run.cancelled)
    expect(settle.status).toBe('killed')
    expect(settle.detail).toContain('[pty-bg: settled on stdin_read; completed after confirmed foreground exit]')
  })
})

describe('background send done-handler fact-check', () => {
  it('completes a background send only after the confirmed foreground exit', async () => {
    // Twenty polls of a live command, then three childless polls confirm the
    // exit; the settle itself arrived immediately and proves nothing.
    let calls = 0
    probeOverride.children = () => ++calls <= 20
    const { ctx, agent } = await setup({ backgroundSendExitPollMs: 5 })
    await call(ctx, 'terminal_open', { type: 'stub' }, agent)
    const started = await call(ctx, 'terminal_send', { sessionId: 'pty-1', text: 'sleep 60', run_in_background: true }, agent)
    const jobId = backgroundJobId(started)
    expect(text(await call(ctx, 'job_output', { job_id: jobId }, agent))).toContain('[status: running')
    await expect.poll(async () => text(await call(ctx, 'job_output', { job_id: jobId }, agent)), { timeout: 5_000 })
      .toContain('[status: completed')
    expect(text(await call(ctx, 'job_output', { job_id: jobId }, agent)))
      .toContain('[pty-bg: settled on stdin_read; completed after confirmed foreground exit]')
  })

  it('keeps a live command running until job_kill settles it killed', async () => {
    probeOverride.children = () => true
    const { ctx, agent } = await setup({ backgroundSendExitPollMs: 5 })
    await call(ctx, 'terminal_open', { type: 'stub' }, agent)
    const started = await call(ctx, 'terminal_send', { sessionId: 'pty-1', text: 'sleep 600', run_in_background: true }, agent)
    const jobId = backgroundJobId(started)
    expect(text(await call(ctx, 'job_output', { job_id: jobId }, agent))).toContain('[status: running')
    await call(ctx, 'job_kill', { job_id: jobId }, agent)
    await expect.poll(async () => text(await call(ctx, 'job_output', { job_id: jobId }, agent)), { timeout: 5_000 })
      .toContain('[status: killed')
    expect(text(await call(ctx, 'job_output', { job_id: jobId }, agent)))
      .toContain('[pty-bg: settled on stdin_read; completed after confirmed foreground exit]')
  })

  it('completes an exited-session background send without waiting', async () => {
    const { ctx, agent, stub } = await setup()
    await call(ctx, 'terminal_open', { type: 'stub' }, agent)
    stub.sessions[0]!.statusValue = { kind: 'exited', exitCode: null, signal: null }
    const started = await call(ctx, 'terminal_send', { sessionId: 'pty-1', text: 'exit', run_in_background: true }, agent)
    const output = text(await call(ctx, 'job_output', { job_id: backgroundJobId(started), wait: true }, agent))
    expect(output).toContain('[status: completed, session exited: unknown]')
    expect(output).not.toContain('[pty-bg:')
  })
})

const posixSuite = process.platform === 'linux' || process.platform === 'darwin' ? describe : describe.skip

posixSuite('foregroundChildren', () => {
  it('reports live children through pgrep while the child tree exists', async () => {
    // `sh -c` with a trailing command keeps the shell alive over its one
    // sleep child — a single command would exec-replace the shell — so both
    // outcomes are deterministic on POSIX.
    const parent = spawn('sh', ['-c', 'sleep 5; :'], { stdio: 'ignore' })
    const pid = parent.pid
    if (pid === undefined) throw new Error('failed to spawn the pgrep fixture shell')
    try {
      await expect.poll(() => foregroundChildren(pid), { timeout: 2_000 }).toBe(true)
    } finally {
      parent.kill('SIGKILL')
      await new Promise<void>(resolve => parent.once('exit', () => resolve()))
    }
    expect(foregroundChildren(pid)).toBe(false)
  })

  it('reports no evidence when pgrep cannot run', () => {
    const path = process.env.PATH
    process.env.PATH = '/nonexistent-dsh-ptybg'
    try {
      expect(foregroundChildren(process.pid)).toBeUndefined()
    } finally {
      process.env.PATH = path
    }
  })
})
