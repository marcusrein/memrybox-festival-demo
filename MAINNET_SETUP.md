# MemryBox Mainnet Configuration Guide

## ⚠️ IMPORTANT: You Will Pay Real Fees on Mainnet

When using mainnet, you will pay **real SUI tokens** for:
- Walrus storage fees (per blob stored)
- Sui transaction fees (for Walrus operations)
- Ethereum gas fees (for NFT minting)

## Required Setup for Mainnet

### 1. Environment Configuration
Create `.env` file in `mobile/server/` with these mainnet settings:

```bash
# ===== MAINNET CONFIGURATION =====
SUI_NETWORK=mainnet
WALRUS_NETWORK=mainnet

# ===== REQUIRED CREDENTIALS =====
ENCRYPTION_SECRET_KEY=your_64_character_hex_key_here
SUI_PRIVATE_KEY=your_sui_mainnet_private_key_here
PRIVATE_KEY=your_ethereum_mainnet_private_key_here
RPC_URL=https://eth-mainnet.g.alchemy.com/v2/YOUR_API_KEY
NFM_CONTRACT_ADDRESS=your_deployed_mainnet_contract_address
```

### 2. Wallet Requirements

#### Sui Wallet (for Walrus storage)
- **Currency**: SUI tokens (not WAL)
- **Minimum Balance**: 0.1 SUI recommended
- **Purpose**: Pay for Walrus blob storage and transaction fees
- **Network**: Sui Mainnet

#### Ethereum Wallet (for NFTs)
- **Currency**: ETH
- **Purpose**: Pay gas for NFT minting on Ethereum mainnet
- **Network**: Ethereum Mainnet

### 3. Cost Estimates (Mainnet)

#### Per Memory Upload:
- **Walrus Storage**: ~0.01-0.05 SUI per blob (depends on size)
- **Sui Transaction**: ~0.001 SUI
- **Ethereum NFT Mint**: ~$10-50 USD (depends on gas prices)

#### Storage Duration:
- **Testnet**: 1 epoch (~1 year)
- **Mainnet**: 5 epochs (~5 years) - **Permanent storage**

### 4. Pre-Flight Checklist

Before running on mainnet, verify:

- [ ] Your Sui wallet has sufficient SUI balance
- [ ] Your Ethereum wallet has sufficient ETH for gas
- [ ] You have deployed your NFM contract to Ethereum mainnet
- [ ] Your encryption key is securely stored
- [ ] You understand you'll pay real fees for every upload

### 5. Safety Recommendations

1. **Test First**: Always test with small amounts
2. **Monitor Balances**: Check wallet balances regularly
3. **Backup Keys**: Securely backup all private keys
4. **Gas Limits**: Monitor Ethereum gas prices
5. **Storage Costs**: Understand Walrus pricing

### 6. How to Check Your Setup

```bash
# Check if properly configured for mainnet
node -e "
console.log('SUI Network:', process.env.SUI_NETWORK);
console.log('Walrus Network:', process.env.WALRUS_NETWORK);
console.log('Has Sui Key:', !!process.env.SUI_PRIVATE_KEY);
console.log('Has ETH Key:', !!process.env.PRIVATE_KEY);
console.log('Has Encryption Key:', !!process.env.ENCRYPTION_SECRET_KEY);
"
```

### 7. Network Endpoints

#### Sui Mainnet:
- **RPC**: `https://fullnode.mainnet.sui.io:443`
- **Explorer**: `https://suiscan.xyz/mainnet`

#### Walrus Mainnet:
- **Access**: `https://walrus.site/v1/{blob_id}`
- **Dashboard**: Walrus mainnet dashboard

#### Ethereum Mainnet:
- **RPC**: Your Alchemy/Infura endpoint
- **Explorer**: `https://etherscan.io`

## 🚨 Final Warning

**This is MAINNET - Real money will be spent!**

Every upload will cost real SUI and ETH. Make sure you:
1. Have sufficient funds in both wallets
2. Understand the costs involved
3. Are ready for production use
4. Have tested thoroughly on testnet first

---

**Need Help?**
- Check wallet balances before each operation
- Monitor transaction fees
- Keep backups of all keys and data
