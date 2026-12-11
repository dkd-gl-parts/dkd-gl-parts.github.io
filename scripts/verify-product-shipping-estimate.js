const fs = require("fs");
const path = require("path");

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

[
  "pf-shipping-fields",
  "pf-shipping-weight",
  "pf-shipping-package-size",
  "sales-shipping-estimate-section",
  "sales-shipping-estimate-wrap"
].forEach((id) => {
  if (!html.includes(`id="${id}"`)) throw new Error(`shipping estimate control is missing: ${id}`);
});

const profileLoad = sourceBetween("async function fetchCoreProductShippingProfile", "function shippingProfileText");
if (!profileLoad.includes('from("core_products")') ||
    !profileLoad.includes("shipping_weight_kg,shipping_size_cm,shipping_package_size_label")) {
  throw new Error("product shipping profile must load all persisted fields from core_products");
}

const managementWeightLoad = sourceBetween("async function loadPartsMgmtShippingWeights", "function partsMgmtWeightText");
[
  'from("core_products")',
  '.select("dkd_shohin_id,shipping_weight_kg")',
  '.in("dkd_shohin_id", dkdIds)',
  "partsMgmtWeightLoadFailed = true",
  "row.shipping_weight_kg ="
].forEach((fragment) => {
  if (!managementWeightLoad.includes(fragment)) throw new Error(`product management weight lookup is incomplete: ${fragment}`);
});

const managementLoad = sourceBetween("async function loadPartsMgmt", "function renderPartsMgmt");
if ((managementLoad.match(/await loadPartsMgmtShippingWeights\(partsMgmtData\)/g) || []).length !== 2) {
  throw new Error("both product-management result paths must load product weights before rendering");
}
const managementEnter = sourceBetween("async function enterPartsMgmt", "async function loadPartsMgmtShippingWeights");
if (!managementEnter.includes('partsMgmtWeightSortDirection = ""')) {
  throw new Error("product management must begin with the existing unsorted result order");
}

const managementRender = sourceBetween("function renderPartsMgmt", "async function openPartForm");
[
  't("product_shipping_weight")',
  "partsMgmtWeightText(p.shipping_weight_kg)",
  "parts-mgmt-weight",
  "partsMgmtWeightLoadFailed",
  't("product_weight_list_load_failed")',
  "role='status'"
].forEach((fragment) => {
  if (!managementRender.includes(fragment)) throw new Error(`product management weight display is incomplete: ${fragment}`);
});

const managementWeightTextSource = sourceBetween("function partsMgmtWeightText", "async function loadPartsMgmt");
const managementWeightText = new Function(`${managementWeightTextSource}\nreturn partsMgmtWeightText;`)();
if (managementWeightText(null) !== "-" || managementWeightText("4.80") !== "4.8" || managementWeightText(-1) !== "-") {
  throw new Error("product management weight formatting must distinguish missing, valid, and invalid values");
}

const managementWeightSortSource = sourceBetween("function partsMgmtWeightNumber", "function partsMgmtWeightSortOrderLabel");
const managementWeightSort = new Function(`
  var partsMgmtData = [];
  var partsMgmtWeightSortDirection = "";
  ${managementWeightSortSource}
  return function(rows, direction) {
    partsMgmtData = rows;
    partsMgmtWeightSortDirection = direction;
    return partsMgmtRowsForDisplay();
  };
`)();
const managementWeightFixtures = [
  { code: "A", shipping_weight_kg: "4.8" },
  { code: "B", shipping_weight_kg: null },
  { code: "C", shipping_weight_kg: "3" },
  { code: "D", shipping_weight_kg: "4.80" },
  { code: "E", shipping_weight_kg: "invalid" }
];
if (managementWeightSort(managementWeightFixtures, "").map((row) => row.code).join("") !== "ABCDE" ||
    managementWeightSort(managementWeightFixtures, "ascending").map((row) => row.code).join("") !== "CADBE" ||
    managementWeightSort(managementWeightFixtures, "descending").map((row) => row.code).join("") !== "ADCBE") {
  throw new Error("product management weight sorting must preserve the default order, remain stable, and keep missing values last");
}
if (managementWeightFixtures.map((row) => row.code).join("") !== "ABCDE") {
  throw new Error("product management weight sorting must not mutate the source rows");
}

