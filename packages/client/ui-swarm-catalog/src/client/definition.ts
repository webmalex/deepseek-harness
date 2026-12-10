/**
 * Stage one of the swarm tab type's registration: what it IS.
 *
 * A page type: it recognizes no resource address, because its content is the
 * swarm around the session the tab sits in, and is opened by kind from the
 * guide page. `builtin` is the ordinary band for a type shipped with the
 * product.
 */
import type { TranslateNS } from '@deepseek-ai/dsh-client-locale/client'
import type { SidebarRightTabDefinition } from '@deepseek-ai/dsh-client-ui-sidebar-right/client'

/** This implementation's identity in the tab system: the key its body and title register under. */
export const SWARM_ID = '@deepseek-ai/dsh-client-ui-swarm-catalog'

/** The tab kind this package owns. */
export const SWARM_KIND = 'swarm'

/**
 * The swarm type's registry definition.
 * @param t - namespace-bound translate, read fresh on every label call.
 * @returns the definition to register.
 */
export function swarmDefinition(t: TranslateNS<'swarmCatalog'>): SidebarRightTabDefinition {
  return {
    id: SWARM_ID,
    kind: SWARM_KIND,
    priority: 'builtin',
    title: () => t('type.label'),
    guide: [{
      id: 'swarm',
      order: 20,
      title: () => t('guide.title'),
      description: () => t('guide.description'),
    }],
  }
}
