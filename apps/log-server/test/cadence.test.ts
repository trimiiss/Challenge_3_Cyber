import { describe, expect, it } from "vitest";
import { checkpointDue } from "../src/cadence";

const ev = (...actions: string[]) => actions.map((action) => ({ action }));
const base = { now: 100_000, lastCheckpointAt: 90_000, intervalMs: 300_000, fastMs: 15_000 };

describe("checkpoint cadence (fast path for grade/role changes)", () => {
  it("nothing new: never due", () => {
    expect(checkpointDue({ ...base, now: 10_000_000, events: ev("heartbeat", "grade.update"), coveredSize: 2 }).due).toBe(false);
  });

  it("only heartbeats/logins: waits for the full interval", () => {
    const events = ev("grade.update", "heartbeat", "login");
    expect(checkpointDue({ ...base, events, coveredSize: 1 })).toEqual({ due: false, reason: null });
    expect(checkpointDue({ ...base, now: 90_000 + 300_000, events, coveredSize: 1 })).toEqual({ due: true, reason: "interval" });
  });

  it("an uncovered grade or role change is sealed after fastMs, not before", () => {
    for (const a of ["grade.update", "grade.delete", "grade.create", "role.grant"]) {
      const events = ev("heartbeat", a);
      expect(checkpointDue({ ...base, now: 90_000 + 14_999, events, coveredSize: 1 }).due).toBe(false);
      expect(checkpointDue({ ...base, now: 90_000 + 15_000, events, coveredSize: 1 })).toEqual({ due: true, reason: "priority" });
    }
  });

  it("fastMs = 0 turns the fast path off", () => {
    expect(checkpointDue({ ...base, fastMs: 0, events: ev("grade.update"), coveredSize: 0 }).due).toBe(false);
  });
});
