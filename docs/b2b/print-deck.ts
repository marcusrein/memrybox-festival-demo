import { chromium } from 'playwright';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

async function printDeckToPdf() {
  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({
    viewport: { width: 1920, height: 1080 }
  });
  const page = await context.newPage();

  // Load the pitch deck
  const deckPath = path.join(__dirname, 'pitch-deck.html');
  await page.goto(`file://${deckPath}`);
  
  // Wait for fonts to load
  await page.waitForTimeout(2000);

  const totalSlides = 17;
  const slides: Buffer[] = [];

  // Capture each slide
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

    // Take screenshot of the slide
    const slideBuffer = await page.screenshot({
      type: 'png',
      clip: { x: 0, y: 0, width: 1920, height: 1080 }
    });
    slides.push(slideBuffer);
    console.log(`Captured slide ${i + 1}/${totalSlides}`);
  }

  // Use Chrome's print to PDF for a proper PDF
  await page.evaluate(() => {
    // Show all slides for PDF printing
    const slides = document.querySelectorAll('.slide');
    const deck = document.querySelector('.deck') as HTMLElement;
    const navBar = document.querySelector('.nav-bar') as HTMLElement;
    
    if (navBar) navBar.style.display = 'none';
    if (deck) {
      deck.style.height = 'auto';
      deck.style.overflow = 'visible';
    }
    
    slides.forEach((slide, i) => {
      const s = slide as HTMLElement;
      s.style.position = 'relative';
      s.style.opacity = '1';
      s.style.transform = 'none';
      s.style.pointerEvents = 'all';
      s.style.pageBreakAfter = 'always';
      s.style.height = '100vh';
      s.style.minHeight = '1080px';
      s.classList.remove('exit-up');
      s.classList.add('active');
    });
  });

  await page.waitForTimeout(500);

  // Generate PDF
  const pdfPath = path.join(__dirname, 'memrybox-pitch-deck.pdf');
  await page.pdf({
    path: pdfPath,
    format: 'A4',
    landscape: true,
    printBackground: true,
    margin: { top: 0, right: 0, bottom: 0, left: 0 }
  });

  console.log(`PDF saved to: ${pdfPath}`);

  await browser.close();
}

printDeckToPdf().catch(console.error);
