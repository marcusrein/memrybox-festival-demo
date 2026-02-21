import { chromium } from 'playwright';
import * as fs from 'fs';

const SCREENSHOTS_DIR = './polish-screenshots';

async function auditApp() {
  // Create screenshots dir
  if (!fs.existsSync(SCREENSHOTS_DIR)) {
    fs.mkdirSync(SCREENSHOTS_DIR, { recursive: true });
  }

  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({
    viewport: { width: 375, height: 667 }, // iPhone SE
    deviceScaleFactor: 2,
  });
  const page = await context.newPage();

  console.log('🔍 Starting polish audit...\n');

  // 1. Landing page
  console.log('📸 1. Landing page');
  await page.goto('http://localhost:3001/', { waitUntil: 'networkidle' });
  await page.screenshot({ path: `${SCREENSHOTS_DIR}/01-landing.png` });
  
  // Check for any console errors
  const errors: string[] = [];
  page.on('console', msg => {
    if (msg.type() === 'error') errors.push(msg.text());
  });

  // 2. Demo flow
  console.log('📸 2. Looking for demo button...');
  const demoBtn = await page.$('text=Try Demo');
  if (demoBtn) {
    await demoBtn.click();
    await page.waitForTimeout(1000);
    await page.screenshot({ path: `${SCREENSHOTS_DIR}/02-after-demo-click.png` });
  }

  // 3. Navigate to demo experience directly
  console.log('📸 3. Demo experience screen');
  await page.goto('http://localhost:3001/demo/experience', { waitUntil: 'networkidle' });
  await page.waitForTimeout(500);
  await page.screenshot({ path: `${SCREENSHOTS_DIR}/03-demo-experience.png` });

  // 4. Check loading states
  console.log('📸 4. Checking various routes...');
  
  const routes = [
    '/demo',
    '/demo/scan',
    '/demo/experience',
    '/memories',
    '/profile',
  ];

  for (let i = 0; i < routes.length; i++) {
    const route = routes[i];
    console.log(`   → ${route}`);
    try {
      await page.goto(`http://localhost:3001${route}`, { waitUntil: 'domcontentloaded', timeout: 5000 });
      await page.waitForTimeout(300);
      await page.screenshot({ path: `${SCREENSHOTS_DIR}/0${i + 4}-${route.replace(/\//g, '-').slice(1) || 'root'}.png` });
    } catch (e) {
      console.log(`   ⚠️ Error on ${route}`);
    }
  }

  // 5. Analyze the page structure
  console.log('\n🔍 Analyzing page elements...');
  
  await page.goto('http://localhost:3001/demo/experience', { waitUntil: 'networkidle' });
  
  // Check for loading spinners
  const spinners = await page.$$('.animate-spin, [class*="spinner"], [class*="loading"]');
  console.log(`   Found ${spinners.length} spinner/loading elements`);

  // Check button styles
  const buttons = await page.$$('button');
  console.log(`   Found ${buttons.length} buttons`);

  // Check for inconsistent spacing
  const cards = await page.$$('[class*="card"], [class*="rounded"]');
  console.log(`   Found ${cards.length} card-like elements`);

  // Get all unique colors used
  const colors = await page.evaluate(() => {
    const elements = document.querySelectorAll('*');
    const bgColors = new Set<string>();
    elements.forEach(el => {
      const style = window.getComputedStyle(el);
      if (style.backgroundColor && style.backgroundColor !== 'rgba(0, 0, 0, 0)') {
        bgColors.add(style.backgroundColor);
      }
    });
    return Array.from(bgColors).slice(0, 15);
  });
  console.log(`   Background colors in use: ${colors.length}`);

  await browser.close();

  console.log('\n✅ Screenshots saved to ./polish-screenshots/');
  console.log(`⚠️ Console errors found: ${errors.length}`);
  if (errors.length > 0) {
    errors.slice(0, 5).forEach(e => console.log(`   - ${e.slice(0, 100)}`));
  }
}

auditApp().catch(console.error);
