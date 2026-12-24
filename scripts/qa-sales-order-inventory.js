"use strict";
const fs=require("node:fs"),path=require("node:path"),http=require("node:http"),assert=require("node:assert/strict"),acorn=require("acorn");
const root=path.resolve(__dirname,"..");

function faxHelpFixtures(fn) {
 const read=file=>fs.readFileSync(path.join(root,file),"utf8");
 const link=read("index.html").match(/<a class="sales-order-help-link" id="sales-order-fax-help"[^>]*>[^<]*<\/a>/);
 assert(link,"The real order toolbar help link is required");
 return {
  "/feature-screens":{type:"text/html",body:read("index.html").replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi,"")},
  "/assets/help/features.html":{type:"text/html",body:read("assets/help/features.html")},
  "/assets/help/features.css":{type:"text/css",body:read("assets/help/features.css")},
  ...Object.fromEntries(fs.readdirSync(path.join(root,"assets/help/screens")).filter(name=>/\.(?:jpg|png)$/.test(name)).map(name=>[
    "/assets/help/screens/"+name, {type:name.endsWith(".png")?"image/png":"image/jpeg",body:fs.readFileSync(path.join(root,"assets/help/screens",name))}
  ])),
  "/fax-help-test":{type:"text/html",body:'<!doctype html><meta charset="utf-8">'+link[0]+read("index.html").match(/<a [^>]*data-feature-help[^>]*#search"[^>]*>[^<]*<\/a>/)[0]+'<input id="draft" aria-label="Draft"><div id="sales-order-detail"><nav class="sales-order-detail-nav"><button aria-selected="false" data-sales-order-detail-view="accounting">Accounting</button></nav></div><script src="/fax-help-test.js"></script>'},
  "/fax-help-test.js":{type:"application/javascript",body:[
   'var faxOrderHelpWindow = null;',
   fn("faxOrderHelpSection"),fn("openFaxOrderHelp"),
   'document.addEventListener("click", openFaxOrderHelp);',
   'document.querySelector(".sales-order-detail-nav button").addEventListener("click", function () { this.setAttribute("aria-selected", "true"); });'
  ].join("\n")},
  "/assets/help/fax-practice-order.html":{type:"text/html",body:read("assets/help/fax-practice-order.html")},
  "/assets/help/fax-practice-check.html":{type:"text/html",body:read("assets/help/fax-practice-check.html")},
  "/assets/help/fax-practice.css":{type:"text/css",body:read("assets/help/fax-practice.css")},
  "/vendor/supabase-js-2.115.0.js":{type:"application/javascript",body:read("vendor/supabase-js-2.115.0.js")},
  "/assets/help/fax-practice-master.js":{type:"application/javascript",body:read("assets/help/fax-practice-master.js")},
  "/assets/help/fax-practice.js":{type:"application/javascript",body:read("assets/help/fax-practice.js")},
  "/assets/help/fax-order.html":{type:"text/html",body:read("assets/help/fax-order.html")},
  "/assets/help/fax-order.css":{type:"text/css",body:read("assets/help/fax-order.css")}
 };
}
async function verifyFaxHelpWindow(browser, base) {
 const context=await browser.newContext({viewport:null});
 try {
  const work=await context.newPage();
  await work.goto(base+"/fax-help-test");
  await work.locator("#draft").fill("unsubmitted order text");
  const [help]=await Promise.all([context.waitForEvent("page"),work.locator("#sales-order-fax-help").click()]);
  await help.waitForURL("**/assets/help/fax-order.html?v=57#overview");
  const windowId=async page=>{
   const session=await context.newCDPSession(page);
   try { return (await session.send("Browser.getWindowForTarget")).windowId; }
   finally { await session.detach(); }
  };
  assert.notEqual(await windowId(work),await windowId(help),"Help must be a separate browser window");
  assert.equal(await help.evaluate(()=>window.opener===null),true);
  await work.getByRole("button",{name:"Accounting"}).click();
  await work.locator("#sales-order-fax-help").press("Enter");
  await help.waitForURL("**/assets/help/fax-order.html?v=57#export");
  const featureLink = work.locator("[data-feature-help]");
  const featureHelpUrl = await featureLink.evaluate(link => link.href);
  await featureLink.press("Enter");
  await help.waitForURL(featureHelpUrl);
  assert(await help.locator("#search").isVisible());
  assert(await help.getByText("検索すると、もう一方の入力欄が空になります。", {exact:false}).isVisible());
  assert.equal(context.pages().length,2,"Context changes must reuse the help window");
  assert.equal(await work.locator("#draft").inputValue(),"unsubmitted order text");
  assert.equal(new URL(work.url()).pathname,"/fax-help-test");
  console.log("FAX order context help QA passed: separate Chromium window, chapter reuse, original draft preserved");
 } finally { await context.close(); }
}

async function mockPracticeApi(page) {
 const host="https://jqoeqximtwfpqwzngutj.supabase.co";
 const id="00000000-0000-4000-8000-000000000001";
 const user={id,role:"authenticated",aud:"authenticated",email:"qa@example.invalid"};
 const expires=Math.floor(Date.now()/1000)+3600;
 const b64=value=>Buffer.from(JSON.stringify(value)).toString("base64url");
 const token=b64({alg:"HS256",typ:"JWT"})+"."+b64({sub:id,exp:expires,role:"authenticated"})+".fixture";
 await page.addInitScript(({user,token,expires})=>{
  localStorage.setItem("sb-jqoeqximtwfpqwzngutj-auth-token",JSON.stringify({access_token:token,refresh_token:"fixture",expires_at:expires,expires_in:3600,token_type:"bearer",user}));
 },{user,token,expires});
 const goods=[1,2,3,4].map(n=>({dkd_shohin_id:n,product_kind:"rebuilt",stock_qty:2,core_products:{category_code:"A",manufacturer_part_number:"QA-"+n,product_base_prices:[{product_kind:"rebuilt"}]}}));
 const buyer={id:47,source_code:"dcats_test",source_customer_code:"DEV-ORDER-001",customer_name:"試験用の名称",contact_name:null,is_active:true};
 let customerRows=[buyer],quotes=0;
 let allowed=true,complete=true;
 await page.context().route(host+"/**",async route=>{
  const req=route.request(),path=new URL(req.url()).pathname;
  const headers={"access-control-allow-origin":"*","access-control-allow-headers":"*","access-control-allow-methods":"GET,POST,OPTIONS"};
  if (req.method()==="OPTIONS") return route.fulfill({status:204,headers});
  let body;
  switch(path.split("/").pop()) {
   case "user": body=user;break;
   case "get_customer_order_feature_status": body={internal_management:allowed};break;
   case "sales_customers": {
    const filters=new URL(req.url()).searchParams;
    assert.equal(filters.get("source_customer_code"),"eq.DEV-ORDER-001");
    assert.equal(filters.get("source_code"),"eq.dcats_test");
    assert.equal(filters.get("is_active"),"eq.true");
    assert(!/address|postal|phone/.test(filters.get("select")));
    body=customerRows;break;
   }
   case "assy_categories": body=[{category_code:"A",label_ja:"試験商品"}];break;
   case "core_product_variants": body=complete?goods:[];break;
   case "get_customer_order_delivery_quote": body={available:true,earliest_delivery_date:"2026-12-03",requested_date_supported:true};break;
   case "preview_internal_customer_order": {
    const input=req.postDataJSON();
    assert.equal(input.target_sales_customer_id,buyer.id);
    assert.match(input.target_shipping_address.company_name,/^演習倉庫[ABC]$/);
    assert.match(input.target_shipping_address.recipient_name,/架空・出荷禁止/);
    assert.equal(input.target_shipping_address.phone_number,"000-0000-0000");
    assert(["100-0005","530-0001","460-0008"].includes(input.target_shipping_address.postal_code));
    quotes++;
    assert.equal(input.target_items.length,2);
    const items=input.target_items.map(v=>({...v,genuine_part_number:"OE-"+v.dkd_shohin_id,manufacturer_part_number:"QA-"+v.dkd_shohin_id,category_code:"A",unit_price_jpy:1000*v.dkd_shohin_id,line_total_jpy:1000*v.dkd_shohin_id*v.quantity,core_return_required:true}));
    const subtotal=items.reduce((s,v)=>s+v.line_total_jpy,0),tax=(subtotal+500)/10;
    const method={carrier_name:"試験便",service_name:"標準"};
    body={valid:true,items,subtotal_jpy:subtotal,tax_jpy:tax,shipping_fee_jpy:500,total_jpy:subtotal+tax+500,outbound_shipping_method:method,core_return_required:true,core_return_shipping_method:method};break;
   }
   default: throw Error("Unexpected training request "+path);
  }
  await route.fulfill({status:200,headers,json:body});
 });
 return {deny:()=>{allowed=false;},allow:()=>{allowed=true;},empty:()=>{complete=false;},
  customerRows:value=>{customerRows=value;},buyer,quoteCount:()=>quotes};
}

async function verifyFaxVariations(page) {
 const ref = page.locator("[data-order-number]");
 await page.locator(".sheet:visible").waitFor();
 const snapshot = async () => ({
  id: await ref.textContent(),
  ship: await page.locator('[aria-label="直送先名"]').textContent(),
  items: await page.locator('.item [aria-label^="品番"]').allTextContents(),
  lines: await page.locator("[data-line-total]").allTextContents(),
  total: await page.locator(".total strong").textContent()
 });
 await page.evaluate(() => { window.print = () => {}; });
 assert.equal(await page.locator('[aria-label="希望納期"]').textContent(),"2026/12/03");
 assert.match(await page.locator("[data-practice-karte]").textContent(),/^TR-K-/);
 assert.match(await page.locator("[data-practice-chassis]").textContent(),/^TR-DEMO-/);
 const sites = await page.evaluate(() => practiceDestinations());
 const cities = {"100-0005":"千代田区","530-0001":"大阪市北区","460-0008":"名古屋市中区"};
 assert.deepEqual(Array.from(sites,s=>s.postal_code).sort(), Object.keys(cities).sort());
 for (const site of sites) {
  const city=cities[site.postal_code];
  assert(site.address_line_1.startsWith(city));
  const street=site.address_line_1.slice(city.length);
  for (const [value,limit] of [[city,12],[street,16],[site.address_line_2,16],[site.company_name,25],[site.recipient_name,16]]) {
   assert(value && Array.from(value).length<=limit, "B2 field limit: "+site.postal_code);
  }
  assert(street.includes("架空"));assert.equal(site.recipient_name,"架空・出荷禁止");
 }
 const labels=["郵便番号","電話番号","都道府県","市区町村・町名・番地","建物名・部門","直送先名","宛名・担当者"];
 const fields=await Promise.all(labels.map(label=>page.getByLabel(label,{exact:true}).textContent()));
 const site=sites.find(s=>s.postal_code===fields[0]);
 assert.deepEqual(fields,[site.postal_code,site.phone_number,site.prefecture_name,site.address_line_1,site.address_line_2,site.company_name,site.recipient_name]);
 const before = await snapshot();
 assert(before.items.every(code=>/^OE-/.test(code)));
 await page.locator("[data-print]").click();
 assert.deepEqual(await snapshot(), before);
 await page.setViewportSize({width:320,height:568});
 for (const section of ["request", "ship", "vehicle", "items"]) {
  await page.evaluate(id => { location.hash = id; }, section);
  const size = await page.evaluate(() => [document.documentElement.scrollWidth,document.documentElement.scrollHeight]);
  assert(size[0] <= 320 && size[1] <= 569, "reprint controls fit " + section + ": " + size);
 }
 await page.evaluate(() => { location.hash = "request"; });
 await page.locator("[data-repeat]").click();
 assert.deepEqual(await snapshot(), before);
 await page.locator("[data-print]").click();
 await page.waitForFunction(id=>document.querySelector("[data-order-number]").textContent!==id,before.id);
 const after = await snapshot();
 assert.notEqual(after.id,before.id);
 assert.notEqual(after.ship,before.ship);
 assert.notDeepEqual(after.items,before.items);
 assert.equal(await page.locator('[aria-label="得意先コード"]').textContent(), "DEV-ORDER-001");
 const subtotal = after.lines.reduce((sum,s) => sum + Number(s.split("＝")[1].replace(/[^0-9]/g,"")), 0);
 assert.equal(Number(after.total.replace(/[^0-9]/g,"")), (subtotal + 500) * 11 / 10);
 assert.equal(await page.locator("[data-buyer]").textContent(),"試験用の名称");
 await page.evaluate(() => { location.hash = "items"; });
 const [sheet] = await Promise.all([
  page.context().waitForEvent("page"),
  page.getByRole("link",{name:"確認票を別に開く"}).click()
 ]);
 try {
  await sheet.locator("[data-reference]").filter({hasText:after.id}).waitFor();
  assert.equal(await sheet.locator("[data-order-number]").textContent(), after.id);
  assert.equal(await sheet.locator("[data-continued-id]").textContent(), after.id);
  assert((await sheet.locator("[data-money]").textContent()).includes(after.total.replace("合計 ","税込")));
 } finally { await sheet.close(); }
 assert.deepEqual(await snapshot(), after);
 await page.locator("[data-preview]").click();
 await page.waitForFunction(id=>document.querySelector("[data-order-number]").textContent!==id,after.id);
 assert.notEqual(await ref.textContent(),after.id);
}

async function verifyFaxPractice(browser, base, output) {
 const page = await browser.newPage();
 const api=await mockPracticeApi(page);
 try {
  for (const [form, expectedPages] of [["order", 1], ["check", 2]]) {
   await page.goto(base + "/assets/help/fax-order.html#intake");
   const name = "fax-practice-" + form;
   await page.locator('#intake a[href="' + name + '.html"]').click();
   if (form === "order") {
    await verifyFaxVariations(page);
   } else {
    await page.goto(base+"/assets/help/fax-practice-check.html#case-TR-20261126-0012345678");
    assert((await page.locator("[data-money]").textContent()).includes("税込"));
   }
   const panels = page.locator(".panel");
   const ids = await panels.evaluateAll(nodes => nodes.map(el => el.id));
   for (const viewport of [{width:1440,height:900}, {width:1280,height:600}, {width:390,height:640}, {width:320,height:568}]) {
    await page.setViewportSize(viewport);
    for (const id of ids) {
     await page.evaluate(id => { location.hash = id; }, id);
     assert.equal(await page.locator(".panel:visible").count(), 1);
     const size = await page.evaluate(() => [document.documentElement.scrollWidth, document.documentElement.scrollHeight]);
     assert(size[0] <= viewport.width && size[1] <= viewport.height + 1, name + "#" + id + ": " + size);
    }
   }
   await page.getByRole("link",{name:"前へ",exact:true}).click();
   assert.equal(new URL(page.url()).hash, "#" + ids[ids.length - 2]);
   await page.evaluate(() => { window.print = () => document.body.setAttribute("data-print-called","yes"); });
   await page.locator("[data-print]").click();
   assert.equal(await page.locator("body").getAttribute("data-print-called"), "yes");

   await page.emulateMedia({media:"print"});
   await page.setViewportSize({width:680,height:1016});
   assert.equal(await page.locator(".panel:visible").count(), ids.length);
   assert.equal(await page.locator("button:visible, nav:visible").count(), 0);
   const pdfCheck = async suffix => {
    const pdf = await page.pdf({path:path.join(output,name + suffix + ".pdf"), preferCSSPageSize:true, printBackground:true});
    const data = pdf.toString("latin1");
    assert.equal((data.match(/\/Type\s*\/Page\b/g) || []).length, expectedPages, name + suffix + " pages");
    const box = data.match(/\/MediaBox\s*\[0 0 ([\d.]+) ([\d.]+)\]/);
    assert(box && Math.abs(Number(box[1])-595)<2 && Math.abs(Number(box[2])-842)<2, "A4 portrait");
    const widthsFit = await page.locator(".panel, .editable, .item, dl > div, li").evaluateAll(nodes =>
     nodes.every(el => el.scrollWidth <= el.clientWidth + 1 && el.getBoundingClientRect().right <= innerWidth + 1));
    assert(widthsFit, name + suffix + " print content fits");
   };
   await pdfCheck("");
   await page.screenshot({path:path.join(output,name+"-print.png"),fullPage:true});
   if (form === "order") {
    await page.locator('[aria-label="品番1"]').evaluate(el=>el.textContent="QA-LONG-PART-" + "0123456789".repeat(6));
    await page.locator('[aria-label="市区町村・町名・番地"]').evaluate(el=>el.textContent="演習用の長い住所・配送部門・建物名".repeat(3));
    await pdfCheck("-long");
   }
   await page.emulateMedia({media:"screen"});
  }
  api.deny();
  await page.goto(base+"/assets/help/fax-practice-order.html");
  await page.getByRole("status").filter({hasText:"社内アカウント"}).waitFor();
  assert(await page.locator("[data-print]").isDisabled());
  api.allow();
  const count=api.quoteCount();
  for (const unexpected of [[], [api.buyer,api.buyer], [{...api.buyer,source_code:"ordinary"}],
    [{...api.buyer,source_customer_code:"OTHER"}], [{...api.buyer,is_active:false}],
    [{...api.buyer,billing_customer_code:"OTHER"}]]) {
   api.customerRows(unexpected); await page.reload();
   await page.getByRole("status").filter({hasText:"DEV-ORDER-001"}).waitFor();
   assert(await page.locator("[data-print]").isDisabled());
   assert(await page.locator(".sheet").isHidden());
   assert.equal(api.quoteCount(),count);
  }
  api.customerRows([api.buyer]); api.empty(); await page.goto(base+"/assets/help/fax-practice-order.html#items"); await page.reload();
  await page.getByRole("status").filter({hasText:"2品番が必要"}).waitFor();
  assert(await page.locator(".sheet").isHidden());
  console.log("FAX practice verified: 10 panels, four viewports, edited long fields, A4 order 1 page and observer checklist 2 pages.");
 } finally { await page.close(); }
}

async function verifyFeatureHelp(browser, base, output) {
 const page = await browser.newPage();
 try {
  await page.goto(base + "/feature-screens");
  const screens = await page.locator('.screen[id^="screen-"]:has(.page-header)').evaluateAll(nodes => nodes.map(node => node.id));
  const guide = await browser.newPage();
  try {
   await guide.goto(base + "/assets/help/features.html");
   const chapters = await guide.locator("article").evaluateAll(nodes => nodes.map(node => node.id));
   for (const viewport of [{width:1440,height:900}, {width:1280,height:600}, {width:390,height:640}, {width:320,height:568}]) {
    await Promise.all([page.setViewportSize(viewport), guide.setViewportSize(viewport)]);
    for (const id of screens) {
     const check = await page.evaluate(screenId => {
      document.querySelector(".screen.active")?.classList.remove("active");
      const screen = document.getElementById(screenId);
      screen.classList.add("active");
      const header = screen.querySelector(".page-header");
      const link = header.querySelector("[data-feature-help]") || screen.querySelector("[data-fax-help-section]");
      if (!link) return {missing:true};
      const featureLink = link.hasAttribute("data-feature-help");
      if (featureLink) {
       const user = header.querySelector(".header-username"), role = header.querySelector(".role-badge");
       if (user) user.textContent = "点検担当者";
       if (role) role.textContent = "業務点検";
      }
      const rect = link.getBoundingClientRect();
      return { hash:link.hash.slice(1), fax:link.hasAttribute("data-fax-help-section"), fits:rect.width > 0 && rect.left >= -1 && rect.right <= innerWidth + 1 };
     }, id);
     assert(!check.missing && check.fits, id + " help must be visible at " + viewport.width + ": " + JSON.stringify(check));
     if (!check.fax) {
      const expected = id === "screen-rakuten-bulk" ? "rakuten-price" : id.slice("screen-".length);
      assert.equal(check.hash,expected,id + " must open its own chapter");
      assert(check.hash === "menu" || chapters.includes(check.hash),id + " guide chapter");
     }
    }
    for (const chapter of chapters) {
     for (let step = 1; step <= 3; step++) {
      const hash = step === 1 ? chapter : chapter + "--" + step;
      await guide.evaluate(target => { location.hash = target; }, hash);
      const current = guide.locator("#" + chapter + "--" + step);
      assert(await current.isVisible(), hash + " opens its own step");
      assert.equal(await guide.locator("article li:visible").count(), 1);
      const shot = current.locator("img");
      await shot.evaluate(image => image.decode());
      assert.equal(await shot.evaluate(image => image.naturalWidth), 600);
      const size = await guide.evaluate(() => ({ width: document.documentElement.scrollWidth, height: document.documentElement.scrollHeight }));
      assert(size.width <= viewport.width && size.height <= viewport.height + 1, hash + " at " + JSON.stringify(viewport) + " rendered " + JSON.stringify(size));
     }
    }
    await guide.screenshot({path:path.join(output,"feature-guide-" + viewport.width + ".png")});
   }
   await guide.getByRole("link",{name:"前へ",exact:true}).click();
   assert(await guide.locator("li:target .step-number").innerText() === "手順 2 / 3");
   await guide.getByRole("link",{name:"次へ",exact:true}).click();
   assert(await guide.locator("li:target .step-number").innerText() === "手順 3 / 3");
   await guide.getByRole("link",{name:"機能別の目次へ",exact:true}).click();
   const categories = guide.locator("summary");
   for (const category of await categories.all()) {
    await category.click();
    assert(await guide.evaluate(() => document.documentElement.scrollWidth <= innerWidth && document.documentElement.scrollHeight <= innerHeight + 1), "expanded directory must fit at 320px");
    await category.click();
   }
   await categories.first().click();
   await guide.locator('nav a[href="#search"]').click();
   assert(await guide.locator("article#search").isVisible());
   console.log("Feature help verified across " + screens.length + " screens and " + chapters.length + " chapters at four viewport sizes");
  } finally { await guide.close(); }
 } finally { await page.close(); }
}

async function verifyB2PermissionGuide(browser, base, output) {
 const page = await browser.newPage();
 try {
  for (const viewport of [{width:1366,height:768},{width:1024,height:600},{width:390,height:844},{width:320,height:568}]) {
   await page.setViewportSize(viewport);
   await page.goto(base + "/b2-permission-test");
   const dialog = page.locator("#dcats-b2-permission-dialog");
   const next = dialog.locator("#dcats-b2-permission-next");
   const message = dialog.locator("[role=status]");
   const start = state => page.evaluate(state => {
    window.fixtureState = state;
    window.outcome = "pending";
    prepareDcatsB2ExportDirectory().then(() => { window.outcome = "ready"; }, e => { window.outcome = e.name; });
   }, state);
   await start("unset");
   await dialog.waitFor();
   assert((await message.innerText()).includes("初回"));
   assert(await dialog.evaluate(el => {
    const box = el.getBoundingClientRect();
    return box.left >= 0 && box.right <= innerWidth && box.top >= 0 && box.bottom <= innerHeight && el.scrollWidth <= el.clientWidth && el.scrollHeight <= el.clientHeight;
   }));
   await page.screenshot({path:path.join(output,"b2-folder-" + viewport.width + ".png")});
   await next.click();
   assert((await message.innerText()).includes("中止"));
   await page.evaluate(() => { window.fixtureState = "wrong"; });
   await next.click();
   assert((await message.innerText()).includes("フォルダを選択"));
   await page.evaluate(() => { window.fixtureState = "pick"; });
   await next.click();
   await page.waitForFunction(() => window.outcome === "ready");
   await start("prompt");
   await dialog.waitFor();
   assert.equal(await next.innerText(),"保存を許可");
   await next.click();
   assert((await message.innerText()).includes("許可されていません"));
   await page.keyboard.press("Escape");
   await page.waitForFunction(() => window.outcome === "AbortError");
   await start("renew");
   await next.click();
   await page.waitForFunction(() => window.outcome === "ready");
   await start("granted");
   await page.waitForFunction(() => window.outcome === "ready");
   assert(!await dialog.isVisible());
   await start("unsupported");
   await dialog.waitFor();
   assert(!await next.isVisible());
   await dialog.locator("#dcats-b2-permission-cancel").click();
   await page.waitForFunction(() => window.outcome === "AbortError");
  }
 } finally { await page.close(); }
}

function fixtureFiles(){
 const app=fs.readFileSync(path.join(root,"app.js"),"utf8"),ast=acorn.parse(app,{ecmaVersion:"latest"});
 const fn=name=>{const n=ast.body.find(n=>n.type==="FunctionDeclaration"&&n.id.name===name);assert(n,name);return app.slice(n.start,n.end);};
 const dict=ast.body.find(n=>n.type==="VariableDeclaration"&&n.declarations.some(d=>d.id.name==="TRANSLATIONS"));
 const script=app.slice(dict.start,dict.end)+"\n"+["salesOrderInventoryItems","hydrateSalesOrderInventory","salesOrderInventoryItemHtml","salesProductShelfMatchesCurrent","renderSalesProductShelf","loadSalesProductShelfForCurrent","renderProductKindStockHtml","buildSalesOrderDispatchPage","fitDispatchReferences"].map(fn).join("\n")+"\n"+fs.readFileSync(path.join(root,"tests/sales-order-inventory-fixture.js"),"utf8");
 const permissionDialog = fs.readFileSync(path.join(root,"index.html"),"utf8").match(/<dialog id="dcats-b2-permission-dialog"[\s\S]*?<\/dialog>/)[0];
 const permissionScript = app.slice(dict.start,dict.end) + "\n" + ["guideDcatsB2ExportDirectory","prepareDcatsB2ExportDirectory"].map(fn).join("\n") + `
 var dcatsB2DirectoryCheckPending = false;
 function t(key) { return TRANSLATIONS.ja[key]; }
 function supportsDcatsB2SharedFolder() { return window.fixtureState !== "unsupported"; }
 async function loadDcatsB2ExportDirectory() {
  if (window.fixtureState === "unset") return null;
  return {
   queryPermission: async () => window.fixtureState === "renew" ? "prompt" : window.fixtureState,
   requestPermission: async () => window.fixtureState === "renew" ? "granted" : "denied"
  };
 }
 async function pickDcatsB2ExportDirectory() {
  if (window.fixtureState === "unset") throw new DOMException("", "AbortError");
  if (window.fixtureState === "wrong") throw new Error(t("business_workspace_b2_wrong_folder"));
  return {name:"01_D-CATS発行"};
 }`;
 return {"/b2-permission-test":{type:"text/html",body:'<!doctype html><html lang="ja"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/styles.css">'+permissionDialog+'<script src="/b2-permission-test.js"></script></html>'},"/b2-permission-test.js":{type:"application/javascript",body:permissionScript},...faxHelpFixtures(fn),"/":{type:"text/html",body:'<!doctype html><html lang="ja"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/styles.css"><link rel="stylesheet" href="/shipment-instruction-print.css"><link rel="stylesheet" href="/qa.css"></head><body><main id="root" class="sales-order-detail-section sales-order-billing"></main><script src="/fixture.js"></script></body></html>'},
 "/fixture.js":{type:"application/javascript",body:script},
 "/styles.css":{type:"text/css",body:fs.readFileSync(path.join(root,"styles.css"),"utf8")},
 "/shipment-instruction-print.css":{type:"text/css",body:fs.readFileSync(path.join(root,"shipment-instruction-print.css"),"utf8")},
 "/qa.css":{type:"text/css",body:'body:not(.document-dispatch){background:#f5f7fb;padding:24px;}body:not(.document-dispatch) #root{max-width:960px;margin:auto;padding:20px;background:white;border:1px solid #dce4ec;border-radius:12px;}.sales-order-inventory{margin-top:0;border-top:0;padding-top:0;}@media(max-width:600px){body:not(.document-dispatch){padding:12px;}body:not(.document-dispatch) #root{padding:12px;}}'}};
}
async function returnPdfInk(page, pdf) {
  return page.evaluate(async encoded=>{
    const lib=await import("/vendor/pdfjs-6.3.289-legacy.min.mjs");
    lib.GlobalWorkerOptions.workerSrc="/vendor/pdfjs-6.3.289-legacy.worker.min.mjs";
    const loading=lib.getDocument({data:Uint8Array.from(atob(encoded),c=>c.charCodeAt(0))});
    const file=await loading.promise;
    try {
      const first=await file.getPage(1), viewport=first.getViewport({scale:1.5});
      const canvas=document.createElement("canvas");
      canvas.width=Math.ceil(viewport.width);canvas.height=Math.ceil(viewport.height);
      const ctx=canvas.getContext("2d");
      await first.render({canvas,canvasContext:ctx,viewport,background:"white"}).promise;
      const pixels=ctx.getImageData(0,0,canvas.width,canvas.height).data;
      let left=canvas.width,top=canvas.height,right=-1,bottom=-1,count=0;
      for(let y=0;y<canvas.height;y++)for(let x=0;x<canvas.width;x++){
        if(pixels[(y*canvas.width+x)*4]>=128)continue;
        left=Math.min(left,x);right=Math.max(right,x);top=Math.min(top,y);bottom=Math.max(bottom,y);count++;
      }
      const mm=25.4/(72*viewport.scale);
      return {pages:file.numPages,size:[viewport.width*mm,viewport.height*mm],ink:[left,top,right,bottom].map(v=>v*mm),count};
    } finally { await loading.destroy(); }
  },pdf.toString("base64"));
}

async function verifyBrowserReturnSheet(browser, output) {
  const source=fs.readFileSync(path.join(root,"app.js"),"utf8");
  const labels={};
  for(const match of source.matchAll(/^    (browser_(?:rotation_\w+|sheet_(?:print|close|confirm|hint|test_hint))): ("(?:[^"\\]|\\.)*"),?$/gm)){
    if(!(match[1] in labels))labels[match[1]]=JSON.parse(match[2]);
  }
  const names=new Set(["returnSheetPrintMethod","shippingDocumentReturnPrintHtml","bindReturnPrinterEditor","browserReturnPrinterKey","browserReturnPrinterName","browserReturnPrinterRegistrationHtml","bindBrowserReturnPrinterRegistration","returnPrinterEditorHtml","returnPrinterSetupHtml","openShippingDocumentSettings","renderShippingDocumentSettingsOverlay","bindPreviousReturnReceipt","drawBrowserReturnSheet","bindBrowserReturnOrientation","openBrowserReturnSheet","openBrowserReturnTestSheet","shippingReturnEligibleSheets","shippingReturnIssueNotice","shippingReturnHandwrittenComplete","shippingDocumentReturnSheetForm","bindShippingDocumentReturnSheet","shippingDocumentReturnSheetNumber"]);
  const selected=acorn.parse(source,{ecmaVersion:"latest"}).body.filter(n=>n.type==="FunctionDeclaration"&&names.has(n.id.name));
  assert.equal(selected.length,names.size);
  const context=await browser.newContext({viewport:{width:1024,height:600}});
  try {
    await context.route("https://print.test/**",route=>route.fulfill(route.request().url().includes("browser-return.css")?
      {contentType:"text/css",body:fs.readFileSync(path.join(root,"assets/print/browser-return.css"),"utf8")}:
      {contentType:"text/html",body:"<!doctype html><html lang='ja'><body></body></html>"}));
    for (const name of ["pdfjs-6.3.289-legacy.min.mjs","pdfjs-6.3.289-legacy.worker.min.mjs"]) {
      await context.route("https://print.test/vendor/"+name,route=>route.fulfill({contentType:"text/javascript",path:path.join(root,"vendor",name)}));
    }
    await context.route("https://print.test/assets/print/return-preview-close.html*", route => route.fulfill({
      contentType:"text/html", path:path.join(root,"assets/print/return-preview-close.html")
    }));
    await context.route("https://print.test/assets/print/return-preview-close.js", route => route.fulfill({
      contentType:"text/javascript", path:path.join(root,"assets/print/return-preview-close.js")
    }));
    const page=await context.newPage();
    await page.goto("https://print.test/");
    await page.addScriptTag({content:`
      var returnLocalCheck=null,shippingDocumentDetail=null,shippingDocumentOverlayMode="",browserReturnWindow=null,currentUser={id:"sales"},shippingDocumentSaving=false,shippingDocumentSelectedId="1",writes=0;
      var order={id:1,version:5,order_number:"TEST-123",return_waybill:{carrier_code:"sagawa_collect",handling_method:"dot_matrix"}};
      var sheet={unit:{id:2,return_code:"UNIT-01",order_item:{gltek_part_number:"PART"}}};
      function t(k){return ${JSON.stringify(labels)}[k] || ({browser_test_contents:"印字位置確認用 TEST",browser_sheet_test_hint:"Choose {printer}, {size}",browser_sheet_hint:"Choose {printer}, {size}",browser_printer_saved:"登録済み（{printer}）"})[k] || k;} function esc(x){return x;} function canManageSalesOrders(){return true;}
      function salesOrderDispatch(){return {id:3,status:"ready"};} function returnPrinterSetupState(){return "no_response";} function shippingDocumentReturnSheets(){return [sheet];}
      function shippingWaybillPreviewData(){return {contents:"LONG-PART-NUMBER-001234567890123 コア返却分",sender_name:"OMITTED",tracking_number:"OMITTED"};}
      function clearReturnLocalCheck(){returnLocalCheck=null;} function prepareReturnLocalCheck(){} function bindShippingDocumentSettingsActions(){bindReturnPrinterEditor();}
      function refreshReturnPrinterSetup(){} function returnLocalCheckCurrent(){return false;}
      function closeShippingDocumentSettings(){} function loadShippingDocumentDetail(){} function setShippingDocumentMessage(){}
      var requests=[];
      var layout={carrier_code:"sagawa_collect",document_type:"return_waybill",version:2,paper_width_mm:190,paper_height_mm:101,
        fields:["contents","sender_name","tracking_number"].map(key=>({key,visible:true,x_mm:5,y_mm:4,width_mm:65,height_mm:11,max_lines:2,font_size_pt:11}))};
      var sb={rpc:async(n,p)=>{
        requests.push([n,p||null]);
        if(n==="get_sales_order_waybill_layouts") return {data:{layouts:[{carrier_code:"yamato_collect"},layout]}};
        if(n!=="browser_sales_order_return_sheet") throw Error("Unexpected RPC");
        if(p.target_confirm){writes++;return {data:{recorded:true}};}
        return {data:{layout}};
      }};
    `+selected.map(n=>source.slice(n.start,n.end)).join("\n")+
      "\nlocalStorage.setItem(browserReturnPrinterKey()+'.method','browser');document.body.innerHTML=shippingDocumentReturnSheetForm(order); bindShippingDocumentReturnSheet(document.querySelector('form'),order);"});
    const testMenu=fs.readFileSync(path.join(root,"index.html"),"utf8").match(/<button[^>]+id="shipping-document-return-printer"[^>]*>[\s\S]*?<\/button>/)[0];
    const binding=source.split("\n").find(line=>line.includes('getElementById("shipping-document-return-printer").addEventListener'));
    const overlay=fs.readFileSync(path.join(root,"index.html"),"utf8").match(/<div class="form-overlay" id="shipping-document-settings-overlay"[\s\S]*?\n<\/div>/)[0];
    await page.evaluate(html=>document.body.insertAdjacentHTML("afterbegin",html),testMenu+overlay);
    await page.addScriptTag({content:binding});
    const button=page.locator("#shipping-return-sheet-form button[type=submit]");
    assert(await button.isDisabled());
    await page.locator("input[name=tracking]").fill("12345678901");
    assert(await button.isEnabled());
    assert.equal(await page.locator(".return-print-actions button").count(),1);
    assert.equal(await button.getAttribute("data-method"),"browser");
    async function openPreview(){
      const popup=context.waitForEvent("page");
      await button.click();
      const win=await popup;
      try { await win.locator("svg tspan").first().waitFor({timeout:9000}); } catch(e) { throw Error("Browser print did not render: "+await win.locator("body").innerText()+" URL "+win.url()); }
      return win;
    }
    const openSettings=page.getByRole("button",{name:"このPCのプリンター登録"});
    await openSettings.click();
    await page.locator("#return-printer-editor [data-return-print-method]").selectOption("browser");
    const printerName=page.locator("input[name=printer]");
    assert.equal(await printerName.inputValue(),"EPSON PLQ-50S");
    const queue="EPSON PLQ-50S ($& USB-02)";
    await printerName.fill(queue);
    await page.locator("[data-register-printer]").click();
    assert.equal(await page.locator("[data-browser-registration-status]").textContent(),"登録済み（"+queue+"）");
    assert.deepEqual(await page.evaluate(()=>requests),[]);
    const peer=await context.newPage();
    await peer.goto("https://print.test/");
    await peer.addScriptTag({content:'var currentUser={id:"sales"};function canManageSalesOrders(){return true;}'+selected.filter(n=>["browserReturnPrinterKey","browserReturnPrinterName"].includes(n.id.name)).map(n=>source.slice(n.start,n.end)).join("\n")});
    assert.equal(await peer.evaluate(()=>browserReturnPrinterName()),queue);
    assert.equal(await peer.evaluate(()=>{currentUser={id:"other-sales"};return browserReturnPrinterName();}),"");
    await peer.close();
    await page.evaluate(()=>{currentUser={id:"other-sales"};});
    await openSettings.click();
    await page.locator("#return-printer-editor [data-return-print-method]").selectOption("browser");
    assert.equal(await page.locator("[data-browser-registration-status]").textContent(),"");
    await page.evaluate(()=>{currentUser={id:"sales"};});
    await openSettings.click();
    await page.locator("#return-printer-editor [data-return-print-method]").selectOption("browser");
    await page.evaluate(()=>{window.originalPrinterStorageSet=Storage.prototype.setItem;Storage.prototype.setItem=function(){throw Error("storage disabled");};});
    await printerName.fill("OTHER");
    await page.locator("[data-register-printer]").click();
    assert.equal(await page.locator("[data-browser-registration-status]").textContent(),"browser_printer_save_error");
    assert.equal(await page.evaluate(()=>browserReturnPrinterName()),queue);
    await page.evaluate(()=>{Storage.prototype.setItem=window.originalPrinterStorageSet;});
    await openSettings.click();
    await page.locator("#return-printer-editor [data-return-print-method]").selectOption("browser");
    const sampleReady=context.waitForEvent("page");
    await page.locator("[data-browser-test]").click();
    const sample=await sampleReady;
    await sample.locator("svg tspan").first().waitFor();
    assert((await sample.locator("[role=status]").innerText()).includes(queue));
    assert.equal(await sample.locator("svg").textContent(),"印字位置確認用 TEST");
    assert.deepEqual(await page.evaluate(()=>requests),[["get_sales_order_waybill_layouts",null]]);
    await sample.evaluate(()=>window.dispatchEvent(new Event("afterprint")));
    assert.equal(await sample.getByText("印刷できた（番号を登録）",{exact:true}).count(),0);
    const samplePdf=await sample.pdf({path:path.join(output,"sagawa-browser-test.pdf"),preferCSSPageSize:true,displayHeaderFooter:false});
    assert.equal((samplePdf.toString("latin1").match(/\/Type\s*\/Page\b/g)||[]).length,1);
    const rotation=sample.getByLabel("印字の向き");
    const paper = sample.locator("body > svg");
    async function inkCenter() {
      const png = await paper.screenshot();
      return sample.evaluate(async encoded => {
        const img = new Image();
        img.src = "data:image/png;base64," + encoded;
        await img.decode();
        const canvas = document.createElement("canvas");
        canvas.width = img.width;
        canvas.height = img.height;
        const ctx = canvas.getContext("2d");
        ctx.drawImage(img, 0, 0);
        const pixels = ctx.getImageData(0, 0, img.width, img.height).data;
        let x = 0, y = 0, count = 0;
        for (let i = 0; i < pixels.length; i += 4) {
          if (pixels[i] >= 128) continue;
          x += (i / 4) % img.width;
          y += Math.floor(i / 4 / img.width);
          count++;
        }
        if (!count) throw Error("No visible ink in preview");
        return [x / count / img.width, y / count / img.height];
      }, png.toString("base64"));
    }
    await rotation.selectOption("0");
    const upright = await inkCenter();
    await rotation.selectOption("180");
    const inverted = await inkCenter();
    assert(Math.abs(upright[0] - inverted[0]) + Math.abs(upright[1] - inverted[1]) > 0.15);
    assert(upright.every((value, i) => Math.abs(value + inverted[i] - 1) < 0.03));
    await rotation.selectOption("-90");
    assert.match(await sample.locator("[role=status]").innerText(),/101 × 190 mm/);
    for (const [width,height] of [[1366,768],[1024,600],[390,640],[320,568]]) {
      await sample.setViewportSize({width,height});
      assert(await sample.evaluate(()=>{
        const root=document.documentElement,paper=document.querySelector(".browser-return-paper").getBoundingClientRect();
        return root.scrollWidth<=innerWidth+1 && root.scrollHeight<=innerHeight+1 && paper.height>0 && paper.bottom<=innerHeight+1 &&
          Math.abs(paper.width/paper.height-101/190)<0.002;
      }),"Rotated preview fits "+width+"x"+height);
      await sample.screenshot({path:path.join(output,"return-orientation-"+width+".png")});
      if(width===1024){
        const label=await rotation.locator("..").boundingBox();
        const print=await sample.getByRole("button",{name:"印刷画面を開く"}).boundingBox();
        await sample.screenshot({path:path.join(output,"return-orientation-help.png"),clip:{
          x:Math.floor(label.x)-2,y:Math.floor(Math.min(label.y,print.y))-2,
          width:Math.ceil(print.x+print.width-label.x)+4,height:Math.ceil(Math.max(label.y+label.height,print.y+print.height)-Math.min(label.y,print.y))+4
        }});
      }
    }
    await page.locator("#shipping-document-settings-overlay").evaluate(el=>el.remove());
    const cancelled=await openPreview();
    assert.notEqual(sample,cancelled);
    assert.equal(await cancelled.getByLabel("印字の向き").inputValue(),"-90");
    await cancelled.getByLabel("印字の向き").selectOption("0");
    await sample.waitForFunction(() => document.querySelector(".browser-return-orientation select").value === "0");
    assert.equal(await page.evaluate(()=>writes),0);
    assert(await cancelled.getByText("印刷できた（番号を登録）",{exact:true}).isEnabled());
    await Promise.all([cancelled.waitForEvent("close"), cancelled.getByRole("button",{name:"閉じる",exact:true}).click()]);
    assert.equal(await page.evaluate(()=>writes),0);
    const win=await openPreview();
    assert((await win.locator("[role=status]").innerText()).includes(queue));
    assert.equal(await win.locator("svg").textContent(),"LONG-PART-NUMBER-001234567890123 コア返却分");
    await win.emulateMedia({media:"print"});
    assert(await win.locator("main").isHidden());
    const pdf=await win.pdf({path:path.join(output,"sagawa-browser-return.pdf"),preferCSSPageSize:true,displayHeaderFooter:false});
    const raw=pdf.toString("latin1");
    assert.equal((raw.match(/\/Type\s*\/Page\b/g)||[]).length,1);
    const media=raw.match(/\/MediaBox\s*\[0 0 ([\d.]+) ([\d.]+)\]/);
    assert(media && Math.abs(Number(media[1])-190*72/25.4)<1.5 && Math.abs(Number(media[2])-101*72/25.4)<1.5);
    await win.emulateMedia({media:"screen"});
    const original=await returnPdfInk(page,pdf);
    assert.equal(original.pages,1);assert(original.count>100);
    const [x0,y0,x1,y1]=original.ink;
    const rotationControl=win.getByLabel("印字の向き");
    for (const [angle,label,size,expected] of [
      ["90","right",[101,190],[101-y1,x0,101-y0,x1]],
      ["-90","left",[101,190],[y0,190-x1,y1,190-x0]],
      ["180","reverse",[190,101],[190-x1,101-y1,190-x0,101-y0]]
    ]) {
      await rotationControl.selectOption(angle);
      assert((await win.locator("[role=status]").innerText()).includes(size.join(" × ")+" mm"));
      await win.emulateMedia({media:"print"});
      const turned=await win.pdf({path:path.join(output,"sagawa-browser-"+label+".pdf"),preferCSSPageSize:true,displayHeaderFooter:false});
      await win.emulateMedia({media:"screen"});
      const actual=await returnPdfInk(page,turned);
      assert.equal(actual.pages,1);
      assert(actual.size.every((n,i)=>Math.abs(n-size[i])<0.6),"Actual paper size "+label);
      assert(actual.ink.every((n,i)=>Math.abs(n-expected[i])<1.1),"Ink rotated to its physical position "+label+" "+actual.ink);
      assert(actual.count>original.count*0.8 && actual.count<original.count*1.2,"Rotated content preserved "+label);
    }

    // A printed slip can be confirmed in a fresh preview without opening the print dialog again.
    assert(await win.getByText("印刷できた（番号を登録）",{exact:true}).isEnabled());
    assert.equal(await page.evaluate(()=>writes),0);
    await Promise.all([win.waitForEvent("close"), win.getByText("印刷できた（番号を登録）",{exact:true}).click()]);
    assert.equal(await page.evaluate(()=>writes),1);
    // A previously opened sample must remain dismissible after the parent document is replaced.
    await page.reload();
    await Promise.all([sample.waitForEvent("close"), sample.getByRole("button",{name:"閉じる",exact:true}).click()]);
  } finally { await context.close(); }
}

async function verifyReturnPrinterSetup(browser, output) {
  const app = fs.readFileSync(path.join(root, "app.js"), "utf8");
  const html = fs.readFileSync(path.join(root, "index.html"), "utf8");
  const overlay = html.match(/<div class="form-overlay" id="shipping-document-settings-overlay"[\s\S]*?\n<\/div>/)[0];
  const functions = new Set(["openShippingWaybillEntry","shippingDocumentOutboundWaybillHtml","saveShippingDocumentOutboundWaybill","saveShippingDocumentReturnWaybill","shippingDocumentWaybillNumberIsValid","shippingDocumentWaybillDigits","returnSheetPrintMethod","shippingDocumentReturnPrintHtml","browserReturnPrinterKey","browserReturnPrinterName","browserReturnPrinterRegistrationHtml","bindBrowserReturnPrinterRegistration","returnLocalCheckCurrent", "returnPrinterSetupState", "shippingReturnEligibleSheets","shippingReturnIssueNotice", "shippingReturnHandwrittenComplete", "refreshReturnPrinterSetup", "returnPrinterSetupHtml",
    "shippingDocumentReturnSheetNumber", "shippingDocumentReturnSheetForm", "bindShippingDocumentReturnSheet", "returnPrinterEditorHtml", "bindReturnPrinterEditor", "refreshReturnPrinterEditor", "shippingDocumentReturnWaybillHtml", "bindShippingDocumentSettingsActions", "pollReturnLocalCheck", "openShippingDocumentSettings", "renderShippingDocumentSettingsOverlay", "bindPreviousReturnReceipt", "clearReturnLocalCheck"]);
  const statements = acorn.parse(app, {ecmaVersion:"latest"}).body.filter(n => n.type === "FunctionDeclaration" && functions.has(n.id.name));
  assert.equal(statements.length, functions.size);
  const dictionary=Object.create(null);
  for (const m of app.matchAll(/^    ((?:browser_|printer_pc_|local_print_|shipping_sheet_|printer_return_)\w+): ("(?:[^"\\]|\\.)*"),?$/gm)) {
    if (!(m[1] in dictionary)) dictionary[m[1]]=JSON.parse(m[2]);
  }
  const fixture = `
    var dictionary=${JSON.stringify(dictionary)};
    var salesOrderPrintReadinessState = "loaded", salesOrderPrintSettings = {config:{station_name:"QA端末", plq_state:"install"}};
    var shippingDocumentSaving = false, writes = 0;
    var currentUser={id:"sales"}, shippingDocumentDetail={id:1}, shippingDocumentOverlayMode="return_print";
    var returnLocalCheck={actor:"sales",order:"1",station:"販売PC",state:"unpaired"};
    function canManageSharedSettings(){return false;} function canManageSalesOrders(){return true;}
    function shippingDocumentManualPrintProblem(){return "";}
    function esc(v){return String(v);}
    function t(k){return dictionary[k] || k;}
    function shippingDocumentReturnSheets(){return [{unit:{id:1,return_code:"TEST-001",order_item:{gltek_part_number:"QA-PLQ50S"}}}];}
    function queueShippingDocumentReturnWaybillPrint(){writes++;}
    function salesOrderDispatch(){return {};}
    function shippingDocumentPrintJob(){return null;}
    function shippingDocumentReturnWaybillCopyCount(){return 1;}
    function shippingDocumentReturnPrintGuidance(){return "";}
    function shippingDocumentWaybillNumberFormat(v){return v;}
    function shippingCarrierBrandHtml(){return "";}
    var testPreviews=0, saved=[];
    var testOrder={id:1,core_return_required:true, status:"shipping_ready", return_waybill:{carrier_code:"sagawa_collect",handling_method:"dot_matrix"}};
    function openBrowserReturnTestSheet(){testPreviews++;}
    var returnLocalCheckTimer;
    function prepareReturnLocalCheck(){returnLocalCheck={actor:currentUser.id,order:shippingDocumentOverlayMode==="return_printer"?null:"1",state:"unpaired",id:"fixture-check"};refreshReturnPrinterSetup();}
    var nextReport="ready";
    function syncShippingDocumentOutboundWaybillFields(){}
    function shippingCarrierBrandKey(){return "sagawa";}
    function renderShippingDocumentDetail(){} function closeShippingDocumentSettings(){} function setShippingDocumentMessage(){}
    var sb={rpc:async function(n,a){
      if(n==="get_return_print_local_check") return {data:{state:nextReport,station_name:"販売PC B",preferred_queue:"EPSON PLQ-50S",expires_at:new Date(Date.now()+60000).toISOString()}};
      saved.push([n,a]);return {data:{preferred_queue:a.target_queue,state:"ready"}};
    }};

  `;
  for (const [width, height] of [[1366,768],[1024,600],[390,640],[320,568]]) {
    const page = await browser.newPage({viewport:{width,height}});
    try {
      await page.route("https://sales.test/**",route=>route.fulfill({contentType:"text/html",body:"<html></html>"}));
      await page.goto("https://sales.test/");
      await page.setContent('<!doctype html><html lang="ja"><meta name="viewport" content="width=device-width,initial-scale=1"><body>'+overlay+'</body></html>');
      await page.addStyleTag({path:path.join(root,"styles.css")});
      await page.addScriptTag({content:fixture + statements.map(n=>app.slice(n.start,n.end)).join("\n")});
      await page.evaluate(()=>{
        shippingDocumentDetail=testOrder;
        document.querySelector(".form-overlay").classList.add("show");
        document.querySelector("#shipping-document-settings-content").innerHTML=shippingDocumentOutboundWaybillHtml(testOrder);
      });
      assert.equal(await page.locator("#shipping-document-outbound-waybill-section input").count(),0);
      assert(await page.locator("#shipping-document-outbound-waybill-section").evaluate(el=>{const card=el.closest(".form-card");return card.scrollWidth<=card.clientWidth+1 && card.scrollHeight<=card.clientHeight+1;}),"Outbound settings must fit "+width+"x"+height);
      await page.selectOption("#shipping-document-outbound-method","handwritten");
      await page.evaluate(()=>saveShippingDocumentOutboundWaybill());
      assert.equal(await page.evaluate(()=>saved.length),0);
      for (const returning of [false,true]) {
        if(returning) await page.evaluate(()=>{
          shippingDocumentDetail=testOrder;
          openShippingWaybillEntry(testOrder,true,"sagawa_collect","handwritten");
        });
        const number=page.locator("#waybill-entry-number");
        await number.fill("123");
        await page.locator("#shipping-document-settings-content button").click();
        assert.equal(await page.evaluate(()=>saved.length),0);
        await number.fill("A12345678901A");
        assert(await number.evaluate(el=>[el.closest(".form-card"),el.parentElement,el.parentElement.parentElement].every(p=>p.scrollWidth<=p.clientWidth+1 && p.scrollHeight<=p.clientHeight+1)));
        await page.screenshot({path:path.join(output,"waybill-"+returning+"-"+width+".png")});
        await page.locator("#shipping-document-settings-content button").click();
        const calls=await page.evaluate(()=>saved.splice(0));
        assert.equal(calls.length,1);
        assert.equal(calls[0][0],returning?"save_sales_order_return_waybill":"save_sales_order_outbound_waybill");
        assert.equal(calls[0][1].target_tracking_number,"12345678901");
      }
      await page.evaluate(()=>{
        shippingDocumentOverlayMode="return_print";
        document.querySelector("#shipping-document-settings-title").textContent="コア返却用伝票";
        shippingDocumentDetail=testOrder;
        document.querySelector("#shipping-document-settings-content").innerHTML=shippingDocumentReturnPrintHtml(testOrder);
        bindShippingDocumentSettingsActions();
      });
      const input=page.locator("input[name=tracking]"), submit=page.locator("#shipping-return-sheet-form button[type=submit]");
      await input.fill("a12345678901a");
      for (const state of ["install","connect_usb","select_queue","unavailable","unknown",null]) {
        await page.evaluate(s=>{returnLocalCheck.state=s; salesOrderPrintSettings.config.plq_state="ready";refreshReturnPrinterSetup();},state);
        assert(await submit.isDisabled());
        assert(await page.locator("[data-plq-note]").isHidden());
        assert.match(await page.locator("[data-sheet-review]").innerText(),/印刷設定/);
      }
      await page.evaluate(()=>{returnLocalCheck.state="install";refreshReturnPrinterSetup();});
      const fit=await page.locator(".form-card").evaluate(card=>{
        const r=card.getBoundingClientRect(), button=card.querySelector("button[type=submit]").getBoundingClientRect();
        return r.left>=-1 && r.right<=innerWidth+1 && r.top>=-1 && r.bottom<=innerHeight+1 &&
          card.scrollHeight<=card.clientHeight+1 && card.scrollWidth<=card.clientWidth+1 && button.bottom<=r.bottom;
      });
      assert(fit,"PLQ setup must fit "+width+"x"+height);
      await page.locator("[data-sheet-settings]").click();
      assert(await page.locator("[data-plq-note]").isVisible());
      await page.screenshot({path:path.join(output,"plq-setup-"+width+".png")});
      await page.locator("[data-sheet-settings]").click();
      await page.evaluate(()=>{returnLocalCheck.state="ready";salesOrderPrintSettings.config.plq_state="connect_usb";refreshReturnPrinterSetup();});
      assert.equal(await input.inputValue(),"a12345678901a");
      assert(await submit.isEnabled());
      await input.press("Enter");
      assert.equal(await page.evaluate(()=>writes),0);
      await submit.click();
      assert.equal(await page.evaluate(()=>writes),1);
      await page.evaluate(()=>{
        shippingDocumentOverlayMode="return";
        document.getElementById("shipping-document-settings-content").innerHTML=shippingDocumentReturnWaybillHtml(testOrder);
        bindReturnPrinterEditor();
        bindShippingDocumentReturnSheet(document.getElementById("shipping-return-sheet-form"),testOrder);
        returnLocalCheck.state="unpaired";
        returnLocalCheck.id="fixture-check";
        refreshReturnPrinterSetup();
      });
      const tracking=page.locator("#shipping-document-return-waybill-section input");
      assert.equal(await tracking.count(),0);
      await page.locator("#return-printer-view").click();
      const editor=page.locator("#return-printer-editor");
      async function assertFit() {
        const issues=await editor.evaluate(el=>[el,el.closest(".form-card"),el.parentElement].flatMap(part=>{
          const rect=part.getBoundingClientRect();
          return rect.left < -1 || rect.right > innerWidth+1 || rect.bottom > innerHeight+1 || rect.top < -1 ||
            part.scrollWidth>part.clientWidth+1 || part.scrollHeight>part.clientHeight+1 ? [part.className || part.id] : [];
        }));
        assert.deepEqual(issues,[], "Printer tab must fit "+width+"x"+height);
      }
      await assertFit();
      assert(await editor.getByRole("button",{name:"このPCにプリンターを登録"}).isDisabled());
      await editor.locator("[data-return-print-method]").selectOption("browser");
      const register=editor.getByRole("button",{name:"案内名を保存"});
      assert(await register.isEnabled());
      await register.click();
      assert.equal(await editor.locator("[data-browser-registration-status]").innerText(),"印刷画面の案内名：EPSON PLQ-50S");
      assert.deepEqual(await page.evaluate(()=>saved),[]);
      await editor.getByRole("button",{name:"このPCで試し刷り"}).click();
      assert.equal(await page.evaluate(()=>testPreviews),1);
      await editor.locator(".return-printer-issue summary").click();
      assert(await editor.locator("[data-plq-note]").isHidden());
      await editor.locator("input[name=tracking]").fill("12345678901");
      assert(await editor.getByRole("button",{name:"印刷画面から印刷"}).isEnabled());
      await assertFit();
      await editor.locator(".return-printer-issue summary").click();
      await editor.locator("[data-return-print-method]").selectOption("direct");
      const save=page.locator("#return-printer-save");
      assert(await save.isDisabled());
      await page.evaluate(()=>{Object.assign(returnLocalCheck,{state:"select_queue",queues:["USB-A","USB-B"],configured:"USB-A"});refreshReturnPrinterSetup();});
      await page.locator("#return-printer-queue").selectOption("USB-B");
      await save.click();
      assert.deepEqual(await page.evaluate(()=>saved),[["save_local_return_printer_queue",{target_check:"fixture-check",target_queue:"USB-B",expected_queue:null}]]);
      assert.equal(await page.evaluate(()=>writes),1);
      assert(await page.locator("#return-printer-download").isVisible());
      await assertFit();
      assert(await page.locator("#return-printer-editor").evaluate(el=>el.scrollWidth<=el.clientWidth+1 && el.getBoundingClientRect().bottom <= innerHeight));
      await page.screenshot({path:path.join(output,"return-printer-dialog-"+width+".png")});
      await page.locator("#return-method-view").click();
      assert.equal(await tracking.count(),0);
      await page.evaluate(()=>{
        var shipped={core_return_required:true,status:"shipped",return_waybill:{carrier_code:"sagawa_collect",handling_method:"handwritten",status:"printed"}};
        document.getElementById("shipping-document-settings-content").innerHTML=shippingDocumentReturnWaybillHtml(shipped);
        bindReturnPrinterEditor();
      });
      await page.locator("#return-printer-view").click();
      assert.match(await editor.innerText(),/出荷済み.*手書きで発行済み/s);
      assert.equal(await editor.locator(".shipping-return-sheet-form").count(),0);
      await editor.locator("[data-return-print-method]").selectOption("browser");
      assert.equal(await editor.locator("[data-browser-registration-status]").innerText(),"印刷画面の案内名：EPSON PLQ-50S");
      assert(await editor.locator("[data-plq-note]").isHidden());
      await editor.getByRole("button",{name:"このPCで試し刷り"}).click();
      assert.equal(await page.evaluate(()=>testPreviews),2);
      await assertFit();
      await page.screenshot({path:path.join(output,"return-printer-shipped-"+width+".png")});
      const handwritten=await page.evaluate(()=>shippingDocumentReturnSheetForm({status:"accepted",return_waybill:{handling_method:"handwritten"}}));
      assert.match(handwritten,/ドットプリンタ/);
      assert.doesNotMatch(handwritten,/<form/);

      await page.evaluate(()=>{
        shippingDocumentOverlayMode="return_print";
        localStorage.setItem(browserReturnPrinterKey()+".method","direct");
        document.getElementById("shipping-document-settings-content").innerHTML=shippingDocumentReturnPrintHtml(testOrder);
        bindShippingDocumentSettingsActions();
        document.querySelector("[data-plq-local]").addEventListener("click", event => {
          window.salesPcCheckTarget = event.currentTarget.getAttribute("href");
          event.preventDefault();
        });
        prepareReturnLocalCheck();
      });
      const sheetForm=page.locator("#shipping-return-sheet-form");
      const direct=sheetForm.locator("button[type=submit]");
      const barcode=sheetForm.locator("input[name=tracking]");
      await barcode.fill("A12345678901A");
      await direct.click();
      assert.equal(await page.evaluate(()=>window.salesPcCheckTarget), "dcats-return-check://local/fixture-check");
      assert(await direct.isDisabled());
      assert.equal(await page.evaluate(()=>writes),1);
      await page.evaluate(async()=>{clearTimeout(returnLocalCheckTimer);await pollReturnLocalCheck(returnLocalCheck);});
      assert.equal(await page.evaluate(()=>writes),2);
      assert.match(await page.locator("[data-plq-note]").innerText(),/販売PC B.*EPSON PLQ-50S/);
      await page.evaluate(async()=>{clearTimeout(returnLocalCheckTimer); await pollReturnLocalCheck(returnLocalCheck);});
      assert.equal(await page.evaluate(()=>writes),2,"A repeated reply must not print twice");
      await page.evaluate(()=>{clearTimeout(returnLocalCheckTimer);prepareReturnLocalCheck();});
      await direct.click();
      await barcode.fill("98765432109");
      await page.evaluate(async()=>{clearTimeout(returnLocalCheckTimer);await pollReturnLocalCheck(returnLocalCheck);});
      assert.equal(await page.evaluate(()=>writes),2,"Editing the number must cancel pending print");
      await page.evaluate(()=>{clearTimeout(returnLocalCheckTimer);prepareReturnLocalCheck();nextReport="enrollment_required";});
      await direct.click();
      await page.evaluate(async()=>{clearTimeout(returnLocalCheckTimer);await pollReturnLocalCheck(returnLocalCheck);});
      assert.equal(await page.evaluate(()=>writes),2,"An unregistered sales PC must not send a job");
      assert.equal(await sheetForm.locator(".return-print-actions button").count(),1);
      assert.match(await sheetForm.locator("[data-sheet-review]").innerText(),/印刷設定/);
      assert(await page.locator("[data-plq-enroll]").isHidden());
      await page.evaluate(()=>{
        clearTimeout(returnLocalCheckTimer);shippingDocumentDetail=null;shippingDocumentOverlayMode="return_printer";
        document.getElementById("shipping-document-settings-content").innerHTML=returnPrinterEditorHtml(null);
        bindShippingDocumentSettingsActions();prepareReturnLocalCheck();
        Object.assign(returnLocalCheck,{state:"select_queue",queues:["EPSON PLQ-50S"],configured:"EPSON PLQ-50S"});
        refreshReturnPrinterSetup();
      });
      await page.locator("#return-printer-save").click();
      assert.match(await page.locator("#return-printer-result").innerText(),/EPSON PLQ-50S/);
      assert.equal(await page.evaluate(()=>writes),2,"Printer registration must never issue a slip");
      if (width === 1366) {
        await editor.locator(".return-printer-agent").screenshot({path:path.join(output,"native-return-printer-help.png")});
      }
      await page.evaluate(()=>{
        shippingDocumentDetail=testOrder;
        testOrder.version=5;
        window.shippingDocumentSelectedId=1;
        window.closeShippingDocumentSettings=()=>{
          clearReturnLocalCheck();
          shippingDocumentOverlayMode="";
          document.getElementById("shipping-document-settings-content").replaceChildren();
        };
        window.loadShippingDocumentDetail=async()=>{};
        window.setShippingDocumentMessage=()=>{};
        const key=browserReturnPrinterKey();
        localStorage.setItem(key,"EPSON PLQ-50S");
        localStorage.removeItem(key+".method");
        localStorage.setItem("dcats.qzReturnPrinter.v1.sales","EPSON PLQ-50S");
        window.receipt={state:"idle"};
        window.calls=[];
        const rpc=sb.rpc;
        sb.rpc=async(name,args)=>{
          if (name==="qz_return_sheet_attempt") {
            calls.push([name,args]);
            if (args.target_action==="confirm") return {data:{recorded:true}};
            if (args.target_action==="release") return {data:{state:"released"}};
            return receipt.error ? {error:receipt.error} : {data:receipt};
          }
          if (name==="queue_local_sales_order_return_sheet") {
            calls.push([name,args]);
            return {data:{queued_count:1}};
          }
          return rpc(name,args);
        };
        window.salesOrderPrintJobStatusLabel=()=>"印刷済み";
        testOrder.status="shipped";
        salesOrderDispatch=()=>({id:3,status:"shipped"});
        const previousSheets=shippingDocumentReturnSheets;
        shippingDocumentReturnSheets=order=>previousSheets(order).map(s=>({...s,unit:{...s.unit,status:"awaiting_return",return_tracking_number:"12345678901"},job:{id:77,return_unit_id:1,status:"printed",return_sheet_tracking:"12345678901"}}));
        openShippingDocumentSettings("return_print");
      });
      await page.locator("#shipping-return-sheet-form").waitFor();
      assert.match(await page.locator("#shipping-document-settings-title").innerText(),/再発行/);
      assert.equal(await page.evaluate(()=>{
        const sheet=shippingDocumentReturnSheets(testOrder)[0];
        const received={...sheet,unit:{...sheet.unit,received_at:"2026-01-01"}};
        return shippingReturnEligibleSheets(testOrder,[sheet,received,{...sheet,job:null},{...sheet,job:{...sheet.job,status:"claimed"}}]).length;
      }),1);
      await page.screenshot({path:path.join(output,"shipped-reissue-"+width+".png")});
      const receiptPanel=page.locator(".return-receipt-review");
      await barcode.waitFor();
      assert.equal(await direct.getAttribute("data-method"),"direct");
      assert.equal(await sheetForm.locator(".return-print-actions button").count(),1);
      await barcode.fill("A12345678901A");
      assert(await direct.isDisabled());
      assert.equal(await barcode.getAttribute("aria-invalid"),"true");
      assert.match(await sheetForm.locator("[data-sheet-review]").innerText(),/印刷済み/);
      await barcode.fill("A12345678902A");
      assert.equal(await barcode.getAttribute("aria-invalid"),"false");
      const actualQueue=acorn.parse(app,{ecmaVersion:"latest"}).body.find(n=>n.id?.name==="queueShippingDocumentReturnWaybillPrint");
      await page.addScriptTag({content:app.slice(actualQueue.start,actualQueue.end)});
      await page.evaluate(()=>{Object.assign(returnLocalCheck,{state:"ready",preferred:"EPSON PLQ-50S"});refreshReturnPrinterSetup();});
      await direct.click();
      const printCalls=await page.evaluate(()=>calls.filter(([name])=>name==="queue_local_sales_order_return_sheet"));
      assert.deepEqual(printCalls,[["queue_local_sales_order_return_sheet",{target_check:"fixture-check",target_order_id:1,target_expected_version:5,target_unit_id:1,target_tracking_number:"12345678902",target_previous_job_id:77,target_carrier_code:"sagawa_collect"}]]);
      await page.evaluate(()=>{receipt={state:"blocked"};openShippingDocumentSettings("return_print");});
      await receiptPanel.getByRole("button",{name:"受付状態を再確認"}).waitFor();
      assert.equal(await sheetForm.count(),0);
      assert.equal(await receiptPanel.getByRole("button").count(),1);
      assert.match(await receiptPanel.innerText(),/別の担当者/);
      await page.evaluate(()=>{receipt={error:{code:"network",message:"通信を再確認"}};});
      await receiptPanel.getByRole("button").click();
      assert.match(await receiptPanel.innerText(),/通信を再確認/);
      await page.evaluate(()=>{receipt={state:"review",attempt:"00000000-0000-4000-8000-000000000001",unit_id:"1",tracking_number:"12345678903"};});
      await receiptPanel.getByRole("button").click();
      const cancelHold=receiptPanel.getByRole("button",{name:"未印字を確認して受付を取り消す"});
      await cancelHold.waitFor();
      assert.match(await receiptPanel.innerText(),/12345678903/);
      assert.equal(await sheetForm.count(),0);
      assert(await receiptPanel.evaluate(el=>[el,el.closest(".form-card")].every(part=>part.scrollWidth<=part.clientWidth+1&&part.scrollHeight<=part.clientHeight+1&&part.getBoundingClientRect().bottom<=innerHeight+1)));
      await page.screenshot({path:path.join(output,"return-print-receipt-"+width+".png")});
      await page.evaluate(()=>{window.confirm=()=>false;});
      await cancelHold.click();
      assert.equal(await page.evaluate(()=>calls.filter(([,a])=>a.target_action==="release").length),0);
      await receiptPanel.getByRole("button",{name:"印刷できた（番号を登録）"}).click();
      assert.equal(await page.evaluate(()=>calls.filter(([,a])=>a.target_action==="confirm"&&a.target_tracking_number==="12345678903").length),1);
      assert.equal(await page.evaluate(()=>calls.filter(([name])=>name==="queue_local_sales_order_return_sheet").length),1);


    } finally { await page.close(); }
  }
}

async function verifyContinuousPicking(browser, output) {
  const app = fs.readFileSync(path.join(root, "app.js"), "utf8");
  const html = fs.readFileSync(path.join(root, "index.html"), "utf8");
  const screen = html.match(/<div id="screen-finished-product-shipping"[\s\S]*?\n<\/div>/)[0];
  const names = new Set(["readPickingInput", "playPickingResult", "openFinishedShipmentCamera", "closeFinishedShipmentCamera", "stopFinishedShipmentCameraStream", "finishedShipmentCameraErrorKey", "setFinishedShipmentCameraStatus", "loadFinishedShipmentCameraLibrary", "startFinishedShipmentCameraCropScan", "finishedShipmentCameraCropRect", "improveFinishedShipmentCameraFocus", "rejectFinishedShipmentPick", "applyFinishedShipmentCameraResult", "setFinishedShipmentCameraTarget", "focusFinishedShipmentScanner", "rejectSerialInFinishedShipmentDispatchInput", "setFinishedShipmentDispatchLoadVisible", "loadFinishedShipmentDispatch", "assignFinishedShipmentSerial", "addFinishedShipmentSerial", "normalizeFinishedShipmentSerial"]);
  const source = acorn.parse(app, {ecmaVersion:"latest"}).body.filter(n => n.type === "FunctionDeclaration" && names.has(n.id.name)).map(n => app.slice(n.start,n.end));
  assert.equal(source.length, names.size);
  const bindings = app.match(/document.getElementById\("finished-shipment-(?:dispatch|serial)-input"\).addEventListener\("(?:keydown|input)", function\(e\) \{[\s\S]*?\n\}\);/g);
  assert.equal(bindings.length, 3);
  for (const [width,height] of [[1366,768],[1024,600],[390,640],[320,568]]) {
    const page = await browser.newPage({viewport:{width,height}});
    try {
      await page.setContent('<meta name="viewport" content="width=device-width, initial-scale=1">' + screen + html.match(/<div class="form-overlay" id="finished-shipment-camera-overlay"[\s\S]*?\n<\/div>/)[0]);
      await page.addStyleTag({path:path.join(root,"styles.css")});
      await page.evaluate(() => {
        document.querySelector(".screen").classList.add("active");
        const orders = ["D0000000001","D0000000002","D0000000003"].map(id => ({id, dispatch_number:id, status:"preparing"}));
        Object.assign(window, {
          sounds:[], pickingAudio:{prepare(){},play(kind){window.sounds.push(kind);}},
          current:orders[0], finishedShipmentAwaitingInstruction:false, finishedShipmentCameraSession:1, finishedShipmentLoadSequence:0, finishedShipmentLoading:false, finishedShipmentSaving:false,
          finishedShipmentCandidateOrderItemId:null, assigned:[], normalizeAsciiWidth:String,
          t:key=>({finished_shipping_read_ok:"出荷指示書 読込OK",finished_shipping_picking_ok:"照合OK"}[key] || key),
          canManageFinishedProductShipping:()=>true, canManageSalesOrders:()=>true,
          finishedShipmentDispatch:()=>window.current, refreshFinishedShipmentContext:order=>{window.current=order;},
          finishedShipmentFlattenAssignments:()=>[], updateFinishedShipmentSaveButtonState:()=>{}, setFinishedShipmentPickingBlocked:()=>{},
          closeFinishedShipmentCandidates:()=>{}, setFinishedShipmentMessage:(id,message)=>{ document.getElementById(id).textContent=message; }, setFinishedShipmentSaveMessage:()=>{}, renderFinishedShipmentLookup:()=>{},
          sb:{from:()=>({select(){return this;},eq(){return this;},maybeSingle:async()=>({data:{}})}),
            rpc:async(name,args)=>{
              if(name==="get_sales_order_dispatch") return {data:orders.find(o=>o.id===args.target_dispatch_number)};
              if(name!=="assign_sales_order_dispatch_serial") throw Error(name);
              if (args.target_manufacturing_serial==="M2026-9999999") return {error:{code:"P0001",message:"注文品または登録済み互換品と一致しない製造シリアルです。"}};
              window.assigned.push([args.target_dispatch_id,args.target_manufacturing_serial]);
              return {data:Object.assign(window.current,{status:"ready"})};
            }}
        });
      });
      await page.addScriptTag({content:source.concat(bindings).join("\n")});
      await page.evaluate(()=>{setFinishedShipmentDispatchLoadVisible(false);focusFinishedShipmentScanner();});
      const scan = async value => { await page.keyboard.type(value); await page.keyboard.press("Enter"); };
      const waitFocus = id => page.waitForFunction(id=>document.activeElement.id===id,id);
      await scan("M2026-9999999");
      await waitFocus("finished-shipment-dispatch-input");
      assert((await page.locator("#finished-shipment-dispatch-message").innerText()).includes("注文品または登録済み互換品と一致しない"));
      assert.deepEqual(await page.evaluate(()=>assigned),[]);
      await scan("D0000000001");
      await waitFocus("finished-shipment-serial-input");
      await scan("M2026-0000001");
      await waitFocus("finished-shipment-dispatch-input");
      assert(await page.locator("#btn-finished-shipment-save").isDisabled());
      await page.keyboard.type("M2026-0000001");
      assert.equal(await page.locator("#finished-shipment-dispatch-input").inputValue(), "D0000000001");
      await page.keyboard.press("Enter");
      await waitFocus("finished-shipment-dispatch-input");
      assert.equal(await page.locator("#finished-shipment-dispatch-input").inputValue(), "D0000000001");
      assert.equal(await page.evaluate(()=>current.dispatch_number), "D0000000001");
      assert.deepEqual(await page.evaluate(()=>sounds.splice(0)),["error","dispatch","complete","error"]);
      const cameraScan = value => page.evaluate(async code => {
        await applyFinishedShipmentCameraResult(code, finishedShipmentCameraTarget, 1);
        return finishedShipmentCameraTarget;
      },value);
      await page.evaluate(()=>setFinishedShipmentCameraTarget("dispatch"));
      assert.equal(await cameraScan("D0000000002"),"serial");
      assert.equal(await page.locator("#finished-shipment-camera-feedback").getAttribute("data-state"), "ok");
      assert.equal(await cameraScan("D0000000002"),"dispatch");
      assert((await page.locator("#finished-shipment-camera-status").textContent()).includes("finished_shipping_serial_invalid"));
      assert.equal(await cameraScan("D0000000002"),"serial");
      await waitFocus("finished-shipment-serial-input");
      assert.equal(await cameraScan("M2026-0000002"),"dispatch");
      await waitFocus("finished-shipment-dispatch-input");
      assert((await page.locator("#finished-shipment-camera-feedback").textContent()).includes("M2026-0000002"));
      for (const serial of ["M2026-0000002", "M2026-0000099"]) {
        assert.equal(await cameraScan(serial), "dispatch");
        assert.equal(await page.locator("#finished-shipment-dispatch-input").inputValue(), "D0000000002");
        assert.equal(await page.evaluate(()=>current.dispatch_number), "D0000000002");
        assert.equal(await page.locator("#finished-shipment-camera-feedback").getAttribute("data-state"), "ok");
      }
      assert.deepEqual(await page.evaluate(()=>sounds.splice(0)),["dispatch","error","dispatch","complete"]);
      assert.deepEqual(await page.evaluate(()=>{
        const previous=current.status;
        current.status="preparing";
        playPickingResult(false,true);
        current.status="shipped";
        playPickingResult(false,true);
        current.status=previous;
        playPickingResult(false,undefined);
        return sounds.splice(0);
      }),["match","complete"]);
      assert.deepEqual(await page.evaluate(()=>assigned),[["D0000000001","M2026-0000001"],["D0000000002","M2026-0000002"]]);
      assert.equal(await page.locator("#finished-shipment-dispatch-input").inputValue(),"D0000000002");
      if (width === 390) {
        await page.addScriptTag({path:path.join(root,"vendor/qrcode.min.js")});
        await page.addScriptTag({path:path.join(root,"vendor/zxing-browser-0.2.0.min.js")});
        await page.evaluate(async () => {
          const canvas = document.createElement("canvas");
          canvas.width = canvas.height = 640;
          const ctx = canvas.getContext("2d");
          window.cameraStarts = 0;
          window.finishedShipmentCameraReader = window.finishedShipmentCameraControls = null;
          Object.defineProperty(window,"isSecureContext",{value:true,configurable:true});
          Object.defineProperty(navigator,"mediaDevices",{configurable:true,value:{getUserMedia:async()=>{
            cameraStarts++;
            window.testStream = canvas.captureStream(10);
            return testStream;
          }}});
          window.showCode = code => {
            const box = document.createElement("div");
            new QRCode(box,{text:code,width:128,height:128});
            ctx.fillStyle = "white";
            ctx.fillRect(0,0,640,640);
            ctx.drawImage(box.querySelector("canvas"),256,256);
          };
          showCode("D0000000003");
          window.repaint = setInterval(()=>ctx.fillRect(0,0,1,1),80);
          await openFinishedShipmentCamera("dispatch");
        });
        const waitTarget = async target => {
          try { await page.waitForFunction(t=>finishedShipmentCameraTarget===t,target,{timeout:12000}); }
          catch (error) {
            const diagnostics = await page.evaluate(()=>{
              const video=document.getElementById("finished-shipment-camera-video"), crop=finishedShipmentCameraCropRect(video);
              const canvas=document.createElement("canvas"); canvas.width=crop.width; canvas.height=crop.height;
              canvas.getContext("2d").drawImage(video,crop.x,crop.y,crop.width,crop.height,0,0,crop.width,crop.height);
              let decoded;
              try { decoded=new ZXingBrowser.BrowserQRCodeReader().decodeFromCanvas(canvas).getText(); } catch(e){decoded=e.name;}
              return {crop,decoded,stage:finishedShipmentCameraTarget,ready:video.readyState,status:document.getElementById("finished-shipment-camera-status").textContent};
            });
            throw new Error("Camera phase "+target+" timed out: "+JSON.stringify(diagnostics));
          }
        };
        await waitTarget("serial");
        await page.evaluate(()=>showCode("M2026-9999999"));
        await waitTarget("dispatch");
        assert((await page.locator("#finished-shipment-camera-status").textContent()).includes("互換品と一致しない"));
        await page.evaluate(()=>showCode("D0000000003"));
        await waitTarget("serial");
        await page.evaluate(()=>showCode("M2026-0000003"));
        await waitTarget("dispatch");
        assert((await page.locator("#finished-shipment-camera-status").textContent()).includes("OK"));
        const feedback = page.locator("#finished-shipment-camera-feedback");
        assert(await feedback.isVisible());
        assert.equal(await feedback.getAttribute("data-state"), "ok");
        assert((await feedback.textContent()).includes("M2026-0000003"));
        const bounds = await feedback.boundingBox();
        assert(bounds && bounds.x >= 0 && bounds.y >= 0 && bounds.x + bounds.width <= width && bounds.y + bounds.height <= height);
        await page.screenshot({path:path.join(output,"continuous-picking-camera-ok.png")});
        assert.equal(await page.evaluate(()=>cameraStarts),1);
        await page.evaluate(()=>{clearInterval(repaint);closeFinishedShipmentCamera();});
        assert(await page.evaluate(()=>testStream.getTracks().every(track=>track.readyState==="ended")));
      }
      await page.screenshot({path:path.join(output,"continuous-picking-"+width+".png")});
    } finally { await page.close(); }
  }
}

async function verifyCancellationTab(browser, output) {
  const app=fs.readFileSync(path.join(root,"app.js"),"utf8");
  const html=fs.readFileSync(path.join(root,"index.html"),"utf8");
  const screen=html.match(/<div id="screen-sales-order-mgmt"[\s\S]*?\n<\/div>/)[0];
  const names=new Set(["bindPickupDispatchLink","renderSalesOrderDetail","salesOrderAccountingPanelHtml","setSalesOrderDetailView","salesOrderCancellationAction"]);
  const nodes=acorn.parse(app,{ecmaVersion:"latest"}).body.filter(n=>n.type==="FunctionDeclaration" && names.has(n.id.name));
  const source=nodes.map(n=>app.slice(n.start,n.end)).join("\n");
  for (const [width,height] of [[1366,768],[1024,600],[390,640],[320,568]]) {
    const page=await browser.newPage({viewport:{width,height}});
    try {
      await page.setContent('<meta name="viewport" content="width=device-width, initial-scale=1">'+screen);
      await page.addStyleTag({path:path.join(root,"styles.css")});
      await page.addScriptTag({content:source});
      await page.evaluate(()=>{
        document.querySelector(".screen").classList.add("active");
        for (const name of ["salesOrderWaybillCarrierLabel","salesOrderWaybillDetailLabel","salesOrderDeliveryPreferenceLabel","salesOrderWaybillSummaryHtml","salesOrderLifecycleHtml","customerOrderDateTimeText","customerOrderSourceBadgeHtml","salesOrderWorkspaceNavigationHtml","salesOrderBillingDetailsHtml","salesOrderDestinationHtml","salesOrderShippingScheduleHtml","customerOrderVehicleInformationHtml","salesOrderDispatchHtml","salesOrderShipmentHistoryHtml","salesOrderPricingHistoryHtml","salesOrderRevisionHistoryHtml","salesOrderWarrantyStartDate"]) window[name]=()=>"";
        Object.assign(window,{salesOrderDetailView:"overview",salesOrderDetail:{id:5,order_number:"QA-5",status:"accepted",allowed_actions:["cancel"],cancellation_flow:"before_picking"},salesOrderSaving:false,canManageSalesOrders:()=>true,salesOrderCanStartClaim:()=>false,isSystemAdmin:()=>false,salesOrderCoreReturnSummary:()=>({}),salesOrderAccountingApplies:()=>false,customerOrderCurrency:()=>"0円",esc:String,t:k=>({sales_order_operation_sales:"売上処理",sales_order_accounting_target:"対象",business_workspace_hanbaiou_title:"連携先",business_workspace_hanbaiou_path:"販売王",sales_order_accounting_order_number:"受注番号",sales_order_accounting_shipped_on:"出荷日",sales_order_accounting_item_quantity:"数量",sales_order_accounting_total:"合計",sales_order_accounting_after_shipping:"出荷後"}[k]||k), updateSalesOrderStatus:action=>{window.clickedAction=action;}});
        renderSalesOrderDetail();
      });
      const cancel=page.locator('[data-sales-order-action="cancel"]');
      assert.equal(await cancel.count(),1);
      assert.equal(await page.locator("[data-pickup-dispatch]").count(),0);
      assert.equal(await cancel.isVisible(),false);
      await page.locator('#sales-order-detail-tab-accounting').evaluate(el=>el.click());
      assert.equal(await cancel.isVisible(),true);
      assert.equal(await cancel.evaluate(el=>el.closest('[role=tabpanel]').id),'sales-order-detail-panel-accounting');
      assert.equal(await cancel.evaluate(el=>el.parentElement.lastElementChild===el),true);
      await cancel.click();
      assert.equal(await page.evaluate(()=>window.clickedAction),"cancel");
      await page.screenshot({path:path.join(output,"order-cancel-tab-"+width+".png")});
      await page.evaluate(()=>{salesOrderDetail.allowed_actions=[];renderSalesOrderDetail();});
      assert.equal(await cancel.count(),0);
    } finally {await page.close();}
  }
}

async function verifyCancelledOrderVisibility(browser, output) {
  const app = fs.readFileSync(path.join(root, "app.js"), "utf8");
  const html = fs.readFileSync(path.join(root, "index.html"), "utf8");
  const screen = html.match(/<div id="screen-sales-order-mgmt"[\s\S]*?\n<\/div>/)[0];
  const names = new Set(["loadSalesOrders", "salesOrderListStatus", "salesOrderDashboardStage", "salesOrderDashboardCounts", "renderSalesOrderDashboard", "renderSalesOrderList", "salesOrderListRowHtml", "clearSalesOrderDetailSelection", "salesOrderAccountingApplies", "salesOrderAccountingStatus", "selectSalesOrderDashboardStatus", "refreshSalesOrderManagement", "loadSalesOrderDashboard", "fetchSalesOrderShipmentDay", "fetchSalesOrderReceiptDay", "loadSalesOrderShipmentDay", "renderSalesOrderShipmentDay", "salesOrderTokyoToday"]);
  const source = acorn.parse(app, {ecmaVersion:"latest"}).body.filter(n => n.type === "FunctionDeclaration" && names.has(n.id.name)).map(n => app.slice(n.start,n.end));
  assert.equal(source.length, names.size);
  for (const [width,height] of [[1366,768],[1024,600],[390,640],[320,568]]) {
    const page = await browser.newPage({viewport:{width,height}});
    try {
      await page.setContent('<meta name="viewport" content="width=device-width, initial-scale=1">' + screen);
      await page.addStyleTag({path:path.join(root,"styles.css")});
      await page.addScriptTag({content:source.join("\n")});
      await page.evaluate(() => {
        document.querySelector(".screen").classList.add("active");
        const rows = ["cancelled","cancelled","shipping_ready","shipping_ready","shipping_ready","completed"].map((status,i) => ({id:i+1, status, sales_management_status:"registered", customer_name:"QA"}));
        Object.assign(window, {salesOrderDashboardSeq:0, salesOrderShipmentDayStage:"all",salesOrderDashboardRows:rows, salesOrderDashboardLoading:false, salesOrderDashboardError:"", salesOrderSelectedId:1, salesOrderDetail:{id:1}, salesOrderDetailSeq:0, salesOrderListSeq:0, salesOrderRows:[], salesOrderCheckedIdsState:new Set(),
          sb:{rpc:async (name,q)=>{
            if (name==="list_sales_orders" && q.target_limit===1000) return {data:[
              {id:8,status:"submitted",ordered_at:"2026-12-01T15:00:00.000Z"},
              {id:9,status:"submitted",ordered_at:"2026-12-01T14:59:59.999Z"},
              {id:10,status:"accepted",ordered_at:"2026-12-02T14:59:59.999Z"},
              {id:11,status:"submitted",ordered_at:"2026-12-02T15:00:00.000Z"}
            ]};
            if (name==="get_sales_order_detail") return {data:{id:7,status:"shipped",customer_name:"QA"}};
            if (name==="get_sales_order_accounting_status") return {data:{sales_management_status:"not_exported"}};
            return {data:rows.filter(row=>(!q.target_status || q.target_status===row.status) && (!q.target_search || String(row.id)===q.target_search))};
          },from:()=>{let start,end;return {select(){return this},eq(){return this},gte(k,v){start=v;return this},lt(k,v){end=v;return this},gt(){return this},order(){return this},limit(){
            return {data:[{id:1,order_id:6,at:"2026-12-01T15:00:00.000Z"},{id:2,order_id:6,at:"2026-12-02T14:00:00.000Z"},{id:3,order_id:7,at:"2026-12-01T14:59:59.999Z"}].filter(r=>r.at>=start&&r.at<end)};
          }}}},
          t:String, esc:String, customerOrderCurrency:()=>"¥0", customerOrderSourceBadgeHtml:()=>"", salesOrderNextOperationLabel:row=>row.status,
          canManageSalesOrders:()=>true, salesOrderCanStartClaim:()=>false, updateSalesOrderSelectionButtons:()=>{}, renderSalesOrderDetail:()=>{},
          salesOrderListSearch:()=>document.getElementById("sales-order-search").value});
        document.querySelectorAll("[data-sales-order-dashboard-status]").forEach(button => button.onclick=()=>selectSalesOrderDashboardStatus(button.dataset.salesOrderDashboardStatus));
      });
      const tile = key => page.locator('[data-sales-order-dashboard-status="'+key+'"]');
      const rowIds = () => page.locator("[data-sales-order-open]").evaluateAll(rows=>rows.map(row=>row.dataset.salesOrderOpen));
      const date = page.locator("#sales-order-shipment-day");
      assert.equal(await page.locator("#sales-order-status").inputValue(),"order_day");
      await date.fill("2026-12-02");
      await page.evaluate(()=>{salesOrderShipmentDayStage="submitted";return refreshSalesOrderManagement()});
      assert.deepEqual(await rowIds(),["8"]);
      assert.equal(await tile("submitted").getAttribute("aria-pressed"),"true");
      await tile("accepted").click();
      assert.deepEqual(await rowIds(),["10"]);
      await page.locator("#sales-order-status").selectOption("shipment_day");
      await page.evaluate(()=>{salesOrderShipmentDayStage="all"});
      assert.equal(await page.evaluate(()=>salesOrderTokyoToday(new Date("2026-12-01T15:00:00Z"))),"2026-12-02");
      await date.fill("2026-12-02");
      await page.evaluate(()=>refreshSalesOrderManagement());
      assert.deepEqual(await rowIds(), ["6"]);
      assert.equal(await tile("all").locator("[data-sales-order-dashboard-count]").innerText(),"1");
      assert.equal(await tile("sales_registered").locator("[data-sales-order-dashboard-count]").innerText(),"1");
      for (const id of ["sales-order-shipment-day","sales-order-status","sales-order-reload"]) {
        const box = await page.locator("#"+id).boundingBox();
        assert(box && box.width > 0 && box.x >= 0 && box.x + box.width <= width + 1, id+" fits "+width);
      }
      await page.screenshot({path:path.join(output,"shipment-day-"+width+".png")});
      await date.fill("2026-12-01");
      await page.evaluate(()=>refreshSalesOrderManagement());
      assert.deepEqual(await rowIds(), ["7"]);
      await date.fill("2026-12-03");
      await page.evaluate(()=>refreshSalesOrderManagement());
      assert.deepEqual(await rowIds(), []);
      await page.locator("#sales-order-status").selectOption("all");
      await page.evaluate(()=>refreshSalesOrderManagement());
      await tile("all").click();
      assert.deepEqual(await rowIds(), ["3","4","5","6"]);
      assert.equal(await tile("all").locator("[data-sales-order-dashboard-count]").innerText(), "4");
      assert.equal(await tile("cancelled").count(), 0);
      assert.equal(await page.evaluate(()=>salesOrderSelectedId), null);
      await page.screenshot({path:path.join(output, "sales-orders-exclude-cancelled-"+width+".png")});
      await page.locator("#sales-order-search").fill("1");
      await page.evaluate(()=>loadSalesOrders());
      assert.deepEqual(await rowIds(), []);
      await page.locator("#sales-order-status").selectOption({label:"取消一覧"});
      await page.locator("#sales-order-search").fill("");
      await page.evaluate(()=>refreshSalesOrderManagement());
      assert.deepEqual(await rowIds(), ["1","2"]);
    } finally { await page.close(); }
  }
}

async function verifyShippingDocumentCancelledOrders(browser, output) {
  const app = fs.readFileSync(path.join(root, "app.js"), "utf8");
  const html = fs.readFileSync(path.join(root, "index.html"), "utf8");
  const screen = html.match(/<div id="screen-shipping-document-mgmt"[\s\S]*?\n<\/div>/)[0];
  const names = new Set(["shippingSheetPager", "shippingSheetLayout", "loadShippingDocumentOrders", "loadShippingDocumentDetail", "removeCancelledShippingDocumentOrder", "lookupShippingDocumentOrder", "shippingDocumentExactOrder", "renderShippingDocumentList", "finishedShipmentTrackingState", "shippingDocumentStatusValue", "shippingDocumentSearchValue", "normalizeCustomerOrderReference"]);
  const source = acorn.parse(app, {ecmaVersion:"latest"}).body.filter(n => n.type === "FunctionDeclaration" && names.has(n.id.name)).map(n => app.slice(n.start,n.end));
  assert.equal(source.length, names.size);
  for (const [width,height] of [[1366,768],[1024,600],[390,640],[320,568]]) {
    const page = await browser.newPage({viewport:{width,height}});
    try {
      await page.setContent('<meta name="viewport" content="width=device-width, initial-scale=1">'+screen);
      await page.addStyleTag({path:path.join(root,"styles.css")});
      await page.addScriptTag({content:source.join("\n")});
      await page.evaluate(() => {
        const cancelled = {id:1,order_number:"100000001",status:"cancelled"};
        const active = {id:2,order_number:"100000002",status:"shipping_ready"};
        document.querySelector(".screen").classList.add("active");
        Object.assign(window, {shippingSheetView:{list:0,index:0,products:false,defaults:0,browsing:false}, shippingDocumentListSeq:0, shippingDocumentLookupSeq:0, shippingDocumentDetailSeq:0, shippingDocumentSelectedId:1, shippingDocumentDetail:cancelled, shippingDocumentRows:[cancelled], shippingDocumentCheckedIdsState:new Set([1]), shippingDocumentHasSearched:true,
          canManageSalesOrders:()=>true, t:String, esc:String, shippingDocumentPrintStateValue:()=>"all", shippingDocumentDateValue:()=>null,
          shippingDocumentPendingCount:()=>1, shippingDocumentDestinationContext:()=>({}), customerOrderDateTimeText:()=>"", customerOrderStatusLabel:String,
          updateShippingDocumentBatchControls:()=>{}, renderShippingDocumentDetail:()=>{}, setShippingDocumentLookupMessage:()=>{},
          sb:{rpc:async (name,args)=>{
            if(name==="list_sales_order_fulfillment_documents") return {data:[cancelled,active].filter(o=>!args.target_search || o.order_number===args.target_search)};
            if(name==="get_sales_order_dispatch") return {data:{id:1}};
            if(name==="get_sales_order_detail") return {data:cancelled};
            if(name==="get_sales_order_accounting_status") return {data:{}};
            throw new Error("Unexpected RPC "+name);
          }}});
      });
      await page.locator("#shipping-document-status").selectOption("all");
      await page.evaluate(()=>loadShippingDocumentOrders());
      const ids = () => page.locator("[data-shipping-document-order]").evaluateAll(rows=>rows.map(row=>row.dataset.shippingDocumentOrder));
      assert.deepEqual(await ids(), ["2"]);
      assert.equal(await page.locator("#shipping-document-count").innerText(), "1 件 / 選択 0 件");
      assert.equal(await page.evaluate(()=>shippingDocumentDetail), null);
      await page.screenshot({path:path.join(output,"shipping-document-exclude-cancelled-"+width+".png")});
      const states=await page.evaluate(()=>{
        const original = shippingDocumentRows;
        function render(fields) {
          shippingDocumentRows=[{...original[0],customer_pickup:true,core_return_required:true,return_waybill_skipped:true,...fields}];
          renderShippingDocumentList();
          const row=document.querySelector("[data-shipping-document-order]");
          return [row.querySelector(".sales-order-status").textContent,row.querySelector(".shipping-document-list-progress").textContent];
        }
        const detail={dispatch:{id:3,status:"ready",dispatch_number:"D0000000003"}};
        const flat={dispatch_number:"D0000000003",dispatch_status:"ready"};
        const list=[render(detail),render(flat),render({...detail,return_waybill_skipped:false}),
          render({...flat,customer_pickup:false}),render({...detail,status:"shipped"}),render({})];
        shippingDocumentRows=original;
        renderShippingDocumentList();
        return list;
      });
      assert.deepEqual(states.map(row=>row[0]),["出荷確定待ち","出荷確定待ち","返送番号待ち","shipping_ready","shipped","shipping_ready"]);
      assert(states.slice(0,5).every(row=>row[1].startsWith("D0000000003 / ")));
      assert(states[5][1].startsWith("指示書未発行 / "));
      const batchSwitch=page.locator("#shipping-document-batch-switch");
      assert.equal(await batchSwitch.isVisible(),width<=390);
      if (width<=390) {
        await page.evaluate(()=>{
          // Reserve the installed app's internal tab strip and signed-in header.
          document.querySelector(".screen").style.height="calc(100dvh - 35px)";
          document.querySelector(".page-header").style.minHeight="97px";
          document.querySelector("#shipping-document-batch-default-note").textContent="受付時自動印刷：有効 / 出荷指示書は初期選択から除外";
          shippingDocumentRows=[{...shippingDocumentRows[0],customer_pickup:true,customer_name:"取引先テスト株式会社",dispatch:{id:3,status:"ready",dispatch_number:"D0000000003"},core_return_required:true,return_waybill_skipped:true}];
          renderShippingDocumentList();
        });
        for (const [index,expanded] of [false,true,false].entries()) {
          assert.equal(await batchSwitch.getAttribute("aria-expanded"),String(expanded));
          assert.equal(await page.locator("#shipping-document-batch-print").isVisible(),expanded);
          assert.equal(await page.locator("#shipping-document-search").isVisible(),!expanded);
          const row=page.locator("#shipping-document-list .shipping-document-list-row");
          assert.equal(await row.locator(".sales-order-status").innerText(),"出荷確定待ち");
          assert(await row.evaluate(e=>{const r=e.getBoundingClientRect(),box=e.parentElement.getBoundingClientRect();
            return r.top>=box.top-1 && r.bottom<=box.bottom+1 && r.right<=innerWidth+1 &&
              e.parentElement.scrollHeight<=e.parentElement.clientHeight+1 && document.documentElement.scrollHeight<=innerHeight+1;}));
          if (expanded) await page.screenshot({path:path.join(output,"shipping-pickup-batch-"+width+".png")});
          if (index<2) await batchSwitch.click();
        }
      }
      for (const key of ["100000001","D0000000001"]) {
        await page.locator("#shipping-document-search").fill(key);
        await page.evaluate(()=>lookupShippingDocumentOrder());
        assert.deepEqual(await ids(), []);
        assert.equal(await page.evaluate(()=>shippingDocumentDetail), null);
        assert.equal(await page.locator("#shipping-document-count").innerText(), "0 件 / 選択 0 件");
      }
    } finally { await page.close(); }
  }
}

async function run(){
 const {chromium}=require(process.env.WARRANTY_PLAYWRIGHT_MODULE||"playwright"),files=fixtureFiles(),results=[];
 const output=process.env.WARRANTY_QA_OUTPUT||path.join(root,".qa-sales-inventory");fs.mkdirSync(output,{recursive:true});
 const server=http.createServer((req,res)=>{const f=files[new URL(req.url,"http://qa").pathname];res.writeHead(f?200:404,{"Content-Type":f?f.type+"; charset=utf-8":"text/plain","Content-Security-Policy":"default-src 'self'; script-src 'self'; style-src 'self'; connect-src https://jqoeqximtwfpqwzngutj.supabase.co; img-src 'self' data:"});res.end(f?f.body:"");});
 let browser;
 try{
 await new Promise(r=>server.listen(0,"127.0.0.1",r));browser=await chromium.launch({headless:true});const base="http://127.0.0.1:"+server.address().port;
 for(const width of [1280,390,320])for(const lang of ["ja","en","zh"]){const p=await browser.newPage({viewport:{width,height:900}}),errors=[];p.on("pageerror",e=>errors.push(e.message));
 await p.goto(base+"/?lang="+lang);await p.waitForSelector('html[data-ready="true"]');assert((await p.locator("#root").innerText()).includes("GLA-21 (10) / GLA-32 (13) / GLA-41 (1)"));assert.equal(await p.locator("#sales-product-shelf").count(),1);assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
 await p.screenshot({path:path.join(output,"sales-inventory-"+lang+"-"+width+".png"),fullPage:true});
 await p.locator("#qa-kind").selectOption("aftermarket_new");await p.evaluate(()=>qaPending);assert(!(await p.locator("#sales-product-shelf").innerText()).includes("GLA-21"));await p.locator("#qa-kind").selectOption("rebuilt");await p.evaluate(()=>qaPending);assert((await p.locator("#sales-product-shelf").innerText()).includes("GLA-21"));
 for(const mode of ["loading","error","denied","expired","missing","unauthorized","recount"]){await p.goto(base+"/?lang="+lang+"&mode="+mode);if(mode!=="loading")await p.waitForSelector('html[data-ready="true"]');const text=await p.locator("#root").innerText();assert.equal(text.includes("GLA-21"),mode==="recount");assert(!text.includes("undefined"));assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));}
 assert.deepEqual(errors,[]);results.push({width,lang,states:8,passed:true});await p.close();}
 await verifyShippingDocumentCancelledOrders(browser,output);
 await verifyCancelledOrderVisibility(browser,output);
 await verifyCancellationTab(browser,output);
 await verifyContinuousPicking(browser,output);
 await verifyBrowserReturnSheet(browser,output);await verifyReturnPrinterSetup(browser,output);
 await verifyB2PermissionGuide(browser,base,output);
 await verifyFaxHelpWindow(browser,base);
 await verifyFaxPractice(browser,base,output);
 await verifyFeatureHelp(browser,base,output);
 await require("./qa-order-freight-size").verifyOrderFreightSize(browser);
 await require("./qa-order-pickup").verifyOrderPickup(browser,output);
 const p=await browser.newPage({viewport:{width:1000,height:1200}});await p.emulateMedia({media:"print"});await p.goto(base+"/?print=1");await p.waitForSelector('html[data-ready="true"]');assert.equal(await p.locator(".dispatch-items .sales-order-inventory-values").count(),4);assert((await p.locator(".dispatch-items").innerText()).includes("GLA-41 (1)"));
 const packingRows=await p.locator(".dispatch-items + .dispatch-packing:has(+ .dispatch-shipping) tr").allTextContents();
 assert.deepEqual(packingRows,[1,2,3,4].map(n=>"箱"+n+". 検証用箱出荷サイズ80サイズ"));
 const reference=await p.locator(".dispatch-items tbody tr:first-child small").evaluate(el=>{
   const spans=[...el.querySelectorAll("span")];
   return {text:el.textContent,oneLine:spans.every(s=>s.offsetTop===spans[0].offsetTop && s.offsetHeight<=parseFloat(getComputedStyle(el).lineHeight)+1),size:parseFloat(getComputedStyle(el).fontSize),overflow:el.scrollWidth-el.clientWidth};
 });
 assert(reference.text.endsWith("メーカー 102211-5961 / 純正２ 31400-58J10") && reference.oneLine && Math.abs(reference.size-8.2*96/72)<0.02 && reference.overflow<=1,"All three references fit one line at 8.2pt");
 const longRef=await p.locator(".dispatch-items tbody tr:last-child small").evaluate(el=>[el.textContent,parseFloat(getComputedStyle(el).fontSize),el.scrollWidth-el.clientWidth]);
 assert(longRef[0].endsWith("LONG-END") && Math.abs(longRef[1]-9.6)<0.02 && longRef[2]<=1,"Long references wrap without truncation at 7.2pt");
 const fit=await p.locator(".dispatch-sheet").evaluate(e=>({height:e.clientHeight,scroll:e.scrollHeight,bottom:e.getBoundingClientRect().bottom,last:e.lastElementChild.getBoundingClientRect().bottom}));assert(fit.scroll<=fit.height+1&&fit.last<=fit.bottom,"dispatch content fits A4");await p.screenshot({path:path.join(output,"sales-inventory-dispatch.png"),fullPage:true});await p.pdf({path:path.join(output,"sales-inventory-dispatch.pdf"),preferCSSPageSize:true});await p.close();
 fs.writeFileSync(path.join(output,"sales-inventory-results.json"),JSON.stringify({passed:true,synthetic:true,productionWrites:0,results,print:fit},null,2));console.log("Sales inventory browser QA passed: "+results.length+" desktop/mobile/language scenarios and A4 dispatch");
 }finally{if(browser)await browser.close();await new Promise(r=>server.close(r));}
}
module.exports={fixtureFiles};if(require.main===module)run().catch(error=>{console.error(error);process.exitCode=1;});
