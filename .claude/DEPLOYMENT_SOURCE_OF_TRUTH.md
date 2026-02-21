# MemryBox Deployment Source of Truth

**Last Updated**: September 23, 2025
**Session**: Fixed "Could not find token ID" error by updating contract address and rebuilding MemryBoxCore

## Current Production Configuration

### Anvil (Local Ethereum Blockchain)
- **Status**: ✅ RUNNING
- **Port**: 8545
- **Chain ID**: 31337
- **RPC URL**: http://localhost:8545
- **Owner Account**: 0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266 (Account 0 with 10,000 ETH)

### Smart Contract Deployment
- **Implementation Contract**: `0x5FbDB2315678afecb367f032d93F642f64180aa3`
- **Proxy Contract (MAIN)**: `0xe7f1725E7734CE288F8367e1Bb143E90bb3F0512`
- **Contract Type**: NonFungibleMemory (ERC-721 with proxy pattern)
- **Deployment Script**: `/Users/marcusrein/Desktop/Projects/memrybox/blockchain/script/DeployNonfungibleMemory.s.sol`

### Server Configuration
- **Status**: ✅ RUNNING
- **Port**: 3001
- **API Base URL**: http://localhost:3001
- **Health Check**: http://localhost:3001/api/health
- **Environment Variable**: `NFM_CONTRACT_ADDRESS=0xe7f1725E7734CE288F8367e1Bb143E90bb3F0512`

### Mobile App
- **Port**: 3000
- **URL**: http://localhost:3000
- **Framework**: React TypeScript PWA

## Critical File Locations

### Contract ABI and Configuration
- **Source**: `/Users/marcusrein/Desktop/Projects/memrybox/blockchain/out/NonFungibleMemory.sol/NonFungibleMemory.json`
- **Server Integration**: `/Users/marcusrein/Desktop/Projects/memrybox/mobile/server/MemryBoxCore.cjs`
- **Server Config**: `/Users/marcusrein/Desktop/Projects/memrybox/mobile/server/index.js`

### Build Process
- **TypeScript Source**: `/Users/marcusrein/Desktop/Projects/memrybox/prototype/src/MemryBoxCore.ts`
- **Build Output**: `/Users/marcusrein/Desktop/Projects/memrybox/prototype/dist/MemryBoxCore.js`
- **Server Copy**: Must copy to `/Users/marcusrein/Desktop/Projects/memrybox/mobile/server/MemryBoxCore.cjs`

## Startup Instructions (User Should Run)

### 1. Start Anvil (Terminal 1)
```bash
cd /Users/marcusrein/Desktop/Projects/memrybox/blockchain
anvil
```

### 2. Deploy Smart Contract (Terminal 2)
```bash
cd /Users/marcusrein/Desktop/Projects/memrybox/blockchain
forge script script/DeployNonfungibleMemory.s.sol --rpc-url http://localhost:8545 --private-key 0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80 --broadcast
```

**CRITICAL: Single-line deploy command (copy this exactly):**
```bash
forge script script/DeployNonfungibleMemory.s.sol --rpc-url http://localhost:8545 --private-key 0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80 --broadcast
```

### 3. Update Contract Address (Only if deployment address changes)
After deployment, check the proxy contract address and update if different:
```bash
# Check deployment output for proxy address (should be 0xe7f1725E7734CE288F8367e1Bb143E90bb3F0512)
# If different, update mobile/server/index.js
```

### 4. Rebuild and Copy MemryBoxCore (Only if contract changes)
```bash
cd /Users/marcusrein/Desktop/Projects/memrybox/prototype
npm run build
cp dist/MemryBoxCore.js ../mobile/server/MemryBoxCore.cjs
```

### 5. Start API Server (Terminal 3)
```bash
cd /Users/marcusrein/Desktop/Projects/memrybox/mobile/server
NFM_CONTRACT_ADDRESS=0xe7f1725E7734CE288F8367e1Bb143E90bb3F0512 PORT=3001 node index.js
```

### 6. Start Mobile App (Terminal 4)
```bash
cd /Users/marcusrein/Desktop/Projects/memrybox/mobile
npm run dev
```

## Port Usage History & Conflicts

### Current Port Allocation
- **8545**: Anvil (Ethereum blockchain)
- **3000**: Mobile React app
- **3001**: API server
- **3002**: Available (previously used)
- **3003**: Available (previously used for sponsored services)

### Previous Port Conflicts
- Multiple processes on port 8545 (solved by killing existing processes)
- Server restarts on different ports causing mobile app connection issues
- Background processes continuing after manual stops

