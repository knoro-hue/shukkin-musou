import { chromium } from 'playwright';

/** 顔の確認ページを撮る。`npm run dev` のあと node tools/look/face.mjs <出力.png> <URLの?より後ろ> */
const [out, query] = process.argv.slice(2),
  b = await chromium.launch({
    executablePath: process.env.CHROME,
    args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
  }),
  p = await b.newPage();
p.on('pageerror', (e) => console.log(String(e)));
p.on('console', (m) => m.type() === 'error' && console.log(m.text()));
await p.goto(`http://localhost:5173/tools/look/face.html?${query.replaceAll('+', '%2B')}`);
await p.waitForFunction(() => document.title === 'done', null, { timeout: 90_000 });
await p.setViewportSize({ width: 1240, height: 800 });
await p.screenshot({ path: out, fullPage: true });
await b.close();
