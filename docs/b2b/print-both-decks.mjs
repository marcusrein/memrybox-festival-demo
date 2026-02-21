import { chromium } from 'playwright';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

async function printDeckToPdf(inputFile, outputFile) {
  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({
    viewport: { width: 1920, height: 1080 }
  });
  const page = await context.newPage();

  const deckPath = path.join(__dirname, inputFile);
  await page.goto(`file://${deckPath}`);
  await page.waitForTimeout(2000);

  // Count slides
  const totalSlides = await page.evaluate(() => document.querySelectorAll('.slide').length);
  console.log(`${inputFile}: ${totalSlides} slides`);

  // Prepare for PDF printing
  await page.evaluate(() => {
    const slides = document.querySelectorAll('.slide');
    const deck = document.querySelector('.deck');
    const navBar = document.querySelector('.nav-bar');
    
    if (navBar) navBar.style.display = 'none';
    if (deck) {
      deck.style.height = 'auto';
      deck.style.overflow = 'visible';
    }
    
    slides.forEach((slide) => {
      slide.style.position = 'relative';
      slide.style.opacity = '1';
      slide.style.transform = 'none';
      slide.style.pointerEvents = 'all';
      slide.style.pageBreakAfter = 'always';
      slide.style.height = '100vh';
      slide.style.minHeight = '1080px';
      slide.classList.remove('exit-up');
      slide.classList.add('active');
    });
  });

  await page.waitForTimeout(500);

  const pdfPath = path.join(__dirname, outputFile);
  await page.pdf({
    path: pdfPath,
    width: '1920px',
    height: '1080px',
    printBackground: true,
    margin: { top: 0, right: 0, bottom: 0, left: 0 }
  });

  console.log(`Saved: ${outputFile}`);
  await browser.close();
}

async function main() {
  await printDeckToPdf('pitch-deck-customer.html', 'MemryBox-Customer-Deck-2.20.26.pdf');
  await printDeckToPdf('pitch-deck-investor.html', 'MemryBox-Investor-Deck-2.20.26.pdf');
}

main().catch(console.error);
