
import { readFile } from "node:fs/promises";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

import {
  parseAbi,
  type Address,
} from "viem";

import {
  chainAAccount,
  chainAPublicClient,
  chainAWalletClient,
} from "../src/relayer/chainA.js";

import {
  chainBAccount,
} from "../src/relayer/chainB.js";

import {
  MockRelayer,
  type RelayRoute,
} from "../src/relayer/MockRelayer.js";

const tokenAbi = parseAbi([
  "function approve(address spender, uint256 amount) external returns (bool)",
]);

const sourceBridgeAbi = parseAbi([
  "function lockAndSend(address recipient, uint256 amount) external returns (bytes32)",
]);

const UNIT = 10n ** 18n;
const AMOUNT = 10n * UNIT;

type ChainADeployment = {
  tokenAddress: Address;
  sourceBridgeAddress: Address;
  secureSourceBridgeAddress: Address;
};

type ChainBDeployment = {
  vulnerable: {
    bridgeAddress: Address;
  };
  secure: {
    bridgeAddress: Address;
  };
};

async function main() {
  const projectRoot = resolve(
    dirname(fileURLToPath(import.meta.url)),
    ".."
  );

  const chainAData = JSON.parse(
    await readFile(
      resolve(projectRoot, "deployments/chainA.json"),
      "utf8"
    )
  ) as ChainADeployment;

  const chainBData = JSON.parse(
    await readFile(
      resolve(projectRoot, "deployments/chainB.json"),
      "utf8"
    )
  ) as ChainBDeployment;

  const routes: RelayRoute[] = [
    {
      name: "vulnerable",
      sourceBridgeAddress: chainAData.sourceBridgeAddress,
      destinationBridgeAddress: chainBData.vulnerable.bridgeAddress,
    },
    {
      name: "secure",
      sourceBridgeAddress: chainAData.secureSourceBridgeAddress,
      destinationBridgeAddress: chainBData.secure.bridgeAddress,
    },
  ];

  for (const route of routes) {
    console.log(`\n--- Testing ${route.name} route ---`);

    // Step 1: Approve SourceBridge to spend test tokens.
    const approvalHash = await chainAWalletClient.writeContract({
      account: chainAAccount,
      address: chainAData.tokenAddress,
      abi: tokenAbi,
      functionName: "approve",
      args: [route.sourceBridgeAddress, AMOUNT],
    });

    const approvalReceipt =
      await chainAPublicClient.waitForTransactionReceipt({
        hash: approvalHash,
      });

    if (approvalReceipt.status !== "success") {
      throw new Error("Token approval failed");
    }

    // Step 2: Initiate the transfer on Chain A.
    const transferHash = await chainAWalletClient.writeContract({
      account: chainAAccount,
      address: route.sourceBridgeAddress,
      abi: sourceBridgeAbi,
      functionName: "lockAndSend",
      args: [chainBAccount.address, AMOUNT],
    });

    const transferReceipt =
      await chainAPublicClient.waitForTransactionReceipt({
        hash: transferHash,
      });

    if (transferReceipt.status !== "success") {
      throw new Error("Source transfer failed");
    }

    console.log("Transfer transaction:", transferHash);
    console.log("Event block:", transferReceipt.blockNumber);

    // Step 3: Read and decode MessageSent.
    const relayer = new MockRelayer(route);

    const messages = await relayer.readMessages(
      transferReceipt.blockNumber,
      transferReceipt.blockNumber
    );

    if (messages.length !== 1) {
      throw new Error(
        `Expected 1 MessageSent event, found ${messages.length}`
      );
    }

    console.log("\nDecoded MessageSent event:");

    console.log(
      JSON.stringify(
        messages,
        (_, value) =>
          typeof value === "bigint" ? value.toString() : value,
        2
      )
    );
  }

  console.log("\nBoth routes emitted and decoded MessageSent successfully!");
}

main().catch((error: unknown) => {
  console.error("Event reading failed:", error);
  process.exitCode = 1;
});