[
  "partsMgmtRowsForDisplay().forEach",
  "data-parts-weight-sort",
  "aria-sort='",
  "partsMgmtWeightSortActionLabel()",
  "partsMgmtWeightSortOrderLabel()",
  'weightSortButton.addEventListener("click", togglePartsMgmtWeightSort)'
].forEach((fragment) => {
  if (!managementRender.includes(fragment)) throw new Error(`product management weight sorting is incomplete: ${fragment}`);
});
const managementWeightSortActions = sourceBetween("function partsMgmtWeightSortOrderLabel", "async function loadPartsMgmt");
if (!managementWeightSortActions.includes('partsMgmtWeightSortDirection === "ascending" ? "descending" : "ascending"') ||
    !managementWeightSortActions.includes("renderPartsMgmt();")) {
  throw new Error("product management weight sort toggle is incomplete");
}

const formMode = sourceBetween("function setProductFormFieldMode", "function setCoreProductFormFields");
[
  'document.getElementById("pf-shipping-fields")',
  'document.getElementById("pf-shipping-weight")',
  'document.getElementById("pf-shipping-package-size")',
  'source === "parts" && !isAdd',
  'partFormShippingProfileState === "available"',
  'setCspStyle(shippingFields, "display", showShippingFields ? "" : "none")',
  'input.disabled = !enableShippingFields',
  '"product_shipping_loading"',
  '"product_shipping_unlinked"',
  '"product_shipping_load_failed"'
].forEach((fragment) => {
  if (!formMode.includes(fragment)) throw new Error(`product shipping form mode is incomplete: ${fragment}`);
});

const partFormOpen = sourceBetween("async function openPartForm", "async function savePartForm");
[
  "fetchCoreProductShippingProfile(dkdId)",
  "populateProductShippingSizeSelect(shippingProfile)",
  'if (!shippingSizesLoaded)',
  'partFormShippingProfileState = "available"',
  'setProductFormFieldMode("parts", mode)'
].forEach((fragment) => {
  if (!partFormOpen.includes(fragment)) throw new Error(`parts product edit must load shipping information: ${fragment}`);
});

const partFormSave = sourceBetween("async function savePartForm", "async function enterCoreListMgmt");
[
  'partFormShippingProfileState === "available"',
  'partFormShippingProfileState === "loading"',
  "shipping_weight_kg: shippingFormValue.shipping_weight_kg",
  "shipping_size_cm: shippingFormValue.shipping_size_cm",
  "shipping_package_size_label: shippingFormValue.shipping_package_size_label",
  'from("core_products")',
  '.eq("dkd_shohin_id", dkdId)',
  't("product_shipping_save_failed")'
].forEach((fragment) => {
  if (!partFormSave.includes(fragment)) throw new Error(`parts product edit must save shipping information: ${fragment}`);
});

const formOpen = sourceBetween("async function openCoreProductForm", "async function openCoreProductAddFromSearch");
if (!formOpen.includes("fetchCoreProductShippingProfile") || !formOpen.includes("populateProductShippingSizeSelect")) {
  throw new Error("product edit must load the saved profile and active package sizes");
}

const formSave = sourceBetween("async function saveCoreProductForm", "async function deletePart");
[
  "payload.shipping_weight_kg = shippingFormValue.shipping_weight_kg",
  "payload.shipping_size_cm = shippingFormValue.shipping_size_cm",
  "payload.shipping_package_size_label = shippingFormValue.shipping_package_size_label"
].forEach((fragment) => {
  if (!formSave.includes(fragment)) throw new Error(`product shipping save field is missing: ${fragment}`);
});

const rateLoad = sourceBetween("async function ensureSalesShippingRateRows", "async function fetchCoreProductShippingProfile");
if (!rateLoad.includes("fetchAllShippingRateRows(") || !rateLoad.includes("true")) {
  throw new Error("sales shipping estimates must use active shipping-master rows only");
}
const pagedRateLoad = sourceBetween("async function fetchAllShippingRateRows", "async function ensureSalesShippingRateRows");
if (!pagedRateLoad.includes('.range(from, from + SHIPPING_RATE_PAGE_SIZE - 1)') ||
    !pagedRateLoad.includes('if (activeOnly) query = query.eq("is_active", true)')) {
  throw new Error("sales shipping estimates must fetch every active shipping-master page");
}

const estimateRender = sourceBetween("function renderSalesShippingEstimate", "async function loadSalesShippingEstimateForCurrent");
[
  'id=\'sales-shipping-prefecture\'',
  'id=\'sales-shipping-carrier\'',
  'id=\'sales-shipping-service\'',
  'id=\'sales-shipping-package-size\'',
  't("sales_shipping_manual_size_note")',
  't("sales_shipping_size_only_note")',
  't("sales_shipping_weight_over")',
  "shippingFeeHtml(selectedRate.standard_fee_jpy, selectedRate.tax_type)",
  "shippingFeeHtml(selectedRate.remote_island_fee_jpy, selectedRate.tax_type)"
].forEach((fragment) => {
  if (!estimateRender.includes(fragment)) throw new Error(`sales shipping estimate is incomplete: ${fragment}`);
});
const destinationControl = estimateRender.indexOf("id='sales-shipping-prefecture'");
const sizeControl = estimateRender.indexOf("id='sales-shipping-package-size'");
const carrierControl = estimateRender.indexOf("id='sales-shipping-carrier'");
if (!(destinationControl >= 0 && sizeControl > destinationControl && carrierControl > sizeControl)) {
  throw new Error("shipping estimate must group destination and package size before carrier details");
}

const estimateVisibility = sourceBetween("function salesShippingEstimateShouldShow", "function bindSalesShippingEstimateActions");
if (!estimateVisibility.includes('detailCustomerShippingChargeRule !== "free"') ||
    !estimateVisibility.includes("updateSalesShippingEstimateVisibility")) {
  throw new Error("free-shipping customers must not be shown a separate shipping estimate");
}

