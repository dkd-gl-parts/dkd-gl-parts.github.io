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
 const app=fs.readFileSync('app.js','utf8');
 const panel=html.slice(html.indexOf('<div id="screen-parts-mgmt"'),html.indexOf('<!-- 商品登録・編集フォーム'));
 const sync=app.slice(app.indexOf('function syncProductRetirementControls()'),app.indexOf('function renderPartsMgmt()'));
 assert.ok(sync.includes('pair-batch'));
 await p.route('https://test.invalid/',r=>r.fulfill({contentType:'text/html',body:'<!doctype html><html lang="ja"><meta charset="utf-8"><body><button id="pair-retire">retire</button><div id="part-form-overlay"></div>'+panel+''+html.match(/<dialog id="pair-dialog"[\s\S]*?<\/dialog>/)[0]+'</body></html>'}));
 await p.goto('https://test.invalid/');
 await p.addStyleTag({path:'styles.css'});await p.addStyleTag({content:'@font-face{font-family:jp;src:url(data:font/woff2;base64,'+fs.readFileSync("node_modules/@fontsource/noto-sans-jp/files/noto-sans-jp-japanese-400-normal.woff2").toString("base64")+")} #screen-parts-mgmt, #screen-parts-mgmt *, #pair-dialog, #pair-dialog *{font-family:jp, sans-serif!important}"});await p.evaluate(()=>document.fonts.load('14px jp'));
 await p.evaluate(()=>{
 const product={dkd_shohin_id:88,genuine_part_number:"TEST12345678901234567890",manufacturer_part_number:"SAMPLE1234567890123456",manufacturer:"TEST",category_code:"starter",gltek_part_number:"SAMPLE-001"};
 Object.assign(window,{currentUser:{},userProfile:{},canDeleteUnusedCoreProduct:()=>true,isBusinessInspectionProfile:()=>window.deny,unusedProductDeletionState:{context:"management",productId:77},unusedProductDeletionScopeValid:()=>true,unusedProductDeletionBusy:()=>false,allProducts:[],productionRows:[],partsMgmtData:[],resetUnusedProductDeletion:()=>{},calls:0,currentProduct:{},sb:{rpc:async(_,x)=>{
 let a=x.p_action;
 if(a==='preview_dks7'){
 if(window.historyId)return {data:{completed:true}};
 if(window.block)return {error:{code:'P0001'}};
 return {data:{rows:Array.from({length:7},(_,i)=>({id:90000+i,destination:80000+i,cd:9100+i,group_id:i<3?100+i:null,category_code:i?'alternator':'starter',oem:'31100-TEST1',short_no:'M2T12345',long_no:'M002T12345',fingerprint:'token'+i}))}};}
 if(a==='merge_dks7'){window.batch=x.p_args;window.writes=(window.writes||0)+1;if(window.rejectWrite)return {error:{code:'P0001'}};if(window.fail)return {error:{}};return {data:{status:a,count:7,request:x.p_args.request}}}
 if(window.transfer && a==='preview')return {data:{kind:'dks1554',item:{...product,manufacturer_part_number:'M002T11111',gltek_part_number:'G0001-01234'},target:{...product,manufacturer_part_number:'M002T22222',gltek_part_number:'G0001-05678'},fingerprint:'checked',occupied:window.occupied}};
 if(window.transfer && a==='retire'){window.submitted=x.p_args;return window.stopTransfer?{error:{code:'P0001'}}:{data:{id:77,status:'retire',request:x.p_args.request}}}
 if(a==='find')return {data:[product]};
 if(a==='preview')return {data:{item:{...product,category_code:'alternator'},target:product,components:[{name:'試験部品',id:1,qty:1,matched:false}],codes:1,sources:3,fingerprint:'test'}};
 if(a==='history' && window.histFail)return {error:{code:'400'}};
 if(a==='history' && window.noRows)return {data:[]};
 if(a==='history')return {data:[{item_id:77,kind:window.transfer?'dks1554':window.merged?'dks7':null,item:{...product,category_code:'alternator'},target:product,destination:88,reason:'テスト'.repeat(100),retired_at:new Date().toISOString(),actor:'01234567-0123-0123-0123-012345678901'}]};
 if(a==='retire' && !x.p_args.confirm_categories) throw Error('missing category confirmation');window.calls++;return {data:{status:a,id:77,request:x.p_args.request}};
 }}});
 });
 await p.addScriptTag({content:sync});
 await p.addScriptTag({path:'wrong-pair.js'});
 await p.evaluate(()=>{
 document.getElementById("screen-parts-mgmt").classList.add("active");
 document.getElementById("parts-mgmt-count").textContent='19005 件';
 document.getElementById("parts-mgmt-create-panel").hidden=true;
 document.getElementById("parts-mgmt-create-panel").style.display='none';
 window.loadPartsMgmt=()=>{};
 window.deny=true;syncProductRetirementControls();
 });
 assert.equal(await p.locator('#pair-history').isVisible(),false);
 assert.equal(await p.locator('#pair-batch').isVisible(),false);
 await p.evaluate(()=>{window.deny=false;syncProductRetirementControls()});
 for(const id of ['pair-history','pair-batch']){
 const b=p.locator('#'+id);assert.ok(await b.isVisible());
 const rect=await b.boundingBox();assert.ok(rect.x>=0&&rect.x+rect.width<=width&&rect.y+rect.height<=height);
 }
 assert.ok(await p.locator('.parts-mgmt-actions').evaluate(d=>d.scrollWidth<=d.clientWidth&&d.scrollHeight<=d.clientHeight));
 await p.screenshot({path:'screens/'+width+'-entry.png'});
 await p.evaluate(()=>{document.getElementById('parts-mgmt-create-panel').hidden=false;document.getElementById('parts-mgmt-create-panel').style.display='';});
 await p.screenshot({path:'screens/'+width+'-admin.png'});
 await p.evaluate(()=>window.noRows=true);
 await p.locator('#pair-history').click();await check('empty');await p.locator('#pair-close').click();
 await p.evaluate(()=>window.histFail=true);await p.locator('#pair-history').click();await check('failure');await p.locator('#pair-close').click();
 await p.locator('#pair-batch').click();await check('direct');
 assert.ok((await p.locator('#pair-title').innerText()).includes('未実行'));
 await p.evaluate(()=>window.userProfile={});await p.getByRole('button',{name:'次へ',exact:true}).click();
 await check('expired');assert.ok((await p.locator('#pair-title').innerText()).includes('変わりました'));
 await p.locator('#pair-close').click();await p.evaluate(()=>{window.histFail=false;window.noRows=false});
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
 await click('閉じる');await p.locator('#pair-history').click();
 const preview=()=>p.locator('#pair-body').getByRole('button',{name:'DKS重複7件を統合'}).click();
 await p.evaluate(()=>window.block=true);await preview();await check('blocked');await click('履歴を確認');
 await p.evaluate(()=>{window.block=false;window.historyId=true});await preview();await check('already');await click('閉じる');
 await p.evaluate(()=>window.historyId=false);
 await p.evaluate(()=>{Object.defineProperty(crypto,'randomUUID',{value:undefined});});
 for(const fail of [true,false]){
 await p.evaluate(f=>window.fail=f,fail);await p.locator('#pair-history').click();await preview();await check('batch');
 for(let i=0;i<6;i++)await click('次へ');
 await check('last');await click('最終確認へ');await check('ack');
 const write=()=>click('7件を統合する');await write();await check('validation');
 assert.equal(await p.evaluate(()=>window.writes||0),fail?0:1);
 await p.locator('#pair-body input[type=checkbox]').check();await write();
 await p.getByText(fail?'処理結果の確認':'7件を統合しました',{exact:true}).waitFor();
 await check(fail?'unknown':'success');assert.equal(await p.evaluate(()=>window.batch.fingerprints.length),7);
 assert.equal(await p.evaluate(()=>window.writes),fail?1:2);await click('閉じる');
 }
 await p.evaluate(()=>window.rejectWrite=true);await p.locator('#pair-batch').click();
 for(let i=0;i<6;i++)await click('次へ');await click('最終確認へ');await p.locator('#pair-body input[type=checkbox]').check();await click('7件を統合する');
 await check('rejected');assert.ok((await p.locator('#pair-body').innerText()).includes('0件'));
 assert.equal(await p.evaluate(()=>window.writes),3);
 await click('閉じる'); await p.evaluate(()=>window.merged=true);await p.locator('#pair-history').click();await check('merged');
 assert.equal(await p.getByRole('button',{name:'復元',exact:true}).count(),0);
 assert.equal(await p.getByRole('button',{name:'禁止解除',exact:true}).count(),0);
 await click('閉じる');await p.evaluate(()=>window.transfer=true);
 for(const mode of ['occupied','reject','success']){
 await p.evaluate(m=>{window.occupied=m==='occupied';window.stopTransfer=m==='reject';window.submitted=null},mode);
 await click('retire');await p.locator('#pair-body input').fill('88');await click('完全一致で検索');await click('この商品と照合');
 await check('transfer-'+mode);
 for(const s of ['G0001-01234','G0001-05678','ヨーク'])assert.ok((await p.locator('#pair-body').innerText()).includes(s));
 if(mode==='occupied'){assert.equal(await p.getByRole('button',{name:'次へ',exact:true}).count(),0);await click('閉じる');continue;}
 await click('次へ');await check('transfer-ack');await click('移行して誤登録削除');await check('transfer-required');assert.equal(await p.evaluate(()=>window.submitted),null);
 await p.locator('#pair-body input[type=checkbox]').check();await click('移行して誤登録削除');
 let sent=await p.evaluate(()=>window.submitted);assert.equal(sent.confirm_dks1554,true);assert.equal(sent.fingerprint,'checked');assert.equal(sent.target,88);assert.equal(sent.id,77);
 await check('done-'+mode);
 if(mode==='success'){await click('履歴を見る');await check('transferred');assert.equal(await p.getByRole('button',{name:'復元',exact:true}).count(),0);assert.equal(await p.getByRole('button',{name:'禁止解除',exact:true}).count(),0)}
 else assert.ok((await p.locator('#pair-title').innerText()).includes('未成立'));
 await click('閉じる');
 }
 assert.deepEqual(errors,[]);console.log(width,height,'passed');await p.close();
 }
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
