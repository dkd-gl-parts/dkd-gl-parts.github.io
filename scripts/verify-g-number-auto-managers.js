const fs = require("node:fs");
const vm = require("node:vm");
const assert = require("node:assert/strict");
const src = fs.readFileSync("app.js", "utf8");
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
