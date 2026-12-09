
import {
  readFile,
  mkdir,
  writeFile,
} from "node:fs/promises";

import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import {
  zeroAddress,
  type Abi,
  type Address,
  type Hex,
} from "viem";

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

type ContractArtifact = {
  abi: Abi;
  bytecode: Hex;
};

type ChainADeployment = {
  chainId: number;
  tokenAddress: Address;
  sourceBridgeAddress: Address;
  [key: string]: unknown;
};

const projectRoot = resolve(
  dirname(fileURLToPath(import.meta.url)),
  ".."
);

async function loadArtifact(
  relativePath: string
): Promise<ContractArtifact> {
  const content = await readFile(
    resolve(projectRoot, relativePath),
    "utf8"
  );

  return JSON.parse(content) as ContractArtifact;
}

async function waitForA(hash: Hex): Promise<Address> {
  const receipt = await chainAPublicClient.waitForTransactionReceipt({
    hash,
  });

  if (receipt.status !== "success" || !receipt.contractAddress) {
    throw new Error("Chain A deployment failed");
  }

  return receipt.contractAddress;
}

async function waitForB(hash: Hex): Promise<Address> {
  const receipt = await chainBPublicClient.waitForTransactionReceipt({
    hash,
  });

  if (receipt.status !== "success" || !receipt.contractAddress) {
    throw new Error("Chain B deployment failed");
  }

  return receipt.contractAddress;
}

// ABI for one-time source bridge configuration.
const setDestinationBridgeAbi = [
  {
    type: "function",
    name: "setDestinationBridge",
    stateMutability: "nonpayable",
    inputs: [
      {
        name: "destinationBridge_",
        type: "address",
      },
    ],
    outputs: [],
  },
] as const;

// ABI for transferring ERC-20 token ownership.
const transferOwnershipAbi = [
  {
    type: "function",
    name: "transferOwnership",
    stateMutability: "nonpayable",
    inputs: [
      {
        name: "newOwner",
        type: "address",
      },
    ],
    outputs: [],
  },
] as const;

// ABI for reading the configured destination bridge.
const destinationBridgeAbi = [
  {
    type: "function",
    name: "destinationBridge",
    stateMutability: "view",
    inputs: [],
    outputs: [
      {
        name: "",
        type: "address",
      },
    ],
  },
] as const;