const assert = require("node:assert/strict");
const { parseHTML } = require("linkedom");
const packageHelpers = sourceBetween("function shippingPackageKey", "async function fetchAllShippingRateRows");
const estimateHelpers = sourceBetween("function salesShippingUniqueValues", "async function loadSalesShippingEstimateForCurrent");
const runEstimate = new Function("parseHTML", `
  var document = parseHTML("<main id='qa-shipping-left'><button id='sales-shipping-destination-guide' hidden>Choose destination</button><div class='sales-shipping-charge-value'><strong id='qa-shipping-badge'>Separate</strong><span id='sales-shipping-charge-amount' hidden></span></div><div id='sales-shipping-charge-details' hidden></div></main><section id='sales-shipping-estimate-section'><div id='sales-shipping-estimate-wrap'></div></section>").document;
  var salesShippingRateRows, salesShippingProfile, salesShippingPrefectureCode, salesShippingCarrierName, salesShippingServiceName, salesShippingPackageKeyValue;
  var detailCustomerShippingChargeRule = "separate";
  var salesShippingEstimateView = { amountHtml: "", detailsHtml: "" };
  var leftTemplate = document.getElementById("qa-shipping-left").innerHTML;
  function t(key) { return key; }
  function esc(value) { return String(value == null ? "" : value).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/'/g, "&#39;"); }
  function shippingProfileText() { return "saved product profile"; }
  function shippingPrefectureOptionsHtml() { return "<option value='13'>Tokyo</option>"; }
  function shippingFeeHtml(fee, tax) { return "fee=" + fee + ";tax=" + tax; }
  function shippingRateVisibleNote(note) { return note || ""; }
  var shippingPermission = true;
  function canViewCustomerShippingRates() { return shippingPermission; }
  function setCspStyle() {}
  ${packageHelpers}
  ${estimateHelpers}
  return function(profile, rows, options) {
    options = options || {};
    salesShippingRateRows = rows;
    salesShippingProfile = profile;
    salesShippingPrefectureCode = options.noDestination ? "" : "13";
    salesShippingCarrierName = options.carrier || "";
    salesShippingServiceName = options.service || "";
    salesShippingPackageKeyValue = options.package ? shippingPackageKey(options.package) : "";
    detailCustomerShippingChargeRule = options.free ? "free" : "separate";
    shippingPermission = options.allowed !== false;
    renderSalesShippingEstimate(options.error);
    if (options.replaceLeft) { document.getElementById("qa-shipping-left").innerHTML = leftTemplate; bindSalesShippingDestinationGuide(); }
    var destination = document.getElementById("sales-shipping-prefecture");
    var guide = document.getElementById("sales-shipping-destination-guide");
    var focused = false, scrolled = false;
    if (destination) { destination.focus = function() { focused = true; }; destination.scrollIntoView = function() { scrolled = true; }; }
    if (guide && !guide.hidden) guide.click();
    return { html: document.getElementById("qa-shipping-left").innerHTML + document.getElementById("sales-shipping-estimate-wrap").innerHTML,
      leftHtml: document.getElementById("qa-shipping-left").innerHTML,
      badgeHidden: document.getElementById("qa-shipping-badge").hidden,
      rightHtml: document.getElementById("sales-shipping-estimate-wrap").innerHTML,
      package: salesShippingPackageKeyValue, service: salesShippingServiceName,
      visible: salesShippingEstimateShouldShow(), guideHidden: guide.hidden, focused: focused, scrolled: scrolled,
      highlighted: !!destination && destination.classList.contains("needs-destination"),
      describedBy: destination && destination.getAttribute("aria-describedby"),
      pendingResultCount: document.querySelectorAll(".sales-shipping-result.pending").length };
  };
`)(parseHTML);
const estimateRates = [60, 80, 100, 120, 140, 160].map((size, i) => ({
  carrier_name: "Test carrier", service_name: "Parcel", package_size_label: String(size),
  max_size_cm: size, max_weight_kg: [2, 5, 10, 15, 20, 30][i], prefecture_code: 13,
  standard_fee_jpy: size * 10, tax_type: "excluded", remote_island_fee_jpy: null
}));
for (const size of [60, 80, 100, 120, 140]) {
  for (const weight of [null, 4.3, 999]) {
    const result = runEstimate({ shipping_size_cm: size, shipping_package_size_label: String(size), shipping_weight_kg: weight }, estimateRates);
    assert.match(result.html, new RegExp("fee=" + size * 10 + ";tax=excluded"));
    assert.ok(!result.html.includes("sales_shipping_weight_over"));
    assert.ok(result.package.includes("|" + size + "|" + size + "|"));
  }
}
assert.match(runEstimate({ shipping_size_cm: 60, shipping_weight_kg: 4.3 }, estimateRates).html, /fee=600;/);
assert.match(runEstimate({ shipping_size_cm: 160, shipping_weight_kg: 31 }, estimateRates).html, /sales_shipping_weight_over/);
assert.match(runEstimate({ shipping_size_cm: 160, shipping_weight_kg: 30 }, estimateRates).html, /fee=1600;/);
const missingSize = runEstimate({ shipping_weight_kg: 4.3 }, estimateRates);
assert.equal(missingSize.package, "");
assert.match(missingSize.html, /sales_shipping_manual_size_note/);
assert.ok(!missingSize.html.includes("fee="));
const manualSize = runEstimate({ shipping_weight_kg: 4.3 }, estimateRates, { package: estimateRates[0] });
assert.doesNotMatch(manualSize.html, /sales_shipping_manual_size_note/);
assert.match(manualSize.html, /fee=600;/);
assert.match(runEstimate({ shipping_size_cm: 60 }, estimateRates, { noDestination: true }).html, /sales_shipping_select_prefecture/);
assert.match(runEstimate({ shipping_size_cm: 60 }, [], {}).html, /shipping_no_rates/);
assert.match(runEstimate(null, estimateRates, { error: true }).html, /sales_shipping_profile_load_error/);
assert.match(runEstimate({ shipping_size_cm: 60, shipping_weight_kg: 99 }, estimateRates.map(row => ({ ...row, standard_fee_jpy: 0 }))).html, /fee=0;/);
assert.match(runEstimate({ shipping_size_cm: 60 }, estimateRates.map(row => ({ ...row, prefecture_code: 27 }))).html, /sales_shipping_no_rate/);
assert.equal(runEstimate({ shipping_size_cm: 200 }, estimateRates).package, "");
const namedRate = { ...estimateRates[0], package_size_label: "BOX", max_size_cm: null };
assert.match(runEstimate({ shipping_package_size_label: "BOX", shipping_weight_kg: 5 }, [namedRate]).html, /sales_shipping_weight_over/);
assert.ok(!estimateRender.includes("weightPackage"), "Missing sizes must never fall back to weight");


