
# BridgeChaos — Message Design

## 1. Objective

Define a standardized message structure for transferring
information between two local EVM blockchain networks.

## 2. Message Structure

A message contains the following fields:

| Field | Type | Description |
|---|---|---|
| messageId | bytes32 | Unique message identifier |
| sourceChainId | uint256 | Origin blockchain ID |
| destinationChainId | uint256 | Destination blockchain ID |
| sourceBridge | address | Source bridge contract |
| destinationBridge | address | Destination bridge contract |
| sender | address | Original token owner |
| recipient | address | Token recipient |
| amount | uint256 | Transfer amount |
| nonce | uint256 | Sender's transfer sequence |

## 3. Solidity Representation

```solidity
struct Message {
    bytes32 messageId;
    uint256 sourceChainId;
    uint256 destinationChainId;
    address sourceBridge;
    address destinationBridge;
    address sender;
    address recipient;
    uint256 amount;
    uint256 nonce;
}
```

## 4. Message ID Generation

The message ID is generated using keccak256 and abi.encode.

Inputs:

- sourceChainId
- sourceBridge
- destinationChainId
- destinationBridge
- sender
- recipient
- amount
- nonce

The nonce ensures that multiple transfers with otherwise
identical details have different message identifiers.

## 5. Nonce Management

Each sender has an independent transfer nonce.

Example:

Alice's first transfer: nonce 0
Alice's second transfer: nonce 1
Alice's third transfer: nonce 2

The nonce is incremented after a successful source-chain
transfer.

## 6. Message Lifecycle

1. User initiates a transfer on Chain A.
2. SourceBridge locks the requested tokens.
3. SourceBridge creates the message.
4. SourceBridge emits MessageSent.
5. MockRelayer reads the event.
6. MockRelayer forwards the message to Chain B.
7. DestinationBridge validates the message.
8. DestinationBridge processes the transfer.
9. Processing status is recorded.

## 7. Security Considerations

- Every message must have a unique identifier.
- The destination chain must be correct.
- The source bridge must be trusted.
- Only the authorized relayer should submit messages.
- A message must not be processed more than once.
- The transfer amount must be greater than zero.
- The sender's nonce must not be reused.

## 8. MVP Assumptions

- Two local EVM networks are used.
- The prototype supports one test-token asset.
- A mock relayer simulates cross-chain message delivery.
- Token locking occurs on Chain A.
- Corresponding wrapped-token minting occurs on Chain B.
- Production bridge security is outside the MVP scope.

## 9. Future Improvements

- Support multiple token assets.
- Add message expiration.
- Add message authentication proofs.
- Support multiple messaging protocols.
