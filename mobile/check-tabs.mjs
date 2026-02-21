import { chromium } from 'playwright';

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 390, height: 844 } });

// News tab
await page.goto('http://localhost:3003/#/demo/gallery');
await page.waitForTimeout(2000);
await page.screenshot({ path: '/tmp/news-tab.png' });
console.log('News tab saved');

// DJ Sets tab
await page.click('text=DJ Sets');
await page.waitForTimeout(1000);
await page.screenshot({ path: '/tmp/djsets-tab.png' });
console.log('DJ Sets tab saved');

await browser.close();
