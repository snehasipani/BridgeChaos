
import "dotenv/config";

import {
  createPublicClient,
  createWalletClient,
  defineChain,
  http,
  type Hex,
} from "viem";

import { privateKeyToAccount } from "viem/accounts";

// Chain B configuration.
export const chainB = defineChain({
  id: 31338,
  name: "BridgeChaos Chain B",
  nativeCurrency: {
    name: "Ether",
    symbol: "ETH",
    decimals: 18,
  },
  rpcUrls: {
    default: {
      http: ["http://127.0.0.1:8546"],
    },
  },
});

// Read Chain B's local development private key.
const privateKey = process.env.CHAIN_B_PRIVATE_KEY;

if (!privateKey || !/^0x[0-9a-fA-F]{64}$/.test(privateKey)) {
  throw new Error("Invalid or missing CHAIN_B_PRIVATE_KEY in .env");
}

// Create the local account.
export const chainBAccount = privateKeyToAccount(
  privateKey as Hex
);

// Create Chain B Public Client.
export const chainBPublicClient = createPublicClient({
  chain: chainB,
  transport: http("http://127.0.0.1:8546"),
});

// Create Chain B Wallet Client.
export const chainBWalletClient = createWalletClient({
  account: chainBAccount,
  chain: chainB,
  transport: http("http://127.0.0.1:8546"),
});
