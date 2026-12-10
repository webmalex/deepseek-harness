import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { describe, expect, it } from 'vitest'

/**
 * Built-artifact smoke for the generated `session/prompt` request codecs: the
 * optional `origin` tag accepts both channel values, omission keeps upstream
 * behavior, and any other value fails before the business method runs.
 */

const artifact = join(fileURLToPath(new URL('..', import.meta.url)), 'lib/typert.host.js')

interface BuiltCodec {
  create(): { safeParse(value: unknown): { success: boolean } }
}

interface BuiltInvocation {
  readonly namespace: string
  readonly method: string
  readonly parameters: readonly { readonly codec: BuiltCodec; readonly strictCodec?: BuiltCodec }[]
}

const request = {
  requestId: 'origin-smoke-1',
  sessionId: 'origin-smoke-session',
  mode: 'queue',
  content: [{ type: 'text', text: 'origin probe' }],
}

describe.skipIf(!existsSync(artifact))('Session prompt built codecs', () => {
  it('accept both origin values, keep an omitted origin valid, and reject any other value', async () => {
    const { TYPERT } = await import(pathToFileURL(artifact).href) as { TYPERT: { invocations: readonly BuiltInvocation[] } }
    const invocation = TYPERT.invocations.find(candidate => candidate.namespace === 'session' && candidate.method === 'prompt')
    if (invocation === undefined) throw new Error('no generated session.prompt invocation')
    const parameter = invocation.parameters[0]
    if (parameter === undefined) throw new Error('session.prompt has no request parameter')
    const codecs = [parameter.codec, parameter.strictCodec]
    for (const codec of codecs) {
      if (codec === undefined) throw new Error('session.prompt request parameter is missing a strict codec')
      const schema = codec.create()
      expect(schema.safeParse(request).success).toBe(true)
      expect(schema.safeParse({ ...request, origin: 'human' }).success).toBe(true)
      expect(schema.safeParse({ ...request, origin: 'automation' }).success).toBe(true)
      expect(schema.safeParse({ ...request, origin: 'program' }).success).toBe(false)
      expect(schema.safeParse({ ...request, origin: 1 }).success).toBe(false)
    }
  })
})
