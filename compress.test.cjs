const {test}=require('node:test');
const assert=require('node:assert/strict');
const {dimensions,fit}=require('./compress.js');
test('aspect ratio and no upscaling',()=>{assert.deepEqual(dimensions(4000,2000,1000,1000),{width:1000,height:500});assert.deepEqual(dimensions(80,40,100,100),{width:80,height:40});});
test('canvas pixel cap',()=>{const d=dimensions(10000,10000,10000,10000);assert.ok(d.width*d.height<=16000000);});
test('selects first qualifying quality',async()=>{const r=await fit({width:100,height:100,target:2000,encode:async(w,h,q)=>({size:Math.round(3000*q)})});assert.equal(r.quality,.65);assert.ok(r.blob.size<=2000);});
test('shrinks when quality alone cannot meet limit',async()=>{const r=await fit({width:100,height:100,target:2000,encode:async(w,h,q)=>({size:w*h})});assert.ok(r.width<100);assert.ok(r.blob.size<=2000);});
test('fixed dimensions fail rather than exceed limit',async()=>{await assert.rejects(fit({width:100,height:100,target:1024,allowShrink:false,encode:async()=>({size:5000})}));});
test('rejects invalid target and failed encoder',async()=>{await assert.rejects(fit({width:10,height:10,target:0,encode:async()=>({size:10})}));await assert.rejects(fit({width:10,height:10,target:1024,encode:async()=>null}));});
