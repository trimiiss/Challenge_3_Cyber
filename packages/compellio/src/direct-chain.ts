import { createPublicClient, createWalletClient, defineChain, http, type Address, type Hex, type Transport } from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { jcsSha256 } from "@vula/core";
import { tarAbi } from "./abi";
import { chainById } from "./chains";
import { RegistryError, registerDirectChain, type RegistryClient, type RegistryRecord } from "./registry";
import { parseTarId } from "./tar-id";

/** Appends one checksum to a TAR contract, returns the tx hash. */
export type ChecksumPusher = (address: Address, checksum: Hex) => Promise<Hex>;

/**
 * Emergency fallback for demo day (REGISTRY_MODE=direct-chain): appends checkpoint versions by calling the TAR
 * contract's `push(bytes32)` directly, with the same owner key DCAP.Web uses, bypassing the Registry API.
 *
 * - Only `update` (new version of an EXISTING TAR). Creating a TAR (contract deployment) stays with DCAP.Web.
 * - The checksum is the same rule DCAP.Web applies to the JCS body: SHA-256(JCS(payload)). So the chain, the
 *   verifier and the public payload mirror cannot tell the difference; only DCAP.Web's own local copy misses
 *   these versions (we never read it for anchoring decisions; confirmation always comes from the chain).
 */
export class DirectChainRegistryClient implements RegistryClient {
  readonly mode = "direct-chain" as const;

  constructor(private readonly push: ChecksumPusher) {}

  async create(): Promise<RegistryRecord> {
    throw new RegistryError(
      "direct-chain mode cannot create a TAR (contract deployment needs DCAP.Web). Keep the existing TAR (no demo:reset) or switch back to REGISTRY_MODE=dcap-local",
    );
  }

  async update(tarId: string, payload: object): Promise<RegistryRecord> {
    const checksum = `0x${jcsSha256(payload)}` as Hex;
    const txHash = await this.push(parseTarId(tarId).address, checksum);
    return { id: tarId, receipt: txHash, checksum, version: -1, data: payload };
  }

  async getByReceipt(): Promise<RegistryRecord | null> {
    return null;
  }

  async get(): Promise<RegistryRecord | null> {
    return null;
  }

  async getVersion(): Promise<RegistryRecord | null> {
    return null;
  }
}

/** viem pusher: refuses unless the key is the TAR's owner (push is onlyOwner; a revert would only burn gas). */
export function viemChecksumPusher(opts: { rpcUrl: string; privateKey: Hex; transport?: Transport }): ChecksumPusher {
  const account = privateKeyToAccount(opts.privateKey);
  const transport = opts.transport ?? http(opts.rpcUrl);
  const pub = createPublicClient({ transport });
  return async (address, checksum) => {
    const owner = await pub.readContract({ address, abi: tarAbi, functionName: "owner" });
    if (owner.toLowerCase() !== account.address.toLowerCase()) {
      throw new RegistryError(`direct-chain: key ${account.address} is not the owner of TAR contract ${address} (owner ${owner})`);
    }
    const chainId = await pub.getChainId();
    const chain = chainById(chainId) ?? defineChain({
      id: chainId, name: `chain ${chainId}`, nativeCurrency: { name: "Ether", symbol: "ETH", decimals: 18 }, rpcUrls: { default: { http: [opts.rpcUrl] } },
    });
    const wallet = createWalletClient({ account, chain, transport });
    return wallet.writeContract({ address, abi: tarAbi, functionName: "push", args: [checksum] });
  };
}

registerDirectChain((rpcUrl, privateKey) => new DirectChainRegistryClient(viemChecksumPusher({ rpcUrl, privateKey })));
