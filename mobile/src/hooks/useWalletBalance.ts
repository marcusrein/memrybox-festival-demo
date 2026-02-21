/**
 * useWalletBalance - Hook for getting connected wallet's ETH balance
 * Uses wagmi with Dynamic.xyz wallet connection
 */

import { useBalance, useAccount } from 'wagmi';
import { formatEther } from 'viem';
import { activeChain } from '../config/chains';

export function useWalletBalance() {
  const { address, isConnected } = useAccount();

  const { data: balance, isLoading, refetch, isError } = useBalance({
    address,
    chainId: activeChain.id,
    query: {
      enabled: isConnected && !!address,
    },
  });

  return {
    // Raw balance in wei
    balance: balance?.value ?? BigInt(0),
    // Formatted balance (e.g., "1.5")
    balanceFormatted: balance ? formatEther(balance.value) : '0',
    // Display balance with symbol (e.g., "1.5 ETH")
    balanceDisplay: balance
      ? `${parseFloat(formatEther(balance.value)).toFixed(4)} ${balance.symbol}`
      : '0 ETH',
    // Token symbol
    symbol: balance?.symbol ?? 'ETH',
    // Loading state
    isLoading,
    // Error state
    isError,
    // Refetch function
    refetch,
    // Connection state
    isConnected,
    // Connected address
    address,
  };
}
