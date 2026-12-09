
// SPDX-License-Identifier: MIT
pragma solidity ^0.8.28;

interface IMintableToken {
    function mint(address to, uint256 amount) external;
}

contract VulnerableDestinationBridge {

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

    IMintableToken public immutable token;

    uint256 public immutable sourceChainId;
    address public immutable sourceBridge;
    address public immutable relayer;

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

        token = IMintableToken(tokenAddress);
        sourceChainId = sourceChainId_;
        sourceBridge = sourceBridge_;
        relayer = relayer_;
    }

    function processMessage(
        Message calldata message
    ) external onlyRelayer {

        require(
            message.sourceChainId == sourceChainId,
            "Invalid source chain"
        );

        require(
            message.destinationChainId == block.chainid,
            "Invalid destination chain"
        );

        require(
            message.sourceBridge == sourceBridge,
            "Invalid source bridge"
        );

        require(
            message.destinationBridge == address(this),
            "Invalid destination bridge"
        );

        require(message.recipient != address(0), "Invalid recipient");
        require(message.amount > 0, "Invalid amount");

        // INTENTIONALLY VULNERABLE:
        // There is no processed-message or used-nonce check.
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

        token.mint(message.recipient, message.amount);

        emit MessageProcessed(
            message.messageId,
            message.recipient,
            message.amount,
            message.nonce
        );
    }
}
