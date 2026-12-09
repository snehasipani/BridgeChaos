
import { readFile, mkdir, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import {
  zeroAddress,
  type Abi,
  type Hex,
} from "viem";

import {
  chainA,
  chainAAccount,
  chainAPublicClient,
  chainAWalletClient,
} from "../src/relayer/chainA.js";

type ContractArtifact = {
  abi: Abi;
  bytecode: Hex;
};

const DESTINATION_CHAIN_ID = 31338n;
const INITIAL_SUPPLY = 1000n;

async function loadArtifact(
  relativePath: string
): Promise<ContractArtifact> {
  const artifactUrl = new URL(relativePath, import.meta.url);
  const content = await readFile(artifactUrl, "utf8");

  const artifact = JSON.parse(content) as ContractArtifact;

  if (!artifact.bytecode || artifact.bytecode === "0x") {
    throw new Error(`Missing bytecode in artifact: ${relativePath}`);
  }

  return artifact;
}

async function main() {
  // 1. Verify we are connected to Chain A.
  const actualChainId = await chainAPublicClient.getChainId();

  if (actualChainId !== chainA.id) {
    throw new Error(
      `Wrong network. Expected ${chainA.id}, got ${actualChainId}`
    );
  }

  console.log("\nDeploying contracts to Chain A...");
  console.log("Chain ID:", actualChainId);
  console.log("Deployer:", chainAAccount.address);

  // 2. Load compiled artifacts.
  const tokenArtifact = await loadArtifact(
    "../artifacts/contracts/MockToken.sol/MockToken.json"
  );

  const sourceBridgeArtifact = await loadArtifact(
    "../artifacts/contracts/SourceBridge.sol/SourceBridge.json"
  );

  // 3. Deploy MockToken.
  console.log("\nDeploying MockToken...");

  const tokenHash = await chainAWalletClient.deployContract({
    account: chainAAccount,
    abi: tokenArtifact.abi,
    bytecode: tokenArtifact.bytecode,
    args: [
      "BridgeChaos Token",
      "BCT",
      INITIAL_SUPPLY,
    ],
  });

  const tokenReceipt =
    await chainAPublicClient.waitForTransactionReceipt({
      hash: tokenHash,
    });

  if (
    tokenReceipt.status !== "success" ||
    !tokenReceipt.contractAddress
  ) {
    throw new Error("MockToken deployment failed");
  }

  const tokenAddress = tokenReceipt.contractAddress;

  console.log("MockToken deployed:", tokenAddress);

  // 4. Deploy SourceBridge.
  // Destination bridge is temporarily zero.
  console.log("\nDeploying SourceBridge...");

  const sourceBridgeHash =
    await chainAWalletClient.deployContract({
      account: chainAAccount,
      abi: sourceBridgeArtifact.abi,
      bytecode: sourceBridgeArtifact.bytecode,
      args: [
        tokenAddress,
        DESTINATION_CHAIN_ID,
        zeroAddress,
      ],
    });

  const sourceBridgeReceipt =
    await chainAPublicClient.waitForTransactionReceipt({
      hash: sourceBridgeHash,
    });

  if (
    sourceBridgeReceipt.status !== "success" ||
    !sourceBridgeReceipt.contractAddress
  ) {
    throw new Error("SourceBridge deployment failed");
  }

  const sourceBridgeAddress =
    sourceBridgeReceipt.contractAddress;

  console.log("SourceBridge deployed:", sourceBridgeAddress);

  // 5. Verify deployed token and bridge.
 const tokenBalance: unknown =
  await chainAPublicClient.readContract({
    address: tokenAddress,
    abi: tokenArtifact.abi,
    functionName: "balanceOf",
    args: [chainAAccount.address],
  });

// Verify the decoded value is a bigint.
if (typeof tokenBalance !== "bigint") {
  throw new Error("Unexpected token balance type");
}

console.log(
  "Deployer token balance:",
  tokenBalance.toString()
);

  // 6. Save deployment information for D3-T7.
  const projectRoot = resolve(
    dirname(fileURLToPath(import.meta.url)),
    ".."
  );

  const deploymentsDirectory = resolve(
    projectRoot,
    "deployments"
  );

  await mkdir(deploymentsDirectory, { recursive: true });

  const deploymentData = {
    network: "BridgeChaos Chain A",
    chainId: actualChainId,
    deployer: chainAAccount.address,
    tokenAddress,
    sourceBridgeAddress,
    destinationChainId: Number(DESTINATION_CHAIN_ID),
    destinationBridgeAddress: null,
    tokenDeploymentTransaction: tokenHash,
    sourceBridgeDeploymentTransaction: sourceBridgeHash,
  };

  await writeFile(
    resolve(deploymentsDirectory, "chainA.json"),
    JSON.stringify(deploymentData, null, 2) + "\n",
    "utf8"
  );

  console.log("\nDeployment details saved:");
  console.log("deployments/chainA.json");

  console.log("\nChain A deployment completed successfully!");
}

main().catch((error: unknown) => {
  console.error("Deployment failed:", error);
  process.exitCode = 1;
});
