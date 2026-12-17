"use strict";

const fs = require("node:fs");
const path = require("node:path");
const http = require("node:http");
const assert = require("node:assert/strict");
const acorn = require("acorn");
const root = path.resolve(__dirname, "..");

function fixtureFiles() {
  const app = fs.readFileSync(path.join(root, "app.js"), "utf8");
  const html = fs.readFileSync(path.join(root, "index.html"), "utf8");
  const ast = acorn.parse(app, { ecmaVersion: 2022 });
  const fn = (name) => {
    const n = ast.body.find((n) => n.type === "FunctionDeclaration" && n.id.name === name);
    assert(n, name);
    return app.slice(n.start, n.end);
  };
  const translations = ast.body.find((n) => n.type === "VariableDeclaration" && n.declarations.some((d) => d.id.name === "TRANSLATIONS"));
  const start = html.indexOf('<div id="screen-finished-label-mgmt"');
  const end = html.indexOf("\n<!--", start);
  assert(start > 0 && end > start);
  const screen = html.slice(start, end).replace('id="screen-finished-label-mgmt" class="screen"', 'id="screen-finished-label-mgmt" class="screen active"');
  const script = app.slice(translations.start, translations.end) + "\n" + [
    "saveFinishedLabelIssue", "readFinishedLabelRecord", "finishedLabelValue", "setFinishedLabelValue",
    "resetFinishedLabelForm", "setFinishedLabelPrintMode", "renderFinishedLabelStockOption", "finishedLabelSkipStock", "userCompanyCode", "renderFinishedLabelIssuedResult", "openFinishedLabelPrintPreview", "buildFinishedLabelPrintHtml",
    "finishedProductSerialQrDataUrl", "buildFinishedLabelMarkup", "finishedLabelOutputText"
  ].map(fn).join("\n") + "\n" + String.raw`
var qaLang = new URLSearchParams(location.search).get('lang') || 'ja';
var qaCompany = new URLSearchParams(location.search).get('company') || 'daiko';
var currentUser = {id:'synthetic-label-user'}, userProfile = {company_code:qaCompany}, finishedLabelPrintMode = 'product';
var currentLang = qaLang, APP_VERSION = 'synthetic', qaMode = 'success', qaCalls = [], qaAlerts = [], qaNotices = [], qaHistory = 0, qaPrints = 0, qaLogs = [];
var finishedLabelComponentsLoading = false, finishedLabelComponentError = '', finishedLabelLastIssuedRecord = null, finishedLabelSelectedHistoryId = null, finishedLabelLastQueuedJob = null;
var finishedLabelSelectedProduct = { dkd_shohin_id: 1, gltek_part_number: 'G0102-10056' };
function t(k) { return TRANSLATIONS[qaLang][k] || TRANSLATIONS.ja[k] || k; }
function tf(k, values) { return t(k).replace(/\{(\w+)\}/g, (_, key) => values[key]); }
function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c])); }
function canEditFinishedLabelMgmt() { return qaMode !== 'denied'; }
function finishedLabelUsesRemotePrintQueue() { return qaMode.startsWith('remote'); }
function selectedFinishedLabelVariant() { return {product_variant_id: 10, product_kind: 'rebuilt'}; }
function productDkdId(p) { return p.dkd_shohin_id; }
function normalizeProductKind(k) { return k; }
function finishedLabelCategoryForProduct() { return 'starter'; }
function specNumberText() { return ''; }
function readFinishedLabelComponents() { return [{component_id: 21, quantity: 1}]; }
function updateFinishedLabelQrPayload() {}
function updateFinishedLabelSaveButton() { document.getElementById('btn-finished-label-save').disabled = false; }
function renderFinishedLabelLayoutPreview() {}
function renderFinishedBoxLabelLayoutPreview() {}
function setFinishedBoxLabelPrintButton() {}
function renderFinishedLabelHistory() {}
function renderFinishedLabelMobilePrintRule() {}
function isFinishedLabelMobilePrintClient() { return false; }
async function writeLog(...args) { qaLogs.push(args); }
async function loadFinishedLabelHistory() { qaHistory++; }
function showDcatsAutoNotice(message) { qaNotices.push(message); }
function finishedLabelMobilePrintErrorText(e) { return e.message; }
function printFinishedLabelWindowWhenReady() { qaPrints++; }
window.alert = message => qaAlerts.push(message);
window.open = () => qaMode === 'blocked' ? null : ({closed:false,qaHtml:'',close(){this.closed=true;},document:{open(){},write(text){if(qaMode==='print-error' && text.includes("<main class='serial-labels'>"))throw new Error('synthetic print error');window.qaPrintedHtml=text;},close(){}}});
var sb = { async rpc(name, args) {
  qaCalls.push({name,args});
  if (qaMode === 'delayed') await new Promise(resolve => window.qaResolveIssue = resolve);
  if (qaMode === 'issue-error') return {error:{message:'synthetic issuance error'}};
  if (qaMode === 'missing-rpc') return {error:{message:'synthetic stock-option RPC not deployed'}};
  return {data:{stock_posted:name!=='issue_finished_product_serials_with_stock_option',issue_id:91,issue_code:'FB2026-0000091',quantity:args.target_quantity,stock_qty_after:args.target_quantity,units:Array.from({length:args.target_quantity},(_,i)=>({manufacturing_serial:'M2026-'+String(i+1).padStart(7,'0'),gltek_part_number:'G0102-10056'}))}};
}};
async function enqueueAndWaitForFinishedLabelPrint(record,target,eventType,reason) {
  window.qaQueue = {record,target,eventType,reason};
  if (qaMode === 'remote-error' || qaMode === 'remote-pending') { var e = new Error('synthetic print queue error');e.finishedLabelPrintPending=qaMode==='remote-pending';throw e; }
  return {job_id:7,status:'sent'};
}
document.getElementById('finished-label-mode-hub').hidden = true;
document.getElementById('finished-label-workspace').hidden = false;
document.querySelectorAll('[data-finished-label-box-only]').forEach(e=>e.hidden=true);
document.getElementById('finished-label-print-station').hidden = true;
document.querySelectorAll('[data-i18n]').forEach(e=>e.textContent=t(e.dataset.i18n));
document.getElementById('btn-finished-label-save').addEventListener('click',()=>{window.qaSaving=saveFinishedLabelIssue();});
document.getElementById('btn-finished-label-clear').addEventListener('click',()=>resetFinishedLabelForm(finishedLabelSelectedProduct,null));
renderFinishedLabelStockOption(true);
window.qaReady = true;
`;
  return {
    "/": { type: "text/html; charset=utf-8", body: '<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/styles.css"></head><body>' + screen + '<script src="/vendor/qrcode.min.js"></script><script src="/fixture.js"></script></body></html>' },
    "/vendor/qrcode.min.js": { type: "application/javascript", body: fs.readFileSync(path.join(root, "vendor/qrcode.min.js")) },
    "/fixture.js": { type: "application/javascript; charset=utf-8", body: script },
    "/styles.css": { type: "text/css", body: fs.readFileSync(path.join(root, "styles.css")) },
    "/print.css": { type: "text/css", body: fs.readFileSync(path.join(root, "print.css")) }
  };
}


