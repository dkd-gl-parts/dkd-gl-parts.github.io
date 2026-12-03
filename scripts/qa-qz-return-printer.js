"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const https = require("node:https");
const { execFileSync } = require("node:child_process");
const acorn = require("acorn");
const root = path.resolve(__dirname, "..");
const read = file => fs.readFileSync(path.join(root, file), "utf8");
const actualQueue = "受付用 PLQ ($& USB)";
const otherQueue = "EPSON PLQ-50S（第2端末）";

function fixtures() {
  const app = read("app.js");
  const names = new Set(["browserReturnPrinterKey","browserReturnPrinterName","dismissShippingDocumentSettings","returnPrinterEditorHtml","returnPrinterSetupHtml","browserReturnPrinterRegistrationHtml",
    "returnSheetPrintMethod","shippingDocumentReturnPrintHtml","bindReturnPrinterEditor","bindBrowserReturnPrinterRegistration","returnLocalCheckCurrent","refreshReturnPrinterSetup","refreshReturnPrinterEditor","bindShippingDocumentSettingsActions","bindBrowserReturnOrientation","shippingDocumentReturnSheetForm","bindShippingDocumentReturnSheet","shippingDocumentReturnSheetNumber",
    "drawBrowserReturnSheet","openBrowserReturnSheet","salesOrderPrintJobStatusLabel","shippingReturnIssueNotice","shippingReturnHandwrittenComplete"]);
  const functions = acorn.parse(app,{ecmaVersion:"latest"}).body.filter(n => n.type==="FunctionDeclaration" && names.has(n.id.name));
  assert.equal(functions.length,names.size);
  const strings = {};
  for (const m of app.matchAll(/^    ((?:qz_|printer_pc_|browser_|shipping_sheet_|local_print_)\w+): ("(?:[^"\\]|\\.)*"),?$/gm)) {
    if (!(m[1] in strings)) strings[m[1]]=JSON.parse(m[2]);
  }
  const body = read("index.html").match(/<div class="form-overlay" id="shipping-document-settings-overlay"[\s\S]*?\n<\/div>/)[0];
  const boot = `
    const strings = ${JSON.stringify(strings)};
    function t(k){return strings[k] || k;}
    function esc(x){return String(x);}
    var currentUser={id:"sales-A"}, shippingDocumentSaving=false,returnLocalCheck=null,browserReturnWindow=null,shippingDocumentSelectedId="1";
    var order={id:1,version:3,order_number:"SYNTHETIC",status:"shipping_ready",core_return_required:true,return_waybill:{carrier_code:"sagawa_collect",handling_method:"dot_matrix"}};
    var shippingDocumentDetail=order;
    const sheet={unit:{id:18,return_code:"TEST-18",order_item:{gltek_part_number:"QA"}}};
    function canManageSalesOrders(){return !!currentUser;}
    function salesOrderDispatch(){return {id:12};}
    function returnPrinterSetupState(){return "no_response";}
    function shippingDocumentReturnSheets(){return [sheet];}
    var shippingDocumentOverlayMode="return_print";
    function prepareReturnLocalCheck(){} function openBrowserReturnTestSheet(){} function syncShippingDocumentOutboundWaybillFields(){}
    function canManageSharedSettings(){return false;}
    function closeShippingDocumentSettings(){} function loadShippingDocumentDetail(){} function setShippingDocumentMessage(){}
    function shippingWaybillPreviewData(){return {contents:"架空の長い品番 QA-012345678901234567890123456789",recipient_name:"検証用販売会社"};}
    const layout={version:3,carrier_code:"sagawa_collect",paper_width_mm:190,paper_height_mm:101,
      fields:[{key:"contents",x_mm:10,y_mm:8,width_mm:65,height_mm:12,max_lines:2,font_size_pt:9},
        {key:"recipient_name",x_mm:90,y_mm:40,width_mm:55,height_mm:9,max_lines:1,font_size_pt:10}]};
    var hold=null, confirmations=0;
    const sb={rpc:async(name,p)=>{
      if(name==="browser_sales_order_return_sheet" && !p.target_confirm) return {data:{layout}};
      if(name!=="qz_return_sheet_attempt")throw Error("Unexpected RPC "+name);
      if(p.target_action==="inspect")return {data:hold?{state:"review",attempt:hold}:{state:"idle"}};
      if(p.target_action==="reserve"){
        if(hold)return {data:{state:"review",attempt:hold}};
        hold="synthetic-attempt";return {data:{state:"reserved",attempt:hold}};
      }
      if(p.target_attempt!==hold || !hold)throw Error("Unknown attempt");
      if(p.target_action==="release"){hold=null;return {data:{state:"released"}};}
      if(p.target_action==="confirm"){hold=null;confirmations++;sheet.job={id:7,return_unit_id:18,status:"printed",return_sheet_tracking:p.target_tracking_number};return {data:{recorded:true}};}
      throw Error("Unexpected action");
    }};
    ${functions.map(n=>app.slice(n.start,n.end)).join("\n")}
    function mountSetup(){
      document.querySelector(".form-overlay").classList.add("show");
      document.getElementById("shipping-document-settings-title").textContent="このPCのプリンター登録";
      const content=document.getElementById("shipping-document-settings-content");
      content.innerHTML=returnPrinterEditorHtml(null);bindReturnPrinterEditor();
    }
    function mountOrder(){
      document.getElementById("shipping-document-settings-title").textContent="コア返却用複写伝票の印刷";
      const content=document.getElementById("shipping-document-settings-content");
      content.innerHTML=shippingDocumentReturnPrintHtml(order);
      bindShippingDocumentSettingsActions();
    }
    document.getElementById("shipping-document-settings-cancel").addEventListener("click",dismissShippingDocumentSettings);
    mountSetup();
  `;
  return { html:'<!doctype html><html lang="ja"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/styles.css"><body>'+body+'<script src="/assets/print/qz-return.js"></script><script src="/fixture.js"></script></body></html>', boot };
}

