/**
 * Interruptions: the player leaves, a window opens, the browser takes a pointer away, or the start fails.
 * In each case the tool must stop, and a press that began before must not act later.
 */
import { devices, expect, test, type CDPSession, type Page } from '@playwright/test';
import { buildWith, button, centreOf, clickBoard, dispatch, gotoBench, onCanvas, openProject, point, ready, restIron, settled, state, step, stepUntil, toTest, Touchscreen, watchErrors } from './helpers';

const J = 'J1.1';
const time = async (page: Page) => (await state(page)).time;
const realtime = (page: Page, on = true) => page.evaluate((x) => window.__bench.setRealtime(x), on);
/** The clock of the game moves, or stays still for 0.4 s. */
async function clockRuns(page: Page): Promise<void> {
  const t = await time(page);
  await expect.poll(() => time(page)).toBeGreaterThan(t);
}
async function clockStands(page: Page): Promise<void> {
  const t = await time(page);
  await page.waitForTimeout(400);
  expect(await time(page)).toBe(t);
}
const windowEvent = (page: Page, type: 'blur' | 'focus') => page.evaluate((t) => window.dispatchEvent(new Event(t)), type);
/** Rest the iron and hold the mouse button until solder melts in the joint. The button stays down. */
async function startFeed(page: Page): Promise<void> {
  await restIron(page, J);
  await stepUntil(page, { joint: J, hot: 235 }, 4);
  const p = await onCanvas(page, await point(page, J, 'feed'));
  await page.mouse.move(p.x, p.y);
  await page.mouse.down();
  await step(page, 0.2);
  expect((await state(page)).feed).toMatchObject({ active: true, melting: true });
}
/** Keep all texts of the live regions in window.__said. */
const listen = (page: Page) => page.evaluate(() => {
  const w = window as unknown as { __said: string[] };
  w.__said = [];
  new MutationObserver((list) => { for (const m of list) if ((m.target as Element).closest?.('[aria-live]')) w.__said.push(m.target.textContent ?? ''); })
    .observe(document.body, { childList: true, subtree: true });
});
const said = (page: Page) => page.evaluate(() => (window as unknown as { __said: string[] }).__said.join(' | '));

/** The browser takes all fingers away, for example for a system gesture. Only the session that started them can do it. */
const cancelTouches = (touch: Touchscreen) => (touch as unknown as { session: CDPSession }).session.send('Input.dispatchTouchEvent', { type: 'touchCancel', touchPoints: [] });

async function practice(page: Page): Promise<void> {
  await openProject(page, 'practice');
  await buildWith(page, 'practice');
  await settled(page, J);
}

test('Back asks before it leaves unfinished work, and works again after the player stays', async ({ page }) => {
  await gotoBench(page);
  await page.locator('.sb-kit').first().getByRole('button', { name: 'Open kit' }).click();
  await page.waitForFunction(() => window.__ready === true && window.__bench.state().screen === 'game');
  await buildWith(page, 'practice');
  await page.evaluate((j) => { window.__bench.bot.goodJoint(j); }, J);
  const card = page.getByRole('dialog', { name: 'Leave this project' });
  for (let i = 0; i < 2; i++) {
    await page.evaluate(() => history.back());
    await expect(card).toBeVisible();
    await expect(page).toHaveURL(/level=practice/);
    await card.getByRole('button', { name: 'Stay here' }).click();
    await expect(card).toBeHidden();
    const s = await state(page);
    expect(s).toMatchObject({ screen: 'game', phase: 'solder' });
    expect(s.joints[J].phase).toBe('solid');
  }
  await page.evaluate(() => history.back());
  await card.getByRole('button', { name: 'Leave the project' }).click();
  await expect.poll(async () => (await state(page)).screen).toBe('levels');
  await expect(page).not.toHaveURL(/level=/);
  // The history has no extra entries: Forward opens the project again.
  await page.evaluate(() => history.forward());
  await expect.poll(async () => (await state(page)).project).toBe('practice');
});

for (const how of ['the window loses the focus', 'the tab hides'] as const) {
  test(`when ${how}, the wire stops, the iron goes up and the clock waits`, async ({ page }) => {
    await practice(page);
    await startFeed(page);
    await realtime(page);
    await page.evaluate((hide) => {
      if (!hide) return void window.dispatchEvent(new Event('blur'));
      Object.defineProperty(document, 'hidden', { value: true, configurable: true });
      document.dispatchEvent(new Event('visibilitychange'));
    }, how === 'the tab hides');
    const s = await state(page);
    expect(s.iron.where).not.toBe('down');
    expect(s.feed.active).toBe(false);
    expect(s.joints[J].phase).toBe('liquid');
    await clockStands(page);
    await page.evaluate((hide) => {
      if (!hide) return void window.dispatchEvent(new Event('focus'));
      Object.defineProperty(document, 'hidden', { value: false, configurable: true });
      document.dispatchEvent(new Event('visibilitychange'));
    }, how === 'the tab hides');
    await expect(page.locator('.sb-prompt')).toContainText('The iron was lifted while the game was paused');
    await clockRuns(page);
    await page.mouse.up();
    expect((await state(page)).iron.where).not.toBe('down');
  });
}

test('the prompt says that the game is paused while another window has the focus', async ({ page }) => {
  await practice(page);
  await restIron(page, J);
  await windowEvent(page, 'blur');
  await expect(page.locator('.sb-prompt')).toHaveText('The game is paused and the iron is lifted. Click or tap the board to go on.');
});

test('the wire stops when the browser takes the pointer capture away', async ({ page }) => {
  await practice(page);
  await startFeed(page);
  await page.evaluate(() => {
    const c = document.querySelector<HTMLElement>('.sb-canvas')!;
    for (let id = 0; id < 20; id++) if (c.hasPointerCapture(id)) c.releasePointerCapture(id);
  });
  // The browser reports the loss with the next pointer event.
  const p = await point(page, J, 'feed');
  await page.mouse.move(p.x + 1, p.y);
  await expect.poll(async () => (await state(page)).feed.active).toBe(false);
  await page.mouse.up();
});

test('without pointer capture, a release outside the board stops the wire', async ({ page }) => {
  await page.addInitScript(() => { Element.prototype.setPointerCapture = () => { throw new Error('no capture'); }; });
  await practice(page);
  await startFeed(page);
  const out = await centreOf(page.locator('.sb-title'));
  await page.mouse.move(out.x, out.y);
  await page.mouse.up();
  expect((await state(page)).feed.active).toBe(false);
  expect((await state(page)).iron.where).toBe('down');
});

test('the game keys do nothing while a control of the site has the focus', async ({ page }) => {
  await practice(page);
  await dispatch(page, { type: 'select', joint: J }, { type: 'press' }, { type: 'release' });
  for (const sel of ['#open-search', '#theme', '.brand']) {
    await page.locator(sel).focus();
    for (const key of ['i', 'a', '2', 'b']) await page.keyboard.press(key);
    const s = await state(page);
    expect(s, sel).toMatchObject({ phase: 'solder', tool: 'solder', iron: { where: 'down' }, selection: { spot: 'both' } });
  }
  // With the focus on no control the keys work.
  await page.evaluate(() => (document.activeElement as HTMLElement).blur());
  await page.keyboard.press('Space');
  expect((await state(page)).iron.where).not.toBe('down');
  await page.locator('.sb-canvas').focus();
  await page.keyboard.press('i');
  expect((await state(page)).phase).toBe('inspect');
});

test('a press on the board does nothing until the board has turned over', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await gotoBench(page, 'debug=1');
  await page.evaluate(() => window.__bench.open('practice'));
  await ready(page);
  await page.evaluate(() => {
    const b = window.__bench;
    b.bot.placeAnswers();
    b.bot.solderAll();
  });
  await toTest(page);
  await dispatch(page, { type: 'tool', tool: 'meter' });
  /** Press at a pad in the same task as the flip, with real event types. */
  const meter = await page.evaluate((id) => {
    const b = window.__bench, canvas = document.querySelector('.sb-canvas')!;
    b.dispatch({ type: 'flip' });
    const p = b.point(id);
    const o = { clientX: p.x, clientY: p.y, pointerId: 1, pointerType: 'mouse', isPrimary: true, bubbles: true, cancelable: true };
    canvas.dispatchEvent(new PointerEvent('pointermove', { ...o, button: -1 }));
    canvas.dispatchEvent(new PointerEvent('pointerdown', { ...o, button: 0, buttons: 1 }));
    canvas.dispatchEvent(new PointerEvent('pointerup', { ...o, button: 0 }));
    return (b.state() as { meter: { a: string | null } }).meter.a;
  }, J);
  expect(meter).toBeNull();
  // After the turn the same press works.
  await settled(page, J);
  await expect(async () => {
    await clickBoard(page, J);
    expect((await state(page)).meter.a).toBe(J);
  }).toPass();
});