### Conflict Resolution Commands
```bash
# Check what's running on ports
lsof -i :8545
lsof -i :3001
lsof -i :3000

# Kill processes if needed
pkill -f anvil
pkill -f "node index.js"
```

## Known Issues & Solutions

### Issue: "Could not find token ID in transaction receipt"
**Root Cause**: Server using outdated contract address or ABI
**Solution**:
1. Verify contract address in server config matches deployed proxy
2. Rebuild MemryBoxCore with latest ABI
3. Restart server with correct environment variables

### Issue: Port conflicts during startup
**Root Cause**: Background processes not properly terminated
**Solution**: Kill existing processes before starting new ones

### Issue: Mobile app can't connect to API
**Root Cause**: API server on wrong port or not running
**Solution**: Ensure API server is running on port 3001

## Development Setup Context

### Hybrid Environment
- **Ethereum**: Local Anvil blockchain (fake ETH)
- **Sui/Walrus**: Real testnet (real WAL tokens)
- **Purpose**: Cost-effective development with real storage testing

### File Synchronization Requirements
- Contract changes require rebuilding MemryBoxCore
- Server must use CommonJS version (.cjs)
- Mobile app connects to API server, not directly to blockchain

## Emergency Recovery

### If Anvil Restarts (Data Loss)
1. Redeploy smart contract using step 2 above
2. Note new contract addresses
3. Update server configuration
4. Restart API server
5. Previous uploaded data will be lost (normal for development)

### If Server Crashes
1. Check port conflicts
2. Verify contract address is correct
3. Restart with proper environment variables

### If Mobile App Issues
1. Check API server is running on port 3001
2. Clear browser cache if needed
3. Verify no proxy/CORS issues

## Testing Verification

After startup, verify everything works:
1. Mobile app loads at http://localhost:3000
2. API health check: http://localhost:3001/api/health
3. Upload test image through mobile app
4. Check server logs for successful token ID extraction
5. Verify transaction appears in Anvil logs

---

## 🚀 **COPY-PASTE COMMANDS** (Single-line, no breaks)

**These are the exact commands to copy/paste every time:**

### Terminal 1 - Start Anvil:
```bash
cd ~/Desktop/Projects/memrybox/blockchain && anvil
```

### Terminal 2 - Deploy Contract:
```bash
cd ~/Desktop/Projects/memrybox/blockchain && forge script script/DeployNonfungibleMemory.s.sol --rpc-url http://localhost:8545 --private-key 0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80 --broadcast
```

### Terminal 3 - Start API Server:
```bash
cd ~/Desktop/Projects/memrybox/mobile/server && NFM_CONTRACT_ADDRESS=0xe7f1725E7734CE288F8367e1Bb143E90bb3F0512 PORT=3001 node index.js
```

### Terminal 4 - Start Mobile App:
```bash
cd ~/Desktop/Projects/memrybox/mobile && npm run dev
```

**⚠️ IMPORTANT:** Copy each command as a single line - don't press Enter in the middle!

---

## 📋 **CORRECT STARTUP ORDER** (Follow this sequence)

### Step 1: Start Anvil First
```bash
cd ~/Desktop/Projects/memrybox/blockchain && anvil
```
*Wait for "Listening on 127.0.0.1:8545" message*

### Step 2: Deploy Smart Contract
```bash
cd ~/Desktop/Projects/memrybox/blockchain && forge script script/DeployNonfungibleMemory.s.sol --rpc-url http://localhost:8545 --private-key 0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80 --broadcast
```
*Look for "Contract created: 0x..." in output*

### Step 3: Check Contract Address
- Look for the **proxy contract address** in deployment output
- Should be: `0xe7f1725E7734CE288F8367e1Bb143E90bb3F0512`
- If different, update the command in Step 4

### Step 4: Start API Server
```bash
cd ~/Desktop/Projects/memrybox/mobile/server && NFM_CONTRACT_ADDRESS=0xe7f1725E7734CE288F8367e1Bb143E90bb3F0512 PORT=3001 node index.js
```
*Wait for "🚀 MemryBox Mobile API Server running on port 3001"*

### Step 5: Start Mobile App
```bash
cd ~/Desktop/Projects/memrybox/mobile && npm run dev
```
*Wait for "Local: http://localhost:3000/"*

### ✅ Verification Checklist:
- [ ] Anvil running on port 8545
- [ ] Smart contract deployed successfully
- [ ] API server running on port 3001
- [ ] Mobile app running on port 3000
- [ ] Test health check: http://localhost:3001/api/health

**🚨 CRITICAL:** Always follow this order - never start API server before deploying contract!