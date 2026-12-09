
import "dotenv/config";

import {
  createPublicClient,
  createWalletClient,
  defineChain,
  http,
  type Hex,
} from "viem";

import { privateKeyToAccount } from "viem/accounts";

// Chain A configuration.
export const chainA = defineChain({
  id: 31337,
  name: "BridgeChaos Chain A",
  nativeCurrency: {
    name: "Ether",
    symbol: "ETH",
    decimals: 18,
  },
  rpcUrls: {
    default: {
      http: ["http://127.0.0.1:8545"],
    },
  },
});

// Read Chain A's local development private key.
const privateKey = process.env.CHAIN_A_PRIVATE_KEY;

if (!privateKey || !/^0x[0-9a-fA-F]{64}$/.test(privateKey)) {
  throw new Error("Invalid or missing CHAIN_A_PRIVATE_KEY in .env");
}

// Create the local account.
export const chainAAccount = privateKeyToAccount(
  privateKey as Hex
);

// Create Chain A Public Client.
export const chainAPublicClient = createPublicClient({
  chain: chainA,
  transport: http("http://127.0.0.1:8545"),
});

// Create Chain A Wallet Client.
export const chainAWalletClient = createWalletClient({
  account: chainAAccount,
  chain: chainA,
  transport: http("http://127.0.0.1:8545"),
});
