import PptxGenJS from 'pptxgenjs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Colors
const COLORS = {
  bgDark: '0B0516',
  violet: '7C3AED',
  violetLight: 'A78BFA',
  orange: 'F97316',
  textPrimary: 'F8F6FF',
  textSecondary: 'A8A3B3',
  textDim: '6B6678',
  surface: '1A1128',
  surfaceBorder: '2D2440'
};

function createPptx() {
  const pptx = new PptxGenJS();
  pptx.defineLayout({ name: 'WIDE', width: 13.333, height: 7.5 });
  pptx.layout = 'WIDE';
  pptx.theme = { headFontFace: 'Arial', bodyFontFace: 'Arial' };
  return pptx;
}

function addTitle(slide, text, opts = {}) {
  slide.addText(text, {
    x: opts.x || 0.5,
    y: opts.y || 2.5,
    w: opts.w || 12.33,
    h: 1,
    fontSize: opts.fontSize || 44,
    fontFace: 'Arial',
    bold: true,
    color: opts.color || COLORS.textPrimary,
    align: opts.align || 'center'
  });
}

function addSubtitle(slide, text, opts = {}) {
  slide.addText(text, {
    x: opts.x || 1,
    y: opts.y || 3.6,
    w: opts.w || 11.33,
    h: 0.8,
    fontSize: opts.fontSize || 20,
    fontFace: 'Arial',
    color: opts.color || COLORS.textSecondary,
    align: opts.align || 'center'
  });
}

function addCard(slide, x, y, w, h, title, body, icon = '') {
  // Card background
  slide.addShape('rect', {
    x, y, w, h,
    fill: { color: COLORS.surface },
    line: { color: COLORS.surfaceBorder, width: 1 },
    rectRadius: 0.15
  });
  
  // Icon + Title
  slide.addText(icon + (icon ? ' ' : '') + title, {
    x: x + 0.2,
    y: y + 0.2,
    w: w - 0.4,
    h: 0.5,
    fontSize: 16,
    fontFace: 'Arial',
    bold: true,
    color: COLORS.textPrimary
  });
  
  // Body
  slide.addText(body, {
    x: x + 0.2,
    y: y + 0.7,
    w: w - 0.4,
    h: h - 0.9,
    fontSize: 12,
    fontFace: 'Arial',
    color: COLORS.textSecondary,
    valign: 'top'
  });
}

function addCallout(slide, text, y = 5.8) {
  slide.addShape('rect', {
    x: 1.5, y, w: 10.33, h: 0.8,
    fill: { color: '1F1510' },
    line: { color: '3D2A1A', width: 1 },
    rectRadius: 0.1
  });
  slide.addText(text, {
    x: 1.7, y: y + 0.15,
    w: 9.93, h: 0.5,
    fontSize: 13,
    fontFace: 'Arial',
    color: COLORS.textSecondary
  });
}

// ═══════════════════════════════════════════════════════
// CUSTOMER DECK
// ═══════════════════════════════════════════════════════

