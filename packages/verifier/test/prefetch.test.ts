import { describe, expect, it } from "vitest";
import { mapLimit, prefetchingChain, verifyLogChainOnly } from "../src/index";
import { buildWorld, sources } from "./world";

describe("prefetchingChain / mapLimit (speed only, same answers)", () => {
  it("returns exactly the chain's checksums, reads each version once, bounded concurrency", async () => {
    const values = Array.from({ length: 40 }, (_, i) => `0x${i.toString(16).padStart(64, "0")}`);
    let inFlight = 0;
    let peak = 0;
    const reads: number[] = [];
    const chain = prefetchingChain({
      tarId: "t", chainId: 1,
      totalVersions: async () => values.length,
      getChecksum: async (v) => {
        reads.push(v);
        peak = Math.max(peak, ++inFlight);
        await new Promise((r) => setTimeout(r, 2));
        inFlight--;
        return values[v]!;
      },
    }, { concurrency: 5 });
    expect(await chain.totalVersions()).toBe(40);
    for (let v = 0; v < 40; v++) expect(await chain.getChecksum(v)).toBe(values[v]);
    expect(reads.sort((a, b) => a - b)).toEqual(values.map((_, i) => i));
    expect(peak).toBeLessThanOrEqual(5);
  });

  it("verify-log --chain-only gives the identical report with or without prefetching", async () => {
    const w = buildWorld();
    const { chain, payloads } = sources(w);
    const plain = await verifyLogChainOnly({ chain, payloads });
    const fast = await verifyLogChainOnly({ chain: prefetchingChain(chain), payloads });
    expect(fast).toEqual(plain);
    expect(fast.ok).toBe(true);
  });

  it("mapLimit keeps input order", async () => {
    const out = await mapLimit([30, 1, 20, 2, 10], 2, async (ms) => {
      await new Promise((r) => setTimeout(r, ms));
      return ms * 2;
    });
    expect(out).toEqual([60, 2, 40, 4, 20]);
  });
});