module.exports = async function verifyQz(browser, output) {
  const pw = path.dirname(require.resolve(process.env.WARRANTY_PLAYWRIGHT_MODULE || "playwright"));
  const { wsServer: WebSocketServer } = require(path.join(pw,"../playwright-core/lib/utilsBundle.js"));
  const temp = fs.mkdtempSync(path.join(os.tmpdir(),"dcats-qz-qa-"));
  const key=path.join(temp,"key.pem"),cert=path.join(temp,"cert.pem");
  // Ephemeral test server certificate for the isolated Chromium context only.
  execFileSync("openssl",["req","-x509","-newkey","rsa:2048","-nodes","-days","1","-subj","/CN=localhost","-keyout",key,"-out",cert],{stdio:"ignore"});
  const tls={key:fs.readFileSync(key),cert:fs.readFileSync(cert)};
  const headers=read("_headers");
  const mainPolicy=headers.match(/^  Content-Security-Policy: (.+)$/m)[1].trim();
  const workerPolicy=headers.match(/\/assets\/print\/qz-return-worker\.js\r?\n  ! Content-Security-Policy\r?\n  Content-Security-Policy: (.+)/)[1].trim();
  const {html,boot}=fixtures();
  const files={
    "/":["text/html",html],"/fixture.js":["text/javascript",boot],
    "/styles.css":["text/css",read("styles.css")],"/assets/print/browser-return.css":["text/css",read("assets/print/browser-return.css")],
    "/assets/print/qz-return.js":["text/javascript",read("assets/print/qz-return.js")],
    "/assets/print/qz-return-worker.js":["text/javascript",read("assets/print/qz-return-worker.js")],
    "/vendor/qz-tray-2.3.0.js":["text/javascript",read("vendor/qz-tray-2.3.0.js")]
  };
  const site=https.createServer(tls,(req,res)=>{
    const url=new URL(req.url,"https://localhost").pathname,asset=files[url];
    res.writeHead(asset?200:404,{"Content-Type":asset?asset[0]:"text/plain","Content-Security-Policy":url.endsWith("-worker.js")?workerPolicy:mainPolicy});
    res.end(asset?asset[1]:"");
  });
  const local=https.createServer(tls);
  const ws=new WebSocketServer({server:local});
  const prints=[];
  let queues=[{name:"Microsoft Print to PDF",driver:"PDF"},{name:actualQueue,driver:"EPSON PLQ-50S"}], deny=false;
  ws.on("connection",socket=>socket.on("message",value=>{
    if(String(value)==="ping")return;
    const msg=JSON.parse(String(value));
    const reply={uid:msg.uid};
    if(msg.call==="getVersion")reply.result="2.3.0";
    else if(msg.call==="printers.detail"){if(deny)reply.error="Request denied";else reply.result=queues;}
    else if(msg.call==="print"){prints.push(msg.params);reply.result=null;}
    else if(Object.hasOwn(msg,"certificate"))reply.result=null;
    else reply.error="Unexpected QZ operation "+msg.call;
    socket.send(JSON.stringify(reply));
  }));
  async function listen(server,port){await new Promise((resolve,reject)=>{server.once("error",reject);server.listen(port,"127.0.0.1",resolve);});}
  const context=await browser.newContext({ignoreHTTPSErrors:true,userAgent:"Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/141.0.0.0 Safari/537.36"});
  try {
    await listen(local,8181); await listen(site,0);
    const page=await context.newPage(), url="https://127.0.0.1:"+site.address().port+"/";
    const helpName="EPSON PLQ-50S";
    // Playwright on Linux retains Linux UA client hints unless explicitly supplied.
    await context.addInitScript(()=>Object.defineProperty(navigator,"userAgentData",{value:{platform:"Windows"}}));
    await page.goto(url);
    assert.equal(await page.locator("[data-qz-install]").getAttribute("href"),"https://qz.io/download/?os=windows");
    for(const [width,height] of [[1366,768],[1024,600],[390,640],[320,568]]){
      await page.setViewportSize({width,height});
      await page.getByRole("button",{name:"プリンターを探す"}).click();
      await page.locator("[data-qz-save]").waitFor({timeout:15000});
      assert.deepEqual(await page.locator("[data-qz-queue] option").allTextContents(),[actualQueue]);
      const fits=await page.locator("#shipping-document-settings-content").evaluate(el=>el.scrollWidth<=el.clientWidth+1 && el.scrollHeight<=el.clientHeight+1 && el.getBoundingClientRect().bottom<=innerHeight);
      assert(fits,"QZ registration fits "+width+"x"+height);
      await page.screenshot({path:path.join(output,"qz-register-"+width+".png")});
      if(width===1366){
        queues=[{name:helpName,driver:"EPSON PLQ-50S"}];
        await page.locator("[data-qz-scan]").click();
        await page.locator("[data-qz-queue] option").filter({hasText:helpName}).waitFor({state:"attached"});
        await page.locator(".qz-return-setup").screenshot({path:path.join(output,"qz-sales-printer-help.png")});
        queues=[{name:actualQueue,driver:"EPSON PLQ-50S"}];
      }
    }
    await page.locator("[data-qz-save]").click();
    await page.reload();
    assert((await page.locator("[data-qz-status]").innerText()).includes(actualQueue));
    assert.equal(await page.evaluate(()=>{currentUser.id="another";const name=DcatsQzReturn.selected();currentUser.id="sales-A";return name;}),"");
    const isolated=await page.evaluate(()=>{
      const key=browserReturnPrinterKey();
      localStorage.setItem(key,"Prior Windows printer");
      const existing=returnSheetPrintMethod("sagawa_collect");
      localStorage.setItem(key+".method","browser");
      const saved=returnSheetPrintMethod("sagawa_collect"),yamato=returnSheetPrintMethod("yamato_collect");
      currentUser.id="other-sales";
      const other=returnSheetPrintMethod("sagawa_collect");
      currentUser.id="sales-A";localStorage.removeItem(key+".method");
      return {existing,saved,yamato,other};
    });
    assert.deepEqual(isolated,{existing:"direct",saved:"browser",yamato:"direct",other:"direct"});
    // A browser-driver rotation must not rotate the registered PLQ job.
    await page.evaluate(()=>{localStorage.setItem(browserReturnPrinterKey()+".orientation","90");mountOrder();});
    const tracking=page.locator("input[name=tracking]"), submit=page.locator("#shipping-return-sheet-form button[type=submit]");
    await tracking.fill("A12345678901A");
    const entry=page.locator("#return-sheet-entry"), settings=page.locator("[data-sheet-settings]");
    const editor=page.locator("#return-printer-editor"), method=editor.locator("[data-return-print-method]");
    assert.equal(await entry.locator(".return-print-actions button").count(),1);
    assert(await editor.isHidden());
    assert.equal(await submit.innerText(),"登録して1枚印刷");
    await settings.click();
    assert(await entry.isHidden() && await editor.isVisible());
    assert.equal(await method.inputValue(),"direct");
    await page.evaluate(()=>{
      window.restoreMethodWrite=Storage.prototype.setItem;
      Storage.prototype.setItem=function(){throw Error("storage unavailable");};
    });
    await method.selectOption("browser");
    assert.equal(await method.inputValue(),"direct");
    assert(await editor.locator("[data-print-method-error]").isVisible());
    await page.evaluate(()=>{Storage.prototype.setItem=window.restoreMethodWrite;});
    await method.selectOption("browser");
    assert(await editor.locator(".return-printer-browser").isVisible());
    assert(await editor.locator(".qz-return-setup").isHidden());
    assert.equal(await page.locator("#shipping-document-settings-title").innerText(),"印刷設定");
    await page.locator("#shipping-document-settings-cancel").click();
    assert(await editor.isHidden() && await entry.isVisible());
    assert.equal(await tracking.inputValue(),"A12345678901A");
    assert.equal(await submit.innerText(),"印刷画面から印刷");
    const manualDialog=page.waitForEvent("popup");
    await submit.click();
    const manual=await manualDialog;
    await manual.getByLabel("印字の向き").waitFor();
    assert.equal(prints.length,0);
    await manual.close();
    await page.evaluate(()=>mountOrder());
    assert.equal(await submit.innerText(),"印刷画面から印刷");
    await settings.click();
    await method.selectOption("direct");
    await settings.click();
    await tracking.fill("A12345678901A");
    assert(await tracking.evaluate(input=>document.activeElement===input));
    const popup=async()=>{const opened=page.waitForEvent("popup");await submit.click();return opened;};
    const printed=await popup();
    await printed.getByRole("button",{name:"印刷できた（番号を登録）"}).waitFor({timeout:18000});
    assert.equal(prints.length,1);
    const payload=prints[0];
    assert.equal(payload.printer.name,actualQueue);assert.equal(payload.options.copies,1);
    assert.equal(payload.options.units,"mm");assert.equal(payload.options.size.width,190);assert.equal(payload.options.size.height,101);
    const png=Buffer.from(payload.data[0].data,"base64");
    assert.equal(png.readUInt32BE(16),2280);assert.equal(png.readUInt32BE(20),1212);
    const ink=await printed.evaluate(async (data)=>{
      const image=new Image();image.src="data:image/png;base64,"+data;await image.decode();
      const canvas=document.createElement("canvas");canvas.width=image.width;canvas.height=image.height;
      const ctx=canvas.getContext("2d");ctx.drawImage(image,0,0);
      const pixels=ctx.getImageData(0,0,canvas.width,canvas.height).data, counts=[0,0,0];
      for(let y=0;y<canvas.height;y++)for(let x=0;x<canvas.width;x++){
        if(pixels[(y*canvas.width+x)*4]>=100)continue;
        const mmX=x/12,mmY=y/12;
        if(mmX>=9.5 && mmX<=75.5 && mmY>=7.5 && mmY<=20.5)counts[0]++;
        else if(mmX>=89.5 && mmX<=145.5 && mmY>=39.5 && mmY<=49.5)counts[1]++;
        else counts[2]++;
      }
      return counts;
    },payload.data[0].data);
    assert(ink[0]>100 && ink[1]>100 && ink[2]===0,"All print marks stay inside the two physical boxes: "+ink);
    fs.writeFileSync(path.join(output,"qz-sagawa-sheet.png"),png);
    await printed.pdf({path:path.join(output,"qz-sagawa-sheet.pdf"),preferCSSPageSize:true,displayHeaderFooter:false});
    assert.equal(await page.evaluate(()=>confirmations),0);
    await printed.close();
    const recovered=await popup();await recovered.getByRole("button",{name:"印刷できた（番号を登録）"}).click();
    assert.equal(prints.length,1);assert.equal(await page.evaluate(()=>confirmations),1);
    await page.evaluate(()=>mountOrder());
    const feedback=page.locator("#shipping-sheet-feedback");
    assert.equal(await entry.locator(".return-print-actions button").count(),1);
    for (const [width,height] of [[1366,768],[1024,600],[390,640],[320,568]]) {
      await page.setViewportSize({width,height});
      await tracking.fill("Ａ１２３-４５６７-８９０１Ａ");
      assert.equal(await tracking.getAttribute("aria-invalid"),"true");
      assert.equal(await tracking.getAttribute("aria-describedby"),await feedback.getAttribute("id"));
      assert.match(await feedback.innerText(),/この送り状番号は印刷済みです。.*新しい用紙/);
      assert(await feedback.isVisible() && await submit.isDisabled());
      assert(await page.locator(".form-card").evaluate(el=>{
        const r=el.getBoundingClientRect();
        return r.bottom<=innerHeight+1 && r.right<=innerWidth+1 && el.scrollHeight<=el.clientHeight+1 && el.scrollWidth<=el.clientWidth+1;
      }),"Duplicate feedback fits "+width+"x"+height);
      await page.screenshot({path:path.join(output,"return-duplicate-"+width+".png")});
      await tracking.press("Enter");
      await page.locator("#shipping-return-sheet-form").evaluate(f=>f.requestSubmit());
      await tracking.fill("12345678902");
      assert(await feedback.isHidden() && await submit.isEnabled());
      assert.equal(await tracking.getAttribute("aria-invalid"),"false");
      await page.screenshot({path:path.join(output,"return-single-entry-"+width+".png")});
      if(width===1366) await page.locator("#shipping-document-settings-content").screenshot({path:path.join(output,"return-single-entry-help.png")});
      await settings.click();
      assert(await entry.isHidden() && await editor.isVisible());
      assert(await editor.evaluate(el=>[el,el.parentElement,el.closest(".form-card")].every(p=>p.scrollWidth<=p.clientWidth+1 && p.scrollHeight<=p.clientHeight+1 && p.getBoundingClientRect().bottom<=innerHeight+1)),"Settings fit "+width+"x"+height);
      await page.screenshot({path:path.join(output,"return-single-settings-"+width+".png")});
      await settings.click();
      assert.equal(await tracking.inputValue(),"12345678902");
    }
    await page.evaluate(()=>{sheet.job.status="queued";});
    await tracking.fill("12345678901");
    assert.match(await feedback.innerText(),/受付済み/);
    assert.doesNotMatch(await feedback.innerText(),/印刷済み/);
    await page.evaluate(()=>{sheet.job.status="printed";});
    assert.equal(prints.length,1);
    queues=[{name:otherQueue,driver:"EPSON PLQ-50S"}];await tracking.fill("12345678902");
    const missing=await popup();await missing.getByRole("status").filter({hasText:"見つかりません"}).waitFor();
    assert.equal(prints.length,1);await missing.close();
    deny=true;await page.evaluate(()=>mountSetup());await page.locator("[data-qz-scan]").click();
    await page.locator("[data-qz-status]").filter({hasText:"許可されません"}).waitFor();
    assert.equal(prints.length,1);
  } finally {
    await context.close();for(const socket of ws.clients)socket.terminate();ws.close();
    await Promise.all([site,local].map(s=>s.listening?new Promise(r=>s.close(r)):null));
    fs.rmSync(temp,{recursive:true,force:true});
  }
};
