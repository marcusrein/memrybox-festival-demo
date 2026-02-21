# 🚀 MemryBox Production Deployment Strategy

## 📁 Environment File Structure

Your project now has a clean environment management system:

```
mobile/
├── .env.local          # Local development (use this for dev work)
├── .env.production     # Production frontend (Vercel uses this)
└── server/
    ├── .env.local      # Local server development
    └── .env.production # Production server (Railway uses this)
```

## 🎯 Git Branch Strategy (Single Branch Approach)

**Recommended**: Keep everything on `main` branch with environment-based configuration.

### Why Single Branch?
- ✅ Simpler to manage
- ✅ Environment files handle differences
- ✅ Industry standard for small teams
- ✅ Easier CI/CD setup

## 🔧 Environment Management

### Local Development
```bash
# Frontend uses: mobile/.env.local
# Server uses: mobile/server/.env.local
# Both point to Base Sepolia testnet (consistent with production)
```

### Production Deployment
```bash
# Frontend uses: mobile/.env.production (Vercel)
# Server uses: mobile/server/.env.production (Railway)
# Both use same Base Sepolia contract but different API URLs
```

## 🚀 Deployment Steps

### 1. Deploy Server to Railway
1. Go to [railway.app](https://railway.app)
2. Connect GitHub repo
3. Set **root directory**: `/mobile/server`
4. Copy environment variables from `mobile/server/.env.production`
5. Deploy → Get Railway URL (e.g., `https://memrybox-api.railway.app`)

### 2. Update Frontend Production Config
```bash
# Update mobile/.env.production
VITE_API_BASE_URL=https://memrybox-api.railway.app/api
```

### 3. Deploy Frontend to Vercel
```bash
cd mobile
npx vercel --prod --yes
```
- Vercel automatically uses `.env.production`
- Set root directory to `/mobile`
- Add environment variables from `.env.production`

## 📋 Deployment Checklist

### Before Deployment
- [x] Smart contract deployed to Base Sepolia
- [x] Environment files configured
- [x] Base Sepolia ETH in wallet
- [x] All API keys configured
- [x] Git branch strategy decided

### Server Deployment (Railway)
- [ ] Railway account created
- [ ] Server deployed to Railway
- [ ] Environment variables copied
- [ ] Railway URL obtained
- [ ] Server health check passed

### Frontend Deployment (Vercel)
- [ ] Frontend `.env.production` updated with Railway URL
- [ ] Vercel account authenticated
- [ ] Frontend deployed to Vercel
- [ ] Production build successful
- [ ] Vercel URL obtained

### Final Testing
- [ ] Production frontend loads
- [ ] Wallet connection works
- [ ] Smart contract interactions work
- [ ] QR code generation works
- [ ] Memory upload/retrieval works
- [ ] AI features functional

## 🔐 Security Notes

### Environment Files
- ✅ `.env.local` files are gitignored (private keys safe)
- ✅ `.env.production` files are tracked (no sensitive data)
- ✅ Platform env vars are set separately (Railway/Vercel dashboards)

### Production Considerations
- 🔒 Use environment variables on platforms (don't commit secrets)
- 🔒 Rotate keys periodically
- 🔒 Monitor contract interactions
- 🔒 Set up error monitoring

## 🎯 URLs After Deployment

- **Frontend**: `https://your-project.vercel.app`
- **API Server**: `https://memrybox-api.railway.app`
- **Smart Contract**: `https://sepolia-explorer.base.org/address/0x7FA9385bE102ac3EAc297483Dd6233D62b3e1496`

## 🔄 Future Updates

To update production:
1. Make changes locally using `.env.local`
2. Test locally against Base Sepolia
3. Push to `main` branch
4. Railway/Vercel auto-deploy from `main`

No branching needed - environment files handle all differences!

## 🆘 Troubleshooting

### Common Issues
- **Build fails**: Check environment variables
- **API calls fail**: Verify Railway URL in frontend config
- **Wallet issues**: Check contract address and network ID
- **Server errors**: Check Railway logs for missing env vars

Your deployment is production-ready! 🎉