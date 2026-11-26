import { chromium } from 'playwright';
import assert from 'node:assert/strict';

const url = process.argv[2] ?? 'http://127.0.0.1:3000';
const browser = await chromium.launch({ channel: 'chrome', headless: true });
try {
  // App Router must return real UI markup, even before hydration or WebGL initialization.
  const staticContext = await browser.newContext({ javaScriptEnabled: false });
  const staticPage = await staticContext.newPage();
  await staticPage.goto(url);
  assert.equal(await staticPage.locator('.topbar').isVisible(), true);
  assert.equal(await staticPage.locator('[data-tool]').count(), 8);
  assert.equal(await staticPage.locator('#stat-vehicles').count(), 1);
  await staticContext.close();

  const page = await browser.newPage({ viewport: { width: 1440, height: 960 } });
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', message => {
    if (['error', 'warning'].includes(message.type()) && /hydration|hydrated|controlled|uncontrolled|unique.*key/i.test(message.text())) errors.push(message.text());
  });
  await page.goto(url, { waitUntil: 'networkidle' });
  await page.waitForFunction(() => window.__PHO_FLOW__?.snapshot().time > 2);
  await page.keyboard.press('Space');
  assert.equal(await page.evaluate(() => window.__PHO_FLOW__.snapshot().paused), true);
  assert.equal(await page.locator('#play-pause').getAttribute('aria-label'), 'Tiếp tục');

  await page.click('#tab-traffic');
  await page.locator('#density').fill('75');
  await page.uncheck('[data-kind="car"]');
  assert.equal(await page.evaluate(() => window.__PHO_FLOW__.simulation.target), 75);
  assert.equal(await page.evaluate(() => window.__PHO_FLOW__.simulation.types.car), false);
  await page.click('[data-speed="4"]');
  assert.equal(await page.locator('[data-speed="4"]').getAttribute('class'), 'active');

  // Rewind must restore both engine data and controlled React input values.
  await page.locator('#timeline').fill('0');
  assert.equal(await page.evaluate(() => window.__PHO_FLOW__.snapshot().time), 0);
  assert.equal(await page.locator('#density').inputValue(), '50');
  assert.equal(await page.locator('#density-value').textContent(), '50');
  assert.equal(await page.locator('[data-kind="car"]').isChecked(), true);
  await page.click('#latest-time');
  assert.ok((await page.evaluate(() => window.__PHO_FLOW__.snapshot())).time > 0);

  // Native dialog cancellation must keep React state in sync and allow reopening.
  await page.click('#help');
  assert.equal(await page.locator('#help-dialog').isVisible(), true);
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => !document.getElementById('help-dialog').open);
  await page.click('#help');
  assert.equal(await page.locator('#help-dialog').isVisible(), true);
  await page.click('#close-help');

  await page.click('#tab-build');
  await page.keyboard.press('4');
  assert.equal(await page.locator('[data-tool="bridge"]').getAttribute('class'), 'tool active');
  assert.equal(await page.locator('#bridge-setting').isVisible(), true);
  await page.locator('#bridge-height').fill('9');
  assert.equal(await page.locator('#height-value').textContent(), '9');
  await page.keyboard.press('Tab'); // Move focus off the range so global shortcuts apply.
  await page.locator('#city-canvas').click({ position: { x: 10, y: 10 } });
  await page.keyboard.press('Escape');
  assert.equal(await page.locator('[data-tool="select"]').getAttribute('class'), 'tool active');
  assert.deepEqual(errors, []);
  console.log('React UI passed: server markup, hydration, controlled inputs, timeline restoration, keyboard shortcuts and dialog state.');
} finally {
  await browser.close();
}

// Initialization failure must show React error feedback rather than leave an empty app.
const noWebGL = await chromium.launch({ channel: 'chrome', headless: true, args: ['--disable-webgl'] });
try {
  const page = await noWebGL.newPage();
  await page.goto(url);
  await page.locator('#loading [role="alert"]').waitFor();
  assert.match(await page.locator('#loading [role="alert"]').textContent(), /Không khởi tạo được đồ họa 3D/);
  assert.equal(await page.locator('.topbar').isVisible(), true);
  console.log('React WebGL error feedback passed.');
} finally {
  await noWebGL.close();
}
