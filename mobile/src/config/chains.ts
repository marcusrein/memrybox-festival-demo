/**
 * Wagmi + RainbowKit chain configuration for MemryBox crypto integration
 * Supports Base Sepolia (testnet), Base Mainnet, and Ethereum Mainnet
 */

import { getDefaultConfig } from '@rainbow-me/rainbowkit';
import { baseSepolia, base, mainnet } from 'wagmi/chains';

// WalletConnect Project ID (required for WalletConnect v2)
// Using a placeholder for demo mode - this won't actually connect but prevents crashes
const WALLETCONNECT_PROJECT_ID = import.meta.env.VITE_WALLETCONNECT_PROJECT_ID || 'demo-placeholder-id';

// Default chain is Ethereum mainnet
export const activeChain = mainnet;

// RainbowKit + Wagmi configuration
// Only show mainnet chains to users (Ethereum first as default, then Base)
// Testnet is hidden to avoid confusion
export const wagmiConfig = getDefaultConfig({
  appName: 'MemryBox',
  projectId: WALLETCONNECT_PROJECT_ID,
  chains: [mainnet, base],
  ssr: false,
});

// Chain IDs for reference
export const CHAIN_IDS = {
  BASE_SEPOLIA: baseSepolia.id, // 84532
  BASE_MAINNET: base.id, // 8453
  ETH_MAINNET: mainnet.id, // 1
} as const;

// Get chain by ID
export function getChainById(chainId: number) {
  switch (chainId) {
    case CHAIN_IDS.BASE_SEPOLIA:
      return baseSepolia;
    case CHAIN_IDS.BASE_MAINNET:
      return base;
    case CHAIN_IDS.ETH_MAINNET:
      return mainnet;
    default:
      return null;
  }
}

// Check if a chain ID is mainnet (either Base or Ethereum)
export function isMainnet(chainId?: number) {
  const id = chainId || activeChain.id;
  return id === CHAIN_IDS.BASE_MAINNET || id === CHAIN_IDS.ETH_MAINNET;
}
