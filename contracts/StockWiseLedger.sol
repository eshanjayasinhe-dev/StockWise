// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

/// @title StockWiseLedger
/// @notice Stores hashes of inventory events; business details remain off-chain.
contract StockWiseLedger {
    address public immutable owner;
    mapping(address => bool) public writers;
    mapping(bytes32 => bool) private recorded;

    event WriterChanged(address indexed account, bool enabled);
    event InventoryEventRecorded(bytes32 indexed eventHash, address indexed writer, uint256 timestamp);

    error NotOwner();
    error NotWriter();
    error EmptyHash();
    error AlreadyRecorded();

    constructor() {
        owner = msg.sender;
        writers[msg.sender] = true;
    }

    modifier onlyOwner() {
        if (msg.sender != owner) revert NotOwner();
        _;
    }

    function setWriter(address account, bool enabled) external onlyOwner {
        writers[account] = enabled;
        emit WriterChanged(account, enabled);
    }

    function recordHash(bytes32 eventHash) external {
        if (!writers[msg.sender]) revert NotWriter();
        if (eventHash == bytes32(0)) revert EmptyHash();
        if (recorded[eventHash]) revert AlreadyRecorded();
        recorded[eventHash] = true;
        emit InventoryEventRecorded(eventHash, msg.sender, block.timestamp);
    }

    function contains(bytes32 eventHash) external view returns (bool) {
        return recorded[eventHash];
    }
}