// The destination prompt lives beside the left charge rule and focuses the current select.
const destinationPending = runEstimate({ shipping_size_cm: 60 }, estimateRates, { noDestination: true });
assert.equal(destinationPending.guideHidden, false);
assert.equal(destinationPending.highlighted, true);
assert.equal(destinationPending.describedBy, "sales-shipping-destination-guide");
assert.equal(destinationPending.focused, true);
assert.equal(destinationPending.scrolled, true);
assert.equal(destinationPending.pendingResultCount, 0, "do not repeat the destination prompt below the right controls");
const deniedGuide = runEstimate({ shipping_size_cm: 60 }, estimateRates, { noDestination: true, allowed: false });
assert.equal(deniedGuide.guideHidden, true);
assert.equal(deniedGuide.highlighted, false);
assert.equal(deniedGuide.visible, false);
const destinationChosen = runEstimate({ shipping_size_cm: 60 }, estimateRates);
assert.equal(destinationChosen.guideHidden, false, "the left guide remains available after destination selection");
assert.equal(destinationChosen.focused, true, "the retained guide still focuses the destination for changing it");
assert.equal(destinationChosen.scrolled, true);
assert.equal(destinationChosen.highlighted, false);
assert.equal(destinationChosen.badgeHidden, true, "a selected quote shows the amount without the separate-charge badge");
assert.equal(destinationPending.badgeHidden, false, "keep the charge condition while no quote is available");
assert.equal(destinationChosen.describedBy, null);
assert.equal(runEstimate({ shipping_size_cm: 60 }, estimateRates, { noDestination: true, free: true }).guideHidden, true);
assert.equal(runEstimate({ shipping_size_cm: 60 }, [], { noDestination: true }).guideHidden, true);
assert.equal(runEstimate(null, estimateRates, { noDestination: true, error: true }).guideHidden, true);
const missingPackageChosenDestination = runEstimate({ shipping_size_cm: 200 }, estimateRates);
assert.equal(missingPackageChosenDestination.pendingResultCount, 1, "retain the package-size guidance when a destination is selected");
const customerRenderHelpers = sourceBetween("function detailCustomerShippingRuleHtml", "async function fetchDetailCustomerPriceInfo");
const renderCustomer = new Function("parseHTML", "helpers", `
  var detailSelectedSalesCustomerId = "";
  function t(key) { return key; }
  function esc(value) { return String(value == null ? "" : value).replace(/&/g,"&amp;").replace(/</g,"&lt;"); }
  function salesManagementCustomerOptions() { return [{ id: 1 }]; }
  function detailCustomerOptionLabel() { return "Test customer"; }
  function defaultCustomerDisplaySettings() { return { shipping_charge_rule: "separate" }; }
  function normalizeCustomerShippingChargeRule(value) { return value && value.shipping_charge_rule === "free" ? "free" : "separate"; }
  function formatYen(value) { return String(value); }
  eval(helpers);
  return function(customer, settings) { return parseHTML("<main>" + renderDetailCustomerInfoHtml(customer, null, true, settings) + "</main>").document; };
`)(parseHTML, customerRenderHelpers);
const noCustomerRule = renderCustomer(null);
assert.equal(noCustomerRule.querySelector(".detail-customer-shipping-rule > span").textContent, "sales_shipping_rate");
assert.ok(noCustomerRule.querySelector(".detail-customer-shipping-rule.separate"), "default separate-shipping rule remains on the left with no customer selected");
assert.equal(noCustomerRule.querySelectorAll("#sales-shipping-destination-guide").length, 1);
const freeCustomerRule = renderCustomer({ id: 1 }, { shipping_charge_rule: "free" });
assert.ok(freeCustomerRule.querySelector(".detail-customer-shipping-rule.free"));
assert.equal(freeCustomerRule.querySelector("#sales-shipping-destination-guide"), null);


