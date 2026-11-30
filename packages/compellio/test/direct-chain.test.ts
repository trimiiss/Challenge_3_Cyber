import { describe, expect, it } from "vitest";
import { custom, decodeFunctionData, keccak256, parseTransaction, recoverTransactionAddress, type Hex } from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { jcsSha256 } from "@vula/core";
import { DirectChainRegistryClient, createRegistryClient, registryConfigFromEnv, tarAbi, viemChecksumPusher } from "../src/index";

// Hardhat account #0: the publicly known dev key (fine in tests, never on a live network).
const KEY = "0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80" as Hex;
const OWNER = privateKeyToAccount(KEY).address;
const TAR = "urn:tar:eip155.31337:5fbdb2315678afecb367f032d93f642f64180aa3";
const ADDRESS = "0x5fbdb2315678afecb367f032d93f642f64180aa3";

/** Minimal JSON-RPC node: answers what viem needs to read owner() and send one signed transaction. */
function fakeNode(owner: string) {
  const sent: Hex[] = [];
  const transport = custom({
    async request({ method, params }: { method: string; params?: unknown[] }) {
      switch (method) {
        case "eth_chainId": return "0x7a69";
        case "eth_call": return `0x${owner.slice(2).toLowerCase().padStart(64, "0")}`;
        case "eth_getTransactionCount": return "0x7";
        case "eth_estimateGas": return "0x186a4";
        case "eth_gasPrice": return "0x3b9aca00";
        case "eth_maxPriorityFeePerGas": return "0x0";
        case "eth_getBlockByNumber":
          return { number: "0x10", hash: `0x${"11".repeat(32)}`, parentHash: `0x${"22".repeat(32)}`, timestamp: "0x1", baseFeePerGas: "0x3b9aca00",
            gasLimit: "0x1c9c380", gasUsed: "0x0", transactions: [], logsBloom: `0x${"0".repeat(512)}`, miner: OWNER, difficulty: "0x0",
            extraData: "0x", nonce: "0x0000000000000000", sha3Uncles: `0x${"33".repeat(32)}`, size: "0x1", stateRoot: `0x${"44".repeat(32)}`,
            receiptsRoot: `0x${"55".repeat(32)}`, transactionsRoot: `0x${"66".repeat(32)}`, uncles: [], mixHash: `0x${"77".repeat(32)}`, totalDifficulty: "0x0" };
        case "eth_sendRawTransaction": {
          const raw = (params as Hex[])[0]!;
          sent.push(raw);
          return keccak256(raw);
        }
        default: throw new Error(`fake node: unexpected ${method}`);
      }
    },
  });
  return { transport, sent };
}

describe("REGISTRY_MODE=direct-chain (fallback when DCAP.Web is down)", () => {
  it("update = one push(SHA-256(JCS(payload))) to the TAR contract, signed by the owner key", async () => {
    const node = fakeNode(OWNER);
    const reg = new DirectChainRegistryClient(viemChecksumPusher({ rpcUrl: "http://fake", privateKey: KEY, transport: node.transport }));
    const payload = { "@type": "VulaCheckpoint", seq: 7, b: [2, 1], a: "é" };
    const rec = await reg.update(TAR, payload);

    expect(rec.checksum).toBe(`0x${jcsSha256(payload)}`);
    expect(node.sent).toHaveLength(1);
    const raw = node.sent[0]!;
    expect(rec.receipt).toBe(keccak256(raw)); // the receipt is the tx hash
    const tx = parseTransaction(raw);
    expect(tx.to?.toLowerCase()).toBe(ADDRESS);
    expect(tx.chainId).toBe(31337);
    expect(tx.nonce).toBe(7);
    const call = decodeFunctionData({ abi: tarAbi, data: tx.data! });
    expect(call.functionName).toBe("push");
    expect(call.args).toEqual([`0x${jcsSha256(payload)}`]);
    expect(await recoverTransactionAddress({ serializedTransaction: raw as never })).toBe(OWNER);
  });

  it("refuses to send anything when the key is not the TAR owner", async () => {
    const node = fakeNode("0x000000000000000000000000000000000000dEaD");
    const reg = new DirectChainRegistryClient(viemChecksumPusher({ rpcUrl: "http://fake", privateKey: KEY, transport: node.transport }));
    await expect(reg.update(TAR, { x: 1 })).rejects.toThrow(/not the owner/);
    expect(node.sent).toHaveLength(0);
  });

  it("cannot create a TAR (that stays with DCAP.Web)", async () => {
    const reg = new DirectChainRegistryClient(async () => "0x" as Hex);
    await expect(reg.create()).rejects.toThrow(/cannot create a TAR/);
  });

  it("config: env switch, key from DIRECT_PRIVATE_KEY or DCAP_PRIVATE_KEY, refuses without a key", () => {
    const cfg = registryConfigFromEnv({ REGISTRY_MODE: "direct-chain", CHAIN_RPC_URL: "http://x:8545", DCAP_PRIVATE_KEY: KEY } as NodeJS.ProcessEnv);
    expect(cfg).toMatchObject({ mode: "direct-chain", rpcUrl: "http://x:8545", privateKey: KEY });
    expect(createRegistryClient(cfg).mode).toBe("direct-chain");
    expect(registryConfigFromEnv({ REGISTRY_MODE: "direct-chain", DIRECT_PRIVATE_KEY: "0x01", DCAP_PRIVATE_KEY: KEY } as NodeJS.ProcessEnv).privateKey).toBe("0x01");
    expect(() => createRegistryClient({ mode: "direct-chain" })).toThrow(/DIRECT_PRIVATE_KEY/);
    expect(() => registryConfigFromEnv({ REGISTRY_MODE: "nope" } as NodeJS.ProcessEnv)).toThrow(/direct-chain/);
  });
});
