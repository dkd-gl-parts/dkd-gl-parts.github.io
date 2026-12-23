"use strict";
const fs = require("node:fs");
const path = require("node:path");
const assert = require("node:assert/strict");
const acorn = require("acorn");

// Load the real renderers and the static DOM without starting authentication or any workers.
function fixtureFiles(read = name => fs.readFileSync(path.join(__dirname, "..", name), "utf8")) {
  const source = read("app.js");
  const declarations = acorn.parse(source, {ecmaVersion:"latest"}).body.filter(node => {
    if (node.type === "FunctionDeclaration") return true;
    if (node.type !== "VariableDeclaration") return false;
    return node.declarations.every(d => !d.init || ["Literal","ArrayExpression","ObjectExpression"].includes(d.init.type)
      || ["salesOrderCheckedIdsState","shippingDocumentCheckedIdsState","shippingSheetObserver","shippingDocumentTools"].includes(d.id.name));
  }).map(node => source.slice(node.start,node.end)).join("\n");
  const html = read("index.html").replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, "")
    .replace(/<link\b[^>]*>/gi, "").replace("</head>", '<link rel="stylesheet" href="/styles.css"><link rel="stylesheet" href="/recycle-orders.css"></head>')
    .replace("</body>",'<script src="/barcode.js"></script><script src="/render.js"></script><script src="/test.js"></script></body>');
  return {
    "/": ["text/html",html],
    "/render.js": ["text/javascript",declarations],
    "/test.js": ["text/javascript","(" + setup.toString() + ")();"],
    "/barcode.js": ["text/javascript",read("vendor/jsbarcode-3.12.3.all.min.js")],
    "/styles.css": ["text/css",read("styles.css")],
    "/recycle-orders.css": ["text/css",read("recycle-orders.css")],
    "/shipment-instruction-print.css": ["text/css",read("shipment-instruction-print.css")]
  };
}

