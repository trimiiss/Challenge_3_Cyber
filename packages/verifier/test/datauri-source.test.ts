import { afterEach, describe, expect, it, vi } from "vitest";
import type { TarReader } from "@vula/compellio";
import { dataUriPayloadSource } from "../src/sources";

const reader = { dataUri: async () => "https://mirror.example/vula-tar/0xabc" } as unknown as TarReader;
const doc = (n: number) => ({ versions: Array.from({ length: n }, (_, v) => ({ version: v, payload: { seq: v } })) });

afterEach(() => vi.unstubAllGlobals());

describe("dataUri payload source", () => {
  it("re-fetches (cache-busting) when a just-anchored version is not on the mirror yet", async () => {
    const urls: string[] = [];
    const responses = [doc(51), doc(52)];
    vi.stubGlobal("fetch", async (url: string) => {
      urls.push(url);
      return new Response(JSON.stringify(responses.shift() ?? doc(52)));
    });
    const src = dataUriPayloadSource(reader, { retryDelaysMs: [0, 0, 0] });
    expect(await src.getPayload(50)).toEqual({ seq: 50 });
    expect(await src.getPayload(51)).toEqual({ seq: 51 });
    expect(urls).toHaveLength(2);
    expect(urls[1]).toMatch(/\?t=\d+$/);
  });

  it("still reports a payload missing after the retries are used up", async () => {
    let calls = 0;
    vi.stubGlobal("fetch", async () => {
      calls++;
      return new Response(JSON.stringify(doc(3)));
    });
    const src = dataUriPayloadSource(reader, { retryDelaysMs: [0, 0] });
    expect(await src.getPayload(5)).toBeNull();
    expect(calls).toBe(3);
    // retries are spent once per run, not per missing version
    expect(await src.getPayload(6)).toBeNull();
    expect(calls).toBe(3);
  });

  it("does not retry when the version is there", async () => {
    let calls = 0;
    vi.stubGlobal("fetch", async () => {
      calls++;
      return new Response(JSON.stringify(doc(3)));
    });
    const src = dataUriPayloadSource(reader, { retryDelaysMs: [0] });
    expect(await src.getPayload(2)).toEqual({ seq: 2 });
    expect(calls).toBe(1);
  });
});
