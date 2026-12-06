// kb/dsh `idleRequiresShellForeground` (pty-send-false-completed): a silent
// foreground command settles `inferred_idle` after the silence bound although it
// is still alive — the cause of a false "completed" for background sends.
// With the flag on, a foreign foreground group holds the send until the shell
// regains the foreground. Off (upstream default), behaviour is unchanged.
import { spawnSync } from 'node:child_process'
import { afterEach, describe, expect, it } from 'vitest'
import { harness, type Harness } from './kb-harness-share.ts'

const live: Harness[] = []
afterEach(async () => {
  for (const h of live.splice(0)) await h.ctx.fiber.dispose()
})

function childrenOf(pid: number): string[] {
  const out = spawnSync('pgrep', ['-P', String(pid)], { encoding: 'utf8' })
  return (out.stdout ?? '').split('\n').map(s => s.trim()).filter(Boolean)
}

async function openShell(h: Harness): Promise<{ sessionId: Awaited<ReturnType<Harness['ctx']['terminals']['spawn']>>['sessionId']; pid: number | undefined }> {
  const created = await h.ctx.terminals.spawn(h.agent, { type: 'shell', name: 'main', cwd: h.root })
  const pid = h.ctx.terminals.list(h.agent).find(s => s.sessionId === created.sessionId)?.pid
  return { sessionId: created.sessionId, pid }
}

const SILENCE = 300

describe('idleRequiresShellForeground', () => {
  it('upstream default: a silent live command still settles inferred_idle', async () => {
    const h = await harness('danger-full-access', { idleSilenceMs: SILENCE, timeoutMs: 8_000 })
    live.push(h)
    const { sessionId, pid } = await openShell(h)
    const op = h.ctx.terminals.startSend(h.agent, sessionId, { text: 'sleep 60', submit: true })
    const result = await op.done
    expect(result.waitReason).toBe('inferred_idle')
    // …although the command is alive: this is the measured false-completed cause.
    expect(pid === undefined ? [] : childrenOf(pid)).toHaveLength(1)
  }, 20_000)

  it('flag on: a silent live command does NOT settle until it exits', async () => {
    const h = await harness('danger-full-access', { idleSilenceMs: SILENCE, timeoutMs: 8_000 }, 'bash', { idleRequiresShellForeground: true })
    live.push(h)
    const { sessionId } = await openShell(h)
    const op = h.ctx.terminals.startSend(h.agent, sessionId, { text: 'sleep 60', submit: true })
    // well past every silence/grace bound: the send must still be pending
    await new Promise(resolve => setTimeout(resolve, SILENCE * 4))
    let settled = false
    void op.done.then(() => { settled = true })
    await new Promise(resolve => setTimeout(resolve, 20))
    expect(settled).toBe(false)
    expect(h.ctx.terminals.list(h.agent).find(s => s.sessionId === sessionId)?.status.kind).toBe('running')
    // prove it is the foreground fact that holds it: kill the command, the send completes
    spawnSync('pkill', ['-f', 'sleep 60'])
    const result = await op.done
    expect(['stdin_read', 'inferred_idle']).toContain(result.waitReason)
  }, 30_000)

  it('flag on: a quiet foreground command settles normally once the shell owns the foreground', async () => {
    const h = await harness('danger-full-access', { idleSilenceMs: SILENCE, timeoutMs: 8_000 }, 'bash', { idleRequiresShellForeground: true })
    live.push(h)
    const { sessionId } = await openShell(h)
    const t0 = Date.now()
    const op = h.ctx.terminals.startSend(h.agent, sessionId, { text: 'true', submit: true })
    const result = await op.done
    // `true` exits at once and the shell takes the foreground back: no foreign group to hold on
    expect(['stdin_read', 'inferred_idle']).toContain(result.waitReason)
    expect(Date.now() - t0).toBeLessThan(5_000)
  }, 20_000)
})