function setup() {
  const params = new URLSearchParams(location.search);
  const documents = params.has("documents");
  const pickup = params.has("pickup");
  const item = {id:11, product_kind:"rebuilt", quantity:1, line_total_jpy:7100, unit_price_jpy:7100,
    core_return_required:true, genuine_part_number:params.has("long")?"TEST-1234567890-TEST-1234567890":"TEST-123",
    gltek_part_number:"SAMPLE-001", manufacturer_name:"SAMPLE", manufacturer_part_number:"012345-1234"};
  const order = {
    id:7, order_number:"000001234", customer_name:"テスト販売株式会社", status:"shipping_ready",
    core_return_required:!params.has("nocore"), return_waybill_skipped:false, ordered_at:"2026-01-20T02:00:00Z", version:4, order_source:"internal_entry",
    shipping_address:{company_name:"テスト商会",postal_code:"0000000",address_line_1:"架空町1-1",phone_number:"0000000000"},
    outbound_shipping_method:{carrier_name:"ヤマト運輸",service_name:"宅急便"},
    core_return_shipping_method:{carrier_name:"佐川急便",service_name:"飛脚宅配便"},
    return_waybill:{carrier_code:"sagawa_collect",handling_method:"dot_matrix"},
    shipping_fee_jpy:0,subtotal_jpy:7100,tax_jpy:710,total_jpy:7810,customer_pickup:pickup,
    scheduled_shipping_date:"2026-01-21",items:[item],allowed_actions:[],b2_exports:[],print_jobs:[],
    dispatch:{id:3,status:"ready",dispatch_number:"D0000000001",items:[{id:12,quantity:1,order_item:item,serials:[]}]}
  };
  if (params.has("registered")) order.return_waybill.tracking_number="123456789012";
  if (params.has("skip")) order.return_waybill_skipped=true;
  if (params.has("preparing")) order.dispatch.status="preparing";
  if (params.has("printing")) order.print_jobs.push({document_type:"return_waybill",status:"queued"});
  if (params.has("shipped")) order.status="shipped";
  if (params.has("handwritten")) order.return_waybill.handling_method="handwritten";
  Object.assign(window, {
    shippingSheetObserver:null,salesOrderRevisionHistoryHtml:()=>"",currentUser:{id:"test"}, canManageSalesOrders:()=>true,canManageFinishedProductShipping:()=>true,
    salesOrderCanRevise:()=>true,openSalesOrderRevisionEditor:()=>{},salesOrderCanStartClaim:()=>false,
    isSystemAdmin:()=>false,renderSalesOrderList:()=>{},renderShippingDocumentList:()=>{},
    salesOrderRows:[order],shippingDocumentRows:[order],salesOrderDetail:order,shippingDocumentDetail:order,
    shippingDocumentSelectedId:order.id,salesOrderSelectedId:order.id,
    salesOrderDashboardRows:[order],renderSalesOrderDashboard:()=>{},
    enterFinishedProductShipping:({order:current,pickupHandover})=>{
      window.openedOrder=current;
      window.finishedShipmentOrderContext=current;
      document.getElementById("finished-shipment-shipped-on").value="2026-01-21";
      if (params.has("handover") && pickupHandover) {
        for (const el of document.querySelectorAll(".screen")) el.classList.remove("active");
        const shipping=document.getElementById("screen-finished-product-shipping");
        shipping.classList.add("active","mobile-shipment-action-active");
        shipping.insertAdjacentHTML("afterbegin","<div style='height:35px;flex:none'></div>");
        const item=current.dispatch.items[0];
        item.serials=[{manufacturing_serial:"M2026-000001"}];
        item.warranty_snapshot={warranty_months:24};
        current.dispatch.items.push({...item,serials:[{manufacturing_serial:"M2026-000002"}]});
        document.getElementById("finished-shipment-order-form").hidden=false;
        renderFinishedShipmentWarrantySummary();
        showPickupHandover(current);
      }
      updateFinishedShipmentSaveButtonState();
    },
    refreshFinishedShipmentContext:saved=>{window.finishedShipmentOrderContext=saved;},
    closeFinishedShipmentCandidates:()=>{},focusFinishedShipmentScanner:()=>{},loadFinishedShipmentHistory:async()=>{},
    calls:[],sb:{async rpc(name,args) {
      window.calls.push({name,args});
      if (params.has("failure")) throw new Error("offline");
      if (params.has("stale")) return {error:{code:"P0001",message:"再読込してください。"}};
      if (name==="confirm_sales_order_dispatch") return {data:{...window.openedOrder,status:"shipped",version:args.target_expected_version+1,dispatch:{...order.dispatch,status:"shipped"}}};
      if (name==="save_sales_order_return_waybill") return {data:{...order,version:args.target_expected_version+1,return_waybill_skipped:args.target_handling_method==="skip_print"}};
      return {data:{...order,version:args.target_expected_version+1,customer_pickup:args.target_handling_method==="customer_pickup"}};
    }}
  });
  for (const screen of document.querySelectorAll(".screen")) screen.classList.remove("active");
  const screen = document.getElementById(documents ? "screen-shipping-document-mgmt" : "screen-sales-order-mgmt");
  screen.classList.add("active");
  if (documents) { document.getElementById("shipping-document-list").insertAdjacentHTML("afterend",shippingSheetPager("shipping-list-pages")); renderShippingDocumentDetail(); }
  else renderSalesOrderDetail();
  if (!documents && params.has("reference")) {
    document.getElementById("sales-order-recycle-open").hidden=false;
    document.querySelector(".sales-order-detail-navigation").insertAdjacentHTML("beforebegin",'<section class="recycle-detail"><p><strong>Recycle+</strong> ／ Recycle+注文番号 00000 ／ カルテ番号 00000-00000000000</p></section>');
  }
  if (params.has("settings")) openShippingDocumentSettings("outbound");
  document.documentElement.dataset.ready="true";
}

