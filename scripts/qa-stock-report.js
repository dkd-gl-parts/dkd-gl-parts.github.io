const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

module.exports = async function verifyStockReport(browser, index, app) {
  const page = await browser.newPage();
  const errors = [];
  page.on("pageerror", error => errors.push(error.message));
  const fragment = (a,b) => index.slice(index.indexOf(a), index.indexOf(b,index.indexOf(a)));
  const output = process.env.WARRANTY_QA_OUTPUT;
  if (output) fs.mkdirSync(output, {recursive:true});
  try {
    await page.setContent('<!doctype html><body>' +
      fragment('<div class="mgmt-toolbar stock-mgmt-toolbar">', '<div class="mgmt-count"') +
      fragment('<dialog id="stock-report"', '<script src="app.js?') + '</body>');
    for (const file of ["styles.css","assets/stock-report.css"]) await page.addStyleTag({path:file});
    const functions = ["normalizeAsciiWidth","normalizePartQuery","printCoreSheet",
      "productKindStockAllowedKinds","applyProductKindStockVariantFilters"];
    for (const name of functions) {
      const start = app.indexOf("function " + name + "(");
      assert.ok(start >= 0);
      await page.addScriptTag({content: app.slice(start,app.indexOf("\n}",start)+2)});
    }
    await page.evaluate(() => {
      window.print = () => {};
      window.currentUser = {id:"fixture"};
      window.canViewProductKindStockMgmt = () => true;
      window.productKindStockDirtyMap = {};
      window.productKindLabel = () => "リビルト";
      window.normalizeProductKind = k => k;
      window.sb = { from: table => ({
        select(){return this;}, order(){return this;}, eq(){return this;},
        gt(){return this;}, or(){return this;},
        in(field,ids){
          if(table !== "core_products") return this;
          return { data:ids.map(id=>({dkd_shohin_id:id,manufacturer:"QA",
            genuine_part_number:"PN-"+id, manufacturer_part_number:id===501?"LONG".repeat(15):"M-"+id})) };
        },
        range(start,end){
          if(window.fail && start) return {error:true};
          const count=501;
          return {count,data:Array.from({length:Math.min(end+1,count)-start},(_,i)=>({
            product_variant_id:start+i+1,dkd_shohin_id:start+i+1,product_kind:"rebuilt",
            stock_qty:2,stock_location:i===0?"A-1":"B-2",stock_note:"<sample>"}))};
        }
      })};
    });
    await page.addScriptTag({path:"assets/stock-report.js"});
    const click = id => page.locator("#"+id).click();
    for(const [width,height] of [[1366,768],[1280,600],[390,640],[320,568]]) {
      await page.setViewportSize({width,height});
      await click("stock-report-open");
      assert.equal(await page.locator("#sr-state").inputValue(),"stocked");
      assert.ok(await page.locator("#stock-report").evaluate(d =>
        d.scrollWidth<=d.clientWidth+1 && d.scrollHeight<=d.clientHeight+1 &&
        d.getBoundingClientRect().bottom<=innerHeight && d.getBoundingClientRect().right<=innerWidth));
      if(output) await page.screenshot({path:path.join(output,"stock-"+width+".png")});
      await click("sr-close");
    }
    await page.setViewportSize({width:1280,height:720});
    await click("stock-report-open");
    await page.evaluate(()=>window.fail=true);
    await click("sr-action");
    const status=page.locator("#stock-report [role=status]");
    assert.match(await status.innerText(),/取得できません/);
    await page.evaluate(()=>window.fail=false);
    await page.fill("#sr-query","none");
    await click("sr-action");
    assert.match(await status.innerText(),/ありません/);
    await page.fill("#sr-query","ＰＮ－５０１");
    await click("sr-action");
    assert.match(await status.innerText(),/^1件/);
    await page.fill("#sr-query","");
    await page.fill("#sr-location","a-1");
    await click("sr-action");
    assert.match(await status.innerText(),/^2件/);
    await page.fill("#sr-location","");
    await click("sr-action");
    assert.match(await status.innerText(),/^501件.*1,002/);
    await click("sr-action");
    await page.emulateMedia({media:"print"});
    const table=page.locator("#stock-report-sheet table");
    assert.equal(await table.locator("tbody tr").count(),501);
    assert.equal(await table.locator("sample").count(),0);
    assert.ok(await table.evaluate(t=>getComputedStyle(t.tHead).display==="table-header-group" &&
      Array.from(t.querySelectorAll("td,th")).every(c=>c.scrollWidth<=c.clientWidth+1 && c.scrollHeight<=c.clientHeight+1 && c.clientHeight>10)));
    const pdf=await page.pdf({preferCSSPageSize:true,printBackground:true});
    const raw=pdf.toString("latin1");
    const [,w,h]=raw.match(/\/MediaBox\s*\[0 0 ([\d.]+) ([\d.]+)\]/)||[];
    assert.ok(Math.abs(w-842)<3 && Math.abs(h-595)<3);
    const pages=(raw.match(/\/Type\s*\/Page\b/g)||[]).length;
    assert.ok(pages>10 && pages<40);
    if(output) fs.writeFileSync(path.join(output,"stock.pdf"),pdf);
    await page.evaluate(()=>window.dispatchEvent(new Event("afterprint")));
    assert.equal(await table.count(),0);
    assert.deepEqual(errors,[]);
    console.log("Stock list PDF passed",pages,w,h);
  } finally {
    await page.close();
  }
};
