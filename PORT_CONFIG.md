# MemryBox Port Configuration - Source of Truth

## Official Port Assignment

**Frontend & API:**
- **React Frontend**: `3000` (Vite dev server)
- **API Server**: `3001` (Express server)
- **QR Generator**: `3001` (served by API server)

**External Services:**
- **Anvil Blockchain**: `8545`
- **Flask AI Server**: `8081` (optional)
- **Test Server**: `3003` (integration tests only)

## URLs to Use

**Development URLs:**
- Frontend: http://localhost:3000
- API: http://localhost:3001/api
- QR Generator: http://localhost:3001/qr-generator.html
- Health Check: http://localhost:3001/api/health

## Fixed Files (No More Port Issues)

✅ **FIXED:**
- `mobile/server/public/qr-generator.html` - All endpoints use 3001
- `mobile/src/services/api.ts` - Default API URL uses 3001
- `mobile/src/utils/qrValidation.ts` - Port detection with JSON validation

✅ **CORRECT (No Changes Needed):**
- `mobile/src/screens/QRRouterScreen.tsx` - Uses 3001 correctly
- `mobile/server/index.js` - Console log shows 3000 for frontend (correct)

## Startup Commands

```bash
# Clean restart (recommended)
cd mobile/server && npm run clean-start

# Or use the hardened script
./start-memrybox.sh

# Manual (2 terminals)
# Terminal 1: cd mobile/server && PORT=3001 node index.js
# Terminal 2: cd mobile && npm run dev
```

## Port Conflict Resolution

The system now has:
- Port detection with Content-Type validation
- Automatic cleanup scripts
- Data persistence to survive restarts
- No more hardcoded port conflicts

## Known Good QR Codes

- `m://1425` - "Test QR for Scanning"
- `m://13190` - "Test Memory"
- `m://21810` - "Test Memory"