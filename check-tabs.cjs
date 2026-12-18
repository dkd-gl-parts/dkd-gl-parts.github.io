const fs=require('fs'),assert=require('node:assert/strict'),{chromium}=require('playwright');
(async()=>{
const app=fs.readFileSync('app.js','utf8'), b=await chromium.launch({channel:'chrome',headless:true});
try{for(const [width,height] of [[1366,768],[1280,600],[390,844],[320,568]]){
const p=await b.newPage({viewport:{width,height}});p.setDefaultTimeout(3000);
await p.setContent('<main style="padding:6px"><div id="finished-shipment-history" class="finished-shipment-history"></div></main>');
await p.addStyleTag({path:'styles.css'});
await p.addStyleTag({content:'@font-face{font-family:jp;src:url(data:font/woff2;base64,'+fs.readFileSync("node_modules/@fontsource/noto-sans-jp/files/noto-sans-jp-japanese-400-normal.woff2").toString("base64")+')} body,button,select{font-family:Arial,jp!important}'});
await p.evaluate(()=>document.fonts.load('16px jp','今日'));
await p.addScriptTag({content:['pickingTime','pickingPeriod','pickingField','finishedShipmentPickingHistoryStatus','renderFinishedShipmentHistory'].map(n=>{const start=app.indexOf('function '+n+'(');return app.slice(start,app.indexOf('\n}',start)+2)}).join('\n')});
await p.evaluate(labels=>{
Object.assign(window,{pickingIndex:0,pickingView:'today',finishedShipmentHistoryError:'',t:k=>labels[k]||'確認',esc:String,salesOrderTokyoToday:()=>'2026-12-18',finishedShipmentWarrantyState:()=>({active:true,label:'保証'}),finishedShipmentHistoryRows:Array.from({length:12},(_,i)=>({id:i+1,status:'shipped'})),finishedShipmentPickingHistoryRows:Array.from({length:15},(_,i)=>({assigned_at:'2026-12-'+(i?17:18)+'T09:00:00+09:00',dispatch_number:'D'+(27+i),actual_part_number:'G0101-10013',assignment_status:'shipped'}))});renderFinishedShipmentHistory()
},Object.fromEntries([...app.matchAll(/^    (pick_\w+): "([^"]+)"/gm)].reverse().map(m=>[m[1],m[2]])));
for(const [tab,content] of [['past','D28'],['ship','S1'],['today','D27']]){
await p.click('[data-pick-view='+tab+']');
assert.deepEqual(await p.locator('.pick-nav button').allTextContents(),['今日','昨日まで','出荷・保証']);
assert.equal(await p.locator('.pick-nav [aria-pressed=true]').getAttribute('data-pick-view'),tab);
assert((await p.locator('article').innerText()).includes(content));
assert.deepEqual(await p.evaluate(()=>[document.documentElement,...document.querySelectorAll('main,.finished-shipment-history,.pick-nav,.pick-nav button,.pick-pager,article')].filter(e=>e.clientWidth&&(e.scrollWidth>e.clientWidth+1||e.scrollHeight>e.clientHeight+1)).map(e=>e.className||e.tagName)),[]);
await p.screenshot({path:'screens/'+width+'-'+tab+'.png'});
if(tab==='past'){await p.click('[data-step="1"]');assert((await p.locator('article').innerText()).includes('D29'))}
}
await p.close(); console.log(width,'ok')
}}finally{await b.close()}
})()