/**
 * Foreground-exit fact-check for background terminal sends
 * (kb/dsh pty-send-false-completed, marker kb-dsh:ptybg-fact-check).
 *
 * A background `terminal_send` settles when the backend stops waiting
 * (`inferred_idle`, `stdin_read`, `timeout`), which proves nothing about the
 * command the send started: a quiet foreground command (`sleep 60`) is silent
 * from its first millisecond and settles while still alive. The fact-check
 * holds the job at `running` and polls the shell process for live children
 * with `pgrep -P`; a childless debounce is the confirmed exit. The session
 * snapshot leaving the running state is the other confirmed exit — it is the
 * shell's own status, so it is never waited on as a completion fact.
 *
 * @module @deepseek-ai/dsh-tool-terminal/foreground-exit
 */

import { spawnSync } from 'node:child_process'

/** Childless polls that confirm an exit after children were seen. */
const CONFIRMED_EXIT_MISSES = 3
/** Childless polls that confirm an exit when children were never seen. */
const UNSEEN_CHILDREN_MISSES = 15

/**
 * One fact-check view of the terminal session under observation.
 * @param snapshot - the session snapshot to inspect, or undefined once the
 * session is gone or has left the running state.
 * @param children - whether one process currently has live children.
 */
export interface ForegroundExitProbe {
  /** Current session snapshot, or undefined once the session is not running. */
  snapshot(): { pid: number | undefined } | undefined
  /**
   * Report live child processes of one pid.
   * @returns true while children are alive, false on a childless poll, and
   * undefined when the check could not run and the poll must not count.
   */
  children(pid: number): boolean | undefined
  /** Delay between two polls. */
  intervalMs: number
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => { setTimeout(resolve, ms) })
}

/**
 * Poll until the foreground command's exit is confirmed: children disappear
 * for the debounce bound, or the session snapshot leaves the running state.
 * A poll whose child check could not run, or a session without a pid, counts
 * no evidence and keeps the job `running` — completing without evidence would
 * recreate the false completed; cancellation still ends the wait.
 * @param probe - the session and child-process views to poll.
 * @param cancelled - reports a requested job cancellation.
 * @returns resolved once the wait has ended.
 */
export async function waitForForegroundExit(probe: ForegroundExitProbe, cancelled: () => boolean): Promise<void> {
  let sawChildren = false
  let misses = 0
  for (;;) {
    await sleep(probe.intervalMs)
    if (cancelled()) return
    const snap = probe.snapshot()
    if (snap === undefined) return
    if (snap.pid === undefined) continue
    const alive = probe.children(snap.pid)
    if (alive === true) {
      sawChildren = true
      misses = 0
    } else if (alive === false) {
      misses += 1
      if ((sawChildren && misses >= CONFIRMED_EXIT_MISSES) || misses >= UNSEEN_CHILDREN_MISSES) return
    }
  }
}

/**
 * Live-children probe over `pgrep -P`, the fact source for
 * {@link waitForForegroundExit}. POSIX-only: a platform without `pgrep`
 * yields no evidence, and the fact-check then waits instead of completing.
 * @param pid - process id whose children are counted.
 * @returns true while the pid has live children, false on a childless poll,
 * and undefined when pgrep could not run or its outcome is unusable.
 */
export function foregroundChildren(pid: number): boolean | undefined {
  const out = spawnSync('pgrep', ['-P', String(pid)], { encoding: 'utf8' })
  if (out.status === null) return undefined
  return (out.stdout ?? '').trim().length > 0
}
