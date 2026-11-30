import type { VulaEvent } from "@vula/core";

/** Events an insider most wants to change: sealed fast instead of waiting for the regular interval. */
export const PRIORITY_ACTION = /^(grade|role)\./;

export interface CadenceInput {
  now: number;
  lastCheckpointAt: number;
  /** regular checkpoint interval (CHECKPOINT_INTERVAL_MS) */
  intervalMs: number;
  /** minimum spacing for priority checkpoints (CHECKPOINT_FAST_MS); 0 = off */
  fastMs: number;
  /** the log's events, and how many of them the last checkpoint already covers */
  events: readonly Pick<VulaEvent, "action">[];
  coveredSize: number;
}

/**
 * When to cut the next checkpoint. Regular: once per interval (heartbeats make every interval have new leaves).
 * Fast path: a grade or role change that is not covered yet is sealed after `fastMs`, which shrinks the window in
 * which a captured-but-unanchored event could be altered without a chain-level trace (threat model §Window).
 */
export function checkpointDue(c: CadenceInput): { due: boolean; reason: "interval" | "priority" | null } {
  if (c.events.length <= c.coveredSize) return { due: false, reason: null };
  const since = c.now - c.lastCheckpointAt;
  if (since >= c.intervalMs) return { due: true, reason: "interval" };
  if (c.fastMs > 0 && since >= c.fastMs) {
    for (let i = c.coveredSize; i < c.events.length; i++) {
      if (PRIORITY_ACTION.test(c.events[i]!.action)) return { due: true, reason: "priority" };
    }
  }
  return { due: false, reason: null };
}
