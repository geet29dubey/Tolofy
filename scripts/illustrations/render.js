// Renders assets/materials/src/*.svg to 256x256 PNGs (@1x… used at up to ~96dp) with Chromium.
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');

(async () => {
  const dir = path.join(__dirname, '..', '..', 'assets', 'materials');
  const src = path.join(dir, 'src');
  const browser = await chromium.launch(process.env.PW_CHROMIUM_PATH ? { executablePath: process.env.PW_CHROMIUM_PATH } : {});
  const page = await browser.newPage({ viewport: { width: 256, height: 256 }, deviceScaleFactor: 1 });
  for (const f of fs.readdirSync(src).filter((x) => x.endsWith('.svg'))) {
    const svg = fs.readFileSync(path.join(src, f), 'utf8');
    await page.setContent(`<html><body style="margin:0;background:transparent">${svg}</body></html>`);
    await page.locator('svg').screenshot({ path: path.join(dir, f.replace('.svg', '.png')), omitBackground: true });
  }
  await browser.close();
  console.log('rendered', fs.readdirSync(dir).filter((x) => x.endsWith('.png')).length, 'PNGs');
})();