function buildCustomerDeck() {
  const pptx = createPptx();
  pptx.title = 'MemryBox Customer Deck';
  pptx.author = 'Marcus Rein';
  
  // SLIDE 1: Title
  let slide = pptx.addSlide();
  slide.background = { color: COLORS.bgDark };
  slide.addText('B2B PLATFORM', { x: 4.5, y: 2, w: 4.33, h: 0.4, fontSize: 14, color: COLORS.orange, align: 'center', bold: true });
  slide.addText('MemryBox', { x: 0.5, y: 2.5, w: 12.33, h: 1.2, fontSize: 72, fontFace: 'Arial', bold: true, color: COLORS.textPrimary, align: 'center' });
  slide.addText('Engagement Infrastructure.', { x: 0.5, y: 3.7, w: 12.33, h: 0.5, fontSize: 24, color: COLORS.orange, align: 'center' });
  slide.addText('Transform objects, locations, time, and actions into customer engagement opportunities — with data to prove it.', { x: 2, y: 4.4, w: 9.33, h: 0.8, fontSize: 18, color: COLORS.textSecondary, align: 'center' });
  slide.addText('Marcus Rein · Founder · memrybox.co · February 2026', { x: 0.5, y: 6, w: 12.33, h: 0.4, fontSize: 14, color: COLORS.textDim, align: 'center' });

  // SLIDE 2: The Moment
  slide = pptx.addSlide();
  slide.background = { color: COLORS.bgDark };
  slide.addText('"What if physical experiences could be a password?"', { x: 1, y: 2.8, w: 11.33, h: 1, fontSize: 36, fontFace: 'Arial', italic: true, color: COLORS.textPrimary, align: 'center' });
  slide.addText('Being somewhere. Holding something. Singing a melody. Shaking your phone at the right moment. These become keys that unlock exclusive content — proof you were there, access no one else gets.', { x: 2, y: 4.2, w: 9.33, h: 1, fontSize: 16, color: COLORS.textSecondary, align: 'center' });

  // SLIDE 3: The Problem
  slide = pptx.addSlide();
  slide.background = { color: COLORS.bgDark };
  addTitle(slide, '$128B Spent on Experiences.', { y: 1.2, color: COLORS.textPrimary });
  slide.addText('Visibility Ends at the Gate.', { x: 0.5, y: 1.9, w: 12.33, h: 0.6, fontSize: 36, bold: true, color: COLORS.orange, align: 'center' });
  addCard(slide, 0.8, 3, 3.7, 2.2, 'On-Site Engagement is a Black Box', 'Which activations are working? What\'s driving foot traffic? You\'re flying blind during the event.', '📍');
  addCard(slide, 4.8, 3, 3.7, 2.2, 'Long-Tail Engagement Disappears', 'The event ends, and so does your visibility. No data on post-event engagement with your brand.', '📉');
  addCard(slide, 8.8, 3, 3.7, 2.2, 'Sponsors Want Proof, Not Promises', 'Impressions and foot traffic estimates don\'t cut it anymore. Sponsors need verified engagement data.', '🔢');
  addCallout(slide, 'The result: On-site and long-tail engagement metrics become actionable data points — for you and your sponsors.', 5.5);

  // SLIDE 4: Nine Gates
  slide = pptx.addSlide();
  slide.background = { color: COLORS.bgDark };
  addTitle(slide, 'Nine Gates. Composable. Zero Hardware.', { y: 0.8, fontSize: 36 });
  addSubtitle(slide, 'Each gate measures and rewards engagement — customizable per event, per customer, per moment.', { y: 1.5, fontSize: 16 });
  
  const gates = [
    ['📷 Object AI', 'Point at any object'],
    ['🎥 Viewfinder', 'Align camera with view'],
    ['📍 Location', 'GPS geofence'],
    ['🎵 Melody', 'Hum or sing to unlock'],
    ['📅 Date/Time', 'Time windows']
  ];
  gates.forEach((g, i) => {
    slide.addShape('rect', { x: 0.6 + i*2.5, y: 2.4, w: 2.3, h: 1.4, fill: { color: COLORS.surface }, line: { color: COLORS.surfaceBorder }, rectRadius: 0.1 });
    slide.addText(g[0], { x: 0.6 + i*2.5, y: 2.5, w: 2.3, h: 0.5, fontSize: 13, bold: true, color: COLORS.textPrimary, align: 'center' });
    slide.addText(g[1], { x: 0.6 + i*2.5, y: 3, w: 2.3, h: 0.6, fontSize: 10, color: COLORS.textSecondary, align: 'center' });
  });
  
  const gates2 = [
    ['📳 Shake', 'Physical gesture'],
    ['📡 Beacon', 'NFC/Bluetooth'],
    ['👥 Group', 'N people together'],
    ['⬛ QR Code', 'Fallback']
  ];
  gates2.forEach((g, i) => {
    slide.addShape('rect', { x: 1.4 + i*2.7, y: 4, w: 2.5, h: 1.3, fill: { color: COLORS.surface }, line: { color: COLORS.surfaceBorder }, rectRadius: 0.1 });
    slide.addText(g[0], { x: 1.4 + i*2.7, y: 4.1, w: 2.5, h: 0.5, fontSize: 13, bold: true, color: COLORS.textPrimary, align: 'center' });
    slide.addText(g[1], { x: 1.4 + i*2.7, y: 4.5, w: 2.5, h: 0.5, fontSize: 10, color: COLORS.textSecondary, align: 'center' });
  });
  addCallout(slide, 'Composable logic: Chain gates with AND, OR, or SEQUENCE. Every gate passed = a data point captured.', 5.6);

  // SLIDE 5: SDK Infrastructure
  slide = pptx.addSlide();
  slide.background = { color: COLORS.bgDark };
  addTitle(slide, 'SDK That Plugs Into Your App', { y: 1.2 });
  addSubtitle(slide, 'We\'re not replacing your app — we\'re adding physical unlock capabilities to it.', { y: 2 });
  
  // Flow diagram
  slide.addShape('rect', { x: 1.5, y: 3, w: 2.5, h: 0.8, fill: { color: COLORS.surface }, line: { color: COLORS.surfaceBorder }, rectRadius: 0.1 });
  slide.addText('Your App', { x: 1.5, y: 3.15, w: 2.5, h: 0.5, fontSize: 16, color: COLORS.textPrimary, align: 'center' });
  slide.addText('+', { x: 4.2, y: 3.1, w: 0.5, h: 0.5, fontSize: 24, color: COLORS.violetLight, align: 'center' });
  slide.addShape('rect', { x: 4.9, y: 3, w: 3, h: 0.8, fill: { color: '1F1510' }, line: { color: COLORS.orange, width: 2 }, rectRadius: 0.1 });
  slide.addText('MemryBox SDK', { x: 4.9, y: 3.15, w: 3, h: 0.5, fontSize: 16, bold: true, color: COLORS.orange, align: 'center' });
  slide.addText('=', { x: 8.1, y: 3.1, w: 0.5, h: 0.5, fontSize: 24, color: COLORS.violetLight, align: 'center' });
  slide.addShape('rect', { x: 8.8, y: 3, w: 3.2, h: 0.8, fill: { color: '1A1030' }, line: { color: COLORS.violet }, rectRadius: 0.1 });
  slide.addText('Physical Unlock Superpowers', { x: 8.8, y: 3.15, w: 3.2, h: 0.5, fontSize: 14, color: COLORS.violetLight, align: 'center' });
  
  addCard(slide, 0.8, 4.2, 3.8, 1.8, 'Drop-In Integration', 'React SDK, REST API, webhooks. Add gates to your existing app in days.', '🔌');
  addCard(slide, 4.8, 4.2, 3.8, 1.8, 'Your Brand, Your UX', 'White-label everything. Users never see "MemryBox".', '🎨');
  addCard(slide, 8.8, 4.2, 3.8, 1.8, 'Your Data Dashboard', 'Real-time analytics, sponsor reports, engagement metrics.', '📊');

  // SLIDE 6: Long-Tail Engagement (NEW)
  slide = pptx.addSlide();
  slide.background = { color: COLORS.bgDark };
  addTitle(slide, 'Gates Create Evidence. Evidence Powers Rewards.', { y: 0.8, fontSize: 32 });
  addSubtitle(slide, 'See what your fans will do — then reward them for it. You design the structure.', { y: 1.5, fontSize: 16 });
  
  // Flow
  const flowY = 2.4;
  slide.addShape('rect', { x: 1, y: flowY, w: 3, h: 1.2, fill: { color: COLORS.surface }, line: { color: COLORS.surfaceBorder }, rectRadius: 0.1 });
  slide.addText('01', { x: 1, y: flowY + 0.1, w: 3, h: 0.4, fontSize: 20, bold: true, color: COLORS.violetLight, align: 'center' });
  slide.addText('Gated Achievements', { x: 1, y: flowY + 0.45, w: 3, h: 0.3, fontSize: 14, bold: true, color: COLORS.textPrimary, align: 'center' });
  slide.addText('On-site actions', { x: 1, y: flowY + 0.75, w: 3, h: 0.3, fontSize: 11, color: COLORS.textSecondary, align: 'center' });
  
  slide.addText('→', { x: 4.1, y: flowY + 0.35, w: 0.5, h: 0.5, fontSize: 24, color: COLORS.violetLight, align: 'center' });
  
  slide.addShape('rect', { x: 4.7, y: flowY, w: 3.2, h: 1.2, fill: { color: COLORS.surface }, line: { color: COLORS.surfaceBorder }, rectRadius: 0.1 });
  slide.addText('02', { x: 4.7, y: flowY + 0.1, w: 3.2, h: 0.4, fontSize: 20, bold: true, color: COLORS.violetLight, align: 'center' });
  slide.addText('Engagement Evidence', { x: 4.7, y: flowY + 0.45, w: 3.2, h: 0.3, fontSize: 14, bold: true, color: COLORS.textPrimary, align: 'center' });
  slide.addText('Who did what, when, where', { x: 4.7, y: flowY + 0.75, w: 3.2, h: 0.3, fontSize: 11, color: COLORS.textSecondary, align: 'center' });
  
  slide.addText('→', { x: 8, y: flowY + 0.35, w: 0.5, h: 0.5, fontSize: 24, color: COLORS.violetLight, align: 'center' });
  
  slide.addShape('rect', { x: 8.6, y: flowY, w: 3.5, h: 1.2, fill: { color: COLORS.surface }, line: { color: COLORS.surfaceBorder }, rectRadius: 0.1 });
  slide.addText('03', { x: 8.6, y: flowY + 0.1, w: 3.5, h: 0.4, fontSize: 20, bold: true, color: COLORS.violetLight, align: 'center' });
  slide.addText('Your Reward Structure', { x: 8.6, y: flowY + 0.45, w: 3.5, h: 0.3, fontSize: 14, bold: true, color: COLORS.textPrimary, align: 'center' });
  slide.addText('Existing or design new', { x: 8.6, y: flowY + 0.75, w: 3.5, h: 0.3, fontSize: 11, color: COLORS.textSecondary, align: 'center' });
  
  // Two columns
  addCard(slide, 0.8, 3.9, 5.5, 2, 'Immediate Rewards (On-Site)', '✓ Exclusive content unlocks\n✓ Digital collectibles & badges\n✓ Sponsor offers & discounts\n✓ VIP access upgrades', '🎯');
  addCard(slide, 7, 3.9, 5.5, 2, 'Long-Tail Engagement Groups', '✓ Priority access to future events\n✓ Inner circle communities\n✓ Loyalty program qualification\n✓ Ambassador & governance tracks', '🔄');
  
  addCallout(slide, 'You decide the depth. Light commitment? Content drops + badges. Full commitment? Private communities, governance rights, real-world access.', 6.2);

  // SLIDE 7: Your Dashboard
  slide = pptx.addSlide();
  slide.background = { color: COLORS.bgDark };
  addTitle(slide, 'What You Control', { y: 1.2 });
  addSubtitle(slide, 'Full admin dashboard for managing experiences, content, and analytics.', { y: 2 });
  addCard(slide, 1.5, 3, 5, 2.8, '🎛️ Experience Builder', '✓ Drag-and-drop gate configuration\n✓ Composable logic (AND/OR/SEQUENCE)\n✓ Bulk content assignment\n✓ Preview before publish');
  addCard(slide, 6.8, 3, 5, 2.8, '📊 Real-Time Analytics', '✓ Live scan counts + engagement\n✓ Sponsor attribution reports\n✓ Heatmaps by time/location\n✓ Export for stakeholders');
  addCallout(slide, 'Live demo available: See the full platform at memrybox.co — we can walk you through it anytime.', 6);

  // SLIDE 8: Data Network
  slide = pptx.addSlide();
  slide.background = { color: COLORS.bgDark };
  addTitle(slide, 'First-Party Data Network', { y: 0.8, fontSize: 36 });
  addSubtitle(slide, 'Every scan generates engagement data you own — not Facebook, not Google. You.', { y: 1.4, fontSize: 16 });
  
  // MemryScore box
  slide.addShape('rect', { x: 3.5, y: 2.2, w: 6.33, h: 1.3, fill: { type: 'solid', color: '1A1030' }, line: { color: COLORS.violet, width: 2 }, rectRadius: 0.15 });
  slide.addText('MemryScore™', { x: 3.5, y: 2.35, w: 6.33, h: 0.5, fontSize: 26, bold: true, color: COLORS.orange, align: 'center' });
  slide.addText('A standardized engagement metric across all physical touchpoints', { x: 3.5, y: 2.85, w: 6.33, h: 0.5, fontSize: 13, color: COLORS.textSecondary, align: 'center' });
  
  addCard(slide, 0.8, 3.8, 3.8, 1.7, 'Real-Time Analytics', 'See exactly who scanned, when, where, and what content they engaged with.', '📊');
  addCard(slide, 4.8, 3.8, 3.8, 1.7, 'Sponsor Attribution', 'Prove ROI with verified physical engagement — actual scans at their activation.', '🎯');
  addCard(slide, 8.8, 3.8, 3.8, 1.7, 'Cross-Event Intelligence', 'Track attendee behavior across multiple events. Understand your superfans.', '🔄');
  addCallout(slide, 'Exclusive Access: Content requires physical scan — can\'t be shared via link. Guaranteed in-person engagement.', 5.8);

  // SLIDE 9: Why Festivals
  slide = pptx.addSlide();
  slide.background = { color: COLORS.bgDark };
  addTitle(slide, 'Why Music Festivals First', { y: 0.8, align: 'left', x: 0.8 });
  
  const reasons = [
    'Universal artifact: every attendee already gets a wristband — no hardware to add',
    'Emotional peak: people desperately want to remember festivals',
    'Sponsor demand: brands pay for measurable digital engagement beyond logo placement',
    'Concentrated market: ~50 production companies control major US festivals',
    'Exclusivity built in: content requires physical scan — no links, no forwarding'
  ];
  reasons.forEach((r, i) => {
    slide.addText('• ' + r, { x: 0.8, y: 1.7 + i*0.7, w: 6.5, h: 0.6, fontSize: 14, color: COLORS.textSecondary });
  });
  
  slide.addShape('rect', { x: 7.5, y: 1.7, w: 5, h: 3.8, fill: { color: '1F1510' }, line: { color: '3D2A1A' }, rectRadius: 0.1 });
  slide.addText('Coachella 2027 scenario:', { x: 7.7, y: 1.9, w: 4.6, h: 0.4, fontSize: 15, bold: true, color: COLORS.orange });
  slide.addText('250,000 wristbands. Each one unlocks: artist video messages, your photos from each stage, sponsor experiences, a collaborative memory wall.\n\nThat sponsor can now measure exactly how many people engaged with their content.', { x: 7.7, y: 2.4, w: 4.6, h: 2.8, fontSize: 13, color: COLORS.textSecondary, valign: 'top' });

  // SLIDE 10: Business Model
  slide = pptx.addSlide();
  slide.background = { color: COLORS.bgDark };
  addTitle(slide, 'How MemryBox Makes Money', { y: 1 });
  
  // Per-Event column
  slide.addShape('rect', { x: 1, y: 2.2, w: 5.5, h: 3.8, fill: { color: '1A1030' }, line: { color: COLORS.violet, width: 2 }, rectRadius: 0.15 });
  slide.addText('Per-Event Pricing — Launch Model', { x: 1.2, y: 2.4, w: 5.1, h: 0.5, fontSize: 16, bold: true, color: COLORS.textPrimary });
  slide.addText('• Platform fee per event for setup + support\n• Per-object fee that scales with event size\n• Analytics add-on for sponsor reporting', { x: 1.2, y: 3, w: 5.1, h: 1.5, fontSize: 13, color: COLORS.textSecondary });
  slide.addShape('rect', { x: 1.3, y: 4.6, w: 4.9, h: 1, fill: { color: '1F1510' }, line: { color: '3D2A1A' }, rectRadius: 0.08 });
  slide.addText('Pilot program: First event at cost in exchange for a detailed case study.', { x: 1.4, y: 4.75, w: 4.7, h: 0.7, fontSize: 12, color: COLORS.orange });
  
  // SDK column
  slide.addShape('rect', { x: 6.8, y: 2.2, w: 5.5, h: 3.8, fill: { color: COLORS.surface }, line: { color: COLORS.surfaceBorder }, rectRadius: 0.15 });
  slide.addText('Future: SDK Licensing — Scale Model', { x: 7, y: 2.4, w: 5.1, h: 0.5, fontSize: 16, bold: true, color: COLORS.textPrimary });
  slide.addText('• Monthly SaaS fee for dashboard + API access\n• Per-scan pricing as volume grows\n• Enterprise tiers with dedicated support', { x: 7, y: 3, w: 5.1, h: 1.5, fontSize: 13, color: COLORS.textSecondary });
  slide.addText('Land with services → Expand with software', { x: 7, y: 4.8, w: 5.1, h: 0.5, fontSize: 12, color: COLORS.textDim, align: 'center' });

  // SLIDE 11: Contact
  slide = pptx.addSlide();
  slide.background = { color: COLORS.bgDark };
  addTitle(slide, 'Let\'s Connect', { y: 2.2 });
  slide.addText('Marcus Rein', { x: 0.5, y: 3.3, w: 12.33, h: 0.5, fontSize: 22, bold: true, color: COLORS.textPrimary, align: 'center' });
  slide.addText('Founder, MemryBox', { x: 0.5, y: 3.8, w: 12.33, h: 0.4, fontSize: 16, color: COLORS.textSecondary, align: 'center' });
  slide.addText('marcus.rein@gmail.com · 831.331.6865', { x: 0.5, y: 4.4, w: 12.33, h: 0.4, fontSize: 16, color: COLORS.violetLight, align: 'center' });
  slide.addText('memrybox.co', { x: 0.5, y: 4.9, w: 12.33, h: 0.4, fontSize: 16, color: COLORS.violetLight, align: 'center' });
  slide.addText('THE OBJECT IS THE KEY.', { x: 0.5, y: 5.8, w: 12.33, h: 0.5, fontSize: 18, bold: true, color: COLORS.orange, align: 'center' });

  return pptx;
}