test('the message about the lost picture keeps the focus, and gives it back to the game', async ({ page }) => {
  await practice(page);
  await restIron(page, J);
  await page.evaluate(() => {
    const gl = document.querySelector<HTMLCanvasElement>('.sb-canvas')!.getContext('webgl2')!;
    (window as unknown as { __lose: WEBGL_lose_context }).__lose = gl.getExtension('WEBGL_lose_context')!;
    (window as unknown as { __lose: WEBGL_lose_context }).__lose.loseContext();
  });
  const message = page.getByRole('dialog', { name: 'The 3D view stopped' });
  await expect(message).toBeVisible();
  expect((await state(page)).iron.where).not.toBe('down');
  const outside = () => page.evaluate(() => {
    const on = document.activeElement;
    return !!on && on !== document.body && !on.closest('dialog[open]');
  });
  for (const key of ['Shift+Tab', 'Shift+Tab', 'Tab', 'Tab', 'Tab']) {
    await page.keyboard.press(key);
    expect(await outside(), key).toBe(false);
  }
  await page.keyboard.press('Escape');
  await page.keyboard.press('Escape');
  await expect(message).toBeVisible();
  await page.evaluate(() => (window as unknown as { __lose: WEBGL_lose_context }).__lose.restoreContext());
  await expect(message).toBeHidden();
  expect(await page.evaluate(() => !!document.activeElement?.closest('.sb-shell') && document.activeElement.checkVisibility())).toBe(true);
});

test('the sizzle and the messages stop while the help is open', async ({ page }) => {
  await page.addInitScript(() => {
    // Sounds that repeat without an end.
    const w = window as unknown as { __loops: number }, p = AudioBufferSourceNode.prototype;
    w.__loops = 0;
    const { start } = p, stop = p.stop;
    p.start = function (...a) { if (this.loop) w.__loops++; return start.apply(this, a as []); };
    p.stop = function (...a) { if (this.loop) w.__loops--; return stop.apply(this, a as []); };
  });
  const loops = () => page.evaluate(() => (window as unknown as { __loops: number }).__loops);
  await practice(page);
  await startFeed(page);
  await expect.poll(loops).toBe(1);
  await listen(page);
  await page.evaluate(() => document.querySelector<HTMLElement>('.sb-help:not(.sb-menu)')!.showPopover());
  await expect.poll(loops).toBe(0);
  expect((await state(page)).feed.active, 'the held button is released').toBe(false);
  await page.waitForTimeout(1500);
  expect(await said(page)).not.toContain('Feed stopped');
  await page.mouse.up();
  await page.keyboard.press('Escape');
  await expect.poll(() => said(page)).toContain('Feed stopped');
});

test('pad and lead are announced when they pass the melting temperature', async ({ page }) => {
  await practice(page);
  await listen(page);
  await restIron(page, J);
  await stepUntil(page, { joint: J, hot: 220 }, 4);
  await expect.poll(() => said(page)).toContain('The pad and the lead are above 217 °C.');
});

test('the game works in a browser without the Popover API and checkVisibility', async ({ page }) => {
  await page.addInitScript(() => {
    for (const name of ['showPopover', 'hidePopover', 'togglePopover', 'popover', 'popoverTargetElement']) {
      for (const p of [HTMLElement.prototype, HTMLButtonElement.prototype]) delete (p as unknown as Record<string, unknown>)[name];
    }
    delete (Element.prototype as unknown as Record<string, unknown>).checkVisibility;
    for (const p of [Document.prototype, Element.prototype]) {
      for (const name of ['querySelector', 'querySelectorAll', 'matches', 'closest'] as const) {
        const real = (p as any)[name];
        if (real) (p as any)[name] = function (s: string) { if (s.includes(':popover-open')) throw new SyntaxError(`${s} is not a valid selector`); return real.call(this, s); };
      }
    }
  });
  const errors = watchErrors(page);
  await practice(page);
  await realtime(page);
  const help = page.locator('.sb-help:not(.sb-menu)');
  // This browser still hides [popover] with its own style, so the test reads the state of the fallback.
  await button(page, /^Help/).click();
  await expect(help).toHaveAttribute('data-popover-shown', '');
  await clockStands(page);
  await page.keyboard.press('Escape');
  await expect(help).not.toHaveAttribute('data-popover-shown');
  await clockRuns(page);
  expect(errors).toEqual([]);
});