async function verifySerialLabelGeometry(browser, base, out) {
  const page = await browser.newPage();
  try {
    await page.goto(base);
    const labels = await page.evaluate(() => ["G0102-10056", "W".repeat(24)].map((part, i) =>
      buildFinishedLabelMarkup("M2026-000000" + (i + 1), part)).join(""));
    await page.setContent('<link rel="stylesheet" href="' + base + '/print.css"><main class="serial-labels">' + labels + '</main>');
    await page.emulateMedia({ media: "print" });
    const sizes = await page.locator(".serial-label").evaluateAll(nodes => nodes.map(node => {
      const rect = selector => node.querySelector(selector).getBoundingClientRect();
      const frame = node.getBoundingClientRect(), qr = rect(".serial-label-qr");
      const copy = rect(".serial-label-copy"), id = rect(".serial-label-head span");
      const product = node.querySelector(".serial-label-product");
      return { shift: new DOMMatrix(getComputedStyle(node).transform).m42, height: frame.height,
        left: qr.left - frame.left, gap: copy.left - qr.right, qr: qr.width,
        right: frame.right - id.right, bottom: frame.bottom - Math.max(copy.bottom, qr.bottom),
        fits: product.scrollWidth <= product.clientWidth + 1 };
    }));
    for (const size of sizes) {
      const mm = 96 / 25.4;
      assert(Math.abs(size.shift - 2.5 * mm) < 0.1);
      assert(Math.abs(size.height + size.shift - 20 * mm) < 0.1);
      assert(size.left >= 2.95 * mm && size.gap >= 2.45 * mm);
      assert(Math.abs(size.qr - 11.9 * mm) < 0.1);
      assert(size.right > 0 && size.bottom >= 0 && size.fits);
    }
    const pdf = await page.pdf({ path: path.join(out, "finished-serial-labels.pdf"), preferCSSPageSize: true });
    assert.equal((pdf.toString("latin1").match(/\/Type\s*\/Page\b/g) || []).length, 2);
    const boxes = [...pdf.toString("latin1").matchAll(/\/MediaBox\s*\[0 0 ([\d.]+) ([\d.]+)\]/g)];
    assert.equal(boxes.length, 2);
    for (const [, width, height] of boxes) {
      assert(Math.abs(width * 25.4 / 72 - 45) < 0.3 && Math.abs(height * 25.4 / 72 - 20) < 0.3);
    }
    await page.screenshot({ path: path.join(out, "finished-serial-labels.png") });
  } finally {
    await page.close();
  }
}

