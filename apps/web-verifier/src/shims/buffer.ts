/**
 * The few Buffer calls @vula/merkle and @vula/core make (hex / base64 / base64url / utf8), for the browser bundle.
 * Injected by build.ts; never used under Node.
 */
const HEX = Array.from({ length: 256 }, (_, i) => i.toString(16).padStart(2, "0"));

class BrowserBuffer extends Uint8Array {
  override toString(enc?: string): string {
    if (enc === "hex") {
      let s = "";
      for (const b of this) s += HEX[b];
      return s;
    }
    if (enc === "base64" || enc === "base64url") {
      let bin = "";
      for (const b of this) bin += String.fromCharCode(b);
      const b64 = btoa(bin);
      return enc === "base64" ? b64 : b64.replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
    }
    return new TextDecoder().decode(this);
  }
}

function from(input: string | ArrayLike<number> | ArrayBufferLike, enc?: string): BrowserBuffer {
  if (typeof input !== "string") return new BrowserBuffer(input instanceof ArrayBuffer ? new Uint8Array(input) : (input as ArrayLike<number>));
  if (enc === "hex") {
    if (input.length % 2) throw new TypeError("odd hex length");
    const out = new BrowserBuffer(input.length / 2);
    for (let i = 0; i < out.length; i++) out[i] = parseInt(input.slice(2 * i, 2 * i + 2), 16);
    return out;
  }
  if (enc === "base64" || enc === "base64url") {
    const b64 = input.replace(/-/g, "+").replace(/_/g, "/").replace(/=+$/, "");
    const bin = atob(b64 + "=".repeat((4 - (b64.length % 4)) % 4));
    return new BrowserBuffer(Array.from(bin, (c) => c.charCodeAt(0)));
  }
  return new BrowserBuffer(new TextEncoder().encode(input));
}

export const Buffer = { from };
