const {test}=require('node:test'); const assert=require('node:assert/strict');
async function detector(){return (await import('../src/lib/voice-silence.mjs')).createPauseDetector(0)}
test('a completed utterance triggers once after one second of silence without a second tap',async()=>{const d=await detector();for(let t=400;t<=1000;t+=50) assert.equal(d(.08,t),false);assert.equal(d(0,1950),false);assert.equal(d(0,2000),true);assert.equal(d(0,3000),false)});
test('silence and start beep alone do not send an empty command',async()=>{const d=await detector();for(let t=0;t<=12000;t+=50) assert.equal(d(t<300?.1:0,t),false)});
test('a short pause between item and price does not submit early',async()=>{const d=await detector();for(let t=400;t<=1000;t+=50)d(.1,t);assert.equal(d(0,1700),false);assert.equal(d(.1,1750),false);assert.equal(d(0,2700),false);assert.equal(d(0,2750),true)});
test('a brief bump is not treated as a spoken command',async()=>{const d=await detector();assert.equal(d(.2,500),false);assert.equal(d(0,1500),false)});
