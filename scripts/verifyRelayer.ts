
import { readFile } from "node:fs/promises";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

import type { Address } from "viem";

import {
  MockRelayer,
  type RelayRoute,
} from "../src/relayer/MockRelayer.js";

type ChainADeployment = {
  chainId: number;
  sourceBridgeAddress: Address;
  secureSourceBridgeAddress: Address;
};

type ChainBDeployment = {
  chainId: number;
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

  // Load Chain A deployment information.
  const chainAData = JSON.parse(
    await readFile(
      resolve(projectRoot, "deployments/chainA.json"),
      "utf8"
    )
  ) as ChainADeployment;

  // Load Chain B deployment information.
  const chainBData = JSON.parse(
    await readFile(
      resolve(projectRoot, "deployments/chainB.json"),
      "utf8"
    )
  ) as ChainBDeployment;

  // Define both communication routes.
  const routes: RelayRoute[] = [
    {
      name: "vulnerable",
      sourceBridgeAddress: chainAData.sourceBridgeAddress,
      destinationBridgeAddress:
        chainBData.vulnerable.bridgeAddress,
    },
    {
      name: "secure",
      sourceBridgeAddress: chainAData.secureSourceBridgeAddress,
      destinationBridgeAddress:
        chainBData.secure.bridgeAddress,
    },
  ];

  console.log("\nBridgeChaos MockRelayer Verification");

  // Verify both routes.
  for (const route of routes) {

    console.log(`\nChecking ${route.name} route...`);

    const relayer = new MockRelayer(route);

    const result = await relayer.verifyConnections();

    console.log("Source Chain:", result.sourceChainId);
    console.log("Destination Chain:", result.destinationChainId);
    console.log("Source Bridge:", result.sourceBridgeAddress);
    console.log("Destination Bridge:", result.destinationBridgeAddress);
    console.log("Relayer Account:", result.relayerAddress);
    console.log("Status:", result.status);
  }

  console.log("\nBoth MockRelayer routes verified successfully!");
}

main().catch((error: unknown) => {
  console.error("MockRelayer verification failed:", error);
  process.exitCode = 1;
});
