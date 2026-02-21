/**
 * useCryptoDeposit - Hook for depositing ETH to the escrow contract
 * Uses wagmi for contract interactions with Dynamic.xyz wallet connection
 */

import { useState, useCallback } from 'react';
import { useAccount, useWriteContract, useSwitchChain, useChainId } from 'wagmi';
import { keccak256, toBytes } from 'viem';
import { ESCROW_ABI } from '../config/contracts';
import { activeChain, getChainById } from '../config/chains';
import { api } from '../services/api';

interface CryptoStatus {
  enabled: boolean;
  devMode?: boolean;
  contractAddress?: string | null;
  network: string;
  networkName?: string;
  chainId?: number | null;
  feePercent: number;
  minimumEth?: string;
}

interface CryptoFees {
  amountWei: string;
  feeWei: string;
  totalWei: string;
  amountEth: string;
  feeEth: string;
  totalEth: string;
}

interface SelectedChain {
  id: number;
  name: string;
  contractAddress: string;
  explorer: string;
  symbol: string;
}

interface DepositParams {
  qrId: string;
  cryptoFees: CryptoFees;
  cryptoStatus: CryptoStatus;
  selectedChain?: SelectedChain | null; // For multi-chain selection
}

interface DepositResult {
  success: boolean;
  txHash?: string;
  memoryId?: string;
  giftId?: string;
  error?: string;
  devMode?: boolean;
}

type DepositStatus =
  | 'idle'
  | 'switching-chain'
  | 'awaiting-confirmation'
  | 'sending'
  | 'recording'
  | 'success'
  | 'error';

export function useCryptoDeposit() {
  const { address, isConnected } = useAccount();
  const chainId = useChainId();
  const { switchChainAsync } = useSwitchChain();
  const { writeContractAsync } = useWriteContract();

  const [status, setStatus] = useState<DepositStatus>('idle');
  const [error, setError] = useState<string | null>(null);
  const [txHash, setTxHash] = useState<string | null>(null);

  const deposit = useCallback(async (params: DepositParams): Promise<DepositResult> => {
    const { qrId, cryptoFees, cryptoStatus, selectedChain } = params;

    if (!isConnected || !address) {
      return { success: false, error: 'Wallet not connected' };
    }

    // Reset state
    setError(null);
    setTxHash(null);
    setStatus('idle');

    try {
      // Generate memory ID and gift ID
      const memoryId = `mem_crypto_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
      const giftId = keccak256(toBytes(memoryId));

      // Use selected chain if provided (multi-chain), otherwise fall back to cryptoStatus
      const contractAddress = (selectedChain?.contractAddress || cryptoStatus.contractAddress) as `0x${string}`;

      if (!contractAddress) {
        throw new Error('Crypto deposits not configured - contract address missing');
      }

      // Use the user's currently connected chain - don't force switch
      // The user can switch chains via RainbowKit's chain modal before depositing
      // Only switch if selectedChain is explicitly provided (e.g., from a chain selector UI)
      const targetChainId = selectedChain?.id || chainId;
      const targetChain = getChainById(targetChainId) || activeChain;

      // Step 1: Switch chain only if explicitly requested via selectedChain
      if (selectedChain && chainId !== selectedChain.id) {
        console.log('💰 Switching to', targetChain.name);
        setStatus('switching-chain');
        await switchChainAsync({ chainId: selectedChain.id });
      }

      // Step 2: Call contract
      console.log('💰 Calling deposit on contract:', contractAddress);
      setStatus('awaiting-confirmation');

      const hash = await writeContractAsync({
        address: contractAddress,
        abi: ESCROW_ABI,
        functionName: 'deposit',
        args: [giftId] as const,
        value: BigInt(cryptoFees.totalWei),
      });

      console.log('💰 Transaction submitted:', hash);
      setTxHash(hash);
      setStatus('sending');

      // Step 3: Record in backend with chainId for proper explorer URLs
      setStatus('recording');
      const recordResult = await api.recordCryptoDeposit({
        qrId,
        amountWei: cryptoFees.amountWei,
        txHash: hash,
        memoryId,
        giftId,
        chainId: targetChainId,
      });

      if (!recordResult.success) {
        // Transaction succeeded but recording failed
        console.error('💰 Recording failed but tx succeeded:', hash);
        return {
          success: true,
          txHash: hash,
          memoryId,
          giftId,
          error: `Transaction sent (${hash}) but recording failed. Contact support.`,
        };
      }

      setStatus('success');
      return {
        success: true,
        txHash: hash,
        memoryId,
        giftId,
      };

    } catch (err: any) {
      console.error('💰 Deposit error:', err);

      const errorMsg = err.message || 'Unknown error';
      const isUserRejection =
        errorMsg.includes('rejected') ||
        errorMsg.includes('denied') ||
        errorMsg.includes('user rejected');

      const friendlyError = isUserRejection
        ? 'Transaction cancelled'
        : errorMsg.length > 100
          ? 'Transaction failed. Please try again.'
          : errorMsg;

      setError(friendlyError);
      setStatus('error');

      return { success: false, error: friendlyError };
    }
  }, [address, isConnected, chainId, switchChainAsync, writeContractAsync]);

  const reset = useCallback(() => {
    setStatus('idle');
    setError(null);
    setTxHash(null);
  }, []);

  return {
    deposit,
    reset,
    status,
    error,
    txHash,
    isDepositing: status !== 'idle' && status !== 'success' && status !== 'error',
    isConnected,
    address,
  };
}
