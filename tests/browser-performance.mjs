import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import { writeFile, mkdir } from 'node:fs/promises';
const mode=process.argv[3]==='junctions'?'junctions':'roads';
const browser=await chromium.launch({channel:'chrome',headless:true});
try{
 const page=await browser.newPage({viewport:{width:1440,height:960}});
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto(process.argv[2]??'http://127.0.0.1:3000',{waitUntil:'networkidle'});
 await page.waitForFunction(()=>window.__PHO_FLOW__?.snapshot().time>1);
 await page.evaluate(mode=>window.__PHO_FLOW__.loadTrafficBenchmark(10000,mode),mode);
 await page.waitForFunction(()=>window.__PHO_FLOW__.snapshot().time>2,{timeout:30000});
 const result=await page.evaluate(async()=>{
   const samples=[];let last=performance.now();const start=last,simStart=window.__PHO_FLOW__.snapshot().time;
   await new Promise(resolve=>{function frame(now){samples.push(now-last);last=now;if(now-start<8000)requestAnimationFrame(frame);else resolve();}requestAnimationFrame(frame);});
   samples.sort((a,b)=>a-b);
   return {frames:samples.length,fps:samples.length/((last-start)/1000),p95FrameMs:samples[Math.floor(samples.length*.95)],p99FrameMs:samples[Math.floor(samples.length*.99)],maxFrameMs:samples.at(-1),framesOver33Ms:samples.filter(t=>t>33.4).length,simulatedSeconds:window.__PHO_FLOW__.snapshot().time-simStart,count:window.__PHO_FLOW__.snapshot().vehicles,...window.__PHO_FLOW__.performance()};
 });
 if(mode==='junctions')assert.ok(result.junctionProfiles>0,'The benchmark must execute live junction admission');
 assert.equal(result.count,10000);assert.equal(result.runtime,'worker');assert.ok(result.simulatedSeconds>3,'Physics must advance alongside rendering');assert.deepEqual(errors,[]);
 await page.click('#play-pause');
 const pausedTime=await page.evaluate(()=>window.__PHO_FLOW__.snapshot().time);
 await page.waitForTimeout(300);assert.equal(await page.evaluate(()=>window.__PHO_FLOW__.snapshot().time),pausedTime);
 await page.click('#play-pause');await page.waitForFunction(t=>window.__PHO_FLOW__.snapshot().time>t,pausedTime);
 await mkdir('test-results',{recursive:true});
 await page.screenshot({path:`test-results/traffic-10000-${mode}.png`});
 await mkdir('test-results',{recursive:true});await writeFile(`test-results/browser-${mode}-benchmark.json`,JSON.stringify({mode,...result},null,2)+'\n');console.log(result);
}finally{await browser.close();}
