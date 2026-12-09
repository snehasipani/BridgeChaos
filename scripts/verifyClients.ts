
import { formatEther } from "viem";

import {
  chainA,
  chainAAccount,
  chainAPublicClient,
  chainAWalletClient,
} from "../src/relayer/chainA.js";

import {
  chainB,
  chainBAccount,
  chainBPublicClient,
  chainBWalletClient,
} from "../src/relayer/chainB.js";

async function verifyClients() {
  // Read both chain IDs.
  const [chainAId, chainBId] = await Promise.all([
    chainAPublicClient.getChainId(),
    chainBPublicClient.getChainId(),
  ]);

  console.log("\n--- Blockchain Connection ---");

  console.log("Chain A ID:", chainAId);
  console.log("Chain B ID:", chainBId);

  // Verify expected chain IDs.
  if (chainAId !== chainA.id) {
    throw new Error("Chain A ID mismatch");
  }

  if (chainBId !== chainB.id) {
    throw new Error("Chain B ID mismatch");
  }

  // Read latest block numbers.
  const [blockA, blockB] = await Promise.all([
    chainAPublicClient.getBlockNumber(),
    chainBPublicClient.getBlockNumber(),
  ]);

  console.log("\n--- Block Information ---");

  console.log("Chain A latest block:", blockA);
  console.log("Chain B latest block:", blockB);

  // Check account balances.
  const [balanceA, balanceB] = await Promise.all([
    chainAPublicClient.getBalance({
      address: chainAAccount.address,
    }),
    chainBPublicClient.getBalance({
      address: chainBAccount.address,
    }),
  ]);

  console.log("\n--- Wallet Information ---");

  console.log("Chain A account:", chainAAccount.address);
  console.log("Chain A balance:", formatEther(balanceA), "ETH");

  console.log("Chain B account:", chainBAccount.address);
  console.log("Chain B balance:", formatEther(balanceB), "ETH");

  // Verify both wallets can sign messages locally.
  await Promise.all([
    chainAWalletClient.signMessage({
      account: chainAAccount,
      message: "BridgeChaos Chain A wallet verification",
    }),
    chainBWalletClient.signMessage({
      account: chainBAccount,
      message: "BridgeChaos Chain B wallet verification",
    }),
  ]);

  console.log("\n--- Wallet Verification ---");
  console.log("Chain A wallet signing: SUCCESS");
  console.log("Chain B wallet signing: SUCCESS");

  console.log("\nAll four Viem clients are configured successfully!");
}

verifyClients().catch((error: unknown) => {
  console.error("Client verification failed:", error);
  process.exitCode = 1;
});
