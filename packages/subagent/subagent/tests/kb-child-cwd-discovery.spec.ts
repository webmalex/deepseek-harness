import { startTestActivation } from './local-activation.ts'
import { mkdtemp, mkdir, realpath, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { Context } from '@deepseek-ai/cordis'
import { describe, expect, it, onTestFinished, vi } from 'vitest'
import * as AgentInstructions from '@deepseek-ai/dsh-agent-instructions'
import AgentLoop from '@deepseek-ai/dsh-agent-loop'
import { mountAgentLoopTestDependencies } from '@deepseek-ai/dsh-agent-loop-testkit'
import { createUserMessage } from '@deepseek-ai/dsh-llm'
import type { SessionId } from '@deepseek-ai/dsh-session'
import * as JsonlSessionPersistence from '@deepseek-ai/dsh-session-persistence-jsonl'
import SkillRegistry from '@deepseek-ai/dsh-skill'
import * as SkillFileSystem from '@deepseek-ai/dsh-skill-filesystem'
import * as ToolSkill from '@deepseek-ai/dsh-tool-skill'
import * as Spawn from '@deepseek-ai/dsh-subagent-spawn-in-process'
import { brandString } from '@deepseek-ai/dsh-brand'
import { MockAdapter, textResponse } from '../../../core/agent-loop/tests/mock-adapter.ts'
import SubagentRuntime from '../src/index.ts'
import { TestSessionQuery } from './test-session-query.ts'

/** Create one checkout that carries a single project skill and one instruction file. */
async function checkout(root: string, name: string): Promise<string> {
  const dir = join(root, name)
  const skill = join(dir, '.agents', 'skills', `skill-of-${name}`)
  await mkdir(join(dir, '.git'), { recursive: true })
  await mkdir(skill, { recursive: true })
  await writeFile(join(skill, 'SKILL.md'),
    `---\nname: skill-of-${name}\ndescription: "Project skill of checkout ${name}"\n---\n\nBody of ${name}.\n`)
  await writeFile(join(dir, 'AGENTS.md'), `# ${name}\n\nInstructions of checkout ${name}.\n`)
  return realpath(dir)
}

async function fixture() {
  const root = await mkdtemp(join(tmpdir(), 'dsh-child-skills-'))
  const home = join(root, 'home')
  const first = await checkout(root, 'first')
  const second = await checkout(root, 'second')
  const ctx = new Context()
  onTestFinished(async () => {
    await ctx.fiber.dispose()
    await rm(root, { recursive: true, force: true })
  })
  await mountAgentLoopTestDependencies(ctx, { workingDirectory: true })
  await ctx.plugin(AgentLoop, { agents: [] })
  await ctx.plugin(JsonlSessionPersistence, { root: join(root, 'sessions') })
  await ctx.plugin(TestSessionQuery)
  await ctx.plugin(SubagentRuntime)
  await ctx.plugin(Spawn, { providerName: 'spawn' })
  await ctx.plugin(SkillRegistry)
  await ctx.plugin(SkillFileSystem, { dshHome: join(home, '.dsh'), agentsHome: join(home, '.agents'), watch: false })
  await ctx.plugin(ToolSkill)
  vi.stubEnv('DSH_HOME', join(home, '.dsh'))
  vi.stubEnv('DSH_AGENTS_HOME', join(home, '.agents'))
  onTestFinished(() => { vi.unstubAllEnvs() })
  await ctx.plugin(AgentInstructions, { maxBytes: 65536 })
  const adapter = new MockAdapter([textResponse('parent'), textResponse('child')])
  ctx.llm.registerAdapter(['mock'], adapter)
  const { agent: parent } = await ctx.agents.create({
    sessionId: brandString<SessionId>('skills-parent'),
    meta: { cwd: first },
    agentOptions: { provider: 'mock', model: 'mock' },
  })
  return { ctx, parent, first, second }
}

/** Join the text of the user messages a Session recorded under one instruction source kind. */
function recorded(agent: { session: { snapshotEvents: () => readonly { type: string; data?: unknown }[] } }, kind: string): string {
  return agent.session.snapshotEvents()
    .filter(event => event.type === 'user/message' && JSON.stringify(event.data).includes(`"kind":"${kind}"`))
    .map(event => JSON.stringify(event.data))
    .join('\n')
}

describe('subagent directory discovery', () => {
  it('discovers the skills and instructions of the requested directory in the child only', async () => {
    const { ctx, parent, first, second } = await fixture()
    parent.followup(createUserMessage({ content: [{ type: 'text', text: 'parent turn' }], source: { kind: 'user' } }))
    await parent.whenIdle()
    expect(recorded(parent, 'skill-catalog')).toContain('skill-of-first')
    expect(recorded(parent, 'skill-catalog')).not.toContain('skill-of-second')
    expect(recorded(parent, 'agent-instructions')).toContain('Instructions of checkout first.')
    expect(recorded(parent, 'agent-instructions')).not.toContain('Instructions of checkout second.')
    const run = await startTestActivation(ctx, 'spawn', {
      parent, cwd: second, prompt: [{ type: 'text', text: 'child turn' }], signal: new AbortController().signal,
    })
    await run.result
    const child = run.localAgent
    expect(child.session.header.cwd).toBe(first)
    expect(ctx.workingDirectory.get(child.session)).toBe(second)
    expect(child.session.snapshotEvents().findLast(event => event.type === 'workspace-root/change')?.data).toEqual({ cwd: second })
    expect(recorded(child, 'skill-catalog')).toContain('skill-of-second')
    expect(recorded(child, 'skill-catalog')).not.toContain('skill-of-first')
    expect(recorded(child, 'agent-instructions')).toContain('Instructions of checkout second.')
    expect(recorded(child, 'agent-instructions')).not.toContain('Instructions of checkout first.')
    await run.dispose()
  })
})
