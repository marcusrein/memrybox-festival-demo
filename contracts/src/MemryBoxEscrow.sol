// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

/**
 * @title MemryBoxEscrow
 * @notice Holds ETH gifts for MemryBox. Deposits are tied to gift IDs.
 *         The authorized backend can release funds to recipients.
 * @dev Deployed on Base Sepolia for testing.
 */
contract MemryBoxEscrow {
    // Platform fee: 2.5% (250 basis points)
    uint256 public constant PLATFORM_FEE_BPS = 250;
    uint256 public constant BPS_DENOMINATOR = 10000;

    // Minimum gift amount: 0.001 ETH
    uint256 public constant MIN_GIFT_AMOUNT = 0.001 ether;

    // Gift expiration: 90 days
    uint256 public constant EXPIRATION_PERIOD = 90 days;

    address public owner;
    address public feeRecipient;

    struct Gift {
        address sender;
        uint256 amount;      // Amount after fee
        uint256 depositTime;
        bool claimed;
        bool refunded;
    }

    // giftId => Gift
    mapping(bytes32 => Gift) public gifts;

    // Total fees collected (can be withdrawn by feeRecipient)
    uint256 public collectedFees;

    event GiftDeposited(
        bytes32 indexed giftId,
        address indexed sender,
        uint256 amount,
        uint256 fee
    );

    event GiftClaimed(
        bytes32 indexed giftId,
        address indexed recipient,
        uint256 amount
    );

    event GiftRefunded(
        bytes32 indexed giftId,
        address indexed sender,
        uint256 amount
    );

    event FeesWithdrawn(address indexed to, uint256 amount);

    modifier onlyOwner() {
        require(msg.sender == owner, "Not owner");
        _;
    }

    constructor(address _feeRecipient) {
        owner = msg.sender;
        feeRecipient = _feeRecipient;
    }

    /**
     * @notice Deposit ETH as a gift tied to a giftId
     * @param giftId Unique identifier for this gift (hash of memoryId)
     */
    function deposit(bytes32 giftId) external payable {
        require(msg.value >= MIN_GIFT_AMOUNT, "Below minimum gift amount");
        require(gifts[giftId].sender == address(0), "Gift ID already exists");

        // Calculate fee
        uint256 fee = (msg.value * PLATFORM_FEE_BPS) / BPS_DENOMINATOR;
        uint256 giftAmount = msg.value - fee;

        // Store gift
        gifts[giftId] = Gift({
            sender: msg.sender,
            amount: giftAmount,
            depositTime: block.timestamp,
            claimed: false,
            refunded: false
        });

        // Track fee
        collectedFees += fee;

        emit GiftDeposited(giftId, msg.sender, giftAmount, fee);
    }

    /**
     * @notice Release gift to recipient (called by authorized backend)
     * @param giftId The gift identifier
     * @param recipient Address to receive the ETH
     */
    function claim(bytes32 giftId, address payable recipient) external onlyOwner {
        Gift storage gift = gifts[giftId];

        require(gift.sender != address(0), "Gift does not exist");
        require(!gift.claimed, "Already claimed");
        require(!gift.refunded, "Already refunded");
        require(recipient != address(0), "Invalid recipient");

        gift.claimed = true;

        // Send ETH to recipient
        (bool success, ) = recipient.call{value: gift.amount}("");
        require(success, "Transfer failed");

        emit GiftClaimed(giftId, recipient, gift.amount);
    }

    /**
     * @notice Refund expired gift to sender
     * @param giftId The gift identifier
     */
    function refund(bytes32 giftId) external {
        Gift storage gift = gifts[giftId];

        require(gift.sender != address(0), "Gift does not exist");
        require(!gift.claimed, "Already claimed");
        require(!gift.refunded, "Already refunded");
        require(
            block.timestamp >= gift.depositTime + EXPIRATION_PERIOD,
            "Not expired yet"
        );

        gift.refunded = true;

        // Send ETH back to sender
        (bool success, ) = payable(gift.sender).call{value: gift.amount}("");
        require(success, "Transfer failed");

        emit GiftRefunded(giftId, gift.sender, gift.amount);
    }

    /**
     * @notice Owner can also trigger refund (before expiration if needed)
     * @param giftId The gift identifier
     */
    function ownerRefund(bytes32 giftId) external onlyOwner {
        Gift storage gift = gifts[giftId];

        require(gift.sender != address(0), "Gift does not exist");
        require(!gift.claimed, "Already claimed");
        require(!gift.refunded, "Already refunded");

        gift.refunded = true;

        (bool success, ) = payable(gift.sender).call{value: gift.amount}("");
        require(success, "Transfer failed");

        emit GiftRefunded(giftId, gift.sender, gift.amount);
    }

    /**
     * @notice Withdraw collected fees
     */
    function withdrawFees() external {
        require(msg.sender == feeRecipient || msg.sender == owner, "Not authorized");
        require(collectedFees > 0, "No fees to withdraw");

        uint256 amount = collectedFees;
        collectedFees = 0;

        (bool success, ) = payable(feeRecipient).call{value: amount}("");
        require(success, "Transfer failed");

        emit FeesWithdrawn(feeRecipient, amount);
    }

    /**
     * @notice Update fee recipient
     */
    function setFeeRecipient(address _feeRecipient) external onlyOwner {
        require(_feeRecipient != address(0), "Invalid address");
        feeRecipient = _feeRecipient;
    }

    /**
     * @notice Transfer ownership
     */
    function transferOwnership(address newOwner) external onlyOwner {
        require(newOwner != address(0), "Invalid address");
        owner = newOwner;
    }

    /**
     * @notice Get gift details
     */
    function getGift(bytes32 giftId) external view returns (
        address sender,
        uint256 amount,
        uint256 depositTime,
        bool claimed,
        bool refunded,
        bool expired
    ) {
        Gift storage gift = gifts[giftId];
        return (
            gift.sender,
            gift.amount,
            gift.depositTime,
            gift.claimed,
            gift.refunded,
            block.timestamp >= gift.depositTime + EXPIRATION_PERIOD
        );
    }

    /**
     * @notice Calculate fee for a given amount
     */
    function calculateFee(uint256 amount) external pure returns (uint256 fee, uint256 netAmount) {
        fee = (amount * PLATFORM_FEE_BPS) / BPS_DENOMINATOR;
        netAmount = amount - fee;
    }
}
