/**
 * The swarm tab's body: the subagent sessions around the tab's session,
 * grouped by repository.
 *
 * The tree roots at the swarm parent of the session on screen (the session
 * itself when it is the parent) and lists the parent's direct children from
 * the Session list, newest first inside each repository group. A row opens
 * its session; the tab stays open and the next render roots the tree by the
 * new session's parent, so moving between sibling children never falls back
 * to the parent's own view. A session outside any swarm shows the one-line
 * empty state.
 */
import { useEffect, useState, type ReactNode } from 'react'
import type { InjectFace, PropsLocale, PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots/client'
import type { SessionId } from '@deepseek-ai/dsh-session/types'
import { swarmAgeOf, swarmChildrenOf, swarmGroupsOf, swarmRootOf, type SwarmGroup, type SwarmRow } from './swarm-tree.ts'
import css from './SwarmTab.module.css'

/** Business action the tab body needs from the apply closure. */
export interface SwarmTabInjected {
  /** Open one session as the Session list rows do. */
  openSession: (sessionId: SessionId) => void
}

/** Props of the swarm tab body: the session list, localized copy, and the open action. */
export type SwarmTabProps = PropsRuntime<'sidebar.right.pane.tab'>
  & PropsLocale<'swarmCatalog'>
  & InjectFace<SwarmTabInjected>

/** Refresh period for row ages; the text names whole minutes or hours. */
const AGE_PERIOD_MS = 30_000

/**
 * Current epoch milliseconds, re-sampled on a fixed period so ages advance
 * while the tab stays open.
 * @returns epoch milliseconds, updated once per period.
 */
function useSteadyNow(): number {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const timer = setInterval(() => { setNow(Date.now()) }, AGE_PERIOD_MS)
    return () => { clearInterval(timer) }
  }, [])
  return now
}

/** The localized text for one row's age, or undefined when the row has none. */
function ageText(row: SwarmRow, now: number, t: SwarmTabProps['t']): string | undefined {
  const age = swarmAgeOf(row.updatedAt, now)
  if (age === undefined) return undefined
  return age.unit === 'minutes' ? t('age.minutes', { value: age.value }) : t('age.hours', { value: age.value })
}

/** One child row: status dot and label, with the model and age as secondary text. */
function SwarmRowView({ row, now, open, t }: {
  row: SwarmRow
  now: number
  open: (sessionId: SessionId) => void
  t: SwarmTabProps['t']
}): ReactNode {
  const status = row.running ? t('status.running') : t('status.inactive')
  const age = ageText(row, now, t)
  const meta = [status, row.model, age].filter(value => value !== undefined).join(' · ')
  const openRow = (): void => { open(row.sessionId) }
  return (
    <div
      role="treeitem"
      tabIndex={0}
      aria-label={[row.label, meta].join(', ')}
      className={css.row}
      onClick={openRow}
      onKeyDown={(event) => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault()
          openRow()
        }
      }}
    >
      <span
        aria-hidden
        data-state={row.running ? 'running' : 'inactive'}
        className={`${css.dot} ${row.running ? css.dotRunning : css.dotIdle}`}
      />
      <span className={css.label}>{row.label}</span>
      <span className={css.meta}>{meta}</span>
    </div>
  )
}

/** One repository group: its header, then the rows newest first. */
function SwarmGroupView({ group, now, open, t }: {
  group: SwarmGroup
  now: number
  open: (sessionId: SessionId) => void
  t: SwarmTabProps['t']
}): ReactNode {
  const label = group.cwd === undefined ? t('group.noCwd') : group.label
  return (
    <div role="group" aria-label={label} className={css.group}>
      <div className={css.groupLabel}>{label}</div>
      {group.rows.map(row => (
        <SwarmRowView key={row.sessionId} row={row} now={now} open={open} t={t} />
      ))}
    </div>
  )
}

/**
 * Render the swarm tree for the session the tab sits in.
 * @param props - the Session list, localized copy, and the open action.
 * @returns the grouped tree, or the one-line empty state outside a swarm.
 */
export function SwarmTabBody(props: SwarmTabProps): ReactNode {
  const { useSessions, sessionId, openSession, t } = props
  const list = useSessions(snapshot => snapshot)
  const now = useSteadyNow()
  const rootId = swarmRootOf(list, sessionId)
  const groups = rootId === undefined ? [] : swarmGroupsOf(swarmChildrenOf(list, rootId))
  if (groups.length === 0) return <div role="status" className={css.empty}>{t('empty')}</div>
  return (
    <div role="tree" aria-label={t('tree.aria')} className={css.tree}>
      {groups.map(group => (
        <SwarmGroupView key={group.key === '' ? 'no-cwd' : group.key} group={group} now={now} open={openSession} t={t} />
      ))}
    </div>
  )
}