async function main() {
  // 1. Verify both network connections.
  const [chainAId, chainBId] = await Promise.all([
    chainAPublicClient.getChainId(),
    chainBPublicClient.getChainId(),
  ]);

  if (chainAId !== chainA.id || chainBId !== chainB.id) {
    throw new Error("Connected to an unexpected blockchain");
  }

  console.log("\nDeploying destination contracts...");
  console.log("Chain A:", chainAId);
  console.log("Chain B:", chainBId);

  // 2. Read Chain A deployment information.
  const chainAData = JSON.parse(
    await readFile(
      resolve(projectRoot, "deployments/chainA.json"),
      "utf8"
    )
  ) as ChainADeployment;

  // Make sure existing Chain A addresses still have code.
  const [sourceTokenCode, sourceBridgeCode] = await Promise.all([
    chainAPublicClient.getCode({
      address: chainAData.tokenAddress,
    }),
    chainAPublicClient.getCode({
      address: chainAData.sourceBridgeAddress,
    }),
  ]);

  if (!sourceTokenCode || sourceTokenCode === "0x") {
    throw new Error("Source token not found on Chain A. Redeploy Chain A.");
  }

  if (!sourceBridgeCode || sourceBridgeCode === "0x") {
    throw new Error("SourceBridge not found on Chain A. Redeploy Chain A.");
  }

  console.log("\nExisting Chain A contracts verified.");
  console.log("Source token:", chainAData.tokenAddress);
  console.log("Source bridge 1:", chainAData.sourceBridgeAddress);

  // 3. Load compiled contract artifacts.
  const tokenArtifact = await loadArtifact(
    "artifacts/contracts/MockToken.sol/MockToken.json"
  );

  const sourceBridgeArtifact = await loadArtifact(
    "artifacts/contracts/SourceBridge.sol/SourceBridge.json"
  );

  const vulnerableArtifact = await loadArtifact(
    "artifacts/contracts/VulnerableDestinationBridge.sol/VulnerableDestinationBridge.json"
  );

  const secureArtifact = await loadArtifact(
    "artifacts/contracts/SecureDestinationBridge.sol/SecureDestinationBridge.json"
  );

  // 4. Deploy another SourceBridge on Chain A for the secure path.
  console.log("\nDeploying secure-path SourceBridge...");

  const secureSourceHash = await chainAWalletClient.deployContract({
    account: chainAAccount,
    abi: sourceBridgeArtifact.abi,
    bytecode: sourceBridgeArtifact.bytecode,
    args: [
      chainAData.tokenAddress,
      BigInt(chainB.id),
      zeroAddress,
    ],
  });

  const secureSourceBridgeAddress = await waitForA(secureSourceHash);

  console.log(
    "Secure-path SourceBridge:",
    secureSourceBridgeAddress
  );

  // 5. Deploy vulnerable destination token.
  console.log("\nDeploying vulnerable destination token...");

  const vulnerableTokenHash =
    await chainBWalletClient.deployContract({
      account: chainBAccount,
      abi: tokenArtifact.abi,
      bytecode: tokenArtifact.bytecode,
      args: [
        "Vulnerable Wrapped Token",
        "vBCT",
        0n,
      ],
    });

  const vulnerableTokenAddress = await waitForB(
    vulnerableTokenHash
  );

  console.log("Vulnerable token:", vulnerableTokenAddress);

  // 6. Deploy secure destination token.
  console.log("\nDeploying secure destination token...");

  const secureTokenHash = await chainBWalletClient.deployContract({
    account: chainBAccount,
    abi: tokenArtifact.abi,
    bytecode: tokenArtifact.bytecode,
    args: [
      "Secure Wrapped Token",
      "sBCT",
      0n,
    ],
  });

  const secureTokenAddress = await waitForB(secureTokenHash);

  console.log("Secure token:", secureTokenAddress);

  // 7. Deploy VulnerableDestinationBridge.
  console.log("\nDeploying VulnerableDestinationBridge...");

  const vulnerableBridgeHash =
    await chainBWalletClient.deployContract({
      account: chainBAccount,
      abi: vulnerableArtifact.abi,
      bytecode: vulnerableArtifact.bytecode,
      args: [
        vulnerableTokenAddress,
        BigInt(chainA.id),
        chainAData.sourceBridgeAddress,
        chainBAccount.address,
      ],
    });

  const vulnerableBridgeAddress = await waitForB(
    vulnerableBridgeHash
  );

  console.log("Vulnerable bridge:", vulnerableBridgeAddress);

  // 8. Deploy SecureDestinationBridge.
  console.log("\nDeploying SecureDestinationBridge...");

  const secureBridgeHash =
    await chainBWalletClient.deployContract({
      account: chainBAccount,
      abi: secureArtifact.abi,
      bytecode: secureArtifact.bytecode,
      args: [
        secureTokenAddress,
        BigInt(chainA.id),
        secureSourceBridgeAddress,
        chainBAccount.address,
      ],
    });

  const secureBridgeAddress = await waitForB(secureBridgeHash);

  console.log("Secure bridge:", secureBridgeAddress);

  // 9. Transfer destination token ownership to respective bridges.
  console.log("\nConfiguring destination token ownership...");

  const vulnerableOwnershipHash =
    await chainBWalletClient.writeContract({
      account: chainBAccount,
      address: vulnerableTokenAddress,
      abi: transferOwnershipAbi,
      functionName: "transferOwnership",
      args: [vulnerableBridgeAddress],
    });

  const vulnerableOwnershipReceipt =
    await chainBPublicClient.waitForTransactionReceipt({
      hash: vulnerableOwnershipHash,
    });

  if (vulnerableOwnershipReceipt.status !== "success") {
    throw new Error("Vulnerable token ownership transfer failed");
  }

  const secureOwnershipHash =
    await chainBWalletClient.writeContract({
      account: chainBAccount,
      address: secureTokenAddress,
      abi: transferOwnershipAbi,
      functionName: "transferOwnership",
      args: [secureBridgeAddress],
    });

  const secureOwnershipReceipt =
    await chainBPublicClient.waitForTransactionReceipt({
      hash: secureOwnershipHash,
    });

  if (secureOwnershipReceipt.status !== "success") {
    throw new Error("Secure token ownership transfer failed");
  }

  // 10. Configure the two source-to-destination connections.
  console.log("\nConfiguring source bridge destinations...");

  const vulnerablePeerHash =
    await chainAWalletClient.writeContract({
      account: chainAAccount,
      address: chainAData.sourceBridgeAddress,
      abi: setDestinationBridgeAbi,
      functionName: "setDestinationBridge",
      args: [vulnerableBridgeAddress],
    });

  const vulnerablePeerReceipt =
    await chainAPublicClient.waitForTransactionReceipt({
      hash: vulnerablePeerHash,
    });

  if (vulnerablePeerReceipt.status !== "success") {
    throw new Error("Vulnerable source bridge configuration failed");
  }

  const securePeerHash =
    await chainAWalletClient.writeContract({
      account: chainAAccount,
      address: secureSourceBridgeAddress,
      abi: setDestinationBridgeAbi,
      functionName: "setDestinationBridge",
      args: [secureBridgeAddress],
    });

  const securePeerReceipt =
    await chainAPublicClient.waitForTransactionReceipt({
      hash: securePeerHash,
    });

  if (securePeerReceipt.status !== "success") {
    throw new Error("Secure source bridge configuration failed");
  }

  // 11. Verify both peer connections.
  const [configuredVulnerable, configuredSecure] = await Promise.all([
    chainAPublicClient.readContract({
      address: chainAData.sourceBridgeAddress,
      abi: destinationBridgeAbi,
      functionName: "destinationBridge",
    }),
    chainAPublicClient.readContract({
      address: secureSourceBridgeAddress,
      abi: destinationBridgeAbi,
      functionName: "destinationBridge",
    }),
  ]);

  if (
    configuredVulnerable.toLowerCase() !==
      vulnerableBridgeAddress.toLowerCase() ||
    configuredSecure.toLowerCase() !==
      secureBridgeAddress.toLowerCase()
  ) {
    throw new Error("Destination bridge configuration mismatch");
  }

  // 12. Save deployment information.
  const updatedChainAData = {
    ...chainAData,
    secureSourceBridgeAddress,
    vulnerableDestinationBridgeAddress: vulnerableBridgeAddress,
    secureDestinationBridgeAddress: secureBridgeAddress,
  };

  await writeFile(
    resolve(projectRoot, "deployments/chainA.json"),
    JSON.stringify(updatedChainAData, null, 2) + "\n",
    "utf8"
  );

  const chainBDeployment = {
    network: "BridgeChaos Chain B",
    chainId: chainBId,
    deployer: chainBAccount.address,
    relayer: chainBAccount.address,

    vulnerable: {
      tokenAddress: vulnerableTokenAddress,
      bridgeAddress: vulnerableBridgeAddress,
      sourceBridgeAddress: chainAData.sourceBridgeAddress,
    },

    secure: {
      tokenAddress: secureTokenAddress,
      bridgeAddress: secureBridgeAddress,
      sourceBridgeAddress: secureSourceBridgeAddress,
    },
  };

  const deploymentsDirectory = resolve(
    projectRoot,
    "deployments"
  );

  await mkdir(deploymentsDirectory, { recursive: true });

  await writeFile(
    resolve(deploymentsDirectory, "chainB.json"),
    JSON.stringify(chainBDeployment, null, 2) + "\n",
    "utf8"
  );

  console.log("\n--- Deployment Summary ---");
  console.log("Chain B ID:", chainBId);
  console.log("Vulnerable bridge:", vulnerableBridgeAddress);
  console.log("Secure bridge:", secureBridgeAddress);
  console.log("Both source-to-destination connections verified.");
  console.log("Deployment files saved successfully.");
}

main().catch((error: unknown) => {
  console.error("Chain B deployment failed:", error);
  process.exitCode = 1;
});