async function verifyOrderPickup(browser, output) {
  const files = fixtureFiles();
  for (const [width,height] of [[1366,768],[1280,600],[390,640],[320,568]]) {
    const page = await browser.newPage({viewport:{width,height}});
    const errors = [];
    page.on("pageerror", error => errors.push(error.message));
    page.setDefaultTimeout(6000);
    page.on("dialog", dialog => dialog.accept());
    await page.route("**/*", route => {
      const file = files[new URL(route.request().url()).pathname];
      return file ? route.fulfill({contentType:file[0]+"; charset=utf-8",body:file[1]}) : route.abort();
    });
    async function open(query) {
      await page.goto("http://pickup.test/?"+query);
      assert.deepEqual(errors, []);
      assert.equal(await page.locator("html").getAttribute("data-ready"),"true");
    }
    const button = page.locator("[data-customer-pickup=order]");
    const sheetButton = page.locator("[data-customer-pickup=documents]");
    async function checkButton(el) {
      assert(await el.isVisible());
      assert(await el.evaluate(b=>b.scrollWidth<=b.clientWidth+1 && b.scrollHeight<=b.clientHeight+1 &&
        b.getBoundingClientRect().right<=innerWidth && b.getBoundingClientRect().left>=0), "pickup button "+width);
    }
    await open("long&reference");
    if (width<821) {
      const picker=page.locator(".order-small-nav select");
      for (const [value,visible] of [["bill","#sales-order-detail-products"],["delivery","#sales-order-detail-delivery .sales-order-address-destination"],["schedule","#sales-order-scheduled-shipping-date"],["info","#sales-order-detail .sales-order-progress"],["bill","[data-customer-pickup=order]"]]) {
        await picker.selectOption(value);
        assert(await page.locator(visible).isVisible(),value);
        const overflow=await page.evaluate(()=>[document.documentElement,...document.querySelectorAll("#sales-order-detail-panel-overview,.sales-order-receipt-actions,.sales-order-billing-detail-table,.sales-order-detail-nav")]
          .filter(el=>el.clientWidth && (el.scrollWidth-el.clientWidth>1 || el.scrollHeight-el.clientHeight>1))
          .map(el=>[el.id||el.className,el.scrollWidth-el.clientWidth,el.scrollHeight-el.clientHeight]));
        assert.deepEqual(overflow,[],value+" at "+width+" "+JSON.stringify(overflow));
      }
    }
    if (width===1280) {
      const toggle=page.locator(".order-schedule-toggle input");
      await toggle.check();
      assert(await page.locator("#sales-order-scheduled-shipping-date").isVisible());
      await toggle.uncheck();
      assert(await page.locator("#sales-order-detail-delivery .sales-order-address-destination").isVisible());
    }
    await checkButton(button);
    assert.equal(await button.innerText(),"当社引取");
    assert.deepEqual(await page.evaluate(()=>finishedShipmentTrackingState(salesOrderDetail)),{outboundReady:false,returnReady:false});
    await button.click();
    assert.deepEqual(errors, []);
    assert.equal(await button.innerText(),"配送に戻す");
    assert.deepEqual(await page.evaluate(()=>finishedShipmentTrackingState(salesOrderDetail)),{outboundReady:true,returnReady:false});
    assert.deepEqual(await page.evaluate(()=>calls.map(c=>[c.args.target_handling_method,c.args.target_expected_version])),[["customer_pickup",4]]);
    assert.equal(await page.locator("#sales-order-detail #sales-order-outbound-tracking").count(),0);
    await checkButton(button);

    if (width>=1180) {
      const bounds=await page.locator("#sales-order-detail-panel-overview, #sales-order-detail-products, #sales-order-detail-delivery, .sales-order-receipt-actions, #sales-order-detail-products .sales-order-billing-detail-table").evaluateAll(rows=>rows.map(el=>[el.id||el.className,el.scrollWidth-el.clientWidth,el.scrollHeight-el.clientHeight]));
      assert(bounds.length>=5 && bounds.every(([,dx,dy])=>dx<=1 && dy<=1),JSON.stringify({width,bounds}));
    }
    await page.screenshot({path:path.join(output,"pickup-order-"+width+".png"),fullPage:true});
    await button.click();
    assert.deepEqual(await page.evaluate(()=>calls.map(c=>[c.args.target_handling_method,c.args.target_expected_version])),[["customer_pickup",4],["resume_delivery",5]]);
    assert.equal(await button.innerText(),"当社引取");
    await open("documents&settings");
    await checkButton(sheetButton);
    await page.screenshot({path:path.join(output,"pickup-setting-"+width+".png")});
    await sheetButton.click();
    assert.deepEqual(errors, []);
    assert.equal(await page.evaluate(()=>shippingDocumentDetail.customer_pickup),true);
    const content = await page.locator("#shipping-document-detail").textContent();
    assert.match(content,/発送伝票不要/);
    assert.doesNotMatch(content,/B2 CSV発行/);
    assert.match(content,/コア返却/);
    await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))));
    const outbound=page.locator("#shipping-document-detail [data-document-type=outbound_waybill]");
    assert.match(await outbound.textContent(),/発送伝票不要/);
    assert.equal(await outbound.locator("[data-waybill-entry], [data-shipping-document-outbound-print], [data-shipping-document-handwritten]").count(),0);
    assert(await page.locator("#shipping-document-detail .shipping-pickup-contact").isVisible());
    await page.screenshot({path:path.join(output,"pickup-documents-"+width+".png")});
    await open("documents&pickup&long");
    const choice=page.locator("[data-shipping-document-return-skip]");
    const advance=page.locator("#shipping-document-detail [data-pickup-dispatch]");
    assert.equal(await advance.innerText(),"出荷照合へ");
    const waybill=page.locator("#shipping-document-detail [data-document-type=return_waybill]");
    async function goToWaybill() {
      for (let i=0;i<5 && !await choice.isVisible();i++) {
        const next=page.locator("#shipping-detail-pages button").last();
        if (!await next.isVisible() || !await next.isEnabled()) break;
        await next.click();
      }
      await checkButton(choice);
      const overflow=await page.evaluate(()=>[document.documentElement,...document.querySelectorAll("#screen-shipping-document-mgmt,#shipping-document-detail,#shipping-document-list,.shipping-document-required-documents,.shipping-document-required-list,[data-document-type=return_waybill],[data-document-type=return_waybill] > *")]
        .filter(el=>el.clientWidth && (el.scrollWidth-el.clientWidth>1 || el.scrollHeight-el.clientHeight>1))
        .map(el=>[el.id||el.className,el.scrollWidth-el.clientWidth,el.scrollHeight-el.clientHeight]));
      assert.deepEqual(overflow,[],"return waybill "+width+" "+JSON.stringify(overflow));
    }
    await goToWaybill();
    assert.equal(await choice.innerText(),"印刷不要");
    const before=await page.evaluate(()=>shippingDocumentPendingCount(shippingDocumentDetail));
    await page.screenshot({path:path.join(output,"return-choice-"+width+".png")});
    await choice.click();
    await goToWaybill();
    assert.equal(await choice.innerText(),"印刷する設定に戻す");
    await checkButton(advance);
    assert.equal(await advance.innerText(),"出荷確定へ");
    assert.equal(await page.evaluate(()=>shippingDocumentDetail.status),"shipping_ready");
    assert.equal(await page.evaluate(()=>calls.length),1);
    await advance.click();
    assert.deepEqual(await page.evaluate(()=>[window.openedOrder.id,window.openedOrder.version,calls.length,document.getElementById("btn-finished-shipment-save").disabled]),[7,5,1,false]);
    assert.equal(await waybill.locator("[data-waybill-entry],[data-shipping-document-return-print],[data-shipping-document-open-settings]").count(),0);
    assert.match(await waybill.innerText(),/コア返却は必要/);
    assert.match(await page.locator("#shipping-document-detail [data-document-type=core_return]").textContent(),/コア返却シート/);
    assert.deepEqual(await page.evaluate(()=>[shippingDocumentDetail.core_return_required,
      finishedShipmentTrackingState(shippingDocumentDetail),shippingDocumentPendingCount(shippingDocumentDetail),
      shippingDocumentDotMatrixOrderIds([7],"return_waybill"),shippingDocumentHandwrittenTasks([7],["return_waybill"])]),
      [true,{outboundReady:true,returnReady:true},before-1,[],[]]);
    await page.screenshot({path:path.join(output,"return-skipped-"+width+".png")});
    await choice.click();
    await goToWaybill();
    assert.equal(await choice.innerText(),"印刷不要");
    assert.deepEqual(await page.evaluate(()=>[finishedShipmentTrackingState(shippingDocumentDetail).returnReady,
      shippingDocumentPendingCount(shippingDocumentDetail),calls.map(c=>[c.name,c.args.target_handling_method,c.args.target_expected_version])]),
      [false,before,[["save_sales_order_return_waybill","skip_print",4],["save_sales_order_return_waybill","require_print",5]]]);
    if (width===1366) {
      for (const query of ["failure","stale"]) {
        await open("documents&"+query);
        await goToWaybill();
        await choice.click();
        assert(await choice.isDisabled());
        assert.deepEqual(await page.evaluate(()=>[calls.length,shippingDocumentDetail.return_waybill_skipped]),[1,false]);
      }
      for (const query of ["registered","printing","shipped","nocore"]) {
        await open("documents&"+query);
        assert.equal(await choice.count(),0);
      }
    }
    await open("pickup&skip&reference");
    const orderAdvance=page.locator("#sales-order-detail [data-pickup-dispatch]");
    await checkButton(orderAdvance);
    assert.equal(await orderAdvance.innerText(),"出荷確定へ");
    assert.match(await page.locator("#sales-order-detail .sales-order-progress").textContent(),/出荷確定待ち/);
    await orderAdvance.click();
    assert.equal(await page.evaluate(()=>calls.length),0);
    await page.evaluate(()=>saveFinishedProductShipment());
    assert.deepEqual(await page.evaluate(()=>[salesOrderDetail.status,shippingDocumentDetail.status,salesOrderDashboardRows[0].status,calls.map(x=>x.name)]),
      ["shipped","shipped","shipped",["confirm_sales_order_dispatch"]]);
    assert.equal(await orderAdvance.count(),0);
    await open("pickup&skip&handover");
    await orderAdvance.click();
    const finalButton=page.locator("#btn-finished-shipment-save");
    const finalSummary=page.locator(".pickup-handover-summary");
    await checkButton(finalButton);
    assert(await finalButton.isEnabled());
    assert.match(await finalSummary.innerText(),/000001234/);
    assert.match(await finalSummary.innerText(),/M2026-000001/);
    const handoverBounds=await page.evaluate(()=>[document.documentElement,...document.querySelectorAll("#screen-finished-product-shipping,.finished-shipment-body,.finished-shipment-shell,.finished-shipment-right,.pickup-handover-summary,#finished-shipment-order-form,.finished-label-form-grid,#finished-shipment-warranty-summary,#btn-finished-shipment-save")]
      .filter(el=>el.clientWidth && (el.scrollWidth-el.clientWidth>1 || el.scrollHeight-el.clientHeight>1))
      .map(el=>[el.id||el.className,el.scrollWidth-el.clientWidth,el.scrollHeight-el.clientHeight]));
    await page.screenshot({path:path.join(output,"handover-"+width+".png")});
    assert.deepEqual(handoverBounds,[],"pickup handover "+width+" "+JSON.stringify(handoverBounds));
    await page.locator("[data-pickup-next]").click();
    assert.match(await finalSummary.innerText(),/M2026-000002/);
    await page.locator("[data-pickup-prev]").click();
    assert.equal(await page.evaluate(()=>calls.length),0);
    await page.locator("[data-pickup-check]").click();
    assert.equal(await finalSummary.count(),0);
    assert.equal(await page.evaluate(()=>calls.length),0);
    await open("documents&pickup&preparing&skip");
    assert.equal(await advance.innerText(),"出荷照合へ");
    await open("documents&pickup&shipped");
    assert.equal(await advance.count(),0);
    for (const query of ["documents&handwritten","documents&pickup&handwritten"]) {
      await open(query);
      await goToWaybill();
      const recipient=page.locator("[data-sheet-recipient]");
      if (width<=420 && query==="documents&handwritten") {
        await checkButton(recipient);
        await recipient.click();
        const dialog=page.locator(".shipping-recipient-dialog");
        assert(await dialog.isVisible());
        assert.match(await dialog.innerText(),/架空町1-1/);
        assert(await dialog.evaluate(el=>el.scrollHeight<=el.clientHeight+1 && el.scrollWidth<=el.clientWidth+1));
        await page.screenshot({path:path.join(output,"shipping-recipient-"+width+".png")});
        await dialog.locator("button").click();
        assert(!await dialog.isVisible());
      }
      await choice.click();
      await goToWaybill();
      assert.deepEqual(await page.evaluate(()=>finishedShipmentTrackingState(shippingDocumentDetail)),{outboundReady:query.includes("pickup"),returnReady:true});
      assert.equal(await waybill.locator("[data-waybill-entry],[data-shipping-document-handwritten]").count(),0);
      await choice.click();
      await goToWaybill();
      assert.equal(await choice.innerText(),"印刷不要");
      if (width===320) await page.screenshot({path:path.join(output,"return-handwritten-"+(query.includes("pickup")?"pickup":"delivery")+".png")});
    }
    if (width===1366) {
      for (const query of ["failure","stale"]) {
        await open(query);
        await button.click();
        assert(await button.isDisabled());
        assert.deepEqual(await page.evaluate(()=>[calls.length,salesOrderDetail.customer_pickup]),[1,false]);
      }
      for (const count of [1,5]) {
        await open(count===1?"pickup":"pickup&long");
        const print = await page.evaluate(n=>{
          const order = salesOrderDetail;
          if (n===5) order.return_waybill_skipped=true;
          order.dispatch.items=Array.from({length:n},()=>order.dispatch.items[0]);
          return buildSalesOrderDispatchDocumentHtml(order);
        },count);
        await page.emulateMedia({media:"print"});
        await page.setContent(print);
        const sheets = page.locator(".dispatch-sheet");
        assert.equal(await sheets.count(),Math.ceil(count/4));
        assert.match(await page.locator(".dispatch-documents").innerText(),/当社引取・不要/);
        if (count===5) {
          assert.match(await page.locator(".dispatch-documents").innerText(),/印刷不要/);
          assert.match(await page.locator(".dispatch-documents").innerText(),/コア返却シート\s*5枚/);
          assert.match(await page.locator(".dispatch-shipping").first().innerText(),/返送用: 印刷不要/);
        }
        assert.equal(await page.locator(".dispatch-items tbody tr").count(),count);
        assert(await sheets.evaluateAll(els=>els.every(el=>{
          const rect=el.getBoundingClientRect();
          return Math.abs(rect.width-210*96/25.4)<2 && Math.abs(rect.height-297*96/25.4)<2 &&
            el.scrollHeight<=el.clientHeight+1 && el.scrollWidth<=el.clientWidth+1 &&
            el.querySelector("thead") && el.querySelector(".dispatch-shipping").innerText.includes("送り状: 不要") &&
            [...el.querySelectorAll("tr")].every(row=>row.offsetHeight>0 && row.getBoundingClientRect().bottom<=rect.bottom+1) &&
            [...el.querySelectorAll("td,th")].every(c=>c.scrollWidth<=c.clientWidth+2 && c.scrollHeight<=c.clientHeight+2);
        })), "pickup dispatch sheet fit "+count);
        const pdf=await page.pdf({preferCSSPageSize:true,path:path.join(output,"pickup-dispatch-"+count+".pdf")});
        assert.equal((pdf.toString("latin1").match(/\/Type\s*\/Page\b/g)||[]).length,Math.ceil(count/4));
        await page.screenshot({path:path.join(output,"pickup-print-"+count+".png"),fullPage:true});
        await page.emulateMedia({media:"screen"});
      }
    }
    assert.deepEqual(errors, []);
    await page.close();
  }
  console.log("Customer pickup: delivery, reversal, return waybill choice, tracking, settings, stale/unknown responses and A4 PDFs verified");
}
module.exports = {verifyOrderPickup};
