import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';

await mkdir('test-results',{recursive:true});
const browser=await chromium.launch({channel:'chrome',headless:true});
const page=await browser.newPage({viewport:{width:1440,height:960},deviceScaleFactor:1});
const errors=[];page.on('pageerror',e=>errors.push(e.message));
try {
  const response=await page.goto(process.argv[2] ?? 'http://127.0.0.1:3000',{waitUntil:'networkidle'});assert.equal(response.status(),200);
  await page.waitForFunction(()=>window.__PHO_FLOW__?.snapshot().vehicles>3);
  await page.screenshot({path:'test-results/desktop.png',fullPage:true});
  await page.click('#play-pause');const paused=await page.evaluate(()=>window.__PHO_FLOW__.snapshot());assert.equal(paused.paused,true);
  await page.waitForTimeout(250);assert.equal((await page.evaluate(()=>window.__PHO_FLOW__.snapshot())).time,paused.time);
  await page.click('#tab-traffic');assert.equal(await page.locator('#traffic-panel').isVisible(),true);
  await page.locator('#density').fill('75');await page.locator('#density').dispatchEvent('input');assert.equal(await page.locator('#density-value').textContent(),'75');
  await page.check('#show-directions');assert.equal(await page.locator('#directions-legend').isVisible(),true);
  await page.waitForTimeout(100);await page.screenshot({path:'test-results/directions.png'});
  await page.uncheck('#show-directions');assert.equal(await page.locator('#directions-legend').isVisible(),false);
  // Select actual rendered vehicles using map clicks, with all-directions initially enabled.
  await page.click('#camera-top');await page.waitForTimeout(200);
  async function chooseVehicle(exclude=null){
    const vehicles=await page.evaluate(()=>window.__PHO_FLOW__.simulation.vehicles.map(v=>({id:v.id,x:v.pose.x,y:v.pose.y,z:v.pose.z})));
    for(const v of vehicles.filter(v=>v.id!==exclude)){
      const {x,y}=await page.evaluate(v=>window.__PHO_FLOW__.project(v.x,v.z,v.y??0),v);
      if(!await page.evaluate(({x,y})=>document.elementFromPoint(x,y)?.id==='city-canvas',{x,y}))continue;
      await page.mouse.click(x,y);
      if((await page.evaluate(()=>window.__PHO_FLOW__.snapshot())).selectedVehicleId===v.id)return v.id;
    }
    throw Error('No visible vehicle could be selected by clicking its map position');
  }
  await page.check('#show-directions');const firstSelected=await chooseVehicle();
  await page.waitForFunction(id=>{const s=window.__PHO_FLOW__.snapshot();return s.directionVehicleIds.length===1&&s.directionVehicleIds[0]===id;},firstSelected);
  assert.equal(await page.locator('#show-directions').isChecked(),false);assert.equal(await page.locator('#vehicle-inspector').isVisible(),true);
  assert.match(await page.locator('#vehicle-details').textContent(),/km\/h.*m.*—/);
  await page.screenshot({path:'test-results/selected-vehicle.png'});
  const secondSelected=await chooseVehicle(firstSelected);assert.notEqual(secondSelected,firstSelected);
  await page.waitForFunction(id=>window.__PHO_FLOW__.snapshot().directionVehicleIds[0]===id,secondSelected);
  await page.keyboard.press('Escape');await page.waitForFunction(()=>window.__PHO_FLOW__.snapshot().selectedVehicleId===null);
  assert.equal(await page.locator('#vehicle-inspector').isVisible(),false);
  await chooseVehicle();await page.click('#clear-vehicle');assert.equal((await page.evaluate(()=>window.__PHO_FLOW__.snapshot())).selectedVehicleId,null);
  await chooseVehicle();await page.check('#show-directions');
  await page.waitForFunction(()=>{const s=window.__PHO_FLOW__.snapshot();return s.selectedVehicleId===null&&s.directionVehicleIds.length===s.vehicles;});
  await page.uncheck('#show-directions');await chooseVehicle();
  // Floating traffic panels can cover the old fixed map coordinate. Click an
  // actual empty canvas point so the test exercises map deselection.
  const emptyPoints=await page.evaluate(()=>[[-270,220],[270,220],[-270,-220],[270,-220]].map(([x,z])=>window.__PHO_FLOW__.project(x,z)));
  let emptyPoint;
  for(const point of emptyPoints)if(await page.evaluate(({x,y})=>document.elementFromPoint(x,y)?.id==='city-canvas',point)){emptyPoint=point;break;}
  assert.ok(emptyPoint,'An empty map point must be outside floating panels');
  await page.mouse.click(emptyPoint.x,emptyPoint.y);
  assert.equal((await page.evaluate(()=>window.__PHO_FLOW__.snapshot())).selectedVehicleId,null);
  await page.click('#camera-home');
  await page.check('#debug');await page.click('#day-night');await page.screenshot({path:'test-results/night.png'});await page.click('#day-night');
  await page.click('#tab-build');await page.click('[data-tool=curve]');assert.equal(await page.locator('#drawing-banner').isVisible(),true);await page.keyboard.press('Escape');
  await page.click('#tab-traffic');
  assert.equal(await page.locator('#driving-side').inputValue(),'right');
  await page.selectOption('#driving-side','left');
  let sideState=await page.evaluate(()=>window.__PHO_FLOW__.snapshot());
  assert.equal(sideState.drivingSide,'left');assert.equal(sideState.vehicles,0);assert.equal(sideState.time,0);
  await page.click('#save');
  assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem('pho-flow-city-v1')).drivingSide),'left');
  await page.selectOption('#driving-side','right');await page.click('#undo');
  assert.equal(await page.locator('#driving-side').inputValue(),'left');
  assert.equal((await page.evaluate(()=>window.__PHO_FLOW__.snapshot())).drivingSide,'left');
  await page.selectOption('#driving-side','right');await page.click('#load');
  assert.equal(await page.locator('#driving-side').inputValue(),'left');
  await page.screenshot({path:'test-results/driving-side.png'});
  await page.selectOption('#driving-side','right');await page.click('#tab-build');
  await page.click('#save');assert.ok(await page.evaluate(()=>localStorage.getItem('pho-flow-city-v1')));
  await page.click('#load');assert.equal((await page.evaluate(()=>window.__PHO_FLOW__.snapshot())).houses,paused.houses);
  await page.click('#help');assert.equal(await page.locator('#help-dialog').isVisible(),true);await page.click('#start-building');
  await page.click('#play-pause');
  // Build a road by clicking in the map. Use top view and the camera projection for stable world coordinates.
  await page.click('#camera-top');await page.waitForTimeout(300);await page.click('[data-tool=road]');
  // Build beyond the old boundary to exercise the expanded construction area.
  const worldPixel=(x,z)=>page.evaluate(({x,z})=>window.__PHO_FLOW__.project(x,z),{x,z});
  const beforeRoads=(await page.evaluate(()=>window.__PHO_FLOW__.snapshot())).roads;
  for(const p of [await worldPixel(-40,-210),await worldPixel(5,-210)])await page.mouse.click(p.x,p.y);
  const afterRoads=(await page.evaluate(()=>window.__PHO_FLOW__.snapshot())).roads;assert.ok(afterRoads>beforeRoads,'Road tool must create a road');
  await page.click('[data-tool=house]');let p=await worldPixel(-25,-223);await page.mouse.click(p.x,p.y);
  assert.equal((await page.evaluate(()=>window.__PHO_FLOW__.snapshot())).houses,paused.houses+1,'House tool must place a house beside the new road');
  await page.click('#undo');await page.click('#undo');assert.equal((await page.evaluate(()=>window.__PHO_FLOW__.snapshot())).roads,beforeRoads);
  await page.click('[data-tool=curve]');for(const point of [await worldPixel(-100,-72),await worldPixel(-85,-50),await worldPixel(-105,-48)])await page.mouse.click(point.x,point.y);
  assert.ok((await page.evaluate(()=>window.__PHO_FLOW__.snapshot())).roads>beforeRoads,'Curve tool must create a road');await page.click('#undo');
  await page.click('[data-tool=bridge]');for(const point of [await worldPixel(-5,-80),await worldPixel(55,-80)])await page.mouse.click(point.x,point.y);
  assert.ok((await page.evaluate(()=>window.__PHO_FLOW__.snapshot())).roads>beforeRoads,'Bridge tool must create a road');await page.click('#undo');
  await page.click('[data-tool=roundabout]');p=await worldPixel(-100,-75);await page.mouse.click(p.x,p.y);
  assert.ok((await page.evaluate(()=>window.__PHO_FLOW__.snapshot())).roads>beforeRoads,'Roundabout tool must create circular roads');await page.click('#undo');
  // Configure the new driving controls through the UI and verify undo/save/load.
  if(!(await page.evaluate(()=>window.__PHO_FLOW__.snapshot())).paused)await page.click('#play-pause');
  await page.click('#tab-traffic');await page.selectOption('#signal-plan','protected');
  assert.equal(await page.evaluate(()=>window.__PHO_FLOW__.world.lights.every(light=>light.phases?.some(phase=>phase.turns==='left'))),true);
  await page.screenshot({path:'test-results/protected-signals.png'});
  await page.click('#undo');assert.equal(await page.locator('#signal-plan').inputValue(),'shared');
  await page.click('#tab-build');await page.keyboard.press('Escape');
  p=await worldPixel(-65,0);await page.mouse.click(p.x,p.y);assert.equal(await page.locator('#selected-road').isVisible(),true);
  await page.selectOption('#road-priority','1');await page.selectOption('#road-control','stop');await page.selectOption('#junction-mode','zipper');await page.click('#apply-width');
  assert.equal(await page.evaluate(()=>window.__PHO_FLOW__.world.roads.some(road=>road.priority===1&&road.control==='stop'&&road.junctionMode==='zipper')),true);
  await page.click('#save');await page.click('#load');
  assert.equal(await page.evaluate(()=>window.__PHO_FLOW__.world.roads.some(road=>road.priority===1&&road.control==='stop'&&road.junctionMode==='zipper')),true);
  await page.setViewportSize({width:390,height:844});await page.screenshot({path:'test-results/mobile.png',fullPage:true});
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth),true,'Mobile must not overflow horizontally');
  assert.deepEqual(errors,[]);console.log('Browser smoke passed: WebGL, traffic, single-vehicle selection/switch/clear, direction display modes, pause, density, driving-side switch/reset/undo/save/load, night mode, protected signal phases, road priority/stop/zipper controls, road/curve/bridge/roundabout/house placement, undo, save/load, help, mobile.');
} catch(error) {
  await page.screenshot({path:'test-results/browser-failure.png',fullPage:true});
  console.error('Map feedback:',await page.locator('#toast').textContent());
  throw error;
} finally {await browser.close();}
