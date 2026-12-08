/**
 * Fork-owned coverage of the child `cwd` parameter and its optional root policy.
 * It lives in its own file so upstream changes to `tool-subagent.spec.ts` merge
 * without conflicts.
 */

import { afterEach, describe, expect, it } from 'vitest'
import { mkdirSync, mkdtempSync, rmSync, symlinkSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { Context } from '@deepseek-ai/cordis'
import { brandString } from '@deepseek-ai/dsh-brand'
import { mountAgentLoopTestDependencies } from '@deepseek-ai/dsh-agent-loop-testkit'
import type { Agent } from '@deepseek-ai/dsh-agent'
import AgentLoop from '@deepseek-ai/dsh-agent-loop'
import type { SessionId } from '@deepseek-ai/dsh-session'
import * as JsonlSessionPersistence from '@deepseek-ai/dsh-session-persistence-jsonl'
import SubagentRuntime from '@deepseek-ai/dsh-subagent'
import * as SubagentSpawn from '@deepseek-ai/dsh-subagent-spawn-in-process'
import { MockAdapter, textResponse } from '../../../core/agent-loop/tests/mock-adapter.ts'
import type { Config } from '../src/index.ts'
import * as tool from '../src/index.ts'
import * as mock from './scripted-provider.ts'
import { callSubagent, ownContext, setup, text } from './harness.ts'

/** Resources a test created, released after it in reverse creation order. */
const cleanups: (() => void | Promise<void>)[] = []
afterEach(async () => {
  for (const cleanup of cleanups.splice(0).reverse()) await cleanup()
})

/**
 * Create `roots/inside`, a sibling `outside`, a symlink from inside the roots to
 * `outside`, and a symlink to the roots.
 * @returns the directories of one policy fixture.
 */
function directories() {
  const base = mkdtempSync(path.join(tmpdir(), 'dsh-tool-subagent-child-cwd-'))
  const roots = path.join(base, 'roots')
  const inside = path.join(roots, 'inside')
  const outside = path.join(base, 'outside')
  mkdirSync(inside, { recursive: true })
  mkdirSync(outside, { recursive: true })
  symlinkSync(outside, path.join(roots, 'escape'))
  symlinkSync(roots, path.join(base, 'roots-link'))
  cleanups.push(() => { rmSync(base, { recursive: true, force: true }) })
  return { roots, inside, outside, escape: path.join(roots, 'escape'), rootsLink: path.join(base, 'roots-link') }
}

let counter = 0

/**
 * Mount the tool over the real filesystem and working-directory service, with a
 * scripted external provider.
 * @param config - tool configuration under test.
 * @param options - original directory of the calling agent and provider scripting.
 * @returns the context and the calling agent.
 */
async function setupCwd(
  config: Config,
  options: { cwd?: string; mock?: Partial<mock.Config> } = {},
): Promise<{ ctx: Context; parent: Agent }> {
  const ctx = ownContext(new Context())
  await mountAgentLoopTestDependencies(ctx, { workingDirectory: true })
  await ctx.plugin(AgentLoop, { agents: [] })
  await ctx.plugin(SubagentRuntime)
  await mock.mountScriptedProvider(ctx, { name: 'mock', ...options.mock })
  await ctx.plugin(tool, config)
  const { agent: parent } = await ctx.agents.create({
    sessionId: brandString<SessionId>(`child-cwd-parent-${++counter}`),
    ...options.cwd === undefined ? {} : { meta: { cwd: options.cwd } },
  })
  return { ctx, parent }
}

/**
 * Mount the tool over a local spawn provider with durable sessions, so a start
 * reaches the working-directory service's own validation.
 * @param config - tool configuration under test; the provider is always `spawn`.
 * @returns the context and the calling agent.
 */
async function setupLocal(config: Partial<Config> = {}): Promise<{ ctx: Context; parent: Agent }> {
  const ctx = new Context()
  const root = mkdtempSync(path.join(tmpdir(), 'dsh-tool-subagent-child-cwd-sessions-'))
  cleanups.push(async () => {
    await ctx.fiber.dispose()
    rmSync(root, { recursive: true, force: true })
  })
  await mountAgentLoopTestDependencies(ctx, { workingDirectory: true })
  await ctx.plugin(JsonlSessionPersistence, { root })
  await ctx.plugin(AgentLoop, { agents: [] })
  await ctx.plugin(SubagentRuntime)
  await ctx.plugin(SubagentSpawn, { providerName: 'spawn' })
  await ctx.plugin(tool, { provider: 'spawn', ...config })
  ctx.llm.registerAdapter(['mock'], new MockAdapter([textResponse('child answer')]))
  const { agent: parent } = await ctx.agents.create({
    sessionId: brandString<SessionId>(`child-cwd-local-parent-${++counter}`),
    agentOptions: { provider: 'mock', model: 'mock' },
  })
  return { ctx, parent }
}

/** Read the model-visible parameters of the registered `subagent` tool. */
function parameters(ctx: Context): Record<string, { description?: string }> {
  const schema = ctx.tools.getAll().find(s => s.name === 'subagent')!
  return (schema.parameters as { properties: Record<string, { description?: string }> }).properties
}

/** Request a child directory through the registered `subagent` tool. */
function requestCwd(ctx: Context, parent: Agent, cwd: string) {
  return callSubagent(ctx, { description: 'work in a checkout', prompt: 'list the packages', cwd }, { agent: parent })
}

/** Record every directory the scripted provider is started with. */
function starts(): { seen: (string | undefined)[]; mock: { onStart: (request: { cwd?: string }) => void } } {
  const seen: (string | undefined)[] = []
  return { seen, mock: { onStart: (request) => { seen.push(request.cwd) } } }
}

describe('tool-subagent child cwd', () => {

  it('exposes the parameter by default, without any child cwd configuration', async () => {
    // The upstream harness mounts the tool with its ordinary configuration only.
    const ctx = await setup({ provider: 'mock' })
    expect(Object.keys(parameters(ctx)).sort()).toEqual(['cwd', 'description', 'name', 'prompt'])
    expect(parameters(ctx).cwd!.description).not.toContain('Must be inside')
  })

  it('removes the parameter only when explicitly disabled', async () => {
    const off = await setup({ provider: 'mock', childCwd: false })
    expect(Object.keys(parameters(off)).sort()).toEqual(['description', 'name', 'prompt'])
    const on = await setup({ provider: 'mock', childCwd: true })
    expect(Object.keys(parameters(on)).sort()).toEqual(['cwd', 'description', 'name', 'prompt'])
  })

  it('names the allowed roots in the parameter description while roots are configured', async () => {
    const dirs = directories()
    const limited = await setupCwd({ provider: 'mock', childCwdRoots: [dirs.roots] })
    expect(parameters(limited.ctx).cwd!.description).toContain(`Must be inside one of: ${dirs.roots}.`)
  })

  it('starts the child in any requested directory while no roots are configured', async () => {
    const dirs = directories()
    const { seen, mock: scripted } = starts()
    const { ctx, parent } = await setupCwd({ provider: 'mock' }, { mock: scripted })
    const parentCwd = ctx.workingDirectory.get(parent.session)
    const result = await requestCwd(ctx, parent, dirs.outside)
    expect(result.isError, text(result)).toBe(false)
    expect(seen).toEqual([dirs.outside])
    expect(ctx.workingDirectory.get(parent.session)).toBe(parentCwd)
  })

  it('starts the child in a requested directory inside the roots without moving the parent', async () => {
    const dirs = directories()
    const { seen, mock: scripted } = starts()
    const { ctx, parent } = await setupCwd({ provider: 'mock', childCwdRoots: [dirs.roots] }, { mock: scripted })
    const parentCwd = ctx.workingDirectory.get(parent.session)
    const result = await requestCwd(ctx, parent, dirs.inside)
    expect(result.isError, text(result)).toBe(false)
    expect(seen).toEqual([dirs.inside])
    expect(ctx.workingDirectory.get(parent.session)).toBe(parentCwd)
  })

  it('resolves a relative requested directory from the parent directory', async () => {
    const dirs = directories()
    const { seen, mock: scripted } = starts()
    const { ctx, parent } = await setupCwd({ provider: 'mock', childCwdRoots: [dirs.roots] }, { cwd: dirs.roots, mock: scripted })
    const result = await requestCwd(ctx, parent, 'inside')
    expect(result.isError, text(result)).toBe(false)
    expect(seen).toEqual([dirs.inside])
    expect(ctx.workingDirectory.get(parent.session)).toBe(dirs.roots)
  })

  it('rejects a requested directory outside the roots and starts no child', async () => {
    const dirs = directories()
    const { seen, mock: scripted } = starts()
    const { ctx, parent } = await setupCwd({ provider: 'mock', childCwdRoots: [dirs.roots] }, { mock: scripted })
    for (const cwd of [dirs.outside, dirs.escape, '~']) {
      const result = await requestCwd(ctx, parent, cwd)
      expect(result.isError, text(result)).toBe(true)
      expect(text(result)).toContain('outside the directories this tool may start a subagent in')
      expect(text(result)).toContain(JSON.stringify(dirs.roots))
    }
    expect(seen).toEqual([])
  })

  it('accepts a root spelled through a symlink', async () => {
    const dirs = directories()
    const { seen, mock: scripted } = starts()
    const { ctx, parent } = await setupCwd({ provider: 'mock', childCwdRoots: [dirs.rootsLink] }, { mock: scripted })
    const result = await requestCwd(ctx, parent, dirs.inside)
    expect(result.isError, text(result)).toBe(false)
    expect(seen).toEqual([dirs.inside])
  })

  it('still enforces the roots of a row that also says childCwd: true', async () => {
    // Rows written for the earlier opt-in contract keep their restriction.
    const dirs = directories()
    const { seen, mock: scripted } = starts()
    const { ctx, parent } = await setupCwd({ provider: 'mock', childCwd: true, childCwdRoots: [dirs.roots] }, { mock: scripted })
    const denied = await requestCwd(ctx, parent, dirs.outside)
    expect(denied.isError, text(denied)).toBe(true)
    const allowed = await requestCwd(ctx, parent, dirs.inside)
    expect(allowed.isError, text(allowed)).toBe(false)
    expect(seen).toEqual([dirs.inside])
  })

  it('ignores the roots of a row that disables the parameter', async () => {
    const dirs = directories()
    const { seen, mock: scripted } = starts()
    const { ctx, parent } = await setupCwd({ provider: 'mock', childCwd: false, childCwdRoots: [dirs.roots] }, { mock: scripted })
    const result = await requestCwd(ctx, parent, dirs.outside)
    expect(result.isError, text(result)).toBe(false)
    expect(seen).toEqual([ctx.workingDirectory.get(parent.session)])
  })

  it.each([false, true])('leaves a missing directory to the seam, which starts no child (roots configured: %s)', async (limited) => {
    const dirs = directories()
    const { ctx, parent } = await setupLocal({ ...limited ? { childCwdRoots: [dirs.roots] } : {} })
    const result = await requestCwd(ctx, parent, path.join(dirs.roots, 'missing'))
    expect(result.isError, text(result)).toBe(true)
    expect(text(result)).toContain('directory does not exist')
    expect(ctx.agents.list().map(agent => agent.id)).toEqual([parent.id])
  })

  it('applies the loader defaults: the parameter is on for a row without the keys', async () => {
    // Schemastery fills defaults only through the loader, not in a direct apply().
    const ctx = await setup(tool.Config({ provider: 'mock' }) as Config)
    expect(Object.keys(parameters(ctx)).sort()).toEqual(['cwd', 'description', 'name', 'prompt'])
  })

  it.each([
    [{ provider: 'mock', childCwdRoots: ['relative/root'] }, 'must be absolute paths or start with'],
    [{ provider: 'mock', childCwdRoots: [''] }, 'must be absolute paths or start with'],
    [{ provider: 'mock', childCwdRoots: ['/srv/repos'] }, 'childCwdRoots requires the fs service'],
  ] satisfies [Config, string][])('rejects invalid root configuration at mount: %j', async (config, message) => {
    await expect(setup(config)).rejects.toThrow(message)
  })
})
