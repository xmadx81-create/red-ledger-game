// 앱 아이콘을 만든다. 사용: node tools/make_icon.cjs (playwright 필요)
// 글자는 둥글게 잘려도 남도록 가운데 80% 원 안에 둔다.
const { chromium } = require('playwright');
const { readFileSync } = require('node:fs');

const data = (file, type) => `data:${type};base64,${readFileSync(`${__dirname}/../game/${file}`, 'base64')}`;
(async () => {
  const browser = await chromium.launch();
  for (const size of [512, 192, 180]) {
    const page = await browser.newPage({ viewport: { width: 512, height: 512 }, deviceScaleFactor: 1 });
    await page.setContent(`<style>@font-face { font-family: G; src: url(${data('font/Galmuri11-Bold.woff2', 'font/woff2')}); }
      body { margin: 0; width: 512px; height: 512px; background: url(${data('img/home.png', 'image/png')}) -590px -1010px / 1560px auto; image-rendering: pixelated; }
      b { position: absolute; left: 0; right: 0; top: 240px; text-align: center; font: 400 192px/200px G; color: #d8d0b8; text-shadow: 16px 16px #08090d, -16px 0 #08090d, 0 -16px #08090d, 16px 0 #08090d, 0 16px #08090d; }</style><b>한판</b>`);
    await page.evaluate(() => document.fonts.ready);
    const full = (await page.screenshot()).toString('base64');
    await page.setViewportSize({ width: size, height: size });
    await page.setContent(`<style>body { margin: 0; } img { display: block; width: ${size}px; }</style><img src="data:image/png;base64,${full}">`);
    await page.screenshot({ path: `${__dirname}/../game/img/app-${size}.png` });
  }
  await browser.close();
})();
