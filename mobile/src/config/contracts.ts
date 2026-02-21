/**
 * Smart contract configuration for MemryBox crypto integration
 * ABI for the MemryBoxEscrow contract
 */

// Full ABI with proper typing for wagmi
export const ESCROW_ABI = [
  {
    type: 'function',
    name: 'deposit',
    inputs: [{ name: 'giftId', type: 'bytes32' }],
    outputs: [],
    stateMutability: 'payable'
  },
  {
    type: 'function',
    name: 'getGift',
    inputs: [{ name: 'giftId', type: 'bytes32' }],
    outputs: [
      { name: 'sender', type: 'address' },
      { name: 'amount', type: 'uint256' },
      { name: 'depositTime', type: 'uint256' },
      { name: 'claimed', type: 'bool' },
      { name: 'refunded', type: 'bool' },
      { name: 'expired', type: 'bool' }
    ],
    stateMutability: 'view'
  },
  {
    type: 'function',
    name: 'calculateFee',
    inputs: [{ name: 'amount', type: 'uint256' }],
    outputs: [
      { name: 'fee', type: 'uint256' },
      { name: 'netAmount', type: 'uint256' }
    ],
    stateMutability: 'pure'
  },
  {
    type: 'function',
    name: 'MIN_GIFT_AMOUNT',
    inputs: [],
    outputs: [{ name: '', type: 'uint256' }],
    stateMutability: 'view'
  },
  {
    type: 'function',
    name: 'PLATFORM_FEE_BPS',
    inputs: [],
    outputs: [{ name: '', type: 'uint256' }],
    stateMutability: 'view'
  },
  {
    type: 'event',
    name: 'GiftDeposited',
    inputs: [
      { name: 'giftId', type: 'bytes32', indexed: true },
      { name: 'sender', type: 'address', indexed: true },
      { name: 'amount', type: 'uint256', indexed: false },
      { name: 'fee', type: 'uint256', indexed: false }
    ]
  },
  {
    type: 'event',
    name: 'GiftClaimed',
    inputs: [
      { name: 'giftId', type: 'bytes32', indexed: true },
      { name: 'recipient', type: 'address', indexed: true },
      { name: 'amount', type: 'uint256', indexed: false }
    ]
  }
] as const;

// Type for the deposit function args
export type DepositArgs = readonly [`0x${string}`];
