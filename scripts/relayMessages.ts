import { formatUnits, parseAbi } from "viem";

import {
  MockRelayer,
  type BridgeMessage,
  type RelayRoute,
} from "../src/relayer/MockRelayer.js";

const messageProcessedAbi = parseAbi([
  "event MessageProcessed(bytes32 indexed messageId, address indexed recipient, uint256 amount, uint256 nonce)",
]);

const tokenAbi = parseAbi([
  "function token() view returns (address)",
  "function balanceOf(address account) view returns (uint256)",
]);

async function main() {
  // IMPORTANT:
  // Copy the exact deployment loading and routes array
  // from your working scripts/readMessageEvents.ts.
const routes: RelayRoute[] = [
  {
    name: "vulnerable",
    sourceBridgeAddress:
      "0xcf7ed3acca5a467e9e704c703e8d87f634fb0fc9",
    destinationBridgeAddress:
      "0x948b3c65b89df0b4894abe91e6d02fe579834f8f",
  },
  {
    name: "secure",
    sourceBridgeAddress:
      "0xdc64a140aa3e981100a9beca4e685f962f0cf6c9",
    destinationBridgeAddress:
      "0x712516e61c8b383df4a63cfe83d7701bce54b03e",
  },
];
  for (const route of routes) {
    console.log(`\n--- Relaying ${route.name} route ---`);

    const relayer = new MockRelayer(route);

    await relayer.verifyConnections();

    // Read events emitted on Chain A.
    const events = await relayer.readMessages(0n);

    console.log("Messages found:", events.length);

    for (const event of events) {
      const {
        messageId,
        sourceChainId,
        destinationChainId,
        sourceBridge,
        destinationBridge,
        sender,
        recipient,
        amount,
        nonce,
      } = event;

      if (
        !messageId ||
        sourceChainId === undefined ||
        destinationChainId === undefined ||
        !sourceBridge ||
        !destinationBridge ||
        !sender ||
        !recipient ||
        amount === undefined ||
        nonce === undefined
      ) {
        throw new Error("Incomplete MessageSent event");
      }

      const message: BridgeMessage = {
        messageId,
        sourceChainId,
        destinationChainId,
        sourceBridge,
        destinationBridge,
        sender,
        recipient,
        amount,
        nonce,
      };

      // Avoid accidentally processing an event twice.
      const previousDeliveries =
        await relayer.destinationPublicClient.getContractEvents({
          address: route.destinationBridgeAddress,
          abi: messageProcessedAbi,
          eventName: "MessageProcessed",
          args: { messageId },
          fromBlock: 0n,
        });

      if (previousDeliveries.length > 0) {
        console.log("Already delivered. Skipping:", messageId);
        continue;
      }

      await relayer.relayMessage(message);
    }

    // Verify the recipient's destination token balance.
    const tokenAddress =
      await relayer.destinationPublicClient.readContract({
        address: route.destinationBridgeAddress,
        abi: tokenAbi,
        functionName: "token",
      });

    const recipient = await relayer.destinationPublicClient.readContract({
      address: tokenAddress,
      abi: tokenAbi,
      functionName: "balanceOf",
      args: ["0x70997970C51812dc3A010C7d01b50e0d17dc79C8"],
    });

    console.log(
      "Destination recipient balance:",
      formatUnits(recipient, 18),
      "tokens"
    );
  }
}

main().catch((error) => {
  console.error("Relay failed:", error);
  process.exitCode = 1;
});