import { chromium } from 'playwright';

async function testOverlay() {
  const browser = await chromium.launch({ headless: false });
  const context = await browser.newContext({
    viewport: { width: 1200, height: 800 },
  });
  const page = await context.newPage();

  console.log('🔍 Opening demo...');
  await page.goto('http://localhost:3001/#/demo/gallery');
  await page.waitForTimeout(1000);

  // Click on Experience tab
  console.log('📸 Clicking Experience tab...');
  await page.click('text=Experience');
  await page.waitForTimeout(500);

  // Click on Mainstage Moment
  console.log('🎪 Clicking Mainstage Moment...');
  await page.click('text=Mainstage Moment');
  await page.waitForTimeout(1000);

  // Take screenshot of experience screen
  await page.screenshot({ path: './test-screenshots/01-experience-screen.png' });

  // Click Skip for demo to complete gate 1
  console.log('⏭️ Skipping gate 1...');
  await page.click('text=Skip for demo');
  await page.waitForTimeout(1500);

  // Take screenshot after gate 1
  await page.screenshot({ path: './test-screenshots/02-after-gate1.png' });

  // Skip gate 2 (Shake)
  console.log('⏭️ Completing gate 2...');
  const tapButton = await page.$('text=Tap to Shake');
  if (tapButton) {
    for (let i = 0; i < 15; i++) {
      await tapButton.click();
      await page.waitForTimeout(100);
    }
  }
  await page.waitForTimeout(1500);
  await page.screenshot({ path: './test-screenshots/03-after-gate2.png' });

  // Skip gate 3 (Melody) - click Start Singing
  console.log('⏭️ Completing gate 3...');
  const singButton = await page.$('text=Start Singing');
  if (singButton) {
    await singButton.click();
    await page.waitForTimeout(8000); // Wait for melody to complete
  }
  
  await page.screenshot({ path: './test-screenshots/04-completion.png' });
  
  console.log('📸 Screenshots saved to ./test-screenshots/');
  
  // Keep browser open for inspection
  console.log('🔍 Keeping browser open for 30s...');
  await page.waitForTimeout(30000);
  
  await browser.close();
}

testOverlay().catch(console.error);
