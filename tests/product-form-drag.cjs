"use strict";
const fs = require("node:fs");
const path = require("node:path");
const assert = require("node:assert/strict");

module.exports = async function checkProductFormDrag(browser, output) {
  const root = path.join(__dirname, "..");
  const source = fs.readFileSync(path.join(root, "app.js"), "utf8");
  const start = source.indexOf("function enableProductFormDrag()");
  const end = source.indexOf("\nenableProductFormDrag();", start);
  assert(start >= 0 && end > start);
  const html = fs.readFileSync(path.join(root, "index.html"), "utf8");
  const formStart = html.lastIndexOf("<div", html.indexOf('id="part-form-overlay"'));
  const cardEnd = html.indexOf("</div>", html.indexOf('id="btn-part-form-cancel"', formStart));
  const body = html.slice(formStart, cardEnd + 6) + "</div></div>";
  const css = fs.readFileSync(path.join(root, "styles.css"), "utf8");
  for (const [width, height] of [[1440,900],[1280,600],[390,640],[320,568]]) {
    const page = await browser.newPage({viewport:{width,height}});
    try {
      await page.setContent(body);
      await page.addStyleTag({content:css});
      await page.addScriptTag({content:"var partFormMode='add';\n"+source.slice(start,end)+"\nenableProductFormDrag();"});
      const overlay = page.locator("#part-form-overlay");
      const card = overlay.locator(".product-form-card");
      const header = overlay.locator(".product-form-header");
      const input = overlay.locator("#pf-mfr-pn");
      await overlay.evaluate(el=>el.classList.add("show"));
      await input.fill("TEST-384-DRAG-0123456789");
      await header.scrollIntoViewIfNeeded();
      const before = await card.boundingBox();
      const handle = await header.boundingBox();
      await page.mouse.move(handle.x+24,handle.y+12);
      await page.mouse.down();
      await page.mouse.move(width-1,height-1,{steps:4});
      await page.mouse.up();
      const after = await card.boundingBox();
      assert(after.x>=-1 && after.y>=-1 && after.x+after.width<=width+1 && after.y+after.height<=height+1);
      if(width>640) assert(after.x>before.x+1,"desktop form should move horizontally");
      assert.equal(await input.inputValue(),"TEST-384-DRAG-0123456789");
      for (const id of ["btn-part-form-cancel","btn-part-form-save"]) {
        const box = await page.locator("#"+id).boundingBox();
        assert(box && box.x>=-1 && box.y>=-1 && box.x+box.width<=width+1 && box.y+box.height<=height+1,
          id+" must remain inside "+width+"x"+height);
      }
      const pinned = await card.boundingBox();
      await page.mouse.move(1,1);
      assert.deepEqual(await card.boundingBox(),pinned,"movement ends on release");
      await page.screenshot({path:path.join(output,"product-add-drag-"+width+".png")});
      await overlay.evaluate(el=>el.classList.remove("show"));
      await overlay.evaluate(el=>el.classList.add("show"));
      assert.deepEqual(await card.boundingBox(),before);
    } finally { await page.close(); }
  }
};
