import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';

const browser = await chromium.launch({ channel: 'chrome', headless: true });
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 960 } });
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto(process.argv[2] ?? 'http://127.0.0.1:3000', { waitUntil: 'networkidle' });
  await page.waitForFunction(() => window.__PHO_FLOW__?.snapshot().time > 2);
  await page.click('#play-pause');
  // Fixed poses isolate the cost of selection from changing traffic/visibility.
  await page.evaluate(() => {
    const sim = window.__PHO_FLOW__.simulation;
    sim.vehicles = sim.vehicles.slice(0,2);
    sim.vehicles.forEach((v,i) => {
      v.kind = i ? 'bike' : 'car'; v.inGarage = false; v.arrived = false;
      v.pose = { x: -90-i*10, y: 0, z: 80, angle: 0 };
    });
    window.__PHO_FLOW__.sync();
  });
  await page.click('#camera-top');
  await page.click('#tab-traffic');
  async function measure(label) {
    await page.waitForTimeout(500);
    return page.evaluate(async label => {
      const samples = [], start = performance.now(); let last = start;
      await new Promise(resolve => {
        const frame = now => {
          samples.push(now-last); last = now;
          if(now-start<4000) requestAnimationFrame(frame); else resolve();
        };
        requestAnimationFrame(frame);
      });
      samples.sort((a,b) => a-b);
      return { label, fps: samples.length*1000/(last-start), p95Ms: samples[Math.floor(samples.length*.95)],
        maxMs: samples.at(-1), framesOver33Ms: samples.filter(t=>t>33.4).length,
        ...window.__PHO_FLOW__.performance() };
    }, label);
  }
  const results = [await measure('unselected')];
  for(const x of [-90,-100]) {
    const p = await page.evaluate(x => window.__PHO_FLOW__.project(x,80,1), x);
    await page.mouse.click(p.x,p.y);
    if((await page.evaluate(() => window.__PHO_FLOW__.snapshot())).selectedVehicleId !== null) break;
  }
  await page.waitForFunction(() => window.__PHO_FLOW__.snapshot().selectedVehicleId !== null);
  await page.waitForFunction(() => window.__PHO_FLOW__.snapshot().observationVisible);
  results.push(await measure('selected'));
  const kind = await page.evaluate(() => {
    const game=window.__PHO_FLOW__;
    return game.simulation.vehicles.find(v=>v.id===game.snapshot().selectedVehicleId).kind;
  });
  await page.selectOption('#observation-kind',kind);
  await page.locator('#observation-front-range').fill('50');
  await page.locator('#observation-rear-range').fill('50');
  results.push(await measure('selected-range-50'));
  await page.click('#clear-vehicle');
  results.push(await measure('cleared'));
  assert.deepEqual(errors,[]);
  await mkdir('test-results',{recursive:true});
  const file = process.argv[3] ?? 'selection-benchmark';
  await writeFile(`test-results/${file}.json`,JSON.stringify(results,null,2)+'\n');
  console.log(results);
  if(process.argv.includes('--check')) {
    assert.ok(results[1].fps>=results[0].fps*.85,'Selection must retain at least 85% of baseline FPS');
    assert.ok(results[2].fps>=results[0].fps*.85,'Maximum observation range must retain at least 85% of baseline FPS');
  }
} finally { await browser.close(); }
