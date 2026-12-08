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
  const app = file("app.js");
  const ast = require("acorn").parse(app, {ecmaVersion:"latest"});
  const functions = ["hasInternalScreenTabProfile", "canViewProductSearch", "isCustomerPortalSearchMode", "canManageSalesOrders", "hasAccessRole"];
  const checks = functions.map(name => {
    const declaration = ast.body.find(node => node.type === "FunctionDeclaration" && node.id.name === name);
    assert.ok(declaration, name);
    return app.slice(declaration.start, declaration.end);
  });
  const setup = `
    const scenario = new URLSearchParams(location.search).get("role");
    const staffScenario = ["blocked", "portal", "suspended", "signedout"].includes(scenario);
    const currentUser = scenario === "signedout" ? null : {id:"fixture"};
    const userProfile = {
      id:"fixture",
      role_code:staffScenario ? "sales_staff" : scenario === "product_denied" ? "sales_editor" : scenario === "sales_denied" ? "system_admin" : scenario,
      company_code:["external_viewer", "customer_viewer"].includes(scenario) ? "external" : "daiko",
      status:scenario === "suspended" ? "suspended" : "active",
      permission_overrides:{"product_search.view":!["blocked", "product_denied"].includes(scenario),
        ...(scenario === "sales_denied" ? {"sales_order.manage":false} : {})}
    };
    let currentProduct = null;
    const productDkdId = p => p.id;
    const productKindLabel = kind => kind || "";
    const salesDetailPrimaryPartNumber = p => p.genuine_part_number;
    let searchRequestSeq = 0;
    const canViewProductInfo = () => scenario !== "product_denied";
    const customerOrderFeatureEnabled = key => key === "internal_management";
    function resetProductSearchForMenu() {
      searchRequestSeq++;
      document.getElementById("list").textContent = "";
    }
    async function runProductSearch(options) {
      searchRequestSeq++;
      document.getElementById("list").textContent = options.kartePart;
    }
    const customerPortalSearchActive = scenario === "portal";
    const USER_ACCESS_ROLE_OPTIONS = [["system_admin"], ["master_editor"], ["company_admin"], ["sales_editor"], ["sales_staff"], ["sales_viewer"]];
    const userCompanyCode = profile => profile.company_code;
    const accessRoleCode = profile => profile.role_code;
    const isSystemAdmin = () => userProfile.role_code === "system_admin";
    const isExternalViewer = () => userProfile.company_code === "external";
    const isCustomerViewer = () => userProfile.role_code === "customer_viewer";
    const userPermissionAllowed = (profile, key, fallback) => profile.permission_overrides[key] ?? fallback;
    ${checks.join("\n")}
    let signedHandler;
    const rpcCalls = [];
    const sb = {
      auth:{onAuthStateChange(handler) { signedHandler = handler; }},
      async rpc(name, args) {
        rpcCalls.push([name, args]);
        if (name.endsWith("_read_related")) return {data:{items:[{karte_number:"00000-000000000022",oe_part_number:"TEST-321",maker_part_number:"M-123",part_name:"検証用カルテ品名"}],total:1,part_match:false},error:null};
        const card = {karte_number:args.p_karte, fields:{
          oe_part_number:{value:"TEST-321"}, part_name:{value:"検証用部品"}, vehicle_model:{value:"長い型式-TEST-123456789012345678901234567890"}
        }};
        return {data:args.p_karte === "00000-000000000022" ? [card] : [], error:null};
      }
    };
    document.querySelectorAll(".screen.active").forEach(screen => screen.classList.remove("active"));
    document.getElementById("screen-search").classList.add("active");
    document.documentElement.lang = "ja";
  `;
  const cases = [
    ["company_admin", 1366, 768, true], ["sales_editor", 390, 640, true],
    ["sales_denied", 1280, 600, true], ["product_denied", 390, 640, false],
    ["master_editor", 1366, 768, true], ["sales_staff", 1366, 768, true], ["sales_staff", 1280, 600, true],
    ["sales_viewer", 390, 640, true], ["sales_viewer", 320, 568, true],
    ["system_admin", 1280, 768, true], ["customer_viewer", 390, 640, false],
    ["portal", 1280, 768, false], ["blocked", 1280, 600, false],
    ["suspended", 1280, 600, false], ["signedout", 1280, 600, false],
    ["service_account", 1280, 600, false], ["external_viewer", 1280, 600, false]
  ];
  const assets = {
    "/styles.css": ["text/css", file("styles.css")],
    "/preview.css": ["text/css", file("assets/recycle-karte/preview.css")],
    "/fixture.js": ["text/javascript", setup],
    "/preview.js": ["text/javascript", file("assets/recycle-karte/preview.js")]
  };
  for (const [role, width, height, permitted] of cases) {
    const page = await browser.newPage({viewport:{width, height}});
    try {
      await page.route("**/*", route => {
        if (route.request().isNavigationRequest()) return route.fulfill({contentType:"text/html; charset=utf-8", body:html});
        const asset = assets[new URL(route.request().url()).pathname];
        return asset ? route.fulfill({contentType:asset[0] + "; charset=utf-8", body:asset[1]}) : route.abort();
      });
      await page.goto("http://karte.test/?role=" + role);
      const form = page.locator(".recycle-karte-form");
      assert.equal(await form.count(), 1, role);
      assert.equal(await form.isVisible(), permitted, role);
      assert.equal(await page.locator(".recycle-karte-options").isVisible(), ["system_admin", "sales_denied"].includes(role), role);
      const relatedAllowed = ["system_admin", "master_editor", "company_admin", "sales_editor", "product_denied"].includes(role);
      await page.evaluate(() => {
        currentProduct = {id:42, genuine_part_number:"TEST-321"};
        document.getElementById("panel-topbar-title").textContent = "Fixture";
      });
      if (relatedAllowed) {
        await page.waitForFunction(() => !document.querySelector(".recycle-karte-sidebar").hidden ||
          !document.querySelector(".recycle-karte-launcher-slot").hidden);
        await page.evaluate(() => {
          const sidebar = document.querySelector(".recycle-karte-sidebar");
          (sidebar.hidden ? document.querySelector(".recycle-karte-detail-launcher") :
            document.querySelector(".recycle-karte-sidebar-open")).click();
        });
        const list = page.locator("dialog[open]");
        await list.getByText("00000-000000000022", {exact:true}).waitFor();
        assert.ok(await list.getByText("検証用カルテ品名", {exact:true}).isVisible(), role);
        assert.equal(await list.getByRole("button", {name:/詳細/}).isEnabled(), permitted, role);
        assert.ok(await list.evaluate(el => el.scrollWidth <= el.clientWidth + 1), role + " " + width);
        await page.screenshot({path:path.join(output, "related-" + role + "-" + width + ".png")});
        assert.ok(await page.evaluate(() => rpcCalls.some(([name,args]) =>
          name === "dcats_recycle_karte_read_related" && String(args.p_product) === "42")));
        await list.getByRole("button", {name:"閉じる"}).click();
      } else {
        assert.ok(await page.locator(".recycle-karte-sidebar").isHidden(), role);
        assert.ok(await page.locator(".recycle-karte-launcher-slot").isHidden(), role);
        assert.equal(await page.evaluate(() => rpcCalls.length), 0, role);
      }
      await page.evaluate(() => {
        currentProduct = null;
        document.getElementById("panel-topbar-title").textContent = "";
      });
      if (!permitted) continue;
      const number = page.locator("#recycle-karte-number");
      const part = page.locator("#q");
      await part.fill("31100-PYM-004");
      await number.fill("２２");
      assert.equal(await part.inputValue(), "31100-PYM-004");
      await number.press("Enter");
      assert.equal(await part.inputValue(), "");
      assert.equal(await number.inputValue(), "２２");
      const modal = page.locator("dialog[open]");
      await modal.getByText("検証用部品", {exact:true}).waitFor();
      assert.ok((await modal.textContent()).includes("00000-000000000022"));
      assert.deepEqual(await page.evaluate(() => rpcCalls.map(([name]) => name).filter(name => !name.endsWith("_read_related"))), ["dcats_recycle_karte_read"]);
      for (const target of [form, modal]) {
        assert.ok(await target.evaluate(el => el.scrollWidth <= el.clientWidth + 1), role + " " + width);
      }
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), role + " " + width);
      await page.screenshot({path:path.join(output, "karte-" + role + "-" + width + ".png")});
      await modal.getByRole("button", {name:"閉じる"}).click();
      await page.locator(".recycle-karte-dialog").waitFor({state:"detached"});
      assert.equal(await page.locator("#list").textContent(), "TEST-321");
      await part.fill("A007TA3491");
      assert.equal(await number.inputValue(), "２２");
      await page.locator("#search-btn").click();
      assert.equal(await number.inputValue(), "");
      assert.equal(await part.inputValue(), "A007TA3491");

      await number.fill("23");
      await part.press("Enter");
      assert.equal(await number.inputValue(), "");
      assert.equal(await part.inputValue(), "A007TA3491");

      await number.fill("23");
      await form.locator('button[type="submit"]').click();
      assert.equal(await part.inputValue(), "");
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
