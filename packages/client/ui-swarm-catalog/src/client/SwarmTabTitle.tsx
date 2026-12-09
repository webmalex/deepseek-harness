/**
 * The swarm type's chip title: the localized type label the registry captured
 * at open time. Registered under `sidebar.right.pane.tab.title`; without it
 * the chip would show the bare captured label only in the registry's wording,
 * so the seat keeps the chip on this package's copy.
 */
import type { ReactNode } from 'react'
import type { PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots/client'

/**
 * The title as the chip and a floating panel's header show it.
 * @param props - the tab information hook.
 * @returns the tab's title text.
 */
export function SwarmTabTitle({ useTabInfo }: PropsRuntime<'sidebar.right.pane.tab.title'>): ReactNode {
  const { tab } = useTabInfo()
  return <>{tab.title}</>
}
