# MemryBox Mobile

A Progressive Web App (PWA) for scanning QR codes and managing digital memories attached to physical objects.

## Features

- **QR Code Scanning**: Camera-based QR code detection for MemryBox stickers
- **Object Recognition**: AI-powered object detection via Google Vision API
  - ~30 minute indexing time for new objects
  - Indexing progress banner with countdown timer
  - Admin cleanup endpoints for orphaned products
- **Web3 Authentication**: Dynamic SDK for seamless wallet connection
- **Memory Management**: Upload, view, and organize photos/videos
- **Sharing (Google Docs-style)**: Share MemryBoxes with others via email
  - Three access levels: Owner, Editor, Viewer
  - Magic link invitations via Resend email
  - Role-based permissions (viewers can view, editors can upload)
- **Offline Support**: PWA functionality for offline viewing
- **Mobile Optimized**: Responsive design with iOS/Android optimizations

## Tech Stack

- **Frontend**: React 18 + TypeScript + Vite
- **Styling**: Tailwind CSS with mobile-first design
- **Authentication**: Dynamic SDK for Account Abstraction
- **QR Scanner**: @yudiel/react-qr-scanner
- **State Management**: Zustand with persistence
- **PWA**: Vite PWA plugin with Workbox

## Quick Start

1. **Install dependencies**:
   ```bash
   npm install
   ```

2. **Set up environment variables**:
   ```bash
   cp .env.example .env
   ```
   Edit `.env` and add your Dynamic SDK environment ID.

3. **Start development server**:
   ```bash
   npm run dev
   ```

4. **Visit on mobile**:
   - Open `http://localhost:3000` in your mobile browser
   - Or scan the QR code from your dev server

## Development

### Project Structure

```
src/
├── components/     # Reusable UI components
├── screens/        # Main app screens
├── services/       # API calls and state management
├── utils/          # Helper functions
└── types/          # TypeScript definitions
```

### Key Components

- `LoginScreen`: Dynamic SDK authentication
- `ScannerScreen`: QR code camera scanning
- `ActivationScreen`: QR code association flow
- `GalleryScreen`: Memory grid view
- `UploadMemoryScreen`: Photo/video upload

### Mobile Testing

1. **iOS Safari**:
   - Open in Safari on iPhone
   - Tap Share → Add to Home Screen

2. **Android Chrome**:
   - Open in Chrome on Android
   - Look for "Install App" prompt

3. **Desktop Testing**:
   - Chrome DevTools → Device Mode
   - Select mobile viewport for testing

## Production Deployment

1. **Build for production**:
   ```bash
   npm run build
   ```

2. **Preview build**:
   ```bash
   npm run preview
   ```

3. **Deploy**: Upload `dist/` folder to your hosting service

## Integration with MemryBoxCore

The mobile app connects to the existing MemryBoxCore backend through the API service (`src/services/api.ts`).

To integrate:

1. Update `VITE_API_BASE_URL` in `.env`
2. Implement real API endpoints in `api.ts`
3. Connect to your deployed MemryBoxCore server

## Sharing Feature

MemryBox supports Google Docs-style sharing:

- **Share Button**: Located in the MemryBox header (owners only)
- **Invite by Email**: Recipients get a magic link via Resend
- **Access Levels**:
  - **Owner**: Full control (upload, delete, share, manage)
  - **Editor**: Can view and upload memories
  - **Viewer**: Can only view memories
- **Manage Access**: Update roles or revoke access anytime

### API Endpoints
```
POST   /api/mobile/qr/:qrId/share     - Create share invitation
GET    /api/mobile/qr/:qrId/shares    - List people with access
PATCH  /api/mobile/share/:shareId     - Update role
DELETE /api/mobile/share/:shareId     - Revoke access
GET    /api/mobile/shared-with-me     - List shared MemryBoxes
```

## PWA Features

- **Offline Support**: Cached resources and data
- **Install Prompt**: Add to home screen
- **Push Notifications**: (Future feature)
- **Background Sync**: (Future feature)

## Browser Compatibility

- **iOS Safari**: 13+
- **Android Chrome**: 80+
- **Desktop**: Chrome 80+, Firefox 75+, Safari 13+

## License

MIT - Same as parent MemryBox project