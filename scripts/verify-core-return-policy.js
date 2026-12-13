const fs = require("fs");
const path = require("path");
const vm = require("vm");

const root = path.resolve(__dirname, "..");
const source = fs.readFileSync(path.join(root, "app.js"), "utf8");
const html = fs.readFileSync(path.join(root, "index.html"), "utf8");
const css = fs.readFileSync(path.join(root, "styles.css"), "utf8");

function sourceBetween(startText, endText) {
  const start = source.indexOf(startText);
  const end = source.indexOf(endText, start + startText.length);
  if (start < 0 || end < start) throw new Error(`${startText} could not be isolated`);
  return source.slice(start, end);
}

const policySource = sourceBetween("function coreReturnRequiredDefault", "function imageProductKindOptions");
const policySandbox = {
  normalizeProductKind(kind) { return String(kind || "rebuilt").toLowerCase(); },
  formatYen(value) { return Number(value).toLocaleString("en-US"); },
  t(key) { return key; },
  esc(value) { return String(value); }
};
vm.runInNewContext(`${policySource}; result = { requiredDefault: coreReturnRequiredDefault, policy: coreReturnPolicyForKind, render: renderCoreReturnPolicyHtml, chargeText: coreReturnChargeText };`, policySandbox);

if (!policySandbox.result.requiredDefault("rebuilt")) throw new Error("rebuilt must require core return by default");
if (policySandbox.result.requiredDefault("aftermarket_new")) throw new Error("aftermarket new must not require core return by default");
if (policySandbox.result.policy("rebuilt", []).required !== true) throw new Error("missing rebuilt policy must keep the rebuilt default");
if (policySandbox.result.policy("aftermarket_new", []).required !== false) throw new Error("missing aftermarket policy must keep the no-return default");
const productionPolicyHtml = policySandbox.result.render("rebuilt", [], { compact: true, vertical: true, showTitle: false, showCharge: false });
if (!productionPolicyHtml.includes("core_return_required_label") || productionPolicyHtml.includes("core_charge_short")) {
  throw new Error("manufacturing core terms must show core return without the core charge");
}
const standardPolicyHtml = policySandbox.result.render("rebuilt", [], { compact: true, vertical: true, showTitle: false });
if (!standardPolicyHtml.includes("core_charge_short")) {
  throw new Error("core charge must remain visible outside manufacturing detail");
}

for (const kind of ["rebuilt", "aftermarket_new"]) {
  for (const charge of [null, undefined, "", 0, "0"]) {
    const rows = [{ product_kind: kind, core_return_required: true, core_charge_jpy: charge }];
    if (policySandbox.result.chargeText(policySandbox.result.policy(kind, rows)) !== "") {
      throw new Error("Unset and zero core charges must leave the displayed value blank");
    }
  }
}
const pricedPolicy = policySandbox.result.policy("rebuilt", [{ product_kind: "rebuilt", core_return_required: true, core_charge_jpy: 4800 }]);
if (policySandbox.result.chargeText(pricedPolicy) !== "¥4,800" ||
    policySandbox.result.chargeText(policySandbox.result.policy("aftermarket_new", [])) !== "") {
  throw new Error("Positive core charges must display yen; no-return products must leave the charge blank");
}

const costSource = sourceBetween("function manufacturingCostCoreCostForProduct", "function manufacturingCostCoreCostForCategory");
const costSandbox = {
  manufacturingCostSettings() { return {}; },
  manufacturingCostProductCategory(product) { return product.category_code || ""; }
};
vm.runInNewContext(`${costSource}; result = manufacturingCostCoreCostForProduct;`, costSandbox);
const product = { dkd_shohin_id: 100, category_code: "starter" };
const settings = { productKind: "rebuilt", coreCost: 1500, categoryCoreCosts: { starter: 2000 } };

let cost = costSandbox.result(product, settings);
if (cost.amount !== 2000 || cost.source !== "category") throw new Error("manufacturing core cost must use the category acquisition cost");
cost = costSandbox.result(product, { productKind: "aftermarket_new", coreCost: 1500, categoryCoreCosts: { starter: 2000 } });
if (cost.amount !== 2000 || cost.source !== "category") throw new Error("manufacturing core cost must not depend on the customer return policy");
cost = costSandbox.result({ dkd_shohin_id: 101, category_code: "alternator" }, { coreCost: 1500, categoryCoreCosts: {} });
if (cost.amount !== 1500 || cost.source !== "default") throw new Error("manufacturing core cost must fall back to the GLTEK default");
if (/core_charge_jpy|coreReturnPolicyForKind|manufacturingCostCorePolicyMap/.test(costSource)) {
  throw new Error("manufacturing core acquisition cost must remain separate from customer core billing");
}

[
  "pf-core-policy-kind",
  "pf-core-return-required",
  "pf-core-charge",
  "sales-core-return-required",
  "sales-core-charge",
  "sales_core_policy_help"
].forEach((fragment) => {
  if (!html.includes(fragment)) throw new Error(`core return form control is missing: ${fragment}`);
});

[
  "detail-sales-terms-grid",
  "detail-sales-terms-panel",
  "detail-sales-overview-grid",
  ".detail-sales-overview-grid > .ec-mall-summary-block",
  "width: min(100%, 280px)",
  "grid-template-columns: 132px minmax(0, 1fr)",
  ".detail-sales-terms-panel .core-return-policy-panel.vertical .core-return-policy-item",
  "core-return-badge.required",
  "core-return-badge.not-required",
  "production-core-policy-row",
  ".core-return-policy-panel.vertical .core-return-policy-grid"
].forEach((fragment) => {
  if (!css.includes(fragment)) throw new Error(`core return style is missing: ${fragment}`);
});

const saveSource = sourceBetween("async function saveCoreProductPolicyForDkd", "function setProductFormFieldMode");
[
  '.eq("dkd_shohin_id", dkd)',
  '.eq("product_kind", formValue.kind)',
  "core_return_required: formValue.required",
  "core_charge_jpy: formValue.charge"
].forEach((fragment) => {
  if (!saveSource.includes(fragment)) throw new Error(`product-kind core return save is missing: ${fragment}`);
});

const productionSource = sourceBetween("function renderProductionCorePolicies", "function renderProductionComponents");
if (!productionSource.includes("renderProductionCorePolicies(detail.productVariants)")) {
  throw new Error("manufacturing detail must render core return terms below inventory/core information");
}
const productionLayoutSource = sourceBetween("async function renderProductionDetail", "async function loadProductionDetailData");
[
  "production-section production-core-section",
  "renderProductionCoreSummary(row, detail)",
  "class='production-core-meta'",
  "renderProductionCorePolicies(detail.productVariants)"
].forEach((fragment) => {
  if (!productionLayoutSource.includes(fragment)) throw new Error(`manufacturing core layout is missing: ${fragment}`);
});
const summaryIndex = productionLayoutSource.indexOf("renderProductionCoreSummary(row, detail)");
const metaIndex = productionLayoutSource.indexOf("class='production-core-meta'");
const policyIndex = productionLayoutSource.lastIndexOf("renderProductionCorePolicies(detail.productVariants)");
if (!(summaryIndex < metaIndex && metaIndex < policyIndex)) {
  throw new Error("manufacturing core return terms must remain below the inventory/core summary");
}
if (!productionSource.includes("vertical: true")) {
  throw new Error("manufacturing core return terms must use the compact vertical layout");
}
if (!productionSource.includes("showCharge: false")) {
  throw new Error("manufacturing detail must hide the core charge and show only core return");
}

const salesDetailSource = sourceBetween("function renderPanelStatic", "async function loadProductVariantsForCurrent");
const salesCoreWrapSource = sourceBetween("function renderCoreReturnPolicyWrapForCurrent", "function bindProductKindPanelActions");
if (!salesCoreWrapSource.includes("compact: true, vertical: true, showTitle: false")) {
  throw new Error("sales core return terms must use the compact vertical layout without a repeated heading");
}
if (!html.includes("sales-conditions-terms") || !html.includes('id="product-kind-wrap"') || !html.includes('id="core-return-policy-wrap"')) {
  throw new Error("sales product kind, stock, core return and core charge must share one compact panel");
}
if (!html.includes("sales-conditions-market") || !css.includes(".sales-conditions-panel")) {
  throw new Error("the EC market summary must remain in the fixed sales conditions panel");
}
if (!salesDetailSource.includes("renderCoreReturnPolicyWrapForCurrent()") || !salesDetailSource.includes("updateSalesProductStatusBadges()")) {
  throw new Error("sales detail must render and summarize the selected product-kind core policy");
}

const productKindPanelSource = sourceBetween("function renderProductKindPanelHtml", "function renderProductKindWrapForCurrent");
if (!productKindPanelSource.includes("selectedMeta.stockQty") || !productKindPanelSource.includes("detail-sales-term-row")) {
  throw new Error("sales product kind and aggregated stock must use part-detail-style rows");
}

if ((source.match(/core_return_policy:/g) || []).length !== 3) {
  throw new Error("core return labels must be translated for all supported languages");
}

if ((source.match(/sales_core_policy_help:/g) || []).length !== 3) {
  throw new Error("sales pricing core-policy help must be translated for all supported languages");
}

const salesCoreFormSource = sourceBetween("function salesPricingCanEditCorePolicy", "function salesPricingProductVariantIdForKind");
const salesCoreControls = {
  required: { value: "required", checked: false, disabled: false },
  notRequired: { value: "not_required", checked: false, disabled: false },
  charge: { value: "4800", disabled: false },
  chargeRow: { classList: { toggle() {} } }
};
const salesCoreSandbox = {
  document: {
    querySelectorAll() { return [salesCoreControls.required, salesCoreControls.notRequired]; },
    querySelector() { return [salesCoreControls.required, salesCoreControls.notRequired].find((input) => input.checked) || null; },
    getElementById(id) {
      if (id === "sales-core-charge") return salesCoreControls.charge;
      if (id === "sales-core-charge-row") return salesCoreControls.chargeRow;
      return null;
    }
  },
  canEditBasePrice: () => true,
  canEdit: () => true,
  coreReturnPolicyForKind: policySandbox.result.policy,
  salesPricingCurrentProductKind: () => "rebuilt",
  currentProductVariants: [],
  t: (key) => key
};
vm.runInNewContext(`${salesCoreFormSource}; result = { setState: setSalesPricingCoreReturnState, formValue: salesPricingCorePolicyFormValue };`, salesCoreSandbox);
salesCoreSandbox.result.setState(false);
if (!salesCoreControls.notRequired.checked || !salesCoreControls.charge.disabled || salesCoreControls.charge.value !== "") {
  throw new Error("no-return selection must clear and disable the sales-pricing core charge");
}
const noReturnValue = salesCoreSandbox.result.formValue();
if (noReturnValue.required !== false || noReturnValue.charge !== null) {
  throw new Error("no-return sales pricing must save a null core charge");
}
salesCoreSandbox.result.setState(true);
salesCoreControls.charge.value = "4800";
const requiredValue = salesCoreSandbox.result.formValue();
if (requiredValue.required !== true || requiredValue.charge !== 4800 || salesCoreControls.charge.disabled) {
  throw new Error("return-required sales pricing must accept a non-negative integer core charge");
}

const salesPricingSaveSource = sourceBetween("async function saveSalesPricing", "async function enterSalesPricingMgmt");
[
  '.rpc("save_product_fixed_prices"',
  "target_fixed_prices: fixedPayload.target_fixed_prices",
  "expected_fixed_prices: fixedPayload.expected_fixed_prices",
  "target_update_core_policy: updateCorePolicy",
  "target_core_return_required: corePolicy.required",
  "target_core_charge_jpy: corePolicy.charge",
  "salesPricingSavePending"
].forEach((fragment) => {
  if (!salesPricingSaveSource.includes(fragment)) throw new Error(`atomic sales/core pricing save is missing: ${fragment}`);
});
if (salesPricingSaveSource.includes('.from("product_base_prices")') || salesPricingSaveSource.includes('.from("product_base_price_history")')) {
  throw new Error("sales pricing must not use browser-controlled multi-step price writes");
}

console.log("core return policy guard passed");
