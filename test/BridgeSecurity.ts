
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { network } from "hardhat";
import {
  encodeAbiParameters,
  keccak256,
  parseAbiParameters,
  type Address,
  type Hex,
} from "viem";

const { viem, networkHelpers } = await network.create();

const UNIT = 10n ** 18n;
const TRANSFER_AMOUNT = 10n * UNIT;
const MESSAGE_HASH_PARAMETERS = parseAbiParameters(
  "uint256, address, uint256, address, address, address, uint256, uint256"
);

type BridgeMessage = {
  messageId: Hex;
  sourceChainId: bigint;
  destinationChainId: bigint;
  sourceBridge: Address;
  destinationBridge: Address;
  sender: Address;
  recipient: Address;
  amount: bigint;
  nonce: bigint;
};

// Reproduce the same message ID calculation used by Solidity.
function buildMessage(
  fields: Omit<BridgeMessage, "messageId">
): BridgeMessage {
  const messageId = keccak256(
    encodeAbiParameters(MESSAGE_HASH_PARAMETERS, [
      fields.sourceChainId,
      fields.sourceBridge,
      fields.destinationChainId,
      fields.destinationBridge,
      fields.sender,
      fields.recipient,
      fields.amount,
      fields.nonce,
    ])
  );

  return { ...fields, messageId };
}

async function deployFixture() {
  const wallets = await viem.getWalletClients();

  const owner = wallets[0];
  const relayer = wallets[1];
  const alice = wallets[2];
  const bob = wallets[3];
  const charlie = wallets[4];
  const unauthorized = wallets[5];

  if (!owner || !relayer || !alice || !bob || !charlie || !unauthorized) {
    throw new Error("Not enough test wallets available");
  }

const publicClient = await viem.getPublicClient();

const destinationChainId = BigInt(
  await publicClient.getChainId()
);

const sourceChainId = destinationChainId + 1n;

  // Source-chain token and bridge.
  const sourceToken = await viem.deployContract("MockToken", [
    "BridgeChaos Token",
    "BCT",
    1000n,
  ]);

  const sourceBridge = await viem.deployContract("SourceBridge", [
    sourceToken.address,
    sourceChainId,
    bob.account.address,
  ]);

  // Give Alice test tokens.
  await sourceToken.write.transfer([
    alice.account.address,
    100n * UNIT,
  ]);

  // Destination token for vulnerable implementation.
  const vulnerableToken = await viem.deployContract("MockToken", [
    "Vulnerable Wrapped Token",
    "vBCT",
    0n,
  ]);

  const vulnerableBridge = await viem.deployContract(
    "VulnerableDestinationBridge",
    [
      vulnerableToken.address,
      sourceChainId,
      sourceBridge.address,
      relayer.account.address,
    ]
  );

  // Destination token for secure implementation.
  const secureToken = await viem.deployContract("MockToken", [
    "Secure Wrapped Token",
    "sBCT",
    0n,
  ]);

  const secureBridge = await viem.deployContract(
    "SecureDestinationBridge",
    [
      secureToken.address,
      sourceChainId,
      sourceBridge.address,
      relayer.account.address,
    ]
  );

  // Give each destination bridge permission to mint its token.
  await vulnerableToken.write.transferOwnership([
    vulnerableBridge.address,
  ]);

  await secureToken.write.transferOwnership([
    secureBridge.address,
  ]);

return {
  owner,
  relayer,
  alice,
  bob,
  charlie,
  unauthorized,

  sourceChainId,
  destinationChainId,

  // Aliases used by existing tests.
  remoteChainId: sourceChainId,
  localChainId: destinationChainId,

  sourceToken,
  sourceBridge,
  vulnerableToken,
  vulnerableBridge,
  secureToken,
  secureBridge,
};
}

describe("BridgeChaos — Contract Security Tests", function () {

  // Test 1: Source-chain token locking and nonce generation.
  it("should lock tokens and increment the sender nonce", async function () {
    const {
      alice,
      bob,
      sourceToken,
      sourceBridge,
      sourceChainId,
    } = await networkHelpers.loadFixture(deployFixture);

    await sourceToken.write.approve(
      [sourceBridge.address, TRANSFER_AMOUNT],
      { account: alice.account }
    );

    const initialLockedBalance = await sourceToken.read.balanceOf([
      sourceBridge.address,
    ]);

    await sourceBridge.write.lockAndSend(
      [bob.account.address, TRANSFER_AMOUNT],
      { account: alice.account }
    );

    const finalLockedBalance = await sourceToken.read.balanceOf([
      sourceBridge.address,
    ]);

    const aliceNonce = await sourceBridge.read.nonces([
      alice.account.address,
    ]);

    assert.equal(
      finalLockedBalance - initialLockedBalance,
      TRANSFER_AMOUNT
    );

    assert.equal(aliceNonce, 1n);

    assert.equal(
      await sourceToken.read.balanceOf([alice.account.address]),
      90n * UNIT
    );

    console.log("Source transfer locked and nonce incremented.");
  });

  // Test 2: Vulnerable contract accepts a duplicate message.
  it("should demonstrate duplicate minting in the vulnerable contract", async function () {
    const {
      alice,
      bob,
      relayer,
      sourceBridge,
      sourceChainId,
      destinationChainId,
      vulnerableToken,
      vulnerableBridge,
    } = await networkHelpers.loadFixture(deployFixture);

    const message = buildMessage({
      sourceChainId,
      destinationChainId,
      sourceBridge: sourceBridge.address,
      destinationBridge: vulnerableBridge.address,
      sender: alice.account.address,
      recipient: bob.account.address,
      amount: TRANSFER_AMOUNT,
      nonce: 0n,
    });

    // First delivery.
    await vulnerableBridge.write.processMessage(
      [message],
      { account: relayer.account }
    );

    // Same message delivered again.
    await vulnerableBridge.write.processMessage(
      [message],
      { account: relayer.account }
    );

    const bobBalance = await vulnerableToken.read.balanceOf([
      bob.account.address,
    ]);

    assert.equal(bobBalance, 2n * TRANSFER_AMOUNT);

    console.log("Vulnerable contract minted twice.");
  });

  // Test 3: Secure contract rejects the same message twice.
  it("should reject duplicate message delivery in the secure contract", async function () {
    const {
      alice,
      bob,
      relayer,
      sourceBridge,
      sourceChainId,
      destinationChainId,
      secureToken,
      secureBridge,
    } = await networkHelpers.loadFixture(deployFixture);

    const message = buildMessage({
      sourceChainId,
      destinationChainId,
      sourceBridge: sourceBridge.address,
      destinationBridge: secureBridge.address,
      sender: alice.account.address,
      recipient: bob.account.address,
      amount: TRANSFER_AMOUNT,
      nonce: 0n,
    });

    await secureBridge.write.processMessage(
      [message],
      { account: relayer.account }
    );

    // The second transaction must revert.
    await assert.rejects(
      secureBridge.write.processMessage(
        [message],
        { account: relayer.account }
      )
    );

    const bobBalance = await secureToken.read.balanceOf([
      bob.account.address,
    ]);

    assert.equal(bobBalance, TRANSFER_AMOUNT);

    console.log("Secure contract rejected the duplicate.");
  });

  // Test 4: Same nonce cannot be reused with modified message details.

it("should reject reuse of a nonce with a modified message", async function () {
  const {
    alice,
    bob,
    charlie,
    relayer,
    remoteChainId,
    localChainId,
    sourceBridge,
    secureToken,
    secureBridge,
  } = await networkHelpers.loadFixture(deployFixture);

  const firstMessage = buildMessage({
    sourceChainId: remoteChainId,
    destinationChainId: localChainId,
    sourceBridge: sourceBridge.address,
    destinationBridge: secureBridge.address,
    sender: alice.account.address,
    recipient: bob.account.address,
    amount: TRANSFER_AMOUNT,
    nonce: 0n,
  });

  const modifiedMessage = buildMessage({
    sourceChainId: remoteChainId,
    destinationChainId: localChainId,
    sourceBridge: sourceBridge.address,
    destinationBridge: secureBridge.address,
    sender: alice.account.address,
    recipient: charlie.account.address,
    amount: 5n * UNIT,
    nonce: 0n,
  });

  // Process the first message.
  await secureBridge.write.processMessage(
    [firstMessage],
    { account: relayer.account }
  );

  // Reusing Alice's nonce 0 must be rejected.
  await assert.rejects(
    secureBridge.write.processMessage(
      [modifiedMessage],
      { account: relayer.account }
    )
  );

  // Charlie must not receive tokens.
  const charlieBalance = await secureToken.read.balanceOf([
    charlie.account.address,
  ]);

  assert.equal(charlieBalance, 0n);

  // Verify that Alice's nonce was recorded.
  const nonceKey = keccak256(
    encodeAbiParameters(
      parseAbiParameters("uint256,address,address,uint256"),
      [
        remoteChainId,
        sourceBridge.address,
        alice.account.address,
        0n,
      ]
    )
  );

  const nonceUsed = await secureBridge.read.processedNonces([
    nonceKey,
  ]);

  assert.equal(nonceUsed, true);
});


  // Test 5: Different senders may use the same nonce.
  it("should allow different senders to use nonce zero", async function () {
    const {
      alice,
      charlie,
      bob,
      relayer,
      sourceBridge,
      sourceChainId,
      destinationChainId,
      secureToken,
      secureBridge,
    } = await networkHelpers.loadFixture(deployFixture);

    const aliceMessage = buildMessage({
      sourceChainId,
      destinationChainId,
      sourceBridge: sourceBridge.address,
      destinationBridge: secureBridge.address,
      sender: alice.account.address,
      recipient: bob.account.address,
      amount: TRANSFER_AMOUNT,
      nonce: 0n,
    });

    const charlieMessage = buildMessage({
      sourceChainId,
      destinationChainId,
      sourceBridge: sourceBridge.address,
      destinationBridge: secureBridge.address,
      sender: charlie.account.address,
      recipient: bob.account.address,
      amount: TRANSFER_AMOUNT,
      nonce: 0n,
    });

    await secureBridge.write.processMessage(
      [aliceMessage],
      { account: relayer.account }
    );

    await secureBridge.write.processMessage(
      [charlieMessage],
      { account: relayer.account }
    );

    const balance = await secureToken.read.balanceOf([
      bob.account.address,
    ]);

    assert.equal(balance, 2n * TRANSFER_AMOUNT);

    console.log("Different senders successfully used nonce zero.");
  });

  // Test 6: Only the configured relayer can submit messages.
  it("should reject an unauthorized caller", async function () {
    const {
      alice,
      bob,
      unauthorized,
      sourceBridge,
      sourceChainId,
      destinationChainId,
      secureToken,
      secureBridge,
    } = await networkHelpers.loadFixture(deployFixture);

    const message = buildMessage({
      sourceChainId,
      destinationChainId,
      sourceBridge: sourceBridge.address,
      destinationBridge: secureBridge.address,
      sender: alice.account.address,
      recipient: bob.account.address,
      amount: TRANSFER_AMOUNT,
      nonce: 0n,
    });

    await assert.rejects(
      secureBridge.write.processMessage(
        [message],
        { account: unauthorized.account }
      )
    );

    assert.equal(
      await secureToken.read.balanceOf([bob.account.address]),
      0n
    );

    console.log("Unauthorized caller was rejected.");
  });

  // Test 7: A tampered message ID must be rejected.
  it("should reject an invalid message ID", async function () {
    const {
      alice,
      bob,
      relayer,
      sourceBridge,
      sourceChainId,
      destinationChainId,
      secureToken,
      secureBridge,
    } = await networkHelpers.loadFixture(deployFixture);

    const validMessage = buildMessage({
      sourceChainId,
      destinationChainId,
      sourceBridge: sourceBridge.address,
      destinationBridge: secureBridge.address,
      sender: alice.account.address,
      recipient: bob.account.address,
      amount: TRANSFER_AMOUNT,
      nonce: 0n,
    });

    const invalidMessage: BridgeMessage = {
      ...validMessage,
      messageId: `0x${"11".repeat(32)}` as Hex,
    };

    await assert.rejects(
      secureBridge.write.processMessage(
        [invalidMessage],
        { account: relayer.account }
      )
    );

    assert.equal(
      await secureToken.read.balanceOf([bob.account.address]),
      0n
    );

    console.log("Invalid message ID was rejected.");
  });
});
