/**
 * Browser stand-in for the node:crypto calls the verification path uses: SHA-256 (createHash) and Ed25519
 * verification (createPublicKey + verify), on audited pure-JS primitives (@noble). Signing and key generation are
 * not available in the browser: the public verifier only verifies.
 */
import { ed25519 } from "@noble/curves/ed25519";
import { sha256 } from "@noble/hashes/sha2";
import { Buffer } from "./buffer";

export function createHash(alg: string) {
  if (alg !== "sha256") throw new Error(`browser verifier: only sha256 is available, not ${alg}`);
  const h = sha256.create();
  const api = {
    update(data: string | Uint8Array) {
      h.update(typeof data === "string" ? new TextEncoder().encode(data) : data);
      return api;
    },
    digest(enc?: string) {
      const out = Buffer.from(h.digest());
      return enc ? out.toString(enc) : out;
    },
  };
  return api;
}

interface JwkInput { key: { kty: string; crv: string; x: string }; format: "jwk" }

export function createPublicKey(input: JwkInput) {
  if (input.format !== "jwk" || input.key.kty !== "OKP" || input.key.crv !== "Ed25519") {
    throw new Error("browser verifier: only Ed25519 JWK public keys are supported");
  }
  return { raw: Buffer.from(input.key.x, "base64url") };
}

/** Strict RFC 8032 verification (zip215 off), like Node/OpenSSL. */
export function verify(alg: null, message: Uint8Array, key: { raw: Uint8Array }, signature: Uint8Array): boolean {
  if (alg !== null) return false;
  try {
    return ed25519.verify(signature, message, key.raw, { zip215: false });
  } catch {
    return false;
  }
}

const unavailable = (name: string) => () => {
  throw new Error(`browser verifier: ${name} is not available (verification only)`);
};
export const createPrivateKey = unavailable("createPrivateKey");
export const generateKeyPairSync = unavailable("generateKeyPairSync");
export const sign = unavailable("sign");
export const randomUUID = () => crypto.randomUUID();
export type KeyObject = never;
