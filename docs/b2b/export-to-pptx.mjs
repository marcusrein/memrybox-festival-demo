import { chromium } from 'playwright';
import PptxGenJS from 'pptxgenjs';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

async function exportToPptx(inputFile, outputFile) {
  console.log(`\nExporting ${inputFile}...`);
  
  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({
    viewport: { width: 1920, height: 1080 }
  });
  const page = await context.newPage();

  const deckPath = path.join(__dirname, inputFile);
  await page.goto(`file://${deckPath}`);
  await page.waitForTimeout(2000);

  // Hide nav bar
  await page.evaluate(() => {
    const navBar = document.querySelector('.nav-bar');
    if (navBar) navBar.style.display = 'none';
  });

  // Count slides
  const totalSlides = await page.evaluate(() => document.querySelectorAll('.slide').length);
  console.log(`Found ${totalSlides} slides`);

  // Create PPTX
  const pptx = new PptxGenJS();
  pptx.defineLayout({ name: 'WIDE', width: 13.333, height: 7.5 }); // 16:9 widescreen
  pptx.layout = 'WIDE';

  // Screenshot each slide and add to PPTX
  for (let i = 0; i < totalSlides; i++) {
    // Navigate to slide
    await page.evaluate((slideNum) => {
      const slides = document.querySelectorAll('.slide');
      slides.forEach((s, idx) => {
        s.classList.remove('active', 'exit-up');
        if (idx === slideNum) {
          s.classList.add('active');
        }
      });
    }, i);

    await page.waitForTimeout(300);

    // Screenshot
    const imgBuffer = await page.screenshot({
      type: 'png',
      clip: { x: 0, y: 0, width: 1920, height: 1080 }
    });
    
    // Convert to base64
    const base64 = imgBuffer.toString('base64');
    
    // Add slide
    const slide = pptx.addSlide();
    slide.addImage({
      data: `data:image/png;base64,${base64}`,
      x: 0,
      y: 0,
      w: '100%',
      h: '100%'
    });
    
    console.log(`  Slide ${i + 1}/${totalSlides} captured`);
  }

  // Save PPTX
  const pptxPath = path.join(__dirname, outputFile);
  await pptx.writeFile({ fileName: pptxPath });
  console.log(`Saved: ${outputFile}`);

  await browser.close();
}

async function main() {
  await exportToPptx('pitch-deck-customer.html', 'MemryBox-Customer-Deck-2.20.26.pptx');
  await exportToPptx('pitch-deck-investor.html', 'MemryBox-Investor-Deck-2.20.26.pptx');
  console.log('\nDone! You can upload these PPTX files to Google Drive and open with Google Slides.');
}

main().catch(console.error);
