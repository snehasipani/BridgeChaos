
import type { Address } from "viem";

import {
  chainA,
  chainAPublicClient,
} from "./chainA.js";

import {
  chainB,
  chainBPublicClient,
  chainBWalletClient,
  chainBAccount,
} from "./chainB.js";
import { parseAbi } from "viem";

// Defines one connection between source and destination contracts.
export interface RelayRoute {
  name: "vulnerable" | "secure";
  sourceBridgeAddress: Address;
  destinationBridgeAddress: Address;
}
export type BridgeMessage = {
  messageId: `0x${string}`;
  sourceChainId: bigint;
  destinationChainId: bigint;
  sourceBridge: `0x${string}`;
  destinationBridge: `0x${string}`;
  sender: `0x${string}`;
  recipient: `0x${string}`;
  amount: bigint;
  nonce: bigint;
};

export class MockRelayer {

  // Client used to read Chain A.
  public readonly sourcePublicClient = chainAPublicClient;

  // Client used to read Chain B.
  public readonly destinationPublicClient = chainBPublicClient;

  // Wallet used to submit transactions on Chain B.
  public readonly destinationWalletClient = chainBWalletClient;

  // Account that signs destination-chain transactions.
  public readonly relayerAccount = chainBAccount;

  constructor(public readonly route: RelayRoute) {}

  // Verify both blockchain connections and deployed contracts.
  async verifyConnections() {

    const [sourceChainId, destinationChainId] =
      await Promise.all([
        this.sourcePublicClient.getChainId(),
        this.destinationPublicClient.getChainId(),
      ]);

    // Check the source network.
    if (sourceChainId !== chainA.id) {
      throw new Error(
        `Wrong source chain: expected ${chainA.id}, got ${sourceChainId}`
      );
    }

    // Check the destination network.
    if (destinationChainId !== chainB.id) {
      throw new Error(
        `Wrong destination chain: expected ${chainB.id}, got ${destinationChainId}`
      );
    }

    // Verify source bridge exists.
    const sourceCode = await this.sourcePublicClient.getCode({
      address: this.route.sourceBridgeAddress,
    });

    if (!sourceCode || sourceCode === "0x") {
      throw new Error("Source bridge contract not found");
    }

    // Verify destination bridge exists.
    const destinationCode = await this.destinationPublicClient.getCode({
      address: this.route.destinationBridgeAddress,
    });

    if (!destinationCode || destinationCode === "0x") {
      throw new Error("Destination bridge contract not found");
    }

    return {
      sourceChainId,
      destinationChainId,
      sourceBridgeAddress: this.route.sourceBridgeAddress,
      destinationBridgeAddress: this.route.destinationBridgeAddress,
      relayerAddress: this.relayerAccount.address,
      status: "connected" as const,
    };
  }

async readMessages(
  fromBlock: bigint,
  toBlock?: bigint
) {
  const endBlock =
    toBlock ?? await this.sourcePublicClient.getBlockNumber();

  const logs = await this.sourcePublicClient.getContractEvents({
    address: this.route.sourceBridgeAddress,
    abi: sourceBridgeEventAbi,
    eventName: "MessageSent",
    fromBlock,
    toBlock: endBlock,
  });

  return logs.map((log) => ({
    ...log.args,
    blockNumber: log.blockNumber,
    transactionHash: log.transactionHash,
  }));
}
async relayMessage(message: BridgeMessage) {
  console.log("Forwarding message to Chain B...");
  console.log("Message ID:", message.messageId);

  const hash = await this.destinationWalletClient.writeContract({
    address: this.route.destinationBridgeAddress,
    abi: processMessageAbi,
    functionName: "processMessage",
    args: [message],
  });

  console.log("Destination transaction:", hash);

  const receipt =
    await this.destinationPublicClient.waitForTransactionReceipt({
      hash,
    });

  if (receipt.status !== "success") {
    throw new Error(`Message relay failed: ${hash}`);
  }

  console.log("Message delivered successfully!");
  console.log("Destination block:", receipt.blockNumber);

  return {
    transactionHash: hash,
    blockNumber: receipt.blockNumber,
    status: receipt.status,
  };
}
}
export const sourceBridgeEventAbi = parseAbi([
  "event MessageSent(bytes32 indexed messageId, uint256 indexed sourceChainId, uint256 indexed destinationChainId, address sourceBridge, address destinationBridge, address sender, address recipient, uint256 amount, uint256 nonce)",
]);
const processMessageAbi = [
  {
    type: "function",
    name: "processMessage",
    stateMutability: "nonpayable",
    inputs: [
      {
        name: "message",
        type: "tuple",
        components: [
          { name: "messageId", type: "bytes32" },
          { name: "sourceChainId", type: "uint256" },
          { name: "destinationChainId", type: "uint256" },
          { name: "sourceBridge", type: "address" },
          { name: "destinationBridge", type: "address" },
          { name: "sender", type: "address" },
          { name: "recipient", type: "address" },
          { name: "amount", type: "uint256" },
          { name: "nonce", type: "uint256" },
        ],
      },
    ],
    outputs: [],
  },
] as const;