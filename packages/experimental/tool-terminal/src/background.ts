/**
 * Generic-job adaptation for background terminal sends: the registry pull
 * source over the backend's consuming send reader, and the settled-send to
 * job-outcome mapping behind the foreground-exit fact-check.
 *
 * @module @deepseek-ai/dsh-tool-terminal/background
 */

import type { JobOutputSource } from '@deepseek-ai/dsh-jobs'
import type { TerminalSendOperation, TerminalSendResult } from '@deepseek-ai/dsh-terminal'
import { waitForForegroundExit } from './foreground-exit.ts'
import type { ForegroundExitProbe } from './foreground-exit.ts'
import { renderSendRead } from './render.ts'

/**
 * Adapt the backend's consuming send reader to a registry pull source. The
 * reader has no offsets of its own — each call hands over what arrived since
 * the previous one — so the source counts the bytes it delivered to keep the
 * registry's cursor monotonic. It binds lazily because the send starts inside
 * the job starter, after the registry admitted the job; a read before that
 * point delivers nothing.
 * @param operation - the live send, once the starter has begun it.
 * @returns one unlabeled source over the send's bounded delta.
 */
export function sendSource(operation: () => TerminalSendOperation | undefined): JobOutputSource {
  return {
    read: (fromByte) => {
      const live = operation()
      if (live === undefined) return { text: '', nextOffset: fromByte, lossy: false }
      const text = renderSendRead(live.readOutput())
      return { text, nextOffset: fromByte + Buffer.byteLength(text), lossy: false }
    },
  }
}

/**
 * Render one settled send as the job detail line.
 * @param result - the send's settled result.
 * @returns the wait reason for a running session, else the shell exit facts.
 */
function sendDetail(result: TerminalSendResult): string {
  return result.sessionStatus.kind === 'running'
    ? `wait: ${result.waitReason}`
    : `session exited: ${result.sessionStatus.exitCode ?? result.sessionStatus.signal ?? 'unknown'}`
}

/** Terminal outcome of one background send job. */
export interface BackgroundSendSettle {
  /** The job ended finished, or cancelled when the job was stopped meanwhile. */
  status: 'completed' | 'killed'
  /** Registry-rendered terminal reason. */
  detail: string
}

/**
 * Map a settled send to its job outcome. Without a probe, on cancellation,
 * after a `session_exit` settle, or once the session is not running, the
 * backend settle is accepted as-is. Otherwise the settle reason proves
 * nothing about the command the send started, so the wait runs until the
 * foreground exit is confirmed (kb/dsh ptybg-fact-check), and the detail
 * records which settle reason the confirmation overrode.
 * @param result - the send's settled result.
 * @param probe - the fact-check views, or undefined when disabled.
 * @param cancelled - reports a requested job cancellation.
 * @returns the job outcome once completion is allowed.
 */
export async function settleBackgroundSend(
  result: TerminalSendResult,
  probe: ForegroundExitProbe | undefined,
  cancelled: () => boolean,
): Promise<BackgroundSendSettle> {
  if (probe === undefined || cancelled() || result.waitReason === 'session_exit' || result.sessionStatus.kind !== 'running') {
    return { status: cancelled() ? 'killed' : 'completed', detail: sendDetail(result) }
  }
  await waitForForegroundExit(probe, cancelled)
  return {
    status: cancelled() ? 'killed' : 'completed',
    detail: `${sendDetail(result)}\n[pty-bg: settled on ${result.waitReason}; completed after confirmed foreground exit]`,
  }
}
