"use strict";
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

module.exports = async function verifySalesKarteLookup(browser, output) {
  const root = path.resolve(__dirname, "..");
  const file = name => fs.readFileSync(path.join(root, name), "utf8");
  const html = file("index.html").replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, "")
    .replace(/<link\b[^>]*>/gi, "")
    .replace("</head>", '<link rel="stylesheet" href="/styles.css"><link rel="stylesheet" href="/preview.css"></head>')
    .replace("</body>", '<script src="/fixture.js"></script><script src="/preview.js"></script></body>');
  const setup = "\nvar scenario=new URLSearchParams(location.search).get('role')||'sales_staff';\nvar currentUser={id:'fixture'},currentProduct=null,searchRequestSeq=0;\nvar userProfile={id:'fixture',role_code:['blocked','portal','suspended','signedout'].includes(scenario)?'sales_staff':scenario,company_code:'daiko',status:scenario==='suspended'?'suspended':'active',permission_overrides:{'product_search.view':scenario!=='blocked'}};\nif(scenario==='signedout')currentUser=null;\nif(scenario==='external_viewer'||scenario==='customer_viewer')userProfile.company_code='external';\nvar customerPortalSearchActive=scenario==='portal', rpcCalls=[],signedHandler;\nvar USER_ACCESS_ROLE_OPTIONS=[['system_admin'],['dept_admin'],['sales_staff'],['sales_viewer']];\nvar userCompanyCode=p=>p.company_code,accessRoleCode=p=>p.role_code,isSystemAdmin=()=>userProfile.role_code==='system_admin';\nvar isExternalViewer=()=>userProfile.company_code==='external',isCustomerViewer=()=>userProfile.role_code==='customer_viewer';\nvar userPermissionAllowed=(p,k,d)=>p.permission_overrides[k]??d;\nfunction hasInternalScreenTabProfile() {\n  return !!(currentUser && userProfile && userProfile.id === currentUser.id &&\n    userProfile.status !== \"pending\" && userProfile.status !== \"suspended\" && !isCustomerViewer() && !isExternalViewer());\n}\nfunction canViewProductSearch() {\n  return userPermissionAllowed(userProfile, \"product_search.view\", !!userProfile);\n}\nfunction isCustomerPortalSearchMode() {\n  return !!customerPortalSearchActive;\n}\nvar sb={auth:{onAuthStateChange(cb){signedHandler=cb}},rpc:async (n,a)=>{rpcCalls.push([n,a]);return {data:a.p_karte==='00000-000000000022'?[{karte_number:a.p_karte,fields:{part_name:{value:'検証用部品'},vehicle_model:{value:'長い型式-TEST-123456789012345678901234567890'}}}]:[],error:null}}};\ndocument.querySelectorAll('.screen.active').forEach(s=>s.classList.remove('active'));\ndocument.getElementById('screen-search').classList.add('active');document.documentElement.lang='ja';";
  const cases = [
    ["sales_staff", 1366, 768, true], ["sales_staff", 1280, 600, true],
    ["sales_viewer", 390, 640, true], ["sales_viewer", 320, 568, true],
    ["system_admin", 1280, 768, true], ["customer_viewer", 390, 640, false],
    ["portal", 1280, 768, false], ["blocked", 1280, 600, false],
    ["suspended", 1280, 600, false], ["signedout", 1280, 600, false],
    ["service_account", 1280, 600, false], ["external_viewer", 1280, 600, false]
  ];
  for (const [role, width, height, permitted] of cases) {
    const page = await browser.newPage({viewport:{width, height}});
    try {
      const assets = {
        "/styles.css": ["text/css", file("styles.css")],
        "/preview.css": ["text/css", file("assets/recycle-karte/preview.css")],
        "/fixture.js": ["text/javascript", setup],
        "/preview.js": ["text/javascript", file("assets/recycle-karte/preview.js")]
      };
      await page.route("**/*", route => {
        if (route.request().isNavigationRequest()) return route.fulfill({contentType:"text/html; charset=utf-8", body:html});
        const asset = assets[new URL(route.request().url()).pathname];
        return asset ? route.fulfill({contentType:asset[0] + "; charset=utf-8", body:asset[1]}) : route.abort();
      });
      await page.goto("http://karte.test/?role=" + role);
      const form = page.locator(".recycle-karte-form");
      assert.equal(await form.count(), 1, role);
      assert.equal(await form.isVisible(), permitted, role);
      assert.equal(await page.locator(".recycle-karte-options").isVisible(), role === "system_admin", role);
      if (!permitted) continue;
      const number = page.locator("#recycle-karte-number");
      await number.fill("２２");
      await number.press("Enter");
      const modal = page.locator("dialog[open]");
      await modal.getByText("検証用部品", {exact:true}).waitFor();
      assert.ok((await modal.textContent()).includes("00000-000000000022"));
      assert.deepEqual(await page.evaluate(() => rpcCalls.map(([name]) => name)), ["dcats_recycle_karte_read"]);
      for (const target of [form, modal]) {
        assert.ok(await target.evaluate(el => el.scrollWidth <= el.clientWidth + 1), role + " " + width);
      }
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), role + " " + width);
      await page.screenshot({path:path.join(output, "karte-" + role + "-" + width + ".png")});
      await modal.getByRole("button", {name:"閉じる"}).click();
      await number.fill("23");
      await number.press("Enter");
      await modal.waitFor();
      assert.ok(!(await modal.textContent()).includes("検証用部品"));
      await page.evaluate(() => signedHandler("SIGNED_OUT"));
      assert.equal(await form.isVisible(), false);
      assert.equal(await modal.count(), 0);
    } finally {
      await page.close();
    }
  }
};
