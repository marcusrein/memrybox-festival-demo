import { chromium } from 'playwright';

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 390, height: 844 } });

// News tab
await page.goto('http://localhost:3001/#/demo/gallery');
await page.waitForTimeout(2000);
await page.screenshot({ path: '/tmp/verify-news.png' });
console.log('✅ News tab captured');

// DJ Sets tab
await page.click('text=DJ Sets');
await page.waitForTimeout(1500);
await page.screenshot({ path: '/tmp/verify-djsets.png' });
console.log('✅ DJ Sets tab captured');

// Experience tab
await page.click('text=Experience');
await page.waitForTimeout(1500);
await page.screenshot({ path: '/tmp/verify-experience.png' });
console.log('✅ Experience tab captured');

await browser.close();
console.log('\n📸 All tabs verified! Check /tmp/verify-*.png');
