const { chromium } = require("playwright");
const fs = require("fs"), assert = require("assert/strict");
(async()=>{
 const browser=await chromium.launch({channel:"chrome",headless:true});
 try {
 for(const [width,height] of [[1366,768],[1280,600],[390,844],[320,568]]){
 const p=await browser.newPage({viewport:{width,height}});
 p.setDefaultTimeout(4000);
 const errors=[];p.on('pageerror',e=>errors.push(e.message));
 const html=fs.readFileSync('index.html','utf8');
 await p.route('https://test.invalid/',r=>r.fulfill({contentType:'text/html',body:'<!doctype html><html lang="ja"><meta charset="utf-8"><body><button id="pair-retire">retire</button><button id="pair-history">history</button><div id="part-form-overlay"></div><div id="screen-parts-mgmt"></div>'+html.match(/<dialog id="pair-dialog"[\s\S]*?<\/dialog>/)[0]+'</body></html>'}));
 await p.goto('https://test.invalid/');
 await p.addStyleTag({path:'styles.css'});await p.addStyleTag({content:'@font-face{font-family:jp;src:url(data:font/woff2;base64,'+fs.readFileSync("node_modules/@fontsource/noto-sans-jp/files/noto-sans-jp-japanese-400-normal.woff2").toString("base64")+")} #pair-dialog, #pair-dialog *{font-family:jp, sans-serif!important}"});await p.evaluate(()=>document.fonts.load('14px jp'));
 await p.evaluate(()=>{
 const product={dkd_shohin_id:88,genuine_part_number:"TEST12345678901234567890",manufacturer_part_number:"SAMPLE1234567890123456",manufacturer:"TEST",category_code:"starter",gltek_part_number:"SAMPLE-001"};
 Object.assign(window,{currentUser:{},userProfile:{},canDeleteUnusedCoreProduct:()=>true,isBusinessInspectionProfile:()=>window.deny,unusedProductDeletionState:{context:"management",productId:77},unusedProductDeletionScopeValid:()=>true,unusedProductDeletionBusy:()=>false,allProducts:[],productionRows:[],partsMgmtData:[],resetUnusedProductDeletion:()=>{},calls:0,currentProduct:{},sb:{rpc:async(_,x)=>{
 let a=x.p_action;
 if(a==='find')return {data:[product]};
 if(a==='preview')return {data:{item:{...product,category_code:'alternator'},target:product,components:[{name:'試験部品',id:1,qty:1,matched:false}],codes:1,sources:3,fingerprint:'test'}};
 if(a==='history')return {data:[{item_id:77,item:{...product,category_code:'alternator'},target:product,destination:88,reason:'テスト'.repeat(100),retired_at:new Date().toISOString(),actor:'01234567-0123-0123-0123-012345678901'}]};
 if(a==='retire' && !x.p_args.confirm_categories) throw Error('missing category confirmation');window.calls++;return {data:{status:a,id:77,request:x.p_args.request}};
 }}});
 });
 await p.addScriptTag({path:'wrong-pair.js'});
 async function check(name){
 const overflow=await p.locator('#pair-dialog').evaluate(d=>[d,...d.querySelectorAll('*')].filter(e=>e.clientWidth>0 && !(e instanceof HTMLInputElement) && (e.scrollWidth>e.clientWidth+1||e.scrollHeight>e.clientHeight+1)).map(e=>[e.id||e.tagName,e.scrollWidth-e.clientWidth,e.scrollHeight-e.clientHeight]));
 await p.screenshot({path:'screens/'+width+'-'+name+'.png'});
 assert.deepEqual(overflow,[],width+' '+name+' '+JSON.stringify(overflow));
 }
 const click=name=>p.getByRole('button',{name,exact:true}).click();
 await p.evaluate(()=>window.deny=true);await click('retire');assert.equal(await p.locator('dialog').isVisible(),false);await p.evaluate(()=>window.deny=false);
 await click('retire');await p.locator('#pair-body input').fill('TEST01');await click('完全一致で検索');await check('find');await click('この商品と照合');await check('review');for(const t of ['スタータ','オルタネータ','分類違い'])assert.ok((await p.locator('dialog').innerText()).includes(t));
 await p.getByText(/^構成部品 1/).click();await check('components');await click('戻る');await click('次へ');await check('confirm');assert.ok((await p.locator('dialog').innerText()).includes('分類の違いを確認'));await click('誤登録削除');assert.equal(await p.evaluate(()=>window.calls),0);
 await p.locator('#pair-body input[type=checkbox]').check();await p.locator('#pair-body input:not([type])').fill('入力間違い');await click('誤登録削除');await click('履歴を見る');await check('history');await click('詳細');await check('details');await click('戻る');await click('復元');await check('restore');
 assert.deepEqual(errors,[]);console.log(width,height,'passed');await p.close();
 }
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
