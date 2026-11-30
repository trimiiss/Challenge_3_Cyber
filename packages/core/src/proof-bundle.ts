import { z } from "zod";
import { TAR_ID_PATTERN } from "./checkpoint";

/**
 * A portable "Vula proof": one event plus its RFC 9162 inclusion proof against one anchored checkpoint.
 * Whoever holds it (a student, a partner, a judge) can check it with nothing but a chain RPC: the checkpoint
 * payload is fetched via the TAR's dataUri and re-hashed against the on-chain checksum, so nothing in the bundle
 * is trusted except as a claim to be checked. `treeSize` and `rootHash` are copies for display; the verifier
 * compares them with the anchored checkpoint and fails on any difference.
 */
export const PROOF_BUNDLE_TYPE = "VulaInclusionProof";

const hex64 = z.string().regex(/^[0-9a-f]{64}$/);
const count = z.number().int().nonnegative();

export const proofBundleSchema = z
  .object({
    "@type": z.literal(PROOF_BUNDLE_TYPE),
    v: z.literal(1),
    tarId: z.string().regex(TAR_ID_PATTERN),
    tarVersion: count,
    treeSize: z.number().int().positive(),
    rootHash: hex64,
    leafIndex: count,
    event: z.unknown(),
    proof: z.array(hex64),
    issuedAt: z.string().optional(),
  })
  .strict()
  .refine((b) => b.leafIndex < b.treeSize, { message: "leafIndex must be < treeSize" });

export type ProofBundle = z.infer<typeof proofBundleSchema>;

export function parseProofBundle(value: unknown): ProofBundle {
  return proofBundleSchema.parse(value);
}
