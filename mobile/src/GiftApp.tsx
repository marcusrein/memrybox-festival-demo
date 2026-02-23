import { HashRouter, Routes, Route } from 'react-router-dom';
import {
  GiftLandingScreen,
  GiftScanScreen,
  GiftCreateScreen,
  GiftCheckoutScreen,
  GiftCheckoutSuccessScreen,
  GiftPhotoCaptureScreen,
  GiftConfirmScreen,
  GiftInviteScreen,
  GiftContributeScreen,
  GiftManageScreen,
  GiftRevealScreen,
} from './screens/gift';

export default function GiftApp() {
  // HashRouter so routes work with gift.html entry point
  return (
    <HashRouter>
      <Routes>
        {/* Public routes */}
        <Route path="/" element={<GiftLandingScreen />} />
        <Route path="/scan" element={<GiftScanScreen />} />
        
        {/* Gift creation flow */}
        <Route path="/create" element={<GiftCreateScreen />} />
        <Route path="/checkout" element={<GiftCheckoutScreen />} />
        <Route path="/checkout-success" element={<GiftCheckoutSuccessScreen />} />
        <Route path="/photos" element={<GiftPhotoCaptureScreen />} />
        <Route path="/confirm" element={<GiftConfirmScreen />} />
        
        {/* Box management (requires auth eventually) */}
        <Route path="/box/:id" element={<GiftManageScreen />} />
        <Route path="/box/:id/invite" element={<GiftInviteScreen />} />
        
        {/* Contributor flow (no auth required!) */}
        <Route path="/contribute/:inviteCode" element={<GiftContributeScreen />} />
        
        {/* Reveal experience */}
        <Route path="/reveal/:id" element={<GiftRevealScreen />} />
      </Routes>
    </HashRouter>
  );
}
