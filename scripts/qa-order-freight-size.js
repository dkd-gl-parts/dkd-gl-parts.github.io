"use strict";
const fs = require("node:fs");
const path = require("node:path");
const assert = require("node:assert/strict");
const root = path.resolve(__dirname, "..");
const read = name => fs.readFileSync(path.join(root, name), "utf8");
const fixture = read("scripts/verify-recycle-orders.js");
const setup = fixture.slice(fixture.indexOf("const west ="), fixture.indexOf("ctx.window=ctx;"))
  .replace("document, console, crypto:require('node:crypto').webcrypto, Date, Number, Array, Object,", "")
  .replace("assert.equal(table,'customer_display_settings');", "");
async function verifyOrderFreightSize(browser) {
    for (const [width,height] of [[1366,768],[1024,600],[390,844],[320,640]]) {
      const page = await browser.newPage({viewport:{width,height}});
      try {
        page.setDefaultTimeout(5000);
        await page.setContent('<!doctype html><html lang="ja"><meta charset="utf-8"><button id="sales-order-recycle-open">受注入力</button></html>');
        await page.addStyleTag({content:read("styles.css")});
        await page.addStyleTag({content:read("recycle-orders.css")});
        await page.addScriptTag({content:setup + "\nObject.assign(window, ctx); products[0].genuine_part_number='QA-12345678901234567890'; products[0].shipping_size_cm=null;"});
        await page.addScriptTag({content:read("recycle-orders.js")});
        await page.evaluate(()=>DcatsRecycleOrders.open());
        await page.locator("#recycle-order-customer").fill("合成");
        await page.locator('[data-recycle-action="select_customer"]').first().click();
        await page.locator("#recycle-product-query").fill("PART-12345");
        await page.locator('[data-recycle-action="products"]').click();
        const card=page.locator("#recycle-products .recycle-product");
        if (!await card.isVisible()) await page.locator("#recycle-show-products").click();
        const action=card.getByRole("button",{name:"追加"});
        await action.waitFor({state:"visible"});
        const dimensions=await card.evaluate(el=>{
          const parent=el.closest("dialog"), rect=el.getBoundingClientRect();
          return {font:parseFloat(getComputedStyle(el).fontSize),right:rect.right,left:rect.left,
            body:document.documentElement.scrollWidth-innerWidth,dialogX:parent.scrollWidth-parent.clientWidth,
            dialogY:parent.scrollHeight-parent.clientHeight,cardX:el.scrollWidth-el.clientWidth};
        });
        assert.ok(dimensions.font>=16 && dimensions.left>=0 && dimensions.right<=width+1,JSON.stringify(dimensions));
        for (const key of ["body","dialogX","dialogY","cardX"]) assert.ok(dimensions[key]<=1,JSON.stringify({width,height,dimensions}));
        const folder=process.env.WARRANTY_QA_OUTPUT;
        if (folder) {fs.mkdirSync(folder,{recursive:true});await page.screenshot({path:path.join(folder,"order-freight-"+width+".png")});}
        await action.click();
        assert.match(await page.locator("#recycle-items-heading").innerText(),/1/);
        await page.locator("#recycle-prefecture").evaluate(el=>{
          el.value="13"; el.dispatchEvent(new Event("change",{bubbles:true}));
        });
        const fee=page.locator("#recycle-freight"), mode=page.locator("#recycle-freight-mode");
        const size=page.locator("#recycle-size-0");
        assert.equal(await fee.inputValue(),"");
        for(const cm of [60,80,100]){
          await size.selectOption(String(cm));
          assert.equal(await fee.inputValue(),(cm*10).toLocaleString("ja-JP")+"円");
        }
        assert.ok(await mode.isVisible());
        assert.equal(await page.locator(".recycle-entry-products #recycle-cart + .recycle-freight").count(),1);
        assert.equal(await page.locator("#recycle-print-options .recycle-freight").count(),0);
        assert.ok(await page.locator(".recycle-freight").evaluate(el=>el.scrollWidth<=el.clientWidth+1&&el.scrollHeight<=el.clientHeight+1));
        await mode.selectOption("manual");await fee.fill("1450");
        const compact=await page.locator("#recycle-entry-extra[popover]").count();
        if(compact)await page.locator(".recycle-entry-footer [popovertarget=recycle-entry-extra]").click();
        await page.locator("#recycle-carrier").selectOption({index:1});
        if(compact)await page.keyboard.press("Escape");
        assert.equal(await fee.inputValue(),"1450");
        await mode.selectOption("free");assert.equal(await fee.inputValue(),"0円");assert.ok(!await fee.isEditable());
        await mode.selectOption("auto");assert.equal(await fee.inputValue(),"1,250円");
        assert.ok(await mode.isVisible());
        await page.locator("#recycle-quantity-0").fill("2");
        await page.locator("#recycle-packed-together").check();
        const bundle = page.locator("#recycle-bundle-size");
        await bundle.selectOption("100");
        assert.equal(await bundle.inputValue(),"100");
        assert.equal(await size.isVisible(),false);assert.equal(await fee.inputValue(),"1,250円");
        const header = await bundle.evaluate(el=>{
          const head=el.closest(".recycle-cart-head"), dialog=el.closest("dialog");
          return [head.scrollWidth-head.clientWidth,dialog.scrollWidth-dialog.clientWidth,dialog.scrollHeight-dialog.clientHeight];
        });
        assert.ok(header.every(value=>value<=1),JSON.stringify({width,height,header}));
        if (folder) await page.screenshot({path:path.join(folder,"order-bundle-"+width+".png")});
        await page.locator("#recycle-packed-together").uncheck();
        assert.equal(await bundle.isVisible(), false);
      } finally {await page.close();}
    }
}
module.exports = {verifyOrderFreightSize};
