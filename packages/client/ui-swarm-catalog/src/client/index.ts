/**
 * Browser half: register `swarm` as a right-Sidebar tab type.
 *
 * The type reaches the Sidebar through its public path only: the definition
 * into `ctx.sidebarRightTabs`, the body into the keyed
 * `sidebar.right.pane.tab` seat, and the chip title into
 * `sidebar.right.pane.tab.title`, both under the definition's id. The body
 * reads the Session list through the standard `useSessions` seat and opens a
 * child session through `ctx.uiWorkspace.openSession`, the same call the
 * Session list rows make, and then opens the swarm tab in that session
 * through `ctx.sidebarRight.openTabIn`, so the tab survives the move.
 */
import type { Context as ClientContext } from '@deepseek-ai/cordis'
import type {} from '@deepseek-ai/dsh-api-session-controller/client'
import type {} from '@deepseek-ai/dsh-client-locale/client'
import type {} from '@deepseek-ai/dsh-client-ui-renderer/client'
import type {} from '@deepseek-ai/dsh-client-ui-session/client'
import type {} from '@deepseek-ai/dsh-client-ui-sidebar-right/client'
import type {} from '@deepseek-ai/dsh-client-ui-workspace/client'
import { SWARM_ID, SWARM_KIND, swarmDefinition } from './definition.ts'
import { en, ja, es, fr, de, ru, pt, zh, NS, type SwarmKey } from './locales.ts'
import { swarmOpenSession } from './swarm-navigate.ts'
import { SwarmTabBody, type SwarmTabInjected } from './SwarmTabBody.tsx'
import { SwarmTabTitle } from './SwarmTabTitle.tsx'

export type { SwarmKey } from './locales.ts'
export type { SwarmTabInjected, SwarmTabProps } from './SwarmTabBody.tsx'

declare module '@deepseek-ai/dsh-client-ui-slots/client' {
  interface LocaleNamespaceMap {
    /** Swarm tab copy. */
    swarmCatalog: SwarmKey
  }
}

/** Required browser services: the keyed seats, copy, the tab registry, and the two navigation services. */
export const inject = ['slots', 'locale', 'sidebarRightTabs', 'uiWorkspace', 'sidebarRight']

/**
 * Client plugin body: register the type, its dictionaries, and the body and
 * chip title under the type's id.
 * @param ctx - client root context carrying the registry, the slots, and Session navigation.
 */
export function apply(ctx: ClientContext): void {
  const t = ctx.locale.bind(NS)
  ctx.effect(() => ctx.locale.register(NS, { zh, en, ja, es, fr, de, ru, pt }), 'ui-swarm-catalog: dictionaries')
  ctx.effect(() => ctx.sidebarRightTabs.register(swarmDefinition(t)), 'ui-swarm-catalog: swarm tab type')
  const openSession: SwarmTabInjected['openSession'] = (sessionId) => {
    swarmOpenSession(
      {
        openSession: (childId) => { ctx.uiWorkspace.openSession(childId) },
        openTabIn: (childId, kind) => { ctx.sidebarRight.openTabIn(childId, kind) },
      },
      sessionId,
      SWARM_KIND,
    )
  }
  ctx.effect(() => ctx.slots.inject('sidebar.right.pane.tab', () => ctx.slots.register({
    name: 'sidebar.right.pane.tab',
    key: SWARM_ID,
    locale: NS,
    inject: (): SwarmTabInjected => ({ openSession }),
  }, SwarmTabBody)), 'ui-swarm-catalog: swarm tab body')
  ctx.effect(() => ctx.slots.inject('sidebar.right.pane.tab.title', () => ctx.slots.register(
    { name: 'sidebar.right.pane.tab.title', key: SWARM_ID },
    SwarmTabTitle,
  )), 'ui-swarm-catalog: swarm tab title')
}