// The selected quote stays in the left charge rule through customer-panel replacement.
const leftQuote = runEstimate({ shipping_size_cm: 60 }, estimateRates, { replaceLeft: true });
assert.match(leftQuote.leftHtml, /fee=600;tax=excluded/);
assert.equal(leftQuote.badgeHidden, true, "customer DOM replacement keeps the selected row compact");
assert.ok(!leftQuote.rightHtml.includes("fee="));
assert.ok(!runEstimate({ shipping_size_cm: 60 }, estimateRates, { noDestination: true }).leftHtml.includes("fee="));
assert.ok(!runEstimate({ shipping_size_cm: 60 }, estimateRates, { free: true }).leftHtml.includes("fee="));
assert.ok(!runEstimate({ shipping_size_cm: 60 }, estimateRates, { allowed: false }).leftHtml.includes("fee="));
assert.ok(!runEstimate({ shipping_size_cm: 60 }, [], {}).leftHtml.includes("fee="));
assert.ok(!runEstimate(null, estimateRates, { error: true }).leftHtml.includes("fee="));

// Yamato has no island-fee setting in the sales estimate. Other carriers retain theirs.
for (const carrier of ["ヤマト運輸", "クロネコヤマト", "YAMATO"]) {
  const rows = estimateRates.map(row => ({ ...row, carrier_name: carrier,
    remote_island_fee_jpy: 350, remote_island_condition: "synthetic island condition" }));
  const result = runEstimate({ shipping_size_cm: 60 }, rows, { carrier });
  const doc = parseHTML("<main>" + result.html + "</main>").document;
  assert.equal(doc.querySelectorAll(".sales-shipping-island").length, 0, carrier + " omits island settings");
  assert.ok(doc.querySelector("#sales-shipping-charge-amount"), carrier + " shows the amount in the left charge rule");
  assert.ok(!result.rightHtml.includes("fee="), "quote amounts must stay out of the right selection panel");
  assert.match(result.html, /fee=600;tax=excluded/);
  assert.ok(!result.html.includes("fee=350;"), carrier + " does not display an island fee");
}
const otherCarrierRows = estimateRates.map(row => ({ ...row, carrier_name: "佐川急便",
  remote_island_fee_jpy: 350, remote_island_condition: "synthetic island condition", note: "synthetic carrier note" }));
const otherCarrierResult = runEstimate({ shipping_size_cm: 60 }, otherCarrierRows, { carrier: "佐川急便" });
const otherCarrierDoc = parseHTML("<main>" + otherCarrierResult.html + "</main>").document;
assert.ok(otherCarrierDoc.querySelector(".sales-shipping-island"), "other carriers retain island settings");
assert.match(otherCarrierResult.html, /fee=350;tax=excluded/);
assert.match(otherCarrierResult.leftHtml, /fee=350;tax=excluded/);
assert.ok(!otherCarrierResult.rightHtml.includes("fee="), "other carrier quote details also stay on the left");
assert.match(otherCarrierResult.html, /synthetic island condition/);
assert.match(otherCarrierResult.html, /synthetic carrier note/);
const yamatoNotice = runEstimate({ shipping_size_cm: 60 }, estimateRates.map(row => ({ ...row,
  carrier_name: "ヤマト運輸", note: "generic notice <strong>text</strong>" })), { carrier: "ヤマト運輸" });
assert.ok(yamatoNotice.html.includes("generic notice &lt;strong&gt;text&lt;/strong&gt;"), "ordinary carrier notes remain escaped and readable");
assert.ok(!yamatoNotice.html.includes("sales-shipping-island"));


const panelRender = sourceBetween("function renderPanelStatic", "async function loadProductVariantsForCurrent");
if (!panelRender.includes("loadSalesShippingEstimateForCurrent(detailSeq)")) {
  throw new Error("sales detail must load the shipping estimate with its secondary data");
}

if (!source.includes("Number(salesShippingProfile.shipping_weight_kg) > Number(selectedPackage.max_weight_kg)")) {
  throw new Error("saved package weight must be checked against the shipping-master limit");
}
if (!source.includes("productShippingSizeRows.push(selected)")) {
  throw new Error("saved package sizes must be retained when the current master no longer contains them");
}

["product_shipping_section", "product_shipping_weight", "product_shipping_loading", "product_shipping_unlinked", "product_shipping_load_failed", "product_weight_list_load_failed", "product_weight_sort_ascending", "product_weight_sort_descending", "product_weight_sort_ascending_action", "product_weight_sort_descending_action", "product_shipping_save_failed", "sales_shipping_estimate_title", "sales_shipping_manual_size_note", "sales_shipping_size_only_note", "sales_shipping_destination_guide", "sales_shipping_charge_separate_short"].forEach((key) => {
  const count = (source.match(new RegExp(`${key}:`, "g")) || []).length;
  if (count !== 3) throw new Error(`${key} must be translated for all supported languages`);
});
if (!source.includes('product_shipping_weight: "商品重量 (kg)"') ||
    !html.includes('data-i18n="product_shipping_weight">商品重量 (kg)</label>') ||
    source.includes('product_shipping_weight: "梱包重量 (kg)"') ||
    html.includes('data-i18n="product_shipping_weight">梱包重量 (kg)</label>')) {
  throw new Error("shipping profile must identify the saved value as product-only weight");
}
if (!source.includes('sales_shipping_estimate_title: "登録済み品番の送料試算"') ||
    !html.includes('data-i18n="sales_shipping_estimate_title">登録済み品番の送料試算</div>')) {
  throw new Error("registered-product shipping estimate must use one clear section title");
}

const customerSectionIndex = html.indexOf('id="detail-customer-section"');
const shippingSectionIndex = html.indexOf('id="sales-shipping-estimate-section"');
const productTermsIndex = html.indexOf('class="detail-sales-terms-panel sales-conditions-terms"');
if (customerSectionIndex < 0 || shippingSectionIndex < customerSectionIndex || productTermsIndex < shippingSectionIndex) {
  throw new Error("shipping estimates must sit directly below the customer price before product and core terms");
}

[
  ".product-form-shipping",
  ".sales-shipping-controls",
  ".sales-shipping-size-control { grid-column: auto; }",
  ".sales-shipping-result",
  ".sales-shipping-message.warning",
  "@media (max-width: 430px)"
].forEach((fragment) => {
  if (!css.includes(fragment)) throw new Error(`shipping estimate styling is missing: ${fragment}`);
});

[
  "#screen-parts-mgmt .mgmt-body { max-width: 1160px; }",
  "#parts-mgmt-list { overflow-x: auto;",
  "#parts-mgmt-list .parts-mgmt-table { min-width: 1040px; }",
  ".parts-mgmt-table .parts-mgmt-weight",
  ".parts-mgmt-weight-sort",
  ".parts-mgmt-weight-sort:focus-visible",
  ".parts-mgmt-weight-sort-order",
  ".parts-mgmt-weight-error",
  "@media (max-width: 760px)"
].forEach((fragment) => {
  if (!css.includes(fragment)) throw new Error(`product management weight layout is missing: ${fragment}`);
});

const ids = [...html.matchAll(/\bid="([^"]+)"/g)].map((match) => match[1]);
const duplicateIds = ids.filter((id, index) => ids.indexOf(id) !== index);
if (duplicateIds.length) throw new Error(`duplicate HTML ids: ${[...new Set(duplicateIds)].join(", ")}`);

const specSectionIndex = html.indexOf('aria-labelledby="product-form-spec-title"');
const sourceNoteIndex = html.indexOf('id="sf-source-note"', specSectionIndex);
const shippingFieldsIndex = html.indexOf('id="pf-shipping-fields"', specSectionIndex);
if (specSectionIndex < 0 || sourceNoteIndex < 0 || shippingFieldsIndex < sourceNoteIndex) {
  throw new Error("product shipping fields must balance the edit form below the nominal-output fields");
}

[
  "@media(max-height:900px) and (min-width:961px)",
  ".product-form-core-policy,",
  ".product-form-shipping { margin-top: 10px; padding-top: 10px; }",
  ".product-form-shipping-grid { margin-top: 7px; }"
].forEach((fragment) => {
  if (!css.includes(fragment)) throw new Error(`compact product edit layout is missing: ${fragment}`);
});

console.log("product shipping estimate guard passed");
