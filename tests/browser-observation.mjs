import { chromium } from 'playwright';
import assert from 'node:assert/strict';

const browser=await chromium.launch({channel:'chrome',headless:true});
const page=await browser.newPage({viewport:{width:1440,height:960}});
const errors=[];page.on('pageerror',error=>errors.push(error.message));
try{
  await page.goto(process.argv[2]??'http://127.0.0.1:3000',{waitUntil:'networkidle'});
  await page.evaluate(()=>localStorage.removeItem('pho-flow-observation-v1'));
  await page.reload({waitUntil:'networkidle'});
  await page.waitForFunction(()=>window.__PHO_FLOW__?.snapshot().time>1);
  await page.click('#play-pause');await page.click('#tab-traffic');
  await page.selectOption('#observation-kind','bike');
  await page.locator('#observation-front-range').fill('23');
  assert.equal(await page.locator('#observation-front-range-value').textContent(),'23 m');
  await page.locator('#observation-rear-angle').fill('145');
  await page.locator('#observation-front-verticalAngle').fill('85');
  assert.equal(await page.locator('#observation-front-verticalAngle-value').textContent(),'85 °');
  await page.selectOption('#observation-kind','car');
  assert.equal(await page.locator('#observation-front-range').inputValue(),'25');
  await page.selectOption('#observation-kind','bike');
  assert.equal(await page.locator('#observation-front-range').inputValue(),'23');
  await page.reload({waitUntil:'networkidle'});await page.click('#tab-traffic');
  await page.selectOption('#observation-kind','bike');
  assert.equal(await page.locator('#observation-front-range').inputValue(),'23');
  assert.equal(await page.locator('#observation-rear-angle').inputValue(),'145');
  assert.equal(await page.locator('#observation-front-verticalAngle').inputValue(),'85');
  await page.waitForFunction(()=>window.__PHO_FLOW__.snapshot().time>1);
  // Isolate render fixtures from the autonomous worker.
  await page.evaluate(()=>{
    window.__PHO_FLOW__.simulation.vehicles=[
      {id:1,kind:'car',speed:0,pose:{x:-90,y:0,z:80,angle:0}},
      {id:2,kind:'bike',speed:0,pose:{x:-100,y:0,z:80,angle:0}},
    ];
    window.__PHO_FLOW__.sync();
  });
  await page.click('#play-pause');await page.click('#camera-top');await page.waitForTimeout(200);
  const vehicles=await page.evaluate(()=>window.__PHO_FLOW__.simulation.vehicles.map(v=>({id:v.id,kind:v.kind,x:v.pose.x,y:v.pose.y,z:v.pose.z})));
  let selected;
  for(const v of vehicles){
    const {x,y}=await page.evaluate(v=>window.__PHO_FLOW__.project(v.x,v.z,v.y??0),v);
    if(!await page.evaluate(({x,y})=>document.elementFromPoint(x,y)?.id==='city-canvas',{x,y}))continue;
    await page.mouse.click(x,y);
    if((await page.evaluate(()=>window.__PHO_FLOW__.snapshot())).selectedVehicleId===v.id){selected=v;break;}
  }
  assert.ok(selected,'Could not select a rendered vehicle');
  await page.waitForFunction(()=>window.__PHO_FLOW__.snapshot().observationVisible);
  assert.equal(await page.locator('#observation-kind').inputValue(),selected.kind);
  await page.waitForFunction(id=>window.__PHO_FLOW__.snapshot().observedVehicleId===id,selected.id);
  await page.locator('#observation-front-angle').fill('0');
  await page.locator('#observation-rear-angle').fill('0');
  await page.waitForFunction(()=>{const o=window.__PHO_FLOW__.snapshot().observations;return o.front.length===0&&o.rear.length===0;});
  await page.waitForFunction(()=>window.__PHO_FLOW__.snapshot().observationLinkIds.length===0);
  await page.uncheck('#show-observation');
  await page.waitForFunction(()=>!window.__PHO_FLOW__.snapshot().observationVisible);
  assert.equal((await page.evaluate(()=>window.__PHO_FLOW__.snapshot())).observedVehicleId,selected.id);
  await page.check('#show-observation');
  await page.waitForFunction(()=>window.__PHO_FLOW__.snapshot().observationVisible);
  await page.click('#clear-vehicle');
  await page.waitForFunction(()=>window.__PHO_FLOW__.snapshot().selectedVehicleId===null&&!window.__PHO_FLOW__.snapshot().observationVisible&&window.__PHO_FLOW__.snapshot().observationLinkIds.length===0);
  await page.selectOption('#observation-kind','bike');await page.click('#observation-reset');
  assert.equal(await page.locator('#observation-front-range').inputValue(),'18');
  assert.deepEqual(errors,[]);
  console.log('Observation UI passed: type settings, persistence, static vehicle selection, visibility and reset.');
}finally{await browser.close();}