test('a start that fails at the end releases the listeners and the graphics', async ({ page }) => {
  await page.addInitScript(() => {
    const w = window as unknown as { __live: Map<string, number>; __canvas: HTMLCanvasElement | null };
    w.__live = new Map();
    w.__canvas = null;
    for (const t of [window, document] as EventTarget[]) {
      const { addEventListener: add, removeEventListener: remove } = t;
      const count = (type: string, n: number) => w.__live.set(type, (w.__live.get(type) ?? 0) + n);
      t.addEventListener = function (this: EventTarget, type: string, ...rest: any[]) { count(type, 1); return (add as any).call(t, type, ...rest); } as any;
      t.removeEventListener = function (this: EventTarget, type: string, ...rest: any[]) { count(type, -1); return (remove as any).call(t, type, ...rest); } as any;
    }
    // The last thing that the start does is to remove its cover.
    const real = Element.prototype.remove;
    Element.prototype.remove = function () {
      if (this.classList.contains('sba-cover')) { w.__canvas = document.querySelector('.sb-canvas'); throw new Error('test: the start fails'); }
      return real.call(this);
    };
  });
  await gotoBench(page);
  const live = () => page.evaluate(() => {
    const m = (window as unknown as { __live: Map<string, number> }).__live;
    return ['blur', 'focus', 'keydown', 'keyup', 'pointerdown', 'pointerup', 'pointercancel', 'visibilitychange'].map((t) => `${t} ${m.get(t) ?? 0}`);
  });
  const before = await live();
  await page.locator('.sb-kit').first().getByRole('button', { name: 'Open kit' }).click();
  await page.waitForFunction(() => window.__ready === 'error');
  await expect(page.getByRole('alert').filter({ hasText: 'The 3D bench did not start' })).toBeVisible();
  expect(await live()).toEqual(before);
  expect(await page.evaluate(() => (window as unknown as { __canvas: HTMLCanvasElement }).__canvas.getContext('webgl2')!.isContextLost())).toBe(true);
  await expect(page.locator('#bench canvas')).toHaveCount(0);
});

test.describe('touch', () => {
  const { defaultBrowserType: _, ...phone } = devices['iPhone 13'];
  test.use(phone);

  test.beforeEach(async ({ page }) => { await practice(page); });

  test('a cancelled touch stops the wire, lifts the iron and stops the clock until the next touch', async ({ page }) => {
    const touch = await Touchscreen.open(page);
    await touch.tap(await onCanvas(page, await point(page, J)));
    await stepUntil(page, { joint: J, hot: 235 }, 4);
    const at = await onCanvas(page, await point(page, J));
    await touch.start(at);
    await step(page, 0.2);
    expect((await state(page)).feed.active).toBe(true);
    await realtime(page);
    await cancelTouches(touch);
    await expect.poll(async () => (await state(page)).iron.where).not.toBe('down');
    expect((await state(page)).feed.active).toBe(false);
    await clockStands(page);
    await page.touchscreen.tap(20, 20);
    await clockRuns(page);
  });

  test('a finger that went down in the inspection does nothing in the solder step', async ({ page }) => {
    await page.evaluate((j) => { window.__bench.bot.goodJoint(j); }, J);
    await dispatch(page, { type: 'phase', phase: 'inspect' });
    await settled(page, J);
    const touch = await Touchscreen.open(page);
    const box = await page.locator('.sb-canvas').boundingBox();
    await touch.start(await onCanvas(page, { x: box!.x + box!.width / 2, y: box!.y + 120 }));
    await dispatch(page, { type: 'phase', phase: 'solder' });
    await settled(page, J);
    await touch.move(await onCanvas(page, await point(page, J)));
    await touch.end();
    expect((await state(page)).iron.where).not.toBe('down');
  });

  test('a finger that goes up behind an open window does nothing', async ({ page }) => {
    const touch = await Touchscreen.open(page);
    await touch.start(await onCanvas(page, await point(page, J)));
    await page.evaluate(() => [...document.querySelectorAll<HTMLElement>('.sb-menu-item')].find((b) => b.textContent === 'Settings')!.click());
    const settings = page.getByRole('dialog', { name: 'Settings' });
    await expect(settings).toBeVisible();
    await touch.end();
    expect((await state(page)).iron.where).not.toBe('down');
    await settings.getByRole('button', { name: 'Close' }).click();
    expect((await state(page)).iron.where).not.toBe('down');
  });

  test('a second finger that only touches a button does not press it', async ({ page }) => {
    const touch = await Touchscreen.open(page);
    await touch.start(await onCanvas(page, await point(page, J)), 0);
    await touch.start(await centreOf(button(page, /^Inspect joints/)), 1);
    expect((await state(page)).phase).toBe('solder');
    await cancelTouches(touch);
    expect((await state(page)).phase).toBe('solder');
  });

  test('a screen reader finds the live temperatures on an upright phone', async ({ page }) => {
    const touch = await Touchscreen.open(page);
    await touch.tap(await onCanvas(page, await point(page, J)));
    await step(page, 0.1);
    const temps = page.getByRole('group', { name: 'Joint temperature' });
    await expect(temps).toBeVisible();
    await expect(temps).toHaveText(/^Pad \d+ °C too coldLead \d+ °C too coldSolder not enough$/);
    await stepUntil(page, { joint: J, hot: 220 }, 4);
    await expect(temps).toHaveText(/^Pad \d+ °C hot enoughLead \d+ °C hot enoughSolder not enough$/);
  });
});
