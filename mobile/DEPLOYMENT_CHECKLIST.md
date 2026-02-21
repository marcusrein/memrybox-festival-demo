# MemryBox Vercel Deployment Checklist

## ✅ Pre-Deployment Preparation Complete

### Build Configuration
- [x] **Build Process**: Configured for production (`npm run build`)
- [x] **TypeScript**: Environment types defined in `src/vite-env.d.ts`
- [x] **Bundle Size**: Optimized to 4.3MB (with compression warnings noted)
- [x] **PWA Support**: Service worker and manifest generated
- [x] **Vercel Config**: Optimized `vercel.json` with caching and routing

### Environment Variables Ready
- [x] **Template Created**: `.env.example` with all required variables
- [x] **Type Definitions**: TypeScript interfaces for env vars
- [x] **Documentation**: Clear setup instructions included

## 🚀 When Ready to Deploy

### 1. Create Vercel Project
```bash
# Connect to GitHub repository
vercel --prod
# Or use Vercel dashboard to import from GitHub
```

### 2. Set Environment Variables in Vercel Dashboard
```bash
VITE_DYNAMIC_ENVIRONMENT_ID=your_dynamic_environment_id_here
VITE_API_BASE_URL=https://your-api-domain.com
VITE_CONTRACT_ADDRESS=0x2279B7A0a67DB372996a5FaB50D91eAA73d2eBe6
VITE_WALRUS_PUBLISHER=https://publisher.walrus-testnet.walrus.space
VITE_TESTNET_RPC_URL=https://rpc.ankr.com/eth_goerli
```

### 2b. Set Environment Variables in Railway (Backend)
```bash
# Data Persistence (CRITICAL)
RAILWAY_VOLUME_MOUNT_PATH=/app/mobile/server/data

# Sharing Feature (Resend Email)
RESEND_API_KEY=re_xxx
INVITE_BASE_URL=https://memrybox.co
INVITE_TOKEN_EXPIRY_DAYS=7
```

### 3. Deployment Configuration
- **Framework**: Vite (auto-detected)
- **Build Command**: `npm run build`
- **Output Directory**: `dist`
- **Install Command**: `npm install`
- **Node Version**: 18.x (default)

### 4. Post-Deployment Verification
- [ ] Frontend loads correctly
- [ ] Dynamic wallet connection works
- [ ] QR scanning functionality active
- [ ] API calls reach backend
- [ ] Memory upload/retrieval flow
- [ ] PWA installation works
- [ ] Service worker caching active
- [ ] Object recognition (30-min indexing)
- [ ] Sharing feature (invite by email)
- [ ] Data persists after Railway redeploy

## 📋 Backend Requirements

### API Server Deployment (Separate)
The backend needs to be deployed separately (Railway, Render, etc.):
- ✅ **Server Ready**: CommonJS services in `mobile/server/`
- ✅ **Sponsored Endpoints**: Account Abstraction services
- ✅ **Data Persistence**: Backup/recovery system
- ✅ **Testing Coverage**: 143+ tests passing

### Environment Variables for Backend
```bash
CONTRACT_ADDRESS=0x2279B7A0a67DB372996a5FaB50D91eAA73d2eBe6
DYNAMIC_ENVIRONMENT_ID=your_dynamic_env_id
# Plus other backend-specific variables
```

## 🔮 Future: Decentralized Frontend Migration

See `/.claude/DEPLOYMENT_ROADMAP.md` for complete strategy:
- **Phase 3a**: IPFS Proof of Concept
- **Phase 3b**: Backend Decentralization
- **Phase 3c**: Full Decentralization with ENS/ArNS

## 🏁 Ready Status

✅ **Frontend**: Production-ready for Vercel deployment
✅ **Smart Contracts**: Deployed and tested (21/21 tests passing)
✅ **Account Abstraction**: Gas + storage sponsorship working
✅ **Data Persistence**: Railway volume mount + prefixed key parsing
✅ **Sharing Feature**: Google Docs-style sharing with email invites
✅ **Object Recognition**: Google Vision API integration
✅ **Testing**: Comprehensive coverage (143+ tests total)

**Next Action**: Deploy to Vercel when ready by setting environment variables and connecting repository.