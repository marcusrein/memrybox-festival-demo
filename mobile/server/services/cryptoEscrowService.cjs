/**
 * Crypto Escrow Service using Smart Contract
 * Handles ETH gift deposits, claims, and refunds for MemryBox
 *
 * Flow:
 * 1. User deposits ETH to contract (frontend calls contract.deposit)
 * 2. Contract takes 2.5% fee
 * 3. When recipient scans, backend calls contract.claim to release funds
 * 4. If unclaimed after 90 days, anyone can call refund
 */

const fs = require('fs');
const path = require('path');

// Viem imports (ES module, loaded dynamically)
let createWalletClient, createPublicClient, http, privateKeyToAccount, keccak256, toBytes, encodePacked;
let viemChains = {};

// Configuration constants
const PLATFORM_FEE_BPS = 250; // 2.5% = 250 basis points
const MINIMUM_GIFT_WEI = '1000000000000000'; // 0.001 ETH
const EXPIRATION_DAYS = 90;

// Chain configurations
const CHAINS = {
  'base-sepolia': {
    chainId: 84532,
    rpcUrl: process.env.BASE_SEPOLIA_RPC || 'https://sepolia.base.org',
    name: 'Base Sepolia',
    explorer: 'https://sepolia.basescan.org',
    contractEnvVar: 'CRYPTO_ESCROW_CONTRACT' // testnet uses base contract var
  },
  'base': {
    chainId: 8453,
    rpcUrl: process.env.BASE_MAINNET_RPC || 'https://mainnet.base.org',
    name: 'Base',
    explorer: 'https://basescan.org',
    contractEnvVar: 'CRYPTO_ESCROW_CONTRACT_BASE'
  },
  'ethereum': {
    chainId: 1,
    rpcUrl: process.env.ETH_MAINNET_RPC || 'https://eth.llamarpc.com',
    name: 'Ethereum',
    explorer: 'https://etherscan.io',
    contractEnvVar: 'CRYPTO_ESCROW_CONTRACT_ETH'
  }
};

// Load contract ABI
let CONTRACT_ABI;
try {
  const abiPath = path.join(__dirname, '../abi/MemryBoxEscrow.json');
  CONTRACT_ABI = JSON.parse(fs.readFileSync(abiPath, 'utf8'));
  console.log('✅ Contract ABI loaded');
} catch (err) {
  console.warn('⚠️ Failed to load contract ABI:', err.message);
  CONTRACT_ABI = [];
}

// Load viem dynamically (ES module)
async function loadViem() {
  try {
    const viem = await import('viem');
    const viemAccounts = await import('viem/accounts');
    const chains = await import('viem/chains');

    createWalletClient = viem.createWalletClient;
    createPublicClient = viem.createPublicClient;
    http = viem.http;
    keccak256 = viem.keccak256;
    toBytes = viem.toBytes;
    encodePacked = viem.encodePacked;
    privateKeyToAccount = viemAccounts.privateKeyToAccount;

    // Store all supported chains
    viemChains = {
      'base-sepolia': chains.baseSepolia,
      'base': chains.base,
      'ethereum': chains.mainnet
    };

    console.log('✅ Viem loaded successfully');
    return true;
  } catch (err) {
    console.warn('⚠️ Failed to load viem:', err.message);
    return false;
  }
}

class CryptoEscrowService {
  constructor() {
    this.walletClient = null;
    this.publicClient = null;
    this.account = null;
    this.contractAddress = null;
    this.isConfigured = false;
    this.isDevelopmentMode = false;
    this.network = process.env.CRYPTO_NETWORK || 'base-sepolia';
    this.chainConfig = CHAINS[this.network];

    this.initialize();
  }

  async initialize() {
    console.log('🔧 Initializing CryptoEscrowService (Smart Contract Mode)...');
    console.log(`   Network: ${this.network}`);
    console.log(`   Chain config: ${JSON.stringify(this.chainConfig)}`);

    // Check for contract address (use chain-specific env var)
    const contractEnvVar = this.chainConfig.contractEnvVar;
    const contractAddress = process.env[contractEnvVar] || process.env.CRYPTO_ESCROW_CONTRACT;
    if (!contractAddress) {
      console.log(`⚠️ ${contractEnvVar} not set`);
      console.log('   Enabling development mode...');
      this.enableDevelopmentMode();
      return;
    }

    // Check for backend private key (needed for claim transactions)
    const privateKey = process.env.CRYPTO_BACKEND_PRIVATE_KEY;
    if (!privateKey) {
      console.log('⚠️ CRYPTO_BACKEND_PRIVATE_KEY not set');
      console.log('   Claims will fail - backend cannot sign transactions');
      console.log('   Enabling development mode...');
      this.enableDevelopmentMode();
      return;
    }

    // Load viem
    const viemLoaded = await loadViem();
    if (!viemLoaded) {
      console.log('⚠️ Viem not available - enabling development mode');
      this.enableDevelopmentMode();
      return;
    }

    try {
      // Set up account from private key
      this.account = privateKeyToAccount(privateKey.startsWith('0x') ? privateKey : `0x${privateKey}`);
      console.log(`✅ Backend wallet loaded: ${this.account.address}`);

      // Get the viem chain object for this network
      const viemChain = viemChains[this.network];
      if (!viemChain) {
        throw new Error(`Unsupported network: ${this.network}`);
      }

      // Create clients with the correct chain
      this.publicClient = createPublicClient({
        chain: viemChain,
        transport: http(this.chainConfig.rpcUrl)
      });

      this.walletClient = createWalletClient({
        account: this.account,
        chain: viemChain,
        transport: http(this.chainConfig.rpcUrl)
      });

      this.contractAddress = contractAddress;
      this.isConfigured = true;
      this.isDevelopmentMode = false;

      console.log(`💰 Crypto escrow service initialized with smart contract on ${this.chainConfig.name}`);
      console.log(`   Contract: ${this.contractAddress}`);
      console.log(`   Backend wallet: ${this.account.address}`);

      // Verify contract is accessible
      await this.verifyContract();

    } catch (error) {
      console.error('❌ Failed to initialize crypto escrow:', error.message);
      console.log('   Falling back to development mode...');
      this.enableDevelopmentMode();
    }
  }

  async verifyContract() {
    try {
      // Try to read contract owner to verify it's deployed
      const owner = await this.publicClient.readContract({
        address: this.contractAddress,
        abi: CONTRACT_ABI,
        functionName: 'owner'
      });
      console.log(`   Contract owner: ${owner}`);

      // Check if backend wallet is the owner
      if (owner.toLowerCase() !== this.account.address.toLowerCase()) {
        console.warn(`   ⚠️ Backend wallet is NOT the contract owner`);
        console.warn(`   Claims will fail - only owner can call claim()`);
      } else {
        console.log(`   ✅ Backend wallet is contract owner`);
      }
    } catch (err) {
      console.warn(`   ⚠️ Could not verify contract: ${err.message}`);
    }
  }

  enableDevelopmentMode() {
    this.isDevelopmentMode = true;
    this.isConfigured = true;
    this.contractAddress = null;
    console.log(`💰 Crypto service running in DEVELOPMENT MODE on ${this.chainConfig.name}`);
    console.log('   Transactions will be simulated (no real ETH sent)');
    console.log('   Set CRYPTO_ESCROW_CONTRACT and CRYPTO_BACKEND_PRIVATE_KEY for real transactions');
  }

  /**
   * Check if service is configured
   */
  isEnabled() {
    return this.isConfigured;
  }

  /**
   * Check if running in development mode
   */
  isDevMode() {
    return this.isDevelopmentMode;
  }

  /**
   * Get contract address for deposits
   */
  getEscrowAddress() {
    return this.contractAddress;
  }

  /**
   * Get the chain ID for the active network
   */
  getChainId() {
    return this.chainConfig?.chainId || null;
  }

  /**
   * Get the network name
   */
  getNetworkName() {
    return this.chainConfig?.name || this.network;
  }

  /**
   * Generate giftId from memoryId (bytes32 hash)
   * @param {string} memoryId - The memory ID
   * @returns {string} bytes32 hash
   */
  generateGiftId(memoryId) {
    if (!keccak256) {
      // Fallback for dev mode
      return `0x${Buffer.from(memoryId).toString('hex').padEnd(64, '0')}`;
    }
    return keccak256(toBytes(memoryId));
  }

  /**
   * Calculate fee breakdown for a gift amount
   * @param {string} amountWei - Gift amount in wei
   * @returns {Object} { amountWei, feeWei, totalWei }
   */
  calculateFees(amountWei) {
    const amount = BigInt(amountWei);
    const fee = (amount * BigInt(PLATFORM_FEE_BPS)) / BigInt(10000);
    const total = amount + fee;

    return {
      amountWei: amount.toString(),
      feeWei: fee.toString(),
      totalWei: total.toString()
    };
  }

  /**
   * Validate a deposit amount
   * @param {string} amountWei - Amount in wei
   * @returns {Object} { valid: boolean, error?: string }
   */
  validateAmount(amountWei) {
    try {
      const amount = BigInt(amountWei);
      const minimum = BigInt(MINIMUM_GIFT_WEI);

      if (amount < minimum) {
        return {
          valid: false,
          error: 'Minimum gift amount is 0.001 ETH'
        };
      }

      return { valid: true };
    } catch (e) {
      return { valid: false, error: 'Invalid amount format' };
    }
  }

  /**
   * Get gift status from contract
   * @param {string} giftId - The gift ID (bytes32)
   * @returns {Object} Gift details
   */
  async getGiftFromContract(giftId) {
    if (!this.publicClient || !this.contractAddress) {
      return null;
    }

    try {
      const result = await this.publicClient.readContract({
        address: this.contractAddress,
        abi: CONTRACT_ABI,
        functionName: 'getGift',
        args: [giftId]
      });

      return {
        sender: result[0],
        amount: result[1].toString(),
        depositTime: Number(result[2]),
        claimed: result[3],
        refunded: result[4],
        expired: result[5]
      };
    } catch (err) {
      console.error('Error reading gift from contract:', err.message);
      return null;
    }
  }

  /**
   * Confirm a deposit was received (verify on-chain)
   * @param {string} txHash - Transaction hash
   * @param {string} giftId - Gift ID to verify
   * @returns {Object} { success: boolean, deposited: boolean }
   */
  async confirmDeposit(txHash, giftId) {
    if (this.isDevelopmentMode) {
      console.log(`💰 [MOCK] Would confirm deposit: ${txHash}`);
      return { success: true, mock: true };
    }

    try {
      // Wait for transaction receipt
      const receipt = await this.publicClient.waitForTransactionReceipt({
        hash: txHash,
        timeout: 60000
      });

      if (receipt.status !== 'success') {
        return { success: false, error: 'Transaction failed' };
      }

      // Verify the gift exists on contract
      const gift = await this.getGiftFromContract(giftId);
      if (!gift || gift.sender === '0x0000000000000000000000000000000000000000') {
        return { success: false, error: 'Gift not found on contract' };
      }

      return {
        success: true,
        deposited: true,
        txHash,
        amount: gift.amount
      };
    } catch (error) {
      console.error('Error confirming deposit:', error);
      return { success: false, error: error.message };
    }
  }

  /**
   * Claim a gift - call contract to send ETH to recipient
   * @param {string} giftId - The gift ID (bytes32)
   * @param {string} recipientAddress - Recipient wallet address
   * @returns {Object} { success: boolean, txHash?: string }
   */
  async claimGift(giftId, recipientAddress) {
    if (this.isDevelopmentMode) {
      console.log(`💰 [MOCK] Would claim gift ${giftId} to ${recipientAddress}`);
      return { success: true, mock: true, txHash: `0xmock_claim_${Date.now()}` };
    }

    try {
      console.log(`💰 Claiming gift ${giftId} to ${recipientAddress}`);

      // Call contract claim function
      const txHash = await this.walletClient.writeContract({
        address: this.contractAddress,
        abi: CONTRACT_ABI,
        functionName: 'claim',
        args: [giftId, recipientAddress]
      });

      console.log(`   TX submitted: ${txHash}`);

      // Wait for confirmation
      const receipt = await this.publicClient.waitForTransactionReceipt({
        hash: txHash,
        timeout: 60000
      });

      if (receipt.status !== 'success') {
        return { success: false, error: 'Claim transaction failed' };
      }

      console.log(`💰 Gift claimed successfully: ${txHash}`);
      return {
        success: true,
        txHash
      };
    } catch (error) {
      console.error('Error claiming gift:', error);
      return { success: false, error: error.message };
    }
  }

  /**
   * Refund a gift - call contract to return ETH to sender
   * @param {string} giftId - The gift ID (bytes32)
   * @returns {Object} { success: boolean, txHash?: string }
   */
  async refundGift(giftId) {
    if (this.isDevelopmentMode) {
      console.log(`💰 [MOCK] Would refund gift ${giftId}`);
      return { success: true, mock: true, txHash: `0xmock_refund_${Date.now()}` };
    }

    try {
      console.log(`💰 Refunding gift ${giftId}`);

      // Call contract ownerRefund function (as owner)
      const txHash = await this.walletClient.writeContract({
        address: this.contractAddress,
        abi: CONTRACT_ABI,
        functionName: 'ownerRefund',
        args: [giftId]
      });

      console.log(`   TX submitted: ${txHash}`);

      // Wait for confirmation
      const receipt = await this.publicClient.waitForTransactionReceipt({
        hash: txHash,
        timeout: 60000
      });

      if (receipt.status !== 'success') {
        return { success: false, error: 'Refund transaction failed' };
      }

      console.log(`💰 Gift refunded successfully: ${txHash}`);
      return {
        success: true,
        txHash
      };
    } catch (error) {
      console.error('Error refunding gift:', error);
      return { success: false, error: error.message };
    }
  }

  /**
   * Get expiration date for a new gift
   * @returns {Date} Expiration date (90 days from now)
   */
  getExpirationDate() {
    const date = new Date();
    date.setDate(date.getDate() + EXPIRATION_DAYS);
    return date;
  }

  /**
   * Check if a gift has expired
   * @param {Date|string} expiresAt - Expiration timestamp
   * @returns {boolean}
   */
  isExpired(expiresAt) {
    const expiry = new Date(expiresAt);
    return expiry < new Date();
  }

  /**
   * Get chain explorer URL for a transaction
   * @param {string} txHash - Transaction hash
   * @returns {string} Explorer URL
   */
  getExplorerUrl(txHash) {
    return `${this.chainConfig.explorer}/tx/${txHash}`;
  }

  /**
   * Get chain explorer URL for contract
   * @returns {string} Explorer URL
   */
  getContractExplorerUrl() {
    if (!this.contractAddress) return null;
    return `${this.chainConfig.explorer}/address/${this.contractAddress}`;
  }

  /**
   * Format wei to ETH for display
   * @param {string} weiAmount - Amount in wei
   * @returns {string} Formatted ETH amount
   */
  formatEth(weiAmount) {
    const wei = BigInt(weiAmount);
    const eth = Number(wei) / 1e18;
    return eth.toFixed(6).replace(/\.?0+$/, '');
  }
}

// Export singleton instance
const cryptoEscrowService = new CryptoEscrowService();
module.exports = { cryptoEscrowService, CryptoEscrowService };
