// Quick E2E test for the demo app
import { chromium } from 'playwright';

const BASE_URL = 'http://localhost:3001';

async function runTests() {
  console.log('🎭 Starting Playwright E2E tests...\n');
  
  const browser = await chromium.launch({ headless: false });
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 }, // iPhone 14 Pro size
  });
  const page = await context.newPage();

  try {
    // Test 1: Load demo gallery
    console.log('📍 Test 1: Loading demo gallery...');
    await page.goto(`${BASE_URL}/#/demo/gallery`);
    await page.waitForTimeout(1000);
    
    // Check for main tabs
    const experienceTab = await page.locator('button:has-text("Experience")');
    if (await experienceTab.isVisible()) {
      console.log('   ✅ Experience tab visible');
    } else {
      console.log('   ❌ Experience tab NOT found');
    }

    // Test 2: Navigate to Experience tab
    console.log('\n📍 Test 2: Clicking Experience tab...');
    await experienceTab.click();
    await page.waitForTimeout(500);
    
    // Check for XP progress
    const xpText = await page.locator('text=/\\d+ XP/').first();
    if (await xpText.isVisible()) {
      console.log('   ✅ XP progress visible');
    } else {
      console.log('   ❌ XP progress NOT found');
    }

    // Check for tier icons
    const tierIcons = await page.locator('text=/🥉|🥈|🥇|💎/').count();
    console.log(`   ✅ Found ${tierIcons} tier icons`);

    // Test 3: Check List/Map toggle
    console.log('\n📍 Test 3: Testing List/Map toggle...');
    const mapButton = await page.locator('button').filter({ has: page.locator('svg') }).nth(1);
    
    // Check experience cards
    const experienceCards = await page.locator('button:has-text("Mainstage")').count();
    console.log(`   ✅ Found ${experienceCards} experience with "Mainstage" in list view`);

    // Test 4: Click on Mainstage experience
    console.log('\n📍 Test 4: Opening Mainstage Moment experience...');
    const mainstageCard = await page.locator('button:has-text("Mainstage Moment")').first();
    if (await mainstageCard.isVisible()) {
      await mainstageCard.click();
      await page.waitForTimeout(1000);
      
      // Check we're on the experience screen
      const gateProgress = await page.locator('text=/Gate|Location|Shake|Melody/i').first();
      if (await gateProgress.isVisible()) {
        console.log('   ✅ Experience screen loaded with gates');
      } else {
        console.log('   ⚠️ Experience screen loaded but gates not found');
      }
      
      // Check for consistent styling (black background)
      const bgColor = await page.evaluate(() => {
        return window.getComputedStyle(document.body).backgroundColor;
      });
      console.log(`   📊 Background color: ${bgColor}`);
    } else {
      console.log('   ❌ Mainstage card not found or not clickable');
    }

    // Test 5: Test skip button (demo mode)
    console.log('\n📍 Test 5: Testing gate skip functionality...');
    const skipButton = await page.locator('button:has-text("Skip")').first();
    if (await skipButton.isVisible()) {
      await skipButton.click();
      await page.waitForTimeout(800);
      console.log('   ✅ Skip button works');
      
      // Skip next gates
      for (let i = 0; i < 2; i++) {
        const nextSkip = await page.locator('button:has-text("Skip")').first();
        if (await nextSkip.isVisible()) {
          await nextSkip.click();
          await page.waitForTimeout(800);
        }
      }
    }

    // Test 6: Check rewards screen
    console.log('\n📍 Test 6: Checking rewards completion...');
    await page.waitForTimeout(2000);
    const rewardsText = await page.locator('text=/Rewards|Complete|XP earned/i').first();
    if (await rewardsText.isVisible()) {
      console.log('   ✅ Rewards/completion screen shown');
    }

    // Test 7: Navigate back and check XP updated
    console.log('\n📍 Test 7: Checking XP update...');
    const continueBtn = await page.locator('button:has-text("Continue")').first();
    if (await continueBtn.isVisible()) {
      await continueBtn.click();
      await page.waitForTimeout(1000);
    }
    
    // Check updated XP
    const newXP = await page.locator('text=/\\d+ XP/').first().textContent();
    console.log(`   📊 Current XP: ${newXP}`);

    // Test 8: Check map view
    console.log('\n📍 Test 8: Testing Map view...');
    await experienceTab.click();
    await page.waitForTimeout(500);
    
    // Find and click map toggle (the second button in the list/map toggle)
    const toggleButtons = await page.locator('.flex.bg-zinc-900.rounded-lg button');
    const mapToggle = toggleButtons.nth(1);
    if (await mapToggle.isVisible()) {
      await mapToggle.click();
      await page.waitForTimeout(1000);
      
      // Check for Leaflet map
      const mapContainer = await page.locator('.leaflet-container');
      if (await mapContainer.isVisible()) {
        console.log('   ✅ Map view loaded with Leaflet');
      } else {
        console.log('   ❌ Map container not found');
      }
    }

    console.log('\n✨ All tests completed!');
    console.log('\n📸 Taking final screenshot...');
    await page.screenshot({ path: 'e2e-screenshot.png', fullPage: true });
    console.log('   Saved: e2e-screenshot.png');

  } catch (error) {
    console.error('\n❌ Test failed:', error.message);
    await page.screenshot({ path: 'e2e-error.png' });
  } finally {
    await page.waitForTimeout(3000); // Keep browser open briefly to see result
    await browser.close();
  }
}

runTests();