// ═══════════════════════════════════════════════════════
// INVESTOR DECK
// ═══════════════════════════════════════════════════════

function buildInvestorDeck() {
  const pptx = createPptx();
  pptx.title = 'MemryBox Investor Deck';
  pptx.author = 'Marcus Rein';
  
  // SLIDE 1: Title
  let slide = pptx.addSlide();
  slide.background = { color: COLORS.bgDark };
  slide.addText('B2B PLATFORM', { x: 4.5, y: 2, w: 4.33, h: 0.4, fontSize: 14, color: COLORS.orange, align: 'center', bold: true });
  slide.addText('MemryBox', { x: 0.5, y: 2.5, w: 12.33, h: 1.2, fontSize: 72, fontFace: 'Arial', bold: true, color: COLORS.textPrimary, align: 'center' });
  slide.addText('Engagement Infrastructure.', { x: 0.5, y: 3.7, w: 12.33, h: 0.5, fontSize: 24, color: COLORS.orange, align: 'center' });
  slide.addText('Transform objects, locations, time, and actions into customer engagement opportunities — with data to prove it.', { x: 2, y: 4.4, w: 9.33, h: 0.8, fontSize: 18, color: COLORS.textSecondary, align: 'center' });
  slide.addText('Marcus Rein · Founder · memrybox.co · February 2026', { x: 0.5, y: 6, w: 12.33, h: 0.4, fontSize: 14, color: COLORS.textDim, align: 'center' });

  // SLIDE 2: Problem
  slide = pptx.addSlide();
  slide.background = { color: COLORS.bgDark };
  addTitle(slide, '$128B Spent on Experiences.', { y: 1.2, color: COLORS.textPrimary });
  slide.addText('Visibility Ends at the Gate.', { x: 0.5, y: 1.9, w: 12.33, h: 0.6, fontSize: 36, bold: true, color: COLORS.orange, align: 'center' });
  addCard(slide, 0.8, 3, 3.7, 2.2, 'On-Site Engagement is a Black Box', 'Which activations work? You\'re flying blind during the event.', '📍');
  addCard(slide, 4.8, 3, 3.7, 2.2, 'Long-Tail Engagement Disappears', 'Event ends, visibility ends. No post-event data.', '📉');
  addCard(slide, 8.8, 3, 3.7, 2.2, 'Sponsors Want Proof', 'Impressions don\'t cut it. They need verified engagement.', '🔢');

  // SLIDE 3: Solution
  slide = pptx.addSlide();
  slide.background = { color: COLORS.bgDark };
  addTitle(slide, 'Nine Gates. Composable. Zero Hardware.', { y: 0.8, fontSize: 36 });
  addSubtitle(slide, 'Each gate measures and rewards engagement — customizable per event.', { y: 1.5, fontSize: 16 });
  
  const gates = ['📷 Object AI', '🎥 Viewfinder', '📍 Location', '🎵 Melody', '📅 Date/Time', '📳 Shake', '📡 Beacon', '👥 Group', '⬛ QR'];
  gates.forEach((g, i) => {
    const row = Math.floor(i / 5);
    const col = i % 5;
    slide.addShape('rect', { x: 0.8 + col*2.5, y: 2.5 + row*1.6, w: 2.3, h: 1.3, fill: { color: COLORS.surface }, line: { color: COLORS.surfaceBorder }, rectRadius: 0.1 });
    slide.addText(g, { x: 0.8 + col*2.5, y: 2.8 + row*1.6, w: 2.3, h: 0.5, fontSize: 14, bold: true, color: COLORS.textPrimary, align: 'center' });
  });
  addCallout(slide, 'Composable logic: AND, OR, SEQUENCE. Every gate = a data point.', 5.8);

  // SLIDE 4: Why Now
  slide = pptx.addSlide();
  slide.background = { color: COLORS.bgDark };
  addTitle(slide, 'Why Now', { y: 1 });
  addCard(slide, 0.8, 2.2, 3.8, 2.5, 'Consumers Want Exclusivity', 'People crave experiences they can earn — not just buy. Loyalty should unlock access.', '🎯');
  addCard(slide, 4.8, 2.2, 3.8, 2.5, 'Sponsors Demand Proof', 'Impressions aren\'t enough. Brands want verified, measurable physical engagement.', '📊');
  addCard(slide, 8.8, 2.2, 3.8, 2.5, 'AI Finally Ready', 'Vision APIs now accurate enough for real-world object recognition.', '🤖');
  addCallout(slide, 'Post-COVID experiential spending is back — but expectations changed. MemryBox bridges attendee exclusivity + sponsor ROI.', 5);

  // SLIDE 5: Competition
  slide = pptx.addSlide();
  slide.background = { color: COLORS.bgDark };
  addTitle(slide, 'Why Not QR or NFC?', { y: 0.8 });
  addSubtitle(slide, 'They exist. We support them. But they\'re not enough.', { y: 1.5, fontSize: 16 });
  
  const comps = [
    ['QR Codes', 'Ugly. Ignored. Just a link anyone can share.'],
    ['NFC Chips', '$0.15-$1+ per chip. Supply chain complexity.'],
    ['AR Platforms', 'Need printed markers. Limited to overlays.'],
    ['MemryBox', 'Zero hardware. Full multimedia. Can\'t share via link.']
  ];
  comps.forEach((c, i) => {
    const isMemry = i === 3;
    slide.addShape('rect', { x: 0.8 + i*3.1, y: 2.4, w: 2.9, h: 2, fill: { color: isMemry ? '1A1030' : COLORS.surface }, line: { color: isMemry ? COLORS.violet : COLORS.surfaceBorder, width: isMemry ? 2 : 1 }, rectRadius: 0.1 });
    slide.addText(c[0], { x: 0.8 + i*3.1, y: 2.6, w: 2.9, h: 0.5, fontSize: 14, bold: true, color: isMemry ? COLORS.orange : COLORS.textDim, align: 'center' });
    slide.addText(c[1], { x: 0.9 + i*3.1, y: 3.15, w: 2.7, h: 1, fontSize: 11, color: COLORS.textSecondary, align: 'center' });
  });
  
  addCard(slide, 1.5, 4.7, 4.8, 1.3, '🔐 Exclusive by Default', 'Content requires physical presence. No URL to forward.');
  addCard(slide, 7, 4.7, 4.8, 1.3, '⚡ Zero Marginal Cost', 'No chip per item. AI works on object as-is.');

  // SLIDE 6: Long-Tail (NEW)
  slide = pptx.addSlide();
  slide.background = { color: COLORS.bgDark };
  addTitle(slide, 'Quantified Loyalty. Flexible Monetization.', { y: 0.8, fontSize: 32 });
  addSubtitle(slide, 'Gates generate verified engagement evidence. Customers monetize it however they want.', { y: 1.4, fontSize: 15 });
  
  // Flow
  const flowY = 2.2;
  slide.addShape('rect', { x: 1, y: flowY, w: 3, h: 1.1, fill: { color: COLORS.surface }, line: { color: COLORS.surfaceBorder }, rectRadius: 0.1 });
  slide.addText('Gated Actions', { x: 1, y: flowY + 0.25, w: 3, h: 0.3, fontSize: 14, bold: true, color: COLORS.textPrimary, align: 'center' });
  slide.addText('Physical achievements', { x: 1, y: flowY + 0.6, w: 3, h: 0.3, fontSize: 11, color: COLORS.textSecondary, align: 'center' });
  slide.addText('→', { x: 4.1, y: flowY + 0.25, w: 0.5, h: 0.5, fontSize: 24, color: COLORS.violetLight });
  slide.addShape('rect', { x: 4.7, y: flowY, w: 3.2, h: 1.1, fill: { color: COLORS.surface }, line: { color: COLORS.surfaceBorder }, rectRadius: 0.1 });
  slide.addText('Engagement Evidence', { x: 4.7, y: flowY + 0.25, w: 3.2, h: 0.3, fontSize: 14, bold: true, color: COLORS.textPrimary, align: 'center' });
  slide.addText('What customers will do', { x: 4.7, y: flowY + 0.6, w: 3.2, h: 0.3, fontSize: 11, color: COLORS.textSecondary, align: 'center' });
  slide.addText('→', { x: 8, y: flowY + 0.25, w: 0.5, h: 0.5, fontSize: 24, color: COLORS.violetLight });
  slide.addShape('rect', { x: 8.6, y: flowY, w: 3.5, h: 1.1, fill: { color: COLORS.surface }, line: { color: COLORS.surfaceBorder }, rectRadius: 0.1 });
  slide.addText('Reward Structures', { x: 8.6, y: flowY + 0.25, w: 3.5, h: 0.3, fontSize: 14, bold: true, color: COLORS.textPrimary, align: 'center' });
  slide.addText('Existing or custom', { x: 8.6, y: flowY + 0.6, w: 3.5, h: 0.3, fontSize: 11, color: COLORS.textSecondary, align: 'center' });
  
  // Commitment tiers
  const tiers = [
    ['Light', 'Content drops + badges'],
    ['Medium', 'Priority access + points'],
    ['High', 'Private community + perks'],
    ['Full', 'Governance + real access']
  ];
  tiers.forEach((t, i) => {
    const isFull = i === 3;
    slide.addShape('rect', { x: 1 + i*3.1, y: 4.8, w: 2.9, h: 1.2, fill: { color: isFull ? '1F1510' : COLORS.surface }, line: { color: isFull ? COLORS.orange : COLORS.surfaceBorder }, rectRadius: 0.1 });
    slide.addText(t[0].toUpperCase(), { x: 1 + i*3.1, y: 4.9, w: 2.9, h: 0.35, fontSize: 10, bold: true, color: isFull ? COLORS.orange : COLORS.textDim, align: 'center' });
    slide.addText(t[1], { x: 1 + i*3.1, y: 5.25, w: 2.9, h: 0.6, fontSize: 12, color: COLORS.textSecondary, align: 'center' });
  });
  
  addCard(slide, 0.8, 3.5, 5.8, 1.1, '📊 Actionable Loyalty Data', 'Not surveys — actual behavior. What they\'ll do for your brand at scale.');
  addCard(slide, 6.8, 3.5, 5.8, 1.1, '🔌 Plug Into Any System', 'Existing loyalty programs via API, or we help design new. Platform-agnostic.');

  // SLIDE 7: Market
  slide = pptx.addSlide();
  slide.background = { color: COLORS.bgDark };
  addTitle(slide, 'Market Opportunity', { y: 1 });
  
  // TAM/SAM/SOM
  const markets = [
    ['TAM', '$128B', 'Experiential Marketing', COLORS.textSecondary, COLORS.surfaceBorder],
    ['SAM', '$8B', 'Festival + Events', COLORS.violetLight, COLORS.violet],
    ['SOM (Year 3)', '$50M', 'Festival Activations', COLORS.orange, COLORS.orange]
  ];
  markets.forEach((m, i) => {
    slide.addShape('rect', { x: 1.5 + i*3.8, y: 2.2, w: 3.5, h: 2, fill: { color: i === 2 ? '1F1510' : COLORS.surface }, line: { color: m[4], width: i === 2 ? 2 : 1 }, rectRadius: 0.12 });
    slide.addText(m[0], { x: 1.5 + i*3.8, y: 2.35, w: 3.5, h: 0.35, fontSize: 11, color: m[3], align: 'center', bold: true });
    slide.addText(m[1], { x: 1.5 + i*3.8, y: 2.75, w: 3.5, h: 0.7, fontSize: 32, bold: true, color: m[3], align: 'center' });
    slide.addText(m[2], { x: 1.5 + i*3.8, y: 3.5, w: 3.5, h: 0.4, fontSize: 12, color: COLORS.textDim, align: 'center' });
  });
  
  slide.addText('Beachhead: Music Festivals', { x: 1, y: 4.6, w: 5, h: 0.4, fontSize: 16, bold: true, color: COLORS.textPrimary });
  slide.addText('✓ ~50 producers control major US festivals\n✓ Sponsors demand measurable ROI', { x: 1, y: 5.1, w: 5, h: 0.8, fontSize: 13, color: COLORS.textSecondary });
  slide.addText('✓ Universal artifact (wristbands)\n✓ Clear seasonal sales cycles', { x: 7, y: 5.1, w: 5, h: 0.8, fontSize: 13, color: COLORS.textSecondary });

  // SLIDE 8: Business Model
  slide = pptx.addSlide();
  slide.background = { color: COLORS.bgDark };
  addTitle(slide, 'How MemryBox Makes Money', { y: 1 });
  
  slide.addShape('rect', { x: 1, y: 2.2, w: 5.5, h: 3.8, fill: { color: '1A1030' }, line: { color: COLORS.violet, width: 2 }, rectRadius: 0.15 });
  slide.addText('Per-Event Pricing — Launch', { x: 1.2, y: 2.4, w: 5.1, h: 0.5, fontSize: 16, bold: true, color: COLORS.textPrimary });
  slide.addText('• Platform fee per event\n• Per-object fee (scales with size)\n• Analytics add-on for sponsors', { x: 1.2, y: 3, w: 5.1, h: 1.5, fontSize: 13, color: COLORS.textSecondary });
  slide.addShape('rect', { x: 1.3, y: 4.6, w: 4.9, h: 1, fill: { color: '1F1510' }, rectRadius: 0.08 });
  slide.addText('Pilot: First event at cost for case study', { x: 1.4, y: 4.8, w: 4.7, h: 0.6, fontSize: 12, color: COLORS.orange });
  
  slide.addShape('rect', { x: 6.8, y: 2.2, w: 5.5, h: 3.8, fill: { color: COLORS.surface }, line: { color: COLORS.surfaceBorder }, rectRadius: 0.15 });
  slide.addText('SDK Licensing — Scale', { x: 7, y: 2.4, w: 5.1, h: 0.5, fontSize: 16, bold: true, color: COLORS.textPrimary });
  slide.addText('• Monthly SaaS fee\n• Per-scan usage pricing\n• Enterprise tiers + SLAs', { x: 7, y: 3, w: 5.1, h: 1.5, fontSize: 13, color: COLORS.textSecondary });
  slide.addText('Land with services → Expand with software', { x: 7, y: 4.8, w: 5.1, h: 0.5, fontSize: 12, color: COLORS.textDim, align: 'center' });

  // SLIDE 9: Team & Ask
  slide = pptx.addSlide();
  slide.background = { color: COLORS.bgDark };
  addTitle(slide, 'Solo Technical Founder. Ready for Next Phase.', { y: 0.8, fontSize: 30 });
  
  slide.addText('Marcus Rein', { x: 0.8, y: 1.7, w: 6, h: 0.5, fontSize: 20, bold: true, color: COLORS.textPrimary });
  slide.addText('Senior DevRel at Edge & Node (The Graph Protocol).\nBuilt entire MemryBox platform solo — frontend, backend, ML, infra, security.', { x: 0.8, y: 2.2, w: 6, h: 1, fontSize: 13, color: COLORS.textSecondary });
  
  slide.addText('What I\'m Looking For', { x: 7, y: 1.7, w: 5.5, h: 0.5, fontSize: 18, bold: true, color: COLORS.orange });
  slide.addText('• Strategic intros to festival producers\n• Head of Sales / BD as hire #1\n• Advisor with event industry experience\n• 5 conversations to validate the B2B thesis', { x: 7, y: 2.3, w: 5.5, h: 2, fontSize: 13, color: COLORS.textSecondary });

  // SLIDE 10: Contact
  slide = pptx.addSlide();
  slide.background = { color: COLORS.bgDark };
  addTitle(slide, 'Let\'s Connect', { y: 2.2 });
  slide.addText('Marcus Rein', { x: 0.5, y: 3.3, w: 12.33, h: 0.5, fontSize: 22, bold: true, color: COLORS.textPrimary, align: 'center' });
  slide.addText('Founder, MemryBox', { x: 0.5, y: 3.8, w: 12.33, h: 0.4, fontSize: 16, color: COLORS.textSecondary, align: 'center' });
  slide.addText('marcus.rein@gmail.com · 831.331.6865 · memrybox.co', { x: 0.5, y: 4.4, w: 12.33, h: 0.4, fontSize: 16, color: COLORS.violetLight, align: 'center' });
  slide.addText('THE OBJECT IS THE KEY.', { x: 0.5, y: 5.5, w: 12.33, h: 0.5, fontSize: 18, bold: true, color: COLORS.orange, align: 'center' });

  return pptx;
}

// ═══════════════════════════════════════════════════════
// MAIN
// ═══════════════════════════════════════════════════════

async function main() {
  console.log('Building editable PPTX files...\n');
  
  const customerPptx = buildCustomerDeck();
  await customerPptx.writeFile({ fileName: path.join(__dirname, 'MemryBox-Customer-Deck-Editable.pptx') });
  console.log('✓ Customer deck: MemryBox-Customer-Deck-Editable.pptx');
  
  const investorPptx = buildInvestorDeck();
  await investorPptx.writeFile({ fileName: path.join(__dirname, 'MemryBox-Investor-Deck-Editable.pptx') });
  console.log('✓ Investor deck: MemryBox-Investor-Deck-Editable.pptx');
  
  console.log('\nDone! All text is fully editable in PowerPoint or Google Slides.');
}

main().catch(console.error);
