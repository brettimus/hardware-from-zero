import { expect, test, type Page } from '@playwright/test';
import { buildWith, button, dispatch, gotoBench, openProject, point, pushChips, ready, solderAll, state, step, toTest, watchErrors } from './helpers';

test('without WebGL 2 the page shows a message and the projects', async ({ page }) => {
  await page.addInitScript(() => {
    const real = HTMLCanvasElement.prototype.getContext as (...a: unknown[]) => unknown;
    HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, type: string, ...rest: unknown[]) {
      return type === 'webgl2' ? null : real.call(this, type, ...rest);
    } as typeof HTMLCanvasElement.prototype.getContext;
  });
  const errors = watchErrors(page);
  for (const path of ['/bench', '/bench?level=light']) {
    await page.goto(path);
    await expect(page.getByText('This browser cannot show the 3D bench')).toBeVisible();
    await expect(page.locator('.bench-list > li')).toHaveCount(7);
    await expect(page.locator('.bench-list > li').first()).toContainText('Six practice joints');
    await expect(page.getByText('The game is loading.')).toBeHidden();
    await expect(page.locator('#bench canvas')).toHaveCount(0);
  }
  expect(errors).toEqual([]);
});

test('the loss of the graphics context shows a message with a reload button', async ({ page }) => {
  await openProject(page, 'practice');
  await buildWith(page, 'practice');
  await page.evaluate(() => window.__bench.loseContext());
  const alert = page.getByRole('alert').filter({ hasText: 'The 3D view stopped' });
  await expect(alert).toBeVisible();
  const reload = alert.getByRole('button', { name: 'Reload the page' });
  await expect(reload).toBeFocused();
  await Promise.all([page.waitForEvent('load'), reload.click()]);
  await ready(page);
  expect(await state(page)).toMatchObject({ project: 'practice', phase: 'brief' });
  await expect(alert).toBeHidden();
});

test('a project that closes gives back its graphics memory', async ({ page }) => {
  await gotoBench(page);
  for (const id of ['practice', 'blinker', 'ring']) {
    await page.evaluate((x) => window.__bench.open(x), id);
    await ready(page);
    await buildWith(page, id);
    await solderAll(page);
    if (id === 'blinker') await pushChips(page);
    await toTest(page);
    await dispatch(page, { type: 'power', on: true });
    await step(page, 0.2);
    expect((await page.evaluate(() => window.__bench.memory())).geometries).toBeGreaterThan(0);
    await page.evaluate(() => window.__bench.levels());
    await ready(page);
    expect(await page.evaluate(() => window.__bench.left()), id).toEqual({ geometries: 0, textures: 0 });
    await expect(page.locator('#bench canvas')).toHaveCount(0);
  }
});

test('a reload in the middle of a project starts that project again', async ({ page }) => {
  const errors = watchErrors(page);
  await openProject(page, 'light');
  await buildWith(page, 'light');
  await solderAll(page);
  await page.reload();
  await ready(page);
  const s = await state(page);
  expect(s).toMatchObject({ screen: 'game', project: 'light', phase: 'brief', placed: {}, inventory: {}, wallet: 300 });
  await button(page, /^Go to the shop/).click();
  expect((await state(page)).phase).toBe('shop');
  expect(errors).toEqual([]);
});

/** Change the view, and return how far the joint moves on the screen after the first two frames. */
async function drift(page: Page, change: () => Promise<void>): Promise<number> {
  await change();
  return page.evaluate(async () => {
    const frame = () => new Promise((done) => requestAnimationFrame(done));
    await frame(); await frame(); await frame();
    let last = window.__bench.point('J1.1');
    let sum = 0;
    for (let i = 0; i < 40; i++) {
      await frame();
      const p = window.__bench.point('J1.1');
      sum += Math.hypot(p.x - last.x, p.y - last.y);
      last = p;
    }
    return sum;
  });
}
for (const reducedMotion of ['reduce', 'no-preference'] as const) {
  test(`camera moves with prefers-reduced-motion: ${reducedMotion}`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion });
    // In real time, because test=1 also switches the camera moves off.
    await gotoBench(page, 'debug=1&level=light');
    await page.evaluate(() => window.__bench.open('practice'));
    await ready(page);
    await page.evaluate(() => window.__bench.bot.placeAnswers());
    const moves = [
      await drift(page, () => dispatch(page, { type: 'flip' })),
      await drift(page, () => dispatch(page, { type: 'phase', phase: 'solder' })),
      await drift(page, () => page.keyboard.press('z')),
    ];
    for (const px of moves) {
      if (reducedMotion === 'reduce') expect(px, moves.join()).toBeLessThan(1);
      else expect(px, moves.join()).toBeGreaterThan(5);
    }
  });
}

test('the real pictures are not empty and give no WebGL error', async ({ page }) => {
  // The only test that draws, so it is slow on a busy machine.
  test.setTimeout(180_000);
  await page.setViewportSize({ width: 960, height: 600 });
  // Software WebGL does not have the extension that compiles shaders in parallel. Three.js works without it.
  const messages: string[] = [];
  page.on('console', (m) => { if (/WebGL|THREE|shader/i.test(m.text()) && m.type() !== 'log' && !m.text().includes('KHR_parallel_shader_compile')) messages.push(m.text()); });
  await openProject(page, 'practice', { draw: true });
  const look = () => page.evaluate(() => {
    window.__bench.step(0);
    const c = document.querySelector<HTMLCanvasElement>('.sb-canvas')!;
    const small = document.createElement('canvas');
    small.width = 64; small.height = 40;
    const g = small.getContext('2d')!;
    // In the same task as the drawing, before the browser clears the buffer.
    g.drawImage(c, 0, 0, 64, 40);
    const d = g.getImageData(0, 0, 64, 40).data;
    const colours = new Set<number>();
    for (let i = 0; i < d.length; i += 4) colours.add(((d[i] >> 4) << 8) | ((d[i + 1] >> 4) << 4) | (d[i + 2] >> 4));
    return { colours: colours.size, error: c.getContext('webgl2')!.getError() };
  });
  for (const phase of ['brief', 'solder']) {
    if (phase === 'solder') await buildWith(page, 'practice');
    const { colours, error } = await look();
    expect(colours, `${phase}: different colours in the picture`).toBeGreaterThan(20);
    expect(error, `${phase}: WebGL error`).toBe(0);
  }
  expect(messages).toEqual([]);
});
