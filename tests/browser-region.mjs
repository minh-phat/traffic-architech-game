import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';

await mkdir('test-results', { recursive: true });
const browser = await chromium.launch({ channel: 'chrome', headless: true });
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 960 }, deviceScaleFactor: 1 });
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', message => {
    if (message.type() === 'error' && /THREE|gộp hình học|khởi tạo/i.test(message.text())) errors.push(message.text());
  });
  await page.goto(process.argv[2] ?? 'http://127.0.0.1:3000', { waitUntil: 'networkidle' });
  await page.waitForFunction(() => window.__PHO_FLOW__?.snapshot().time > 2);
  assert.ok((await page.evaluate(() => window.__PHO_FLOW__.snapshot())).houses >= 1000);
  const results = [];
  async function measure(view) {
    await page.waitForTimeout(1000);
    results.push(await page.evaluate(async view => {
      const samples = [], start = performance.now(), simStart = window.__PHO_FLOW__.snapshot().time;
      let last = start;
      await new Promise(resolve => {
        function frame(now) {
          samples.push(now - last); last = now;
          if (now - start < 5000) requestAnimationFrame(frame); else resolve();
        }
        requestAnimationFrame(frame);
      });
      samples.sort((a,b) => a-b);
      return { view, fps: samples.length * 1000 / (last-start), p95FrameMs: samples[Math.floor(samples.length*.95)],
        simulatedSeconds: window.__PHO_FLOW__.snapshot().time - simStart,
        vehicles: window.__PHO_FLOW__.snapshot().vehicles, ...window.__PHO_FLOW__.performance() };
    }, view));
    await page.screenshot({ path: `test-results/region-${view}.png` });
  }
  await measure('centre');
  assert.equal(await page.locator('#camera-region svg').count(), 1);
  await page.click('#camera-region');
  await measure('overview');
  // All four land corners must remain inside the viewport after fitting.
  assert.equal(await page.evaluate(() => {
    const rect = document.querySelector('#city-canvas').getBoundingClientRect();
    return [-2000,2000].every(x => [-1497,1503].every(z => {
      const p = window.__PHO_FLOW__.project(x,z);
      return p.x >= rect.left && p.x <= rect.right && p.y >= rect.top && p.y <= rect.bottom;
    }));
  }), true);
  await page.click('#camera-home');
  // Drag the neighbourhood view to exercise tile culling and local shadows.
  const canvas = await page.locator('#city-canvas').boundingBox();
  await page.mouse.move(canvas.x + canvas.width * .4, canvas.y + canvas.height * .65);
  await page.mouse.down();
  await page.mouse.move(canvas.x + canvas.width * .95, canvas.y + canvas.height * .85, { steps: 30 });
  await page.mouse.up();
  await measure('pan');
  for (const result of results) {
    assert.equal(result.runtime, 'worker');
    assert.ok(result.simulatedSeconds > 2, 'Regional physics must advance alongside rendering');
  }
  assert.deepEqual(errors, []);
  await writeFile('test-results/region-benchmark.json', JSON.stringify({ viewport: '1440x960', results }, null, 2) + '\n');
  console.log(results);
} finally { await browser.close(); }
