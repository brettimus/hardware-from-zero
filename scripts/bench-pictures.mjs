// Makes the pictures of Solder Bench for the home page and for link previews: public/bench/*.webp and public/bench/solder.jpg.
// Usage: node scripts/bench-pictures.mjs [solder|blinker|ring ...]      needs a running dev server
// BASE_URL sets the server (default http://localhost:4747). Look at each picture before you commit it.
// The width and height attributes in src/pages/index.astro and the og:image size in src/layouts/Base.astro must match SIZE.
import { mkdirSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';
import sharp from 'sharp';

const base = process.env.BASE_URL ?? 'http://localhost:4747';
const out = fileURLToPath(new URL('../public/bench/', import.meta.url));
const SIZE = { solder: [1200, 630], blinker: [1200, 750], ring: [1200, 750] };

/** Buys, places and solders all parts, then switches the power on. Runs in the page. */
const finishBoard = () => {
  const { bot, dispatch } = __bench;
  bot.buyAnswers();
  bot.placeAnswers();
  dispatch({ type: 'phase', phase: 'solder' });
  bot.solderAll();
  bot.plugAnswers();
  for (const phase of ['solder', 'inspect', 'test']) dispatch({ type: 'phase', phase });
  dispatch({ type: 'power', on: true });
};
/** Two good joints, one joint with too much solder, and the iron and the wire on the fourth. */
const solderScene = async (page) => {
  await page.evaluate(() => {
    const { bot, dispatch } = __bench;
    bot.placeAnswers();
    dispatch({ type: 'phase', phase: 'solder' });
    bot.goodJoint('J1.1');
    bot.goodJoint('J1.2');
    bot.badJoint('J1.3', 'tooMuch');
  });
  await page.waitForTimeout(2500);
  // The clock stops, and the script moves the time in small steps.
  await page.evaluate(() => {
    const { dispatch, setRealtime, step, state } = __bench;
    setRealtime(false);
    dispatch({ type: 'wipe' });
    step(1);
    dispatch({ type: 'tin' });
    step(1);
    dispatch({ type: 'select', joint: 'J1.4' });
    dispatch({ type: 'spot', spot: 'both' });
    dispatch({ type: 'press' });
    step(1.8);
    dispatch({ type: 'press' });
    for (let i = 0; i < 90; i++) {
      step(1 / 30);
      const j = state().joints['J1.4'];
      if (j.solder > j.target * 0.7) break;
    }
  });
};
const PICTURES = {
  // `height` is the part of the canvas height to keep, from the top. It leaves out the print below the pads.
  // `shift` moves the picture to the right, in px. It leaves out the first joint, which the canvas edge cuts.
  solder: { project: 'practice', scene: solderScene, view: { width: 1800, height: 1150 }, height: 0.765, shift: 45 },
  blinker: { project: 'blinker', scene: (page) => page.evaluate(finishBoard), view: { width: 1700, height: 1050 }, blinks: true },
  ring: { project: 'ring', scene: (page) => page.evaluate(finishBoard), view: { width: 1700, height: 1050 } },
};

const names = process.argv.slice(2).length ? process.argv.slice(2) : Object.keys(PICTURES);
mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader-webgl', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
for (const name of names) {
  const { project, scene, view, height: keep = 1, shift = 0, blinks } = PICTURES[name];
  const [w, h] = SIZE[name];
  const page = await browser.newPage({ viewport: view, colorScheme: 'light' });
  // An edit of a source file must not reload the page during a scene.
  await page.routeWebSocket(/.*/, () => {});
  await page.goto(`${base}/bench?debug=1`, { waitUntil: 'load' });
  await page.waitForFunction(() => window.__bench?.ready === true, null, { timeout: 60_000 });
  await page.evaluate((id) => __bench.open(id), project);
  await scene(page);
  await page.waitForTimeout(2500);
  // Only the canvas shows. The panels keep their places, so the camera does not move.
  await page.addStyleTag({ content: '* { visibility: hidden !important; } canvas.sb-canvas { visibility: visible !important; }' });
  const box = await page.locator('canvas.sb-canvas').boundingBox();
  // The edge of 4 px leaves out the focus frame of the canvas.
  const area = { x: box.x + 4, y: box.y + 4, width: box.width - 8, height: (box.height - 8) * keep };
  const width = Math.min(area.width, (area.height * w) / h), height = (width * h) / w;
  const clip = { x: area.x + (area.width - width) / 2 + shift, y: area.y + (area.height - height) / 2, width, height };
  let png = await page.screenshot({ clip });
  if (blinks) {
    // Keep the picture with the most red light: the LED is on.
    let best = 0;
    for (let i = 0; i < 12; i++) {
      const shot = await page.screenshot({ clip });
      const { channels: [red, green, blue] } = await sharp(shot).stats();
      const light = red.mean - (green.mean + blue.mean) / 2;
      if (!i || light > best) { best = light; png = shot; }
      await page.waitForTimeout(130);
    }
  }
  const picture = sharp(png).resize(w, h);
  const files = [[`${name}.webp`, picture.clone().webp({ quality: 80 })]];
  // Some sites that show link previews do not read WebP.
  if (name === 'solder') files.push(['solder.jpg', picture.clone().jpeg({ quality: 80, mozjpeg: true })]);
  for (const [file, image] of files) {
    await image.toFile(out + file);
    console.log(`${file}  ${Math.round(statSync(out + file).size / 1000)} kB  (from ${Math.round(width)} x ${Math.round(height)} px)`);
  }
  await page.close();
}
await browser.close();
