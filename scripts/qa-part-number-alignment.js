"use strict";
const fs=require('node:fs'),path=require('node:path'),http=require('node:http'),assert=require('node:assert/strict'),acorn=require('acorn');
const root=path.resolve(__dirname,'..');
function fixtureFiles(){
 const app=fs.readFileSync(path.join(root,'app.js'),'utf8'),ast=acorn.parse(app,{ecmaVersion:2022});
 const fn=(name,source=app,syntax=ast)=>{let found;function visit(n){if(!n||typeof n!=='object'||found)return;if(n.type==='FunctionDeclaration'&&n.id.name===name){found=n;return;}for(const v of Object.values(n)){if(Array.isArray(v))v.forEach(visit);else if(v&&typeof v==='object')visit(v);}}visit(syntax);assert(found,name);return source.slice(found.start,found.end);};
 const dict=ast.body.find(n=>n.type==='VariableDeclaration'&&n.declarations.some(d=>d.id.name==='TRANSLATIONS'));assert(dict);
 const script=app.slice(dict.start,dict.end)+'\n'+['renderProductMasterDetailHtml','renderGltekPartNumberRow','renderAcPartRows'].map(name=>fn(name)).join('\n')+'\n'+String.raw`
 const params=new URLSearchParams(location.search),qaScreen=params.get('screen')||'sales',qaCategory=params.get('category')||'ac_compressor';
 function t(k){return TRANSLATIONS.ja[k]||k}
 function esc(v){return String(v==null?'':v).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));}
 function productDkdId(p){return p.dkd_shohin_id}
 function renderCatalogVehicleSummaryHtml(){return ''}function renderSpecPlaceholderRows(){return ''}
 const p={dkd_shohin_id:1,category_code:qaCategory,genuine_part_number:'88310-16060',genuine_body_part_number:'88320-16070, 88320-16071, 88320-16140',genuine_clutch_part_number:'88410-12300, 88410-16020, 88410-16021',genuine_part_number_2:'88320-16070, 88320-16071, 88320-16140',manufacturer:'DENSO',manufacturer_part_number:'447280-1230, 447280-1240',manufacturer_body_part_number:'447220-1230',manufacturer_clutch_part_number:'',gltek_part_number:'GL-12345'};
 const salesRows=qaCategory==='ac_compressor'?[['f_genuine_assy_pn',p.genuine_part_number],['f_genuine_body_pn',p.genuine_body_part_number],['f_genuine_clutch_pn',p.genuine_clutch_part_number]]:[['f_genuine_pn',p.genuine_part_number],['f_genuine_pn2',p.genuine_part_number_2]];
 const action="<button type='button' class='btn-sm-edit detail-inline-action' id='qa-components'>構成部品</button>";
 const sales="<div class='detail-main-grid'><div class='detail-column'><div class='ac-part-grid'>"+renderAcPartRows(salesRows)+renderGltekPartNumberRow(p)+"</div></div><div class='detail-column'><div class='ac-part-grid'>"+renderAcPartRows([['f_mfr_pn',p.manufacturer_part_number,action],['f_mfr_body_pn',p.manufacturer_body_part_number],['f_mfr_clutch_pn','']])+"</div></div></div>";
 document.getElementById('qa-host').innerHTML="<section id='"+(qaScreen==='sales'?'screen-search':'screen-production-search')+"' class='screen dcats-ui-screen active'><h1>"+(qaScreen==='sales'?'販売管理':'製造管理')+" 品番表示</h1>"+(qaScreen==='sales'?sales:renderProductMasterDetailHtml(p))+"<p id='qa-action-result'></p></section>";
 document.getElementById('qa-components')?.addEventListener('click',()=>{document.getElementById('qa-action-result').textContent='構成部品表示';});
 window.qaReady=true;
 `;
 const preview=fs.readFileSync(path.join(root,'assets/recycle-karte/preview.js'),'utf8');
 const previewAst=acorn.parse(preview,{ecmaVersion:'latest'});
 const numberScript=[fn('renderKikanPartsList'),fn('renderKikanStockHtml'),fn('element',preview,previewAst),fn('renderSidebarRow',preview,previewAst)].join('\n')+String.raw`
 const salesKikanTargetWraps = wrap => [wrap], filterSalesVisibleProducts = rows => rows;
 const compareKikanParts = () => 0, esc = String, t = k => ({f_genuine_pn:'純正品番', f_mfr_pn:'メーカー品番', btn_search:'検索',product_kind_stock:'区分別在庫'}[k] || k);
 const productKindLabel = kind => kind === 'rebuilt' ? 'リビルト' : '社外新品';
 const kikanStockQtyText = (_product, kind) => kind === 'rebuilt' ? '12' : '3';
 const openProductByDkdId = id => document.body.dataset.selected = String(id);
 renderKikanPartsList(['LR250-707','LONG-MAKER-012345678901234567890123456789'].map((pn,i) => ({
   id:i+1, genuine_part_number:'8-98029-887-2', manufacturer_part_number:pn, manufacturer:'TEST'
 })),0,null,document.querySelector('.sales-basic-compatible-wrap'));
 const sidebarRows=document.querySelector('.recycle-karte-sidebar-table tbody');
 const tr=k=>k, button=()=>element('button',{text:'詳細'});
 renderSidebarRow({}, {karte_number:'00000-000000000022',oe_part_number:'8-98029-887-2',maker_part_number:'LR250-707'});
`;
 return {'/numbers':"<!doctype html><html lang=\"ja\"><meta charset=\"utf-8\"><meta name=\"viewport\" content=\"width=device-width,initial-scale=1\"><link rel=\"stylesheet\" href=\"/styles.css\"><link rel=\"stylesheet\" href=\"/preview.css\"><main id=\"screen-search\" class=\"screen active\"><section id=\"qa-number-panels\"><section class=\"sales-basic-compatible\"><div class=\"sales-basic-compatible-wrap\"></div></section><section class=\"recycle-karte-sidebar\"><div class=\"recycle-karte-sidebar-scroll\"><table class=\"recycle-karte-sidebar-table\"><thead><tr><th>カルテNo</th><th>純正品番</th><th>メーカー品番</th><th>詳細</th></tr></thead><tbody></tbody></table></div></section></section></main><script src=\"/numbers.js\"></script></html>",'/numbers.js':numberScript,'/preview.css':fs.readFileSync(path.join(root,'assets/recycle-karte/preview.css')),'/qa.js':script,'/styles.css':fs.readFileSync(path.join(root,'styles.css')),'/qa.css':"body{background:#fff}#qa-host{max-width:840px;padding:12px;margin:auto}h1{font-size:16px;margin-bottom:14px}#qa-host.inherit-right{text-align:right}",'/':'<!doctype html><html lang="ja"><meta charset="utf-8"><link rel="stylesheet" href="/styles.css"><link rel="stylesheet" href="/qa.css"><div id="qa-host"></div><script src="/qa.js"></script></html>'};
}
async function verifySalesNumberRows(page, origin, out) {
  for (const [width, height, panelWidth] of [[1366,768,610],[1280,600,420],[390,640,341],[320,568,285]]) {
    await page.setViewportSize({width,height});
    await page.goto(origin + '/numbers');
    const result = await page.evaluate(panelWidth => {
      const host = document.querySelector('#qa-number-panels');
      host.style.width = panelWidth + 'px';
      const rows = document.querySelectorAll('.kikan-other');
      const cell = document.querySelector('.recycle-karte-oe-number');
      const range = document.createRange();
      range.selectNodeContents(cell);
      const ordinary = Array.from(rows[0].querySelectorAll('.kikan-pn'), node => {
        range.selectNodeContents(node);
        return range.getClientRects().length;
      });
      range.selectNodeContents(cell);
      const numbers = Array.from(rows, row => {
        const [oe, maker] = Array.from(row.querySelectorAll('.kikan-pn'), n => n.getBoundingClientRect());
        return [maker.top - oe.top, maker.left >= oe.right];
      });
      const first = rows[0];
      const [oe, maker, stock, search] = Array.from(first.cells, cell => cell.getBoundingClientRect());
      const button = first.querySelector('button').getBoundingClientRect();
      const stockTop = first.querySelector('.kikan-stock-list').getBoundingClientRect().top;
      const numberTop = first.querySelector('.kikan-pn').getBoundingClientRect().top;
      const compact = first.offsetHeight <= 42 && maker.left >= oe.right - 1 &&
        stock.left >= maker.right - 1 && search.left >= stock.right - 1 &&
        Math.abs(stockTop - numberTop) <= 2 && Math.abs(button.top - numberTop) <= 2;
      return {compact, rowHeight:first.offsetHeight, stockTop, numberTop, buttonTop:button.top, panelWidth, bounds:Array.from(document.querySelectorAll('body *')).filter(n=>n.getBoundingClientRect().right>innerWidth+1).map(n=>[n.tagName,n.className,n.getBoundingClientRect().right]).slice(0,10), numbers, ordinary, oe:cell.textContent, lines:range.getClientRects().length,
        overflow:[document.documentElement,host,...host.querySelectorAll('[class$="-scroll"],.sales-basic-compatible-wrap')]
          .map(el => el.scrollWidth - el.clientWidth)};
    }, panelWidth);
    assert.equal(result.oe,'8-98029-887-2');
    assert.ok(result.compact,JSON.stringify(result));
    assert.equal(result.lines,1);
    assert.deepEqual(result.ordinary,[1,1]);
    assert.deepEqual(result.numbers,[[0,true],[0,true]]);
    assert.ok(result.overflow.every(px => px <= 1), JSON.stringify(result));
    await page.locator('.kikan-search-btn').first().click();
    assert.equal(await page.locator('body').getAttribute('data-selected'),'1');
    await page.screenshot({path:path.join(out,'sales-number-rows-'+width+'.png')});
  }
 }
