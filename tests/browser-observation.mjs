import { chromium } from 'playwright';
import assert from 'node:assert/strict';

const browser = await chromium.launch({ channel: 'chrome', headless: true });
const page = await browser.newPage({ viewport: { width: 1440, height: 960 } });
page.setDefaultTimeout(30000);
const errors = [];
page.on('pageerror', error => errors.push(error.message));
try {
  await page.goto(process.argv[2] ?? 'http://127.0.0.1:3000', { waitUntil: 'networkidle' });
  await page.waitForFunction(() => window.__PHO_FLOW__?.snapshot().time > 1);
  // Verify the worker delivers the same trace used by the inspector.
  await page.waitForFunction(() => window.__PHO_FLOW__.simulation.vehicles.some(v => v.aiAwareness !== undefined));
  await page.click('#play-pause');
  await page.click('#tab-traffic');
  assert.equal(await page.locator('#observation-front-range').count(), 0);
  await page.evaluate(() => {
    window.__PHO_FLOW__.simulation.vehicles = [
      { id: 1, kind: 'car', speed: 0, pose: { x: -130, y: 0, z: 80, angle: 0 }, aiAwareness: [2, 2] },
      { id: 2, kind: 'bike', speed: 0, pose: { x: -140, y: 0, z: 80, angle: 0 }, aiAwareness: [] },
      { id: 3, kind: 'car', speed: 0, pose: { x: -130, y: 0, z: 88, angle: 0 }, aiAwareness: [] },
    ];
    window.__PHO_FLOW__.sync();
  });
  await page.click('#camera-top');
  for(let i=0;i<5;i++)await page.click('#zoom-in');
  await page.waitForTimeout(200);
  const position = await page.evaluate(() => window.__PHO_FLOW__.project(-130, 80, 1.2));
  await page.mouse.click(position.x, position.y);
  await page.waitForFunction(() => window.__PHO_FLOW__.snapshot().selectedVehicleId === 1);
  await page.waitForFunction(() => window.__PHO_FLOW__.snapshot().observationLinkIds.join(',') === '2');
  assert.equal(await page.evaluate(() => window.__PHO_FLOW__.snapshot().observationVisible), false);
  assert.equal(await page.locator('#vehicle-ai-awareness li').count(), 1);
  assert.match(await page.locator('#vehicle-ai-awareness').textContent(), /Xe máy #2/);
  assert.match(await page.locator('#vehicle-ai-awareness').textContent(), /đánh lái/);
  // Nearby vehicle #3 is in front but absent from AI decisions, so gets no marker.
  assert.equal(await page.locator('#vehicle-ai-awareness [data-vehicle-id="3"]').count(), 0);
  await page.evaluate(() => { window.__PHO_FLOW__.simulation.vehicles[0].aiAwareness = []; });
  await page.waitForFunction(() => window.__PHO_FLOW__.snapshot().observationLinkIds.length === 0);
  await page.waitForFunction(() => document.querySelectorAll('#vehicle-ai-awareness li').length === 0);
  await page.click('#clear-vehicle');
  await page.waitForFunction(() => window.__PHO_FLOW__.snapshot().selectedVehicleId === null);
  assert.equal(await page.locator('#vehicle-inspector').isVisible(), false);
  assert.deepEqual(errors, []);
  console.log('AI awareness UI passed: worker traces, selection while paused, reasons, links, clearing and no geometric-range targets.');
} catch (error) {
  console.log(await page.evaluate(() => ({ snapshot: window.__PHO_FLOW__?.snapshot(), point: window.__PHO_FLOW__?.project(-130,80,1.2) })));
  throw error;
} finally { await browser.close(); }
