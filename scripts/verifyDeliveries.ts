import {
  formatUnits,
  parseAbi,
  type Address,
  type Hex,
} from "viem";

import { chainBPublicClient } from "../src/relayer/chainB.js";

const processedEventAbi = parseAbi([
  "event MessageProcessed(bytes32 indexed messageId, address indexed recipient, uint256 amount, uint256 nonce)",
]);

const tokenAbi = parseAbi([
  "function token() view returns (address)",
  "function balanceOf(address account) view returns (uint256)",
]);

const recipient: Address =
  "0x70997970C51812dc3A010C7d01b50e0d17dc79C8";

const expectedAmount = 10n * 10n ** 18n;

const routes: {
  name: string;
  destinationBridgeAddress: Address;
  messageId: Hex;
}[] = [
  {
    name: "vulnerable",
    destinationBridgeAddress:
      "0x948b3c65b89df0b4894abe91e6d02fe579834f8f",
    messageId:
      "0x691f7325dbccee5552ce8981ec2500c4cc135ddebb4ae49e0d9e7dbc211f4f0e",
  },
  {
    name: "secure",
    destinationBridgeAddress:
      "0x712516e61c8b383df4a63cfe83d7701bce54b03e",
    messageId:
      "0xefc042f4952c0c4c0c52a082c4af773ede105f6910154b11124fbd6410b75789",
  },
];

async function main() {
  console.log("BridgeChaos: Destination Delivery Verification");

  for (const route of routes) {
    console.log(`\n--- ${route.name.toUpperCase()} ROUTE ---`);

    // Read processing events from Chain B.
    const logs = await chainBPublicClient.getContractEvents({
      address: route.destinationBridgeAddress,
      abi: processedEventAbi,
      eventName: "MessageProcessed",
      fromBlock: 0n,
    });

    const matchingEvent = logs.find(
      (log) =>
        log.args.messageId?.toLowerCase() ===
        route.messageId.toLowerCase()
    );

    if (!matchingEvent) {
      throw new Error(
        `${route.name}: MessageProcessed event not found`
      );
    }

    console.log("MessageProcessed event: FOUND");

    if (
      matchingEvent.args.recipient?.toLowerCase() !==
      recipient.toLowerCase()
    ) {
      throw new Error("Incorrect recipient in processing event");
    }

    if (matchingEvent.args.amount !== expectedAmount) {
      throw new Error("Incorrect amount in processing event");
    }

    if (matchingEvent.args.nonce !== 0n) {
      throw new Error("Unexpected nonce in processing event");
    }

    console.log("Message ID:", matchingEvent.args.messageId);
    console.log("Recipient:", matchingEvent.args.recipient);
    console.log("Amount:", formatUnits(matchingEvent.args.amount!, 18));
    console.log("Nonce:", matchingEvent.args.nonce);

    // Read the destination token address.
    const tokenAddress =
      await chainBPublicClient.readContract({
        address: route.destinationBridgeAddress,
        abi: tokenAbi,
        functionName: "token",
      });

    // Verify the recipient's actual token balance.
    const balance = await chainBPublicClient.readContract({
      address: tokenAddress,
      abi: tokenAbi,
      functionName: "balanceOf",
      args: [recipient],
    });

    if (balance !== expectedAmount) {
      throw new Error(
        `Incorrect token balance: ${formatUnits(balance, 18)}`
      );
    }

    console.log(
      "Recipient token balance:",
      formatUnits(balance, 18)
    );

    console.log("Route verification: PASSED");
  }

  console.log("\nAll destination delivery checks passed!");
}

main().catch((error) => {
  console.error("Verification failed:", error);
  process.exitCode = 1;
});