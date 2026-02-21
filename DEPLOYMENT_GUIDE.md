# 🚀 MemryBox Production Deployment Guide

Your system is **ready for deployment**! Follow these steps to go live.

## ✅ What's Already Configured

- ✅ Base Sepolia network in Foundry
- ✅ Frontend environment configured for Base Sepolia
- ✅ Vercel configuration optimized
- ✅ Build tested and working
- ✅ AI QR generation system working

## 🔥 Step 1: Deploy Smart Contract to Base Sepolia

### Prerequisites
1. **Get Base Sepolia ETH**: https://www.coinbase.com/faucets/base-ethereum-sepolia-faucet
2. **Add your private key** to `/blockchain/.env`:
   ```
   PRIVATE_KEY=your_private_key_here_without_0x_prefix
   ```

### Deploy Contract
```bash
cd /Users/marcusrein/Desktop/Projects/memrybox/blockchain
forge script script/DeployNonfungibleMemory.s.sol --rpc-url base_sepolia --broadcast --verify
```

**Expected Output:**
```
Implementation deployed at: 0x...
Proxy deployed at: 0x...
Owner: your_wallet_address
Token Name: NonFungibleMemory
Token Symbol: NFM
```

### Save Contract Address
Copy the **Proxy** address (not implementation) and update:
1. `/mobile/.env` → `VITE_NFM_CONTRACT_ADDRESS=0xPROXY_ADDRESS`
2. `/mobile/.env.production` → `VITE_NFM_CONTRACT_ADDRESS=0xPROXY_ADDRESS`

## 🌐 Step 2: Deploy to Vercel

### Option A: GitHub + Vercel (Recommended)
1. **Push to GitHub**:
   ```bash
   cd /Users/marcusrein/Desktop/Projects/memrybox/mobile
   git add .
   git commit -m "Production deployment ready"
   git push origin main
   ```

2. **Connect to Vercel**:
   - Go to [vercel.com](https://vercel.com)
   - Import your GitHub repository
   - Set root directory to `/mobile`
   - Add environment variables from `.env.production`

### Option B: Vercel CLI (Quick)
```bash
cd /Users/marcusrein/Desktop/Projects/memrybox/mobile
npx vercel --prod
```

### Environment Variables for Vercel
Add these to your Vercel project:
```
VITE_DYNAMIC_ENVIRONMENT_ID=f181d0fe-0892-43c1-822d-151b1dd4db0a
VITE_API_BASE_URL=https://your-project.vercel.app/api
VITE_WALRUS_NETWORK=mainnet
VITE_SUI_NETWORK=mainnet
VITE_CHAIN_ID=84532
VITE_RPC_URL=https://sepolia.base.org
VITE_BLOCK_EXPLORER=https://sepolia-explorer.base.org
VITE_NETWORK_NAME=Base Sepolia
VITE_NFM_CONTRACT_ADDRESS=0xYOUR_PROXY_ADDRESS
REPLICATE_API_TOKEN=REDACTED_REPLICATE_TOKEN
```

## 🤖 Step 3: Deploy AI QR Server (Optional)

For production AI QR generation, deploy the Flask server to Railway/Render:

### Railway (Recommended)
1. Go to [railway.app](https://railway.app)
2. Deploy from GitHub repo
3. Set root directory to `/` (for flask_api_server_fixed.py)
4. Add environment variables for ComfyUI

### Update Frontend
Update production API endpoints in your frontend to use the deployed Flask server.

## 🧪 Step 4: Test Production System

### Test Checklist
- [ ] Frontend loads on Vercel URL
- [ ] QR code scanning works
- [ ] Smart contract interactions work on Base Sepolia
- [ ] AI QR generation works (if deployed)
- [ ] PWA features work on mobile
- [ ] Memory upload/retrieval works with Walrus

### Base Sepolia Block Explorer
Monitor your contract: https://sepolia-explorer.base.org/address/YOUR_PROXY_ADDRESS

## 🎯 Production URLs

After deployment, you'll have:
- **Frontend**: `https://your-project.vercel.app`
- **Smart Contract**: `https://sepolia-explorer.base.org/address/YOUR_PROXY_ADDRESS`
- **AI Server**: `https://your-flask-app.railway.app` (if deployed)

## 🔧 Troubleshooting

### Common Issues
1. **Build Fails**: Check environment variables are set
2. **Contract Deploy Fails**: Ensure you have Base Sepolia ETH
3. **Wallet Connection Issues**: Check Dynamic SDK configuration

### Getting Help
- Base Sepolia Faucet: https://www.coinbase.com/faucets/base-ethereum-sepolia-faucet
- Vercel Docs: https://vercel.com/docs
- Base Docs: https://docs.base.org

## 🎉 You're Ready!

Your MemryBox system is production-ready with:
- ✅ React TypeScript PWA
- ✅ Base Sepolia smart contracts
- ✅ AI QR generation
- ✅ Walrus storage integration
- ✅ Account Abstraction (gas-free for users)

**Time to go live!** 🚀