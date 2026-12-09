/**
 * The swarm row's navigation action, deferred until the child Session's right
 * Sidebar surface exists. `openSession` moves the Session on screen, and the
 * Sidebar mounts that session's seat — adopting the store `openTab` writes
 * through — one React commit later; an immediate tab command therefore runs
 * too early. The reveal registers the row as pending, waits for `mounted` to
 * report the child, then opens the tab through the on-screen-session command
 * on the next frame, retrying the residual mount race a bounded number of
 * times. Pure over its services, so specs drive it with mocks and a manual
 * frame queue without render machinery.
 */
import type { SessionId } from '@deepseek-ai/dsh-session/types'

/** Give-up cap for the mount race: one reveal retries at most this many failed frames. */
const MAX_ATTEMPTS = 10

/** The services one deferred reveal needs, structural for tests. */
export interface SwarmRevealServices {
  /** Make the session the one on screen, as the Session list rows do. */
  openSession(sessionId: SessionId): void
  /** The Session on screen; the reveal waits for it to report the row's session. */
  mounted: {
    getSnapshot(): SessionId | undefined
    subscribe(listener: () => void): () => void
  }
  /** Open one tab kind in the Session on screen; throws while its surface is not mounted yet. */
  openTab(kind: string): void
  /** Run one callback on the next frame, past the pending React commit. */
  schedule(fn: () => void): void
}

/** The controller one plugin instance holds for its whole lifetime. */
export interface SwarmReveal {
  /** Navigate one row: open the child session, then reveal its tab once its surface exists. */
  openRow(sessionId: SessionId, kind: string): void
  /** Drop the pending reveal and stop watching the on-screen Session. */
  dispose(): void
}

/**
 * Build the row navigation controller.
 * @param services - the navigation services; the subscription lives for the controller's lifetime.
 * @returns the controller; `dispose` removes the `mounted` subscription.
 */
export function swarmReveal(services: SwarmRevealServices): SwarmReveal {
  let pending: { readonly sessionId: SessionId; readonly kind: string } | undefined
  let failedAttempts = 0
  let disposed = false

  /** Open the tab on the next frame; a failed frame retries, up to {@link MAX_ATTEMPTS}. */
  function revealNow(sessionId: SessionId, kind: string): void {
    services.schedule(() => {
      // The intent names the session it was for; a frame that finds another session on screen is stale.
      if (disposed || services.mounted.getSnapshot() !== sessionId) return
      try {
        services.openTab(kind)
        failedAttempts = 0
      } catch (error) {
        if (!(error instanceof Error) || error.message !== 'sidebarRight: no session surface is mounted') throw error
        failedAttempts += 1
        if (failedAttempts >= MAX_ATTEMPTS) {
          console.warn(`ui-swarm-catalog: swarm tab reveal gave up after ${MAX_ATTEMPTS} frames (session ${sessionId})`)
          failedAttempts = 0
          return
        }
        revealNow(sessionId, kind)
      }
    })
  }

  const unsubscribe = services.mounted.subscribe(() => {
    if (disposed || pending === undefined) return
    if (services.mounted.getSnapshot() !== pending.sessionId) {
      // The user moved to a different session before the reveal; the row's intent is stale.
      pending = undefined
      return
    }
    const { sessionId, kind } = pending
    pending = undefined
    revealNow(sessionId, kind)
  })

  return {
    openRow(sessionId, kind) {
      if (disposed) return
      failedAttempts = 0
      services.openSession(sessionId)
      if (services.mounted.getSnapshot() === sessionId) {
        // Already on screen: no `mounted` change will arrive, reveal on the next frame directly.
        revealNow(sessionId, kind)
        return
      }
      pending = { sessionId, kind }
    },
    dispose() {
      disposed = true
      pending = undefined
      unsubscribe()
    },
  }
}
