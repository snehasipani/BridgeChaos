
// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";

interface ISecureMintableToken {
    function mint(address to, uint256 amount) external;
}

contract SecureDestinationBridge is ReentrancyGuard {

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

    ISecureMintableToken public immutable token;

    uint256 public immutable sourceChainId;
    address public immutable sourceBridge;
    address public immutable relayer;

    // Prevents processing the same message more than once.
    mapping(bytes32 => bool) public processedMessages;

    // Prevents reuse of a sender's nonce in the same source context.
    mapping(bytes32 => bool) public processedNonces;

    event MessageProcessed(
        bytes32 indexed messageId,
        address indexed recipient,
        uint256 amount,
        uint256 nonce
    );

    modifier onlyRelayer() {
        require(msg.sender == relayer, "Not authorized relayer");
        _;
    }

    constructor(
        address tokenAddress,
        uint256 sourceChainId_,
        address sourceBridge_,
        address relayer_
    ) {
        require(tokenAddress != address(0), "Invalid token");
        require(sourceBridge_ != address(0), "Invalid source bridge");
        require(relayer_ != address(0), "Invalid relayer");
        require(sourceChainId_ != block.chainid, "Same chain");

        token = ISecureMintableToken(tokenAddress);
        sourceChainId = sourceChainId_;
        sourceBridge = sourceBridge_;
        relayer = relayer_;
    }

    function processMessage(
        Message calldata message
    ) external onlyRelayer nonReentrant {

        // 1. Validate the source chain.
        require(
            message.sourceChainId == sourceChainId,
            "Invalid source chain"
        );

        // 2. Validate the destination chain.
        require(
            message.destinationChainId == block.chainid,
            "Invalid destination chain"
        );

        // 3. Validate the source bridge.
        require(
            message.sourceBridge == sourceBridge,
            "Invalid source bridge"
        );

        // 4. Validate the destination bridge.
        require(
            message.destinationBridge == address(this),
            "Invalid destination bridge"
        );

        // 5. Validate sender, recipient and amount.
        require(message.sender != address(0), "Invalid sender");
        require(message.recipient != address(0), "Invalid recipient");
        require(message.amount > 0, "Invalid amount");

        // 6. Recalculate the expected message ID.
        bytes32 expectedMessageId = keccak256(
            abi.encode(
                message.sourceChainId,
                message.sourceBridge,
                message.destinationChainId,
                message.destinationBridge,
                message.sender,
                message.recipient,
                message.amount,
                message.nonce
            )
        );

        require(
            message.messageId == expectedMessageId,
            "Invalid message ID"
        );

        // 7. Check whether this exact message was already processed.
        require(
            !processedMessages[message.messageId],
            "Message already processed"
        );

        // 8. Generate a key for the sender's nonce.
        bytes32 nonceKey = keccak256(
            abi.encode(
                message.sourceChainId,
                message.sourceBridge,
                message.sender,
                message.nonce
            )
        );

        // 9. Check whether this nonce was already used.
        require(
            !processedNonces[nonceKey],
            "Nonce already used"
        );

        // 10. Record both protections before the external token call.
        processedMessages[message.messageId] = true;
        processedNonces[nonceKey] = true;

        // 11. Mint destination tokens.
        token.mint(message.recipient, message.amount);

        emit MessageProcessed(
            message.messageId,
            message.recipient,
            message.amount,
            message.nonce
        );
    }
}
