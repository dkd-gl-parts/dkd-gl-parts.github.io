const fs=require('fs');const path=require('path');const vm=require('vm');const assert=require('node:assert/strict');const {randomUUID}=require('node:crypto');
const source=fs.readFileSync(path.resolve(__dirname,'../warehouse-stock.js'),'utf8');
let checks=0;function eq(a,b,label){checks++;assert.deepEqual(a,b,label);}function ok(a,label){checks++;assert(a,label);}
function fixture(){return {can_manage:true,locations:Array.from({length:18},(_,i)=>({code:'T0'+(Math.floor(i/6)+1)+'-0'+(i%6+1),type:'shelf'})).concat([{code:'GLS-23',type:'pallet',label:'synthetic'}]),variants:[{variant_id:'10',product_id:'1',kind:'rebuilt',genuine_part_number:'QA-STARTER-001',manufacturer_part_number:'QA-ALT',stock_qty:10,allocated_qty:5,unassigned_qty:5}],positions:[{id:'00000000-0000-4000-8000-000000000010',variant_id:'10',location:'GLS-23',source_reference:'GLS-23',container_round:2,quantity:5,revision:'1'}],history:[],has_more:false};}
function harness(){const nodes={};function node(id){return nodes[id]||(nodes[id]={innerHTML:'',textContent:'',hidden:false,value:'',disabled:false,open:true,querySelectorAll:()=>[],close(){this.open=false;},showModal(){this.open=true;},querySelector:()=>({focus(){}})});}
 const storage=new Map(),calls=[],queue=[];const doc={readyState:'loading',addEventListener(){},getElementById:node,querySelectorAll:()=>[]};
 const ctx={document:doc,console,crypto:{randomUUID},currentLang:'ja',userProfile:{id:'actor-one'},canViewProductKindStockMgmt:()=>true,sessionStorage:{getItem:k=>storage.get(k)||null,setItem:(k,v)=>storage.set(k,v),removeItem:k=>storage.delete(k)},showScreen(){},sb:{rpc:async(name,args)=>{calls.push({name,args});const action=queue.shift();return action?await action(name,args):{data:fixture(),status:200,error:null};}}};ctx.window=ctx;vm.createContext(ctx);vm.runInContext(source,ctx);return {ctx,api:ctx.DcatsWarehouseStock,nodes,node,storage,calls,queue};}
