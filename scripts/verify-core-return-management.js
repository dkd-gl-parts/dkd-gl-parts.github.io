const fs = require("fs");

const app = fs.readFileSync("app.js", "utf8");
const html = fs.readFileSync("index.html", "utf8");
const css = fs.readFileSync("styles.css", "utf8");

function requireText(source, fragment, message) {
  if (!source.includes(fragment)) throw new Error(message || `Missing contract: ${fragment}`);
}

[
  'action: "core-return-mgmt"',
  'enterCoreReturnManagement()',
  'sb.rpc("list_core_return_management"',
  'sb.rpc("get_core_return_management_detail"',
  'sb.rpc("register_core_return_receipt"',
  'sb.rpc("inspect_core_return"',
  'sb.rpc("complete_core_charge_refund"',
  'return_sheet: "コア返却シート"',
  'manual_identification: "受注・得意先から照合"',
  'replacement_return: "代替品の返却"',
  'wrong_item: "異なるコア"',
  'refund_review: "返金確認へ"',
  'coreReturnManagementEventLabel',
  'customer_order_core_charge_refund_pending',
  'customer_order_core_charge_refunded',
  't("core_return_serial_not_required")',
  '返金済みにする',
  'コア代金返金',
  'btn-logout-core-return-mgmt',
  'btn-back-core-return-mgmt'
].forEach((fragment) => requireText(app, fragment));

if (app.includes("通常コアは不要")) {
  throw new Error("Core-return management must not imply that a billed return is unnecessary");
}

[
  'id="screen-core-return-mgmt"',
  'id="core-return-mgmt-search"',
  'id="core-return-mgmt-status"',
  'id="core-return-mgmt-list"',
  'id="core-return-mgmt-detail"',
  '返却管理番号・送り状・受注番号・得意先・品番・製造シリアル',
  '<option value="exception">相違・破損あり</option>'
].forEach((fragment) => requireText(html, fragment));

[
  ".core-return-mgmt-body",
  ".core-return-mgmt-workspace",
  ".core-return-mgmt-list-row.overdue",
  ".core-return-mgmt-sections",
  ".core-return-mgmt-refund-complete",
  ".core-return-mgmt-history-row"
].forEach((fragment) => requireText(css, fragment));

if (/addEventListener\("input"[\s\S]{0,120}refreshCoreReturnManagement/.test(app)) {
  throw new Error("Core-return search must run from Search/Enter, not on every input event");
}
if (!/core-return-mgmt-reload"\)\.addEventListener\("click"/.test(app)) {
  throw new Error("Core-return Search button is not wired");
}

console.log("Core-return management frontend verification passed.");

const vm = require("node:vm");
const assert = require("node:assert/strict");
const dates = app.slice(app.indexOf("var coreReturnDayFormat"), app.indexOf("function resetCoreReturnPage"));
const filter = vm.runInNewContext(dates + "\ncoreReturnByDate");
const fixtures = [
  {id:1, ordered_at:"2026-12-01T14:59:59Z", return_due_on:"2026-12-31"},
  {id:2, ordered_at:"2026-12-01T15:00:00Z", return_due_on:"2026-12-30"},
  {id:3, ordered_at:"2026-12-01T15:00:00Z", return_due_on:null},
  {id:4, ordered_at:null, return_due_on:"2027-01-01"}
];
function ids(type, start, end) {
  return filter(fixtures, type, start, end).map(row => row.id);
}
assert.deepEqual(ids("order","",""), [3,2,1,4]);
assert.deepEqual(ids("order","2026-12-02","2026-12-02"), [3,2]);
assert.deepEqual(ids("order","","2026-12-01"), [1]);
assert.deepEqual(ids("due","2026-12-31",""), [1,4]);
assert.deepEqual(ids("due","","2026-12-31"), [2,1]);
assert.deepEqual(ids("due","2027-01-02",""), []);
assert.deepEqual(fixtures.map(row => row.id), [1,2,3,4]);

const bind = app.slice(app.indexOf("function bindCoreReturnFilters()"), app.indexOf('document.getElementById("core-return-mgmt-reload").addEventListener'));
assert.ok(bind.includes("bindCoreReturnFilters();"));
vm.runInNewContext(bind, {document: {getElementById: () => null}});
