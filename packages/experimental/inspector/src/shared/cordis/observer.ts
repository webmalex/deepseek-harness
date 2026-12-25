/** Lifecycle-driven Cordis tree publication shared by Host and Client plugin faces. */

import { Context } from '@deepseek-ai/cordis'
import type { CordisTreeSnapshot } from './snapshot.ts'
import { CordisTreeCollector, type CordisTreeLimits } from './collector.ts'

/** Receives one complete semantic snapshot after a coalesced Cordis mutation. */
export type CordisTreeSnapshotListener = (snapshot: CordisTreeSnapshot) => void

/** The one warning logged when tree publication degrades.
 *
 * `fork: fork-inspector-publish-shield` (kb/dsh): a snapshot over the
 * source-frame budget throws inside `queueMicrotask`, nothing catches it and
 * the whole process dies with every Session it hosts. */
export const CORDIS_TREE_DEGRADED_MESSAGE =
  'experimental-inspector: cordis tree publication degraded (source-frame limit); observation stopped, host kept alive'

/**
 * Observe one Cordis realm and publish immutable tree replacements.
 *
 * A publication that throws (a snapshot over the source-frame budget)
 * degrades instead of escaping: listeners are unregistered, retained objects
 * released and one warning logged. The observation never resumes; the
 * returned disposer stays safe to call.
 * @param ctx - Plugin context whose root is inspected and whose effects own listeners.
 * @param listener - Consumer of complete snapshots in the inspected realm.
 * @param limits - Snapshot node and encoded-byte limits.
 * @returns A disposer that unregisters listeners and releases retained objects.
 */
export function observeCordisTree(
  ctx: Context,
  listener: CordisTreeSnapshotListener,
  limits: CordisTreeLimits,
): () => void {
  const collector = new CordisTreeCollector(ctx[Context.root], limits)
  const disposers: Array<() => void> = []
  let scheduled = false
  let closed = false
  const release = (): void => {
    if (closed) return
    closed = true
    for (const dispose of disposers) dispose()
    collector.close()
  }
  const publish = (): void => {
    scheduled = false
    if (closed) return
    try {
      listener(collector.snapshot())
    } catch (error) {
      // Runs from queueMicrotask (or the synchronous first publication): an
      // uncaught throw here kills the process. Stop observing instead.
      release()
      ctx.logger.warn(CORDIS_TREE_DEGRADED_MESSAGE, error)
    }
  }
  const schedule = (): void => {
    if (scheduled || closed) return
    scheduled = true
    queueMicrotask(publish)
  }
  disposers.push(
    ctx.on('internal/plugin', schedule, { global: true }),
    ctx.on('internal/status', schedule, { global: true }),
  )
  publish()
  return release
}