async function run() {
  const { chromium } = require(process.env.WARRANTY_PLAYWRIGHT_MODULE || "playwright");
  const out = process.env.WARRANTY_QA_OUTPUT || path.join(root, "outputs/finished-label-print-qa");
  fs.mkdirSync(out, { recursive: true });
  const files = fixtureFiles(), results = [];
  const server = http.createServer((req, res) => {
    const file = files[new URL(req.url, "http://localhost").pathname];
    res.writeHead(file ? 200 : 404, { "Content-Type": file ? file.type : "text/plain", "Content-Security-Policy": "default-src 'self'; script-src 'self'; style-src 'self'; connect-src 'none'; img-src 'self' data:" });
    res.end(file ? file.body : "");
  });
  let browser;
  try {
    await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
    browser = await chromium.launch({ headless: true });
    const base = "http://127.0.0.1:" + server.address().port;
    await verifySerialLabelGeometry(browser, base, out);
    for (const [width, height] of [[1440,900],[1280,720],[1024,768],[390,844],[320,640]]) {
      for (const lang of ["ja", "en", "zh"]) {
       for (const company of ["daiko", "gltek"]) {
        const p = await browser.newPage({ viewport: { width, height } }), errors = [];
        p.on("pageerror", e => errors.push(e.message));
        await p.goto(base + "/?lang=" + lang + "&company=" + company);
        await p.waitForFunction(() => window.qaReady);
        const quantity = p.locator("#finished-label-quantity");
        assert.equal(await quantity.inputValue(), "1");
        assert.equal(await quantity.count(), 1);
        assert.equal(await p.locator("#finished-label-stock-option").isVisible(), company === "daiko");
        assert.equal(await p.locator("#finished-label-skip-stock").isChecked(), company === "daiko");
        assert.equal(await p.locator("#finished-label-skip-stock").isDisabled(), company !== "daiko");
        for (const selector of ["#finished-label-quantity", "#btn-finished-label-save"]) {
          const b = await p.locator(selector).boundingBox();
          assert(b && b.x >= 0 && b.y >= 0 && b.x+b.width <= width && b.y+b.height <= height, `${selector} outside initial viewport ${width}/${lang}: ${JSON.stringify(b)}`);
        }
        assert.equal(await p.evaluate(() => document.getElementById('finished-label-quantity').labels.length), 1);
        if (lang === "ja") await p.screenshot({path:path.join(out,`finished-label-${company}-${width}.png`),fullPage:false});
        await quantity.focus();await quantity.press("ArrowUp");assert.equal(await quantity.inputValue(), "2");
        await quantity.fill("3");await p.locator("#btn-finished-label-save").click();
        await p.evaluate(() => qaSaving);
        assert.equal(await p.evaluate(() => qaCalls.length), 1);
        assert.equal(await p.evaluate(() => qaCalls[0].args.target_quantity), 3);
        assert.equal(await p.evaluate(() => qaCalls[0].name), company === "daiko" ? "issue_finished_product_serials_with_stock_option" : "issue_finished_product_serials");
        assert.equal(await p.evaluate(() => qaCalls[0].args.target_skip_stock), company === "daiko" ? true : undefined);
        assert.equal(await p.evaluate(() => finishedLabelLastIssuedRecord.stockPosted), company !== "daiko");
        const notPosted = await p.evaluate(() => t("finished_label_stock_not_posted"));
        assert.equal((await p.locator("#finished-label-issued-result").textContent()).includes(notPosted), company === "daiko");
        assert.equal(await p.evaluate(() => finishedLabelLastIssuedRecord.printCount), 1);
        assert.equal(await p.evaluate(() => finishedLabelLastIssuedRecord.units.length), 3);
        assert.equal(await p.evaluate(() => qaAlerts.length), 0);
        assert.equal(await p.evaluate(() => qaHistory), 1);
        assert.equal(await p.evaluate(() => qaLogs.length), 1);
        assert.equal(await p.evaluate(() => (qaPrintedHtml.match(/class='serial-label'/g)||[]).length), 3);
        if (company === "daiko") {
          await p.locator("#finished-label-skip-stock").uncheck();
          await p.evaluate(() => {qaLang=qaLang==='ja'?'en':'ja';currentLang=qaLang;setFinishedLabelPrintMode('product');});
          assert.equal(await p.locator("#finished-label-skip-stock").isChecked(), false, "language refresh must preserve an explicit stock-posting choice");
          await p.locator("#btn-finished-label-save").click();await p.evaluate(() => qaSaving);
          assert.equal(await p.evaluate(() => qaCalls[1].name), "issue_finished_product_serials");
          assert.equal(await p.evaluate(() => finishedLabelLastIssuedRecord.stockPosted), true);
        } else {
          await p.evaluate(() => document.getElementById("finished-label-skip-stock").checked = true);
          assert.equal(await p.evaluate(() => finishedLabelSkipStock()), false);
        }
        await p.locator("#btn-finished-label-clear").click();assert.equal(await quantity.inputValue(), "1");
        await p.evaluate(()=>resetFinishedLabelForm(finishedLabelSelectedProduct,{id:70,merged_source_count:5}));
        assert.equal(await quantity.inputValue(), "1");
        assert.equal(await p.locator("#finished-label-instruction-id").inputValue(), "70");
        assert.deepEqual(errors, []);
        await p.evaluate(() => {userProfile={company_code:"gltek"};renderFinishedLabelStockOption(false);});
        assert.equal(await p.locator("#finished-label-stock-option").isVisible(), false);
        await p.evaluate(() => {userProfile={company_code:"daiko"};renderFinishedLabelStockOption(false);});
        assert.equal(await p.locator("#finished-label-skip-stock").isChecked(), true);
        results.push({width,height,lang,company,success:true});await p.close();
       }
      }
    }
    for (const mode of ["denied","loading","component-error","issue-error","print-error","blocked","remote-success","remote-error","remote-pending","delayed","invalid","missing-rpc"]) {
      const p = await browser.newPage({viewport:{width:1280,height:720}}), errors=[];
      p.on("pageerror",e=>errors.push(e.message));await p.goto(base);await p.waitForFunction(()=>window.qaReady);
      await p.evaluate(mode=>{qaMode=mode;finishedLabelComponentsLoading=mode==='loading';finishedLabelComponentError=mode==='component-error'?'synthetic component error':'';},mode);
      if(mode==='invalid')await p.locator('#finished-label-quantity').fill('0');
      await p.locator('#btn-finished-label-save').click();
      if(mode==='delayed') {
        await p.waitForFunction(()=>!!window.qaResolveIssue);
        assert.equal(await p.locator('#btn-finished-label-save').isDisabled(),true);
        await p.evaluate(()=>document.getElementById('btn-finished-label-save').click());
        assert.equal(await p.evaluate(()=>qaCalls.length),1,'pending issuance must ignore a second activation');
        await p.evaluate(()=>qaResolveIssue());
      }
      await p.evaluate(()=>qaSaving);
      if(mode==='remote-success'||mode==='delayed')assert.equal(await p.evaluate(()=>qaAlerts.length),0);
      else assert.equal(await p.evaluate(()=>qaAlerts.length),1,mode+' must report an error');
      if(['denied','loading','component-error','blocked','invalid'].includes(mode))assert.equal(await p.evaluate(()=>qaCalls.length),0);
      if(mode.startsWith('remote')) {assert.equal(await p.evaluate(()=>qaCalls.length),1);assert.equal(await p.evaluate(()=>qaHistory),1);assert.equal(await p.evaluate(()=>qaQueue.target),'finished_product');}
      if(mode==='missing-rpc') {assert.equal(await p.evaluate(()=>qaCalls.length),1);assert.equal(await p.evaluate(()=>qaCalls[0].name),"issue_finished_product_serials_with_stock_option");assert.equal(await p.evaluate(()=>finishedLabelLastIssuedRecord),null);}
      if(mode==='remote-pending')assert.equal(await p.locator('#btn-finished-label-preview').isDisabled(),true);
      assert.deepEqual(errors,[]);results.push({mode,success:true});await p.close();
    }
    fs.writeFileSync(path.join(out,"finished-label-print-results.json"),JSON.stringify({passed:true,synthetic:true,productionWrites:0,results},null,2));
    console.log("Finished-label print browser QA passed: "+results.length+" scenarios");
  } finally {
    if(browser)await browser.close();
    await new Promise(resolve=>server.close(resolve));
  }
}
module.exports={fixtureFiles};
if(require.main===module)run().catch(e=>{console.error(e);process.exitCode=1;});
