import { chromium } from 'playwright';

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
await page.goto('http://localhost:3003/#/demo/gallery');
await page.waitForTimeout(1500);

// Click Experience tab
await page.click('text=Experience');
await page.waitForTimeout(1000);

// Scroll to bottom
await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
await page.waitForTimeout(500);

await page.screenshot({ path: '/tmp/experience-spacing.png', fullPage: false });
console.log('Screenshot saved to /tmp/experience-spacing.png');

await browser.close();
