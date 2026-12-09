
// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";
import {Ownable} from "@openzeppelin/contracts/access/Ownable.sol";

contract SourceBridge is ReentrancyGuard,Ownable {
    using SafeERC20 for IERC20;
    error InvalidTokenAddress();
error InvalidDestinationBridge();
error SameChainNotAllowed();
error InvalidRecipient();
error ZeroAmount();
error DestinationBridgeAlreadyConfigured();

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

    IERC20 public immutable token;

    uint256 public immutable destinationChainId;
    address public  destinationBridge;

    // Each sender has an independent nonce sequence.
    mapping(address => uint256) public nonces;

    event MessageSent(
        bytes32 indexed messageId,
        uint256 indexed sourceChainId,
        uint256 indexed destinationChainId,
        address sourceBridge,
        address destinationBridge,
        address sender,
        address recipient,
        uint256 amount,
        uint256 nonce
    );

constructor(
    address tokenAddress,
    uint256 destinationChainId_,
    address destinationBridge_
) Ownable(msg.sender) {

    if (tokenAddress == address(0)) {
        revert InvalidTokenAddress();
    }

    if (destinationChainId_ == block.chainid) {
        revert SameChainNotAllowed();
    }

    token = IERC20(tokenAddress);
    destinationChainId = destinationChainId_;
    destinationBridge = destinationBridge_;
}

function setDestinationBridge(
    address destinationBridge_
) external onlyOwner {
    if (destinationBridge != address(0)) {
        revert DestinationBridgeAlreadyConfigured();
    }

    if (destinationBridge_ == address(0)) {
        revert InvalidDestinationBridge();
    }

    destinationBridge = destinationBridge_;
}

    function lockAndSend(
        address recipient,
        uint256 amount
    ) external nonReentrant returns (bytes32 messageId) {
        require(recipient != address(0), "Invalid recipient");
        require(amount > 0, "Amount must be greater than zero");

        // Get the current nonce for this sender.
        uint256 nonce = nonces[msg.sender];

        // Increment it. If the transaction reverts, this also reverts.
        nonces[msg.sender] = nonce + 1;

        // Construct the cross-chain message.
        Message memory message = Message({
            messageId: bytes32(0),
            sourceChainId: block.chainid,
            destinationChainId: destinationChainId,
            sourceBridge: address(this),
            destinationBridge: destinationBridge,
            sender: msg.sender,
            recipient: recipient,
            amount: amount,
            nonce: nonce
        });

        // Generate a unique message identifier.
        message.messageId = keccak256(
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

        // Lock the user's ERC-20 tokens in this contract.
        token.safeTransferFrom(
            msg.sender,
            address(this),
            amount
        );

        // Emit the message for the off-chain relayer.
        emit MessageSent(
            message.messageId,
            message.sourceChainId,
            message.destinationChainId,
            message.sourceBridge,
            message.destinationBridge,
            message.sender,
            message.recipient,
            message.amount,
            message.nonce
        );

        return message.messageId;
    }
}
