/**
 * The swarm row's navigation action, pure over its two service calls so specs
 * record them without render machinery: the child session becomes the Session
 * on screen, then its swarm tab opens in that session's right Sidebar, so the
 * tab survives the move to the child.
 */
import type { SessionId } from '@deepseek-ai/dsh-session/types'

/** The two navigation services one row's open action needs, structural for tests. */
export interface SwarmNavigationServices {
  /** Make the session the one on screen, as the Session list rows do. */
  openSession(sessionId: SessionId): void
  /** Open one tab kind in that session's right Sidebar. */
  openTabIn(sessionId: SessionId, kind: string): void
}

/**
 * Open one swarm row: its session first, then its swarm tab in that session.
 * @param services - the navigation services, called in this order.
 * @param sessionId - the child session to open.
 * @param kind - the tab kind to open in the child session.
 */
export function swarmOpenSession(
  services: SwarmNavigationServices,
  sessionId: SessionId,
  kind: string,
): void {
  services.openSession(sessionId)
  services.openTabIn(sessionId, kind)
}
