const fs = require("fs");
const path = require("path");

const root = path.resolve(__dirname, "..");
const app = fs.readFileSync(path.join(root, "app.js"), "utf8");
const html = fs.readFileSync(path.join(root, "index.html"), "utf8");

function expect(condition, message) {
  if (!condition) throw new Error(message);
}

function functionSource(name) {
  const start = app.indexOf(`function ${name}(`);
  expect(start >= 0, `Missing function: ${name}`);
  const next = app.indexOf("\nfunction ", start + 10);
  return app.slice(start, next >= 0 ? next : app.length);
}

expect(app.includes('access_role_master_editor: "販売管理者"'), "Japanese manager label is not Sales Management Manager");
expect(app.includes('access_role_master_editor: "Sales Administration Manager"'), "English manager label is not Sales Administration Manager");
expect(app.includes('["master_editor", "販売管理者"]'), "Sales Management Manager option is missing");
expect(app.includes('["sales_staff", "販売スタッフ"]'), "Sales Management Staff option is missing");

expect(functionSource("canEditBasePrice").includes('"master_editor"'), "Sales Management must manage base prices");
expect(functionSource("canManageCustomerAccess").includes('"master_editor"'), "Sales Management must manage customers");
expect(functionSource("canManagePurchaseLinks").includes('"master_editor"'), "Sales Management must manage purchase links");
expect(functionSource("canUseRakutenResearch").includes('"master_editor"'), "Sales Management must run price research");

[
  "canViewProductionFeatures",
  "canViewCoreManagement",
  "canManageProductionRecords",
  "canViewManufacturingReport",
  "canManageCompatibility",
  "canEditCompatibility",
  "canViewInternalComponents",
  "canManageComponentNameMaster",
  "canManageComponentCompatibility",
  "canEditProductKindStockMgmt",
].forEach((name) => {
  expect(!functionSource(name).includes('"master_editor"'), `${name} still grants the Sales Management base role`);
});
expect(functionSource("canUseUserManagement").includes('"master_editor"'), "Sales Management Manager must manage Sales Management Staff accounts");

expect(functionSource("canManageCustomerAccounts").includes("canManageCustomerAccess()"), "Customer account management is not tied to customer access permission");
[
  "renderCustomerAccountIssuance",
  "loadCustomerAccountUsers",
  "renderCustomerAccountUsers",
  "updateCustomerAccountUserStatus",
  "sendCustomerAccountPasswordReset",
  "transferCustomerAccountAdmin",
  "issueCustomerAccount",
].forEach((name) => {
  const source = functionSource(name);
  expect(source.includes("canManageCustomerAccounts()"), `${name} does not use customer account permission`);
  expect(!source.includes("isSystemAdmin()"), `${name} is still limited to system administrators`);
});

expect(app.includes('case "master_editor": return "商品・画像、販売/基準価格、得意先、仕入/価格調査、販売スタッフ管理";'), "Manager permission summary was not updated");
expect(app.includes('case "sales_staff": return "商品・画像の日常操作と販売/基準/仕入価格の閲覧";'), "Staff permission summary was not added");
expect(html.includes(">得意先管理権限</span>"), "Customer account section badge was not updated");

console.log("Sales Management permission contract: OK");

{
  const fs = require("node:fs");
  const vm = require("node:vm");
  const assert = require("node:assert/strict");
  const src = app;
  new vm.Script(src);
  const ctx = { isCustomerPortalSearchMode: () => ctx.portal };
  vm.runInNewContext(src.match(/var RETIRED_INTERNAL_ACCESS_ROLES = .*;/)[0] + "\n" +
    ["userAccessRoleCode","accessRoleCode","userCompanyCode","hasAccessRole","isSystemAdmin",
     "userPermissionOverrides","userPermissionAllowed","normalizeAccessRoleForCompany",
     "legacyGroupFromCompany","isExternalViewerProfile","isExternalViewer","canEdit",
     "canEditSalesPricing","canIssueGltekPartNumber","canAutoIssueGNumber"]
      .map(name => src.match(new RegExp("function " + name + "\\([^]*?\\n}"))[0]).join("\n"), ctx);
  for (const role_code of ["master_editor","dept_admin","sales_staff","business_admin","production_editor","system_admin"]) {
    const manager = ["master_editor","dept_admin","system_admin"].includes(role_code);
    ctx.userProfile = {role_code,company_code:"daiko",status:"active",permission_overrides:{}};
    assert.equal(ctx.canIssueGltekPartNumber(), role_code === "system_admin");
    for (const key of ["product_add","product_edit"]) assert.equal(ctx.canAutoIssueGNumber(key), manager);
    assert.equal(ctx.canAutoIssueGNumber("sales_pricing"), manager && role_code !== "dept_admin");
    ctx.portal = true;
    assert.equal(ctx.canAutoIssueGNumber("product_edit"), false);
    ctx.portal = false;
    if (!manager || role_code === "system_admin") continue;
    const p = ctx.userProfile;
    p.permission_overrides["sales_pricing.manage"] = true;
    assert.equal(ctx.canAutoIssueGNumber("sales_pricing"), true);
    p.permission_overrides["product.manage"] = false;
    assert.equal(ctx.canAutoIssueGNumber("product_edit"), false);
    p.permission_overrides["gltek_part_number.issue"] = false;
    assert.equal(ctx.canAutoIssueGNumber("sales_pricing"), false);
    p.permission_overrides = {};
    p.status = "suspended";
    assert.equal(ctx.canAutoIssueGNumber("product_edit"), false);
    p.status = "active";
    p.company_code = "external";
    assert.equal(ctx.canAutoIssueGNumber("product_edit"), false);
    p.company_code = "gltek";
    assert.equal(ctx.canAutoIssueGNumber("product_add"), true);
    assert.equal(ctx.canIssueGltekPartNumber(), role_code === "dept_admin");
  }
  assert.match(src, /if \(!canAutoIssueGNumber\(options.context\)\) return/);
  assert.match(src, /r.error && canIssueGltekPartNumber\(\) && shouldTryLegacyGltekIssueRpc/);
}