async function main(){
 const {chromium}=require(process.env.WARRANTY_PLAYWRIGHT_MODULE||'playwright');
 const out=path.join(process.env.WARRANTY_QA_OUTPUT||path.join(root,'outputs'),'part-number-alignment');fs.mkdirSync(out,{recursive:true});
 const files=fixtureFiles(),server=http.createServer((req,res)=>{const p=new URL(req.url,'http://localhost').pathname;if(!Object.hasOwn(files,p)){res.writeHead(404);res.end();return;}res.setHeader('Content-Type',p.endsWith('.js')?'application/javascript':p.endsWith('.css')?'text/css':'text/html');res.end(files[p]);});
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));let browser;const results=[];
 try{browser=await chromium.launch({headless:true});const page=await browser.newPage();const errors=[];page.on('pageerror',e=>errors.push(String(e)));
 for(const screen of ['sales','production'])for(const width of [1280,390,320])for(const category of ['ac_compressor','alternator']){
  await page.setViewportSize({width,height:900});await page.goto('http://127.0.0.1:'+server.address().port+'/?screen='+screen+'&category='+category);await page.waitForFunction(()=>window.qaReady===true);
  for(const inherited of [false,true]){await page.evaluate(v=>document.getElementById('qa-host').classList.toggle('inherit-right',v),inherited);
   const cells=await page.locator('.ac-part-value').evaluateAll(nodes=>nodes.map(n=>{const s=n.querySelector('.ac-part-value-text'),r=n.getBoundingClientRect(),p=getComputedStyle(n),range=document.createRange();range.selectNodeContents(s);const text=range.getClientRects()[0],button=n.querySelector('button'),b=button?.getBoundingClientRect();return {text:s.textContent,align:getComputedStyle(s).textAlign,start:text?text.x-(r.x+parseFloat(p.paddingLeft)):0,rightOverflow:Math.max(0,s.getBoundingClientRect().right-r.right),buttonOverlaps:!!b&&s.getBoundingClientRect().right>b.x+.6,missing:s.textContent==='-'};}));
   assert(cells.length>=5);for(const c of cells){assert.equal(c.align,'left',JSON.stringify(c));assert(Math.abs(c.start)<1,JSON.stringify(c));assert(c.rightOverflow<1,JSON.stringify(c));assert(!c.buttonOverlaps,JSON.stringify(c));}
   results.push({screen,width,category,inheritedRight:inherited,cells:cells.length,passed:true});
  }
  await page.evaluate(()=>document.getElementById('qa-host').classList.remove('inherit-right'));
  if(screen==='sales'){await page.locator('#qa-components').click();assert.equal(await page.locator('#qa-action-result').textContent(),'構成部品表示');}
  await page.screenshot({path:path.join(out,screen+'-'+width+'-'+category+'.png'),fullPage:true});
 }
 await verifySearchInputs(page);
 await verifySalesNumberRows(page,'http://127.0.0.1:'+server.address().port,out);
 assert.deepEqual(errors,[]);fs.writeFileSync(path.join(out,'result.json'),JSON.stringify({scenarios:results.length,results,errors},null,2));console.log('Part-number alignment browser QA: '+results.length+' scenarios passed (sales/production, PC/mobile, AC/standard, inherited alignment, component action).');
 }finally{if(browser)await browser.close();await new Promise(resolve=>server.close(resolve));}
}
async function verifySearchInputs(page) {
 const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
 const app = fs.readFileSync(path.join(root, 'app.js'), 'utf8');
 const inputs = html.match(/<input [^>]*id="(?:production-)?q"[^>]*>/g);
 assert.equal(inputs.length, 2);
 const karte = fs.readFileSync(path.join(root, 'assets/recycle-karte/preview.js'), 'utf8');
 const element = karte.slice(karte.indexOf('function element('), karte.indexOf('function button('));
 const createInput = karte.slice(karte.indexOf('const input = element("input", {id:"recycle-karte-number"'), karte.indexOf('const submit = button("submit"'));
 const lookup = karte.slice(karte.indexOf('function normalizeNumber('), karte.indexOf('function selectedKarteNumbers('));
 const fixture = [element, 'const tr = key => key;', createInput, 'document.body.append(input);', lookup].join('\n');
 const normalize = app.match(/function normalizeAsciiWidth\([^]*?\n}/)[0];
 const start = app.indexOf('function bindPartSearchWidth(');
 const end = app.indexOf('document.getElementById("q").addEventListener("input"', start);
 assert(start >= 0 && end > start);
 for (const width of [1366, 390]) {
  await page.setViewportSize({width, height: 768});
  await page.goto('about:blank');
  await page.setContent('<meta charset="utf-8"><button>Start</button>' + inputs.join(''));
  await page.addScriptTag({content: normalize + '\n' + app.slice(start, end)});
  await page.addScriptTag({content: fixture});
  await page.locator('button').focus();
  for (const id of ['q', 'production-q', 'recycle-karte-number']) {
   const field = page.locator('#' + id);
   await field.evaluate(el => { el.value = 'Ａ１'; });
   await page.keyboard.press('Tab');
   assert.equal(await field.evaluate(el => document.activeElement === el && el.inputMode === 'url' && el.enterKeyHint === 'search'), true);
   assert.equal(await field.inputValue(), 'A1');
   await field.fill('品番Ａｂ－１２');
   assert.equal(await field.inputValue(), '品番Ab-12');
   const state = await field.evaluate(el => {
    el.dispatchEvent(new CompositionEvent('compositionstart'));
    el.value = 'Ａ３-B';
    el.setSelectionRange(2, 2);
    el.dispatchEvent(new InputEvent('input', {isComposing:true}));
    const during = el.value;
    el.dispatchEvent(new CompositionEvent('compositionend'));
    return [during, el.value, el.selectionStart];
   });
   assert.deepEqual(state, ['Ａ３-B', 'A3-B', 2]);
   if (id === 'recycle-karte-number') {
    for (const [typed, shown] of [['２２', '22'], ['０００００－００００００００００２２', '00000-000000000022']]) {
     await field.fill(typed);
     assert.equal(await field.inputValue(), shown);
     assert.equal(await field.evaluate(el => normalizeLookupNumber(el.value)), '00000-000000000022');
    }
   }
  }
 }
}
if(require.main===module)main().catch(e=>{console.error(e);process.exitCode=1});
module.exports={fixtureFiles};