async function run(){
 {
   const h=harness(),s=h.api._state;
   s.owner='actor-one';s.selected='10';s.snapshot=fixture();
   const v=s.snapshot.variants[0],p=s.snapshot.positions[0];
   Object.assign(v,{stock_qty:2,allocated_qty:1,unassigned_qty:1});
   p.quantity=1;p.location='GLS-41';s.snapshot.locations.at(-1).code=p.location;
   h.api._render();
   ok(h.node('warehouse-content').innerHTML.includes('data-wh-allocate="GLS-41"'),'add unassigned to occupied location');
   h.api._openDialog('transfer',p.id);
   ok(!h.node('warehouse-dialog').innerHTML.includes('value="GLS-41"'),'exclude transfer origin');
   h.node('warehouse-quantity').value='1';h.node('warehouse-destination').value=p.location;
   await h.api._submit();
   eq(h.calls.length,0,'no RPC for transfer to origin');
   h.api._openDialog('allocate',null,p.location);
   ok(h.node('warehouse-dialog').innerHTML.includes('value="GLS-41" selected'),'preset existing location');
   eq(s.dialog.max,1,'limit to remaining unassigned quantity');
   h.queue.push(async(name,args)=>({data:{request_id:args.p_request_id},status:200}));
   await h.api._submit();
   const payload=h.calls[0].args.p_payload;
   eq(payload.operation,'allocate','assign, do not transfer');
   eq(payload.location,'GLS-41','same destination');
   eq(payload.expected_allocated_qty,1,'protect existing assignment');
   eq(payload.quantity,1,'one more unit');
   ok(!payload.position_id,'no withdrawal from original position');
   s.snapshot=fixture();s.snapshot.variants[0].unassigned_qty=0;h.api._render();
   ok(!h.node('warehouse-content').innerHTML.includes('data-wh-allocate="'),'no quick add when fully assigned');
 }
 {
   const h=harness(), state=h.api._state;
   const content=()=>h.node('warehouse-content').innerHTML;
   await h.api.open();
   ok(content().includes('棚の正面図') && !content().includes('data-wh-select') && !content().includes('QA-STARTER-001'),'open with racks and no products');
   await h.api._load();
   ok(!content().includes('warehouse-results'),'refresh before search stays empty');
   state.showResults=true;
   const searching=h.api._load();
   ok(!content().includes('data-wh-select') && !content().includes('QA-STARTER-001'),'do not expose the previous snapshot during search');
   await searching;
   ok(content().includes('data-wh-select'),'show products only after search completes');
   for(const count of [1, 50, 0]){
     state.snapshot.variants=Array(count).fill(fixture().variants[0]);
     h.api._render();
     const html=h.node('warehouse-content').innerHTML;
     const list=html.indexOf('商品と保管場所'), pages=html.indexOf('data-wh-page="1"'), shelves=html.indexOf('棚の正面図');
     ok(list>=0 && list<pages && pages<shelves,'results and pagination before racks: '+count);
     eq((html.match(/data-wh-select=/g)||[]).length,count,'product count');
   }
   state.snapshot=fixture();
   state.selected='10';
   h.api._render();
   const detail=content();
   ok(detail.indexOf('data-wh-all')>=0 && detail.indexOf('QA-STARTER-001')>detail.indexOf('data-wh-all') &&
      detail.indexOf('場所の登録・移動履歴')>detail.indexOf('QA-STARTER-001') &&
      detail.indexOf('棚の正面図')>detail.indexOf('場所の登録・移動履歴'),'product detail and history above shelves');
   h.node('warehouse-query').value='QA-STARTER-001';
   await h.api.open();
   eq(h.node('warehouse-query').value,'','clear search input on reopen');
   ok(!content().includes('warehouse-results') && !content().includes('QA-STARTER-001'),'clear results on reopen');
 }
 let h=harness(),s=h.api._state;s.owner='actor-one';s.snapshot=fixture();s.selected='10';h.api._render();eq((h.node('warehouse-content').innerHTML.match(/data-wh-location="T0/g)||[]).length,18,'18 shelf buttons');
 const keys=Object.keys(h.api._words.ja).sort();for(const lang of ['en','zh'])eq(Object.keys(h.api._words[lang]).sort(),keys,'complete '+lang+' translations');
 s.snapshot.variants[0].genuine_part_number='<img src=x onerror=alert(1)>';h.api._render();ok(!h.node('warehouse-content').innerHTML.includes('<img'),'escape product data');ok(h.node('warehouse-content').innerHTML.includes('&lt;img'),'escaped markup visible');
 s.snapshot=fixture();s.dialog={operation:'allocate',variant_id:'10',stock_qty:10,allocated_qty:5,max:5};h.node('warehouse-quantity').value='1.5';h.node('warehouse-note').value='test';await h.api._submit();eq(h.calls.length,0,'fraction no request');
 h.node('warehouse-quantity').value='6';await h.api._submit();eq(h.calls.length,0,'excess no request');h.node('warehouse-quantity').value='2';h.node('warehouse-note').value='';
 h.node('warehouse-note').value='';h.node('warehouse-destination').value='T01-02';h.node('warehouse-source').value='GLS-23';h.node('warehouse-round').value='2';
 h.queue.push(async(name,args)=>{ok(h.storage.has('dcats-warehouse-pending-v1:actor-one'),'journal saved before dispatch');return {data:{request_id:args.p_request_id},status:200};});await h.api._submit();eq(h.calls[0].name,'apply_warehouse_stock_operation','only reviewed RPC');eq(h.calls[0].args.p_payload.quantity,2,'quantity');eq(h.calls[0].args.p_payload.note,'','blank reason allowed');eq(h.calls[0].args.p_payload.source_reference,'GLS-23','receipt reference');eq(h.calls[0].args.p_payload.container_round,2,'round');eq(s.pending,null,'success clears journal');eq(h.storage.size,0,'journal removed');
 h=harness();s=h.api._state;s.owner='actor-one';s.snapshot=fixture();s.selected='10';s.dialog={operation:'transfer',variant_id:'10',stock_qty:10,max:5,position:fixture().positions[0]};h.node('warehouse-quantity').value='2';h.node('warehouse-note').value='transfer';h.node('warehouse-destination').value='T01-03';let finish;h.queue.push(()=>new Promise(r=>{finish=r;}));const work=h.api._submit();await h.api._submit();eq(h.calls.length,1,'double click one mutation');ok(s.pending,'pending while in flight');eq(h.api.beforeNavigate('menu'),false,'inflight navigation guarded');finish({error:{message:'network failed'},status:0});await work;ok(s.pending,'transport error retains request');eq(h.calls.length,1,'no automatic mutation retry');
 h.queue.push(async(name,args)=>({data:{request_id:args.p_request_id,found:false,result:null},status:200}));await h.api._checkPending();ok(s.pending,'not found does not authorize resend');eq(h.calls.filter(x=>x.name==='apply_warehouse_stock_operation').length,1,'result check read only');const pending=s.pending;
 h.queue.push(async(name,args)=>({data:{request_id:args.p_request_id,found:true,result:{request_id:args.p_request_id}},status:200}));await h.api._checkPending();eq(s.pending,null,'confirmed result clears lock');eq(h.calls.filter(x=>x.name==='apply_warehouse_stock_operation').length,1,'confirmed request not replayed');
 h=harness();s=h.api._state;s.owner='actor-one';s.snapshot=fixture();s.selected='10';s.dialog={operation:'release',variant_id:'10',stock_qty:10,max:5,position:fixture().positions[0]};h.node('warehouse-quantity').value='1';h.node('warehouse-note').value='reconcile';h.queue.push(async()=>({error:{code:'40001',message:'stale'},status:400}));await h.api._submit();eq(s.pending,null,'server rejection clears journal');ok(h.node('warehouse-status').textContent.includes('変わりました'),'stale requests require refresh');
 h=harness();s=h.api._state;s.owner='actor-one';s.snapshot=fixture();s.snapshot.can_manage=false;s.dialog={operation:'add_pallet'};await h.api._submit();eq(h.calls.length,0,'viewer cannot submit');
 h=harness();s=h.api._state;s.owner='actor-one';s.snapshot=fixture();s.selected='10';s.dialog={operation:'release',variant_id:'10',stock_qty:10,max:5,position:fixture().positions[0]};h.node('warehouse-quantity').value='1';h.node('warehouse-note').value='test';h.ctx.sessionStorage.setItem=()=>{throw Error('blocked');};await h.api._submit();eq(h.calls.length,0,'no journal means no write');
 h=harness();s=h.api._state;s.owner='actor-one';let oldReply;h.queue.push(()=>new Promise(r=>{oldReply=r;}));const oldLoad=h.api._load();h.queue.push(async()=>({data:fixture(),status:200}));await h.api._load();oldReply({data:{...fixture(),variants:[]},status:200});await oldLoad;eq(s.snapshot.variants.length,1,'old response cannot replace fresh snapshot');
 h=harness();s=h.api._state;s.owner='actor-one';s.snapshot=fixture();s.selected='10';s.dialog={operation:'release',variant_id:'10',stock_qty:10,max:5,position:fixture().positions[0]};h.node('warehouse-quantity').value='1';h.node('warehouse-note').value='test';let authReply;h.queue.push(()=>new Promise(r=>{authReply=r;}));const authWork=h.api._submit();h.api.beforeNavigate('login');h.ctx.userProfile={id:'actor-two'};authReply({data:{request_id:'ignored'},status:200});await authWork;eq(s.snapshot,null,'logout clears stock view');ok(h.storage.has('dcats-warehouse-pending-v1:actor-one'),'old owner journal preserved');eq(s.owner,'','old callback cannot rebind account');

 h=harness();s=h.api._state;s.owner='actor-one';s.snapshot=fixture();s.selected='10';s.snapshot.variants[0].needs_recount=true;s.snapshot.positions[0].needs_recount=true;h.api._render();ok(h.node('warehouse-content').innerHTML.includes('要実数確認'),'unverified quantities visibly identified');
 h.api._openDialog('allocate');eq(s.dialog,null,'unverified quantities cannot be allocated');h.api._openDialog('transfer',s.snapshot.positions[0].id);eq(s.dialog,null,'unverified quantities cannot transfer');
 h.api._openDialog('recount',s.snapshot.positions[0].id);eq(s.dialog.operation,'recount','physical count action remains available');
 h.node('warehouse-quantity').value='-1';h.node('warehouse-note').value='physical count';await h.api._submit();eq(h.calls.length,0,'negative physical count rejected');
 h.node('warehouse-quantity').value='0';h.queue.push(async(name,args)=>({data:{request_id:args.p_request_id},status:200}));await h.api._submit();eq(h.calls[0].args.p_payload.operation,'recount','physical count uses atomic RPC');eq(h.calls[0].args.p_payload.quantity,0,'zero physical count permitted');ok(!Object.prototype.hasOwnProperty.call(h.calls[0].args.p_payload,'new_stock_qty'),'physical count never supplies canonical stock replacement');
 h=harness();s=h.api._state;s.owner='actor-one';s.snapshot=fixture();s.selected='10';s.snapshot.can_manage=false;s.snapshot.variants[0].needs_recount=true;h.api._render();ok(!h.node('warehouse-content').innerHTML.includes('data-wh-recount'),'viewer cannot confirm physical quantities');
 const app=fs.readFileSync(path.resolve(__dirname,'../app.js'),'utf8'),html=fs.readFileSync(path.resolve(__dirname,'../index.html'),'utf8'),build=fs.readFileSync(path.resolve(__dirname,'build-static-site.js'),'utf8');ok(app.includes('DcatsWarehouseStock.beforeNavigate(id)'),'navigation hook');ok(html.includes('id="btn-warehouse-stock-open"'),'inventory entry');for(const file of ['warehouse-stock.js','warehouse-stock.css'])ok(build.includes('"'+file+'"'),'deploy '+file);ok(!/\sstyle=|\sonclick=/.test(source),'strict CSP no inline handlers');

 for(const operation of ['allocate','transfer','release','recount'])for(const note of ['', '   ', ' memo ']){
  h=harness();s=h.api._state;s.owner='actor-one';s.snapshot=fixture();s.selected='10';h.api._openDialog(operation,operation==='allocate'?null:fixture().positions[0].id);
  ok(!/id="warehouse-note"[^>]*required/.test(h.node('warehouse-dialog').innerHTML),'reason field optional '+operation);
  h.node('warehouse-quantity').value=operation==='recount'?'0':'1';h.node('warehouse-note').value=note;h.node('warehouse-destination').value='T01-03';h.node('warehouse-source').value='';h.node('warehouse-round').value='';
  h.queue.push(async(name,args)=>({data:{request_id:args.p_request_id},status:200}));await h.api._submit();eq(h.calls[0].args.p_payload.note,note.trim(),'optional note '+operation);
 }
 const bulkResult=await require('../tests/warehouse-stock-bulk.cjs').verify(source);checks+=bulkResult.cases;
 return {passed:true,checks};
}
module.exports={run};if(require.main===module)run().then(x=>console.log(JSON.stringify(x))).catch(e=>{console.error(e);process.exitCode=1;});
