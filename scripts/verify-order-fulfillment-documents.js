const fs = require("fs");
const path = require("path");
const vm = require("vm");
const { parseHTML } = require("linkedom");

const root = path.resolve(__dirname, "..");
const source = fs.readFileSync(path.join(root, "app.js"), "utf8");
const html = fs.readFileSync(path.join(root, "index.html"), "utf8");
const css = fs.readFileSync(path.join(root, "styles.css"), "utf8");
const i18n = fs.readFileSync(path.join(root, "legacy-i18n.js"), "utf8");
const printCss = fs.readFileSync(path.join(root, "shipment-instruction-print.css"), "utf8");
const contract = fs.readFileSync(path.join(root, "docs", "customer-order-b2-manual-contract.md"), "utf8");
const carrierAssets = [
  path.join(root, "assets", "carriers", "yamato-transport.png"),
  path.join(root, "assets", "carriers", "sagawa-express.png")
];

for (const asset of carrierAssets) {
  if (!fs.existsSync(asset) || fs.statSync(asset).size === 0) {
    throw new Error(`Missing carrier branding asset: ${path.relative(root, asset)}`);
  }
}

function requireFragment(text, fragment, message) {
  if (!text.includes(fragment)) throw new Error(message || `Missing fulfillment document contract: ${fragment}`);
}

function sourceBetween(startText, endText) {
  const start = source.indexOf(startText);
  const end = source.indexOf(endText, start + startText.length);
  if (start < 0 || end < start) throw new Error(`${startText} could not be isolated`);
  return source.slice(start, end);
}

for (const id of [
  "screen-shipping-document-mgmt",
  "btn-back-shipping-document-mgmt",
  "shipping-document-search",
  "shipping-document-lookup-message",
  "shipping-document-status",
  "shipping-document-print-state",
  "shipping-document-date-from",
  "shipping-document-date-to",
  "shipping-document-reload",
  "shipping-document-list",
  "shipping-document-check-all",
  "shipping-document-batch-print",
  "shipping-document-batch-message",
  "shipping-document-batch-default-note",
  "shipping-document-detail",
  "shipping-document-settings-overlay",
  "shipping-document-settings-title",
  "shipping-document-settings-content",
  "shipping-document-settings-close",
  "shipping-document-settings-cancel",
  "shipping-document-b2-reissue-overlay",
  "shipping-document-b2-reissue-title",
  "shipping-document-b2-reissue-description",
  "shipping-document-b2-reissue-order-number",
  "shipping-document-b2-reissue-customer",
  "shipping-document-b2-reissue-current-export",
  "shipping-document-b2-reissue-current-date",
  "shipping-document-b2-reissue-history-count",
  "shipping-document-b2-reissue-note",
  "shipping-document-b2-reissue-note-count",
  "shipping-document-b2-reissue-message",
  "shipping-document-b2-reissue-history",
  "shipping-document-b2-reissue-close",
  "shipping-document-b2-reissue-cancel",
  "shipping-document-b2-reissue-confirm",
  "shipping-handwritten-waybill-overlay",
  "shipping-handwritten-waybill-title",
  "shipping-handwritten-waybill-description",
  "shipping-handwritten-waybill-progress",
  "shipping-handwritten-waybill-content",
  "shipping-handwritten-waybill-cancel",
  "shipping-handwritten-waybill-complete"
]) requireFragment(html, `id="${id}"`);

for (const fragment of [
  'action: "shipping-document-mgmt"',
  'enterShippingDocumentMgmt()',
  'sb.rpc("create_sales_order_b2_export"',
  'sb.rpc("get_sales_order_b2_export_batch"',
  'sb.rpc("save_sales_order_return_waybill"',
  'sb.rpc("queue_local_sales_order_return_sheet"',
  'sb.rpc("list_sales_order_fulfillment_documents"',
  'sb.rpc("save_sales_order_outbound_waybill"',
  'sb.rpc("queue_sales_order_outbound_waybill_print"',
  'sb.rpc("queue_sales_order_fulfillment_documents"',
  'sb.rpc("complete_sales_order_handwritten_waybill"',
  '"yamato_prepaid"',
  '"sagawa_prepaid"',
  '"yamato_collect"',
  '"sagawa_collect"',
  'ヤマト宅急便　着払い',
  '佐川急便着払い',
  'ドットプリンタ',
  'SHIPPING_CARRIER_BRANDS',
  'assets/carriers/yamato-transport.png',
  'assets/carriers/sagawa-express.png',
  'shippingCarrierBrandHtml',
  'syncShippingDocumentCarrierBrand',
  'dcats-print-settings://open'
]) requireFragment(source, fragment);
requireFragment(html, 'dcats-print-calibration://open');
for (const fragment of [
  'data-shipping-document-b2-reissue-reason="damage"',
  'data-shipping-document-b2-reissue-reason="lost"',
  'data-shipping-document-b2-reissue-reason="correction"',
  'data-shipping-document-b2-reissue-reason="other"',
  '送り状が破損した',
  '送り状を紛失した',
  '受注修正後に作り直す',
  '同じ内容のCSVが必要な場合',
  '発行履歴を確認'
]) requireFragment(html, fragment, `B2 reissue modal is incomplete: ${fragment}`);

const enterSource = sourceBetween("async function enterShippingDocumentMgmt", "function renderShippingDocumentList");
for (const fragment of [
  "options = options || {}",
  "options.order",
  "shippingDocumentDetail = options.order",
  "await loadShippingDocumentDetail(options.order.id)",
  'shippingDocumentOverlayMode = ""'
]) requireFragment(enterSource, fragment);
for (const fragment of [
  "checkSalesOrderPrintReadiness()",
  "shippingDocumentBatchSelectionDirty",
  "syncShippingDocumentBatchDefaults"
]) requireFragment(enterSource, fragment);
if (enterSource.includes("loadShippingDocumentOrders()")) {
  throw new Error("Shipping document management must wait for an order ID or dispatch scan instead of loading every order on entry");
}
if (enterSource.includes("list_sales_order_b2_exports") || enterSource.includes("loadShippingDocumentB2History")) {
  throw new Error("Shipping document management must not load B2 history on entry");
}

const pendingCountSource = sourceBetween("function orderPrintSkipped", "function renderShippingDocumentList");
for (const fragment of [
  "pending_document_count",
  'var requiredTypes = ["dispatch"]',
  'salesOrderWarrantyDocumentRequired(order)',
  'requiredTypes.push("core_return")',
  'order.outbound_waybill_method || outboundWaybill.handling_method',
  'order.return_waybill_method || returnWaybill.handling_method',
  'shippingDocumentPrintJob(order, type)',
  'outboundWaybill.handwritten_completed_at',
  'returnWaybill.handwritten_completed_at'
]) requireFragment(pendingCountSource, fragment);
const pendingCountContext = {
  salesOrderWarrantyDocumentRequired: (order) => order.warranty_document_required !== false,
  shippingDocumentPrintJob: (order, type) => (order.print_jobs || []).find((job) => job.document_type === type) || null
};
vm.runInNewContext(pendingCountSource, pendingCountContext);
if (pendingCountContext.shippingDocumentPendingCount({ pending_document_count: 1 }) !== 1) {
  throw new Error("The server-calculated pending document count must drive the order list");
}
if (pendingCountContext.shippingDocumentPendingCount({
  core_return_required: true,
  document_statuses: { dispatch: "printed", warranty: "unissued", core_return: "printed" }
}) !== 1) {
  throw new Error("One remaining warranty must keep the order in the unprinted state");
}
if (pendingCountContext.shippingDocumentPendingCount({
  core_return_required: false,
  items: [{ core_return_required: false, core_charge_jpy: 2000 }],
  document_statuses: { dispatch: "printed", warranty: "printed", core_return: "unissued", return_waybill: "unissued" }
}) !== 0) {
  throw new Error("Billed no-return orders must not count core-return documents");
}
if (pendingCountContext.shippingDocumentPendingCount({
  warranty_document_required: false,
  core_return_required: false,
  document_statuses: { dispatch: "printed", warranty: "unissued" }
}) !== 0) {
  throw new Error("Replacement-only orders must not count a warranty certificate as pending");
}
if (pendingCountContext.shippingDocumentPendingCount({
  pending_document_count: null,
  warranty_document_required: true,
  core_return_required: false,
  print_jobs: [
    { document_type: "dispatch", status: "printed" },
    { document_type: "warranty", status: "printed" }
  ]
}) !== 0) {
  throw new Error("Detailed orders must derive completed document printing from their print jobs");
}
if (pendingCountContext.shippingDocumentPendingCount({
  warranty_document_required: false,
  core_return_required: true,
  print_jobs: [
    { document_type: "dispatch", status: "printed" },
    { document_type: "core_return", status: "printed" }
  ],
  outbound_waybill: { handling_method: "handwritten", handwritten_completed_at: "2026-09-10T00:00:00Z" },
  return_waybill: { handling_method: "handwritten", status: "printed" }
}) !== 0) {
  throw new Error("Detailed handwritten waybills must count as printed without list-only summary fields");
}

const shippingDocumentListSource = sourceBetween("function renderShippingDocumentList", "function shippingDocumentSelectedTypes");
for (const fragment of [
  "shipping-document-order-id-label",
  't("sales_order_id_label")',
  "order.order_number",
  "shippingDocumentDestinationContext(order)",
  "destination.badge",
  "destination.summary"
]) requireFragment(shippingDocumentListSource, fragment, `Shipping document list order ID label is missing: ${fragment}`);
if (shippingDocumentListSource.includes("customerOrderCurrency(order.total_jpy)")) {
  throw new Error("Shipping document order selection must prioritize the destination instead of the order total");
}

const shippingDocumentDestinationSource = sourceBetween("function shippingDocumentComparableName", "function shippingDocumentDeliveryHtml");
for (const fragment of [
  'address.destination_type === "yamato_office"',
  'customerName !== destinationCompany',
  't("shipping_document_direct_badge")',
  't("shipping_document_office_badge")',
  't("shipping_document_standard_badge")',
  't("shipping_document_office_destination")',
  't("shipping_document_direct_destination")',
  't("shipping_document_destination")',
  "address.company_name",
  "address.recipient_name",
  "address.phone_number",
  "address.yamato_office_name"
]) requireFragment(shippingDocumentDestinationSource, fragment, `Shipping destination classification is incomplete: ${fragment}`);
const destinationContext = { t: (key) => key };
vm.runInNewContext(shippingDocumentDestinationSource, destinationContext);
if (destinationContext.shippingDocumentComparableName("（株）ABC物流") !== destinationContext.shippingDocumentComparableName("株式会社 ABC物流")) {
  throw new Error("Common Japanese company-name abbreviations must compare as the same destination");
}
if (destinationContext.shippingDocumentDestinationContext({
  customer_name: "有限会社ストレイン",
  shipping_address: { company_name: "株式会社ABC物流", recipient_name: "山田太郎", destination_type: "address" }
}).type !== "direct") {
  throw new Error("A delivery address for another company must be marked as direct shipping");
}
if (destinationContext.shippingDocumentDestinationContext({
  customer_name: "有限会社ストレイン",
  shipping_address: { company_name: "有限会社ストレイン", destination_type: "address" }
}).type !== "standard") {
  throw new Error("A delivery address matching the customer must remain standard shipping");
}
if (destinationContext.shippingDocumentDestinationContext({
  customer_name: "有限会社ストレイン",
  shipping_address: { destination_type: "yamato_office", yamato_office_name: "箕面船場営業所" }
}).type !== "office") {
  throw new Error("A Yamato office destination must be marked as office pickup");
}

const shippingDocumentDetailSource = sourceBetween("function renderShippingDocumentDetail", "function bindShippingDocumentDetailActions");
for (const fragment of [
  "shipping-document-order-id-label",
  't("sales_order_id_label")',
  "shipping-document-detail-target",
  "order.order_number",
  "shippingDocumentDeliveryHtml(order)",
  "shippingDocumentOrderContentsHtml(order)"
]) requireFragment(shippingDocumentDetailSource, fragment, `Shipping document detail order ID label is missing: ${fragment}`);
if (shippingDocumentDetailSource.indexOf("shippingDocumentDeliveryHtml(order)") > shippingDocumentDetailSource.indexOf("shippingDocumentOrderContentsHtml(order)")) {
  throw new Error("Delivery address must precede both the product list and document actions");
}
requireFragment(shippingDocumentDetailSource, "shippingSheetLayout()");
requireFragment(shippingDocumentDetailSource, "shipping-detail-pages");
requireFragment(shippingDocumentDetailSource, "shipping-item-pages");
const sheetLayout = sourceBetween("function shippingSheetLayout()", "function shippingSheetPager");
requireFragment(sheetLayout, "products.hidden = !view.products");
requireFragment(sheetLayout, "row.hidden = i !== view.item");
requireFragment(sheetLayout, 'paginate(documents, ".shipping-document-required-row"');
if (sheetLayout.includes("documents.hidden")) throw new Error("Opening products must keep issuance visible");
if (shippingDocumentDetailSource.indexOf("shippingDocumentOrderContentsHtml(order)") > shippingDocumentDetailSource.indexOf("shippingDocumentShipmentDocumentsHtml(order)")) {
  throw new Error("Shipment items must be visible in the selected order detail above issuance actions");
}
if (html.includes('id="shipping-document-product-preview"') || source.includes('renderShippingDocumentProductPreview')) {
  throw new Error("Shipment items must not be rendered a second time in the order list pane");
}

const shippingDocumentDelivery = sourceBetween("function shippingDocumentDeliveryHtml", "function updateCustomerOrderCoreReturnServiceVisibility");
for (const fragment of [
  't("shipping_document_delivery_confirmation")',
  "shipping-document-destination-badge",
  "shipping-document-destination-card",
  't("shipping_document_outbound_service")',
  't("shipping_document_delivery_preference")',
  't("customer_order_waybill_number")',
  'salesOrderWaybillCarrierLabel(order, "outbound")',
  "salesOrderDeliveryPreferenceLabel(order)",
  "shippingDocumentWaybillNumberFormat(trackingNumber)"
]) requireFragment(shippingDocumentDelivery, fragment, `Shipping destination display is incomplete: ${fragment}`);

const deliveryContext = {
  t: (key) => key,
  esc: (value) => String(value == null ? "" : value).replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[char])),
  salesOrderWaybillRecord: () => ({ tracking_number: "123456789012" }),
  salesOrderWaybillCarrierLabel: () => "Carrier / Service",
  salesOrderDeliveryPreferenceLabel: () => "2026-10-20",
  shippingDocumentWaybillNumberFormat: (value) => value
};
vm.runInNewContext(shippingDocumentDestinationSource + shippingDocumentDelivery, deliveryContext);
for (const test of [
  { type: "standard", address: { company_name: "Customer", recipient_name: "Recipient", phone_number: "03-0000-0000" } },
  { type: "direct", address: { company_name: "Direct destination", recipient_name: "Recipient", phone_number: "03-0000-0000" } },
  { type: "office", address: { destination_type: "yamato_office", company_name: "Customer", recipient_name: "Recipient", yamato_office_name: "Carrier office", yamato_office_code: "012345", phone_number: "03-0000-0000" } },
  { type: "standard", address: {} },
  { type: "direct", address: { company_name: '<img src=x onerror="alert(1)">', address_line_1: "<script>bad()</script>" } }
]) {
  const order = { customer_name: "Customer", shipping_address: test.address };
  const markup = deliveryContext.shippingDocumentDeliveryHtml(order);
  const { document } = parseHTML(markup);
  const card = document.querySelector(".shipping-document-destination-card");
  const badge = card.querySelector(".shipping-document-destination-head > .shipping-document-destination-badge");
  const office = test.type === "office";
  if ((office && !badge?.classList.contains(test.type)) || document.querySelectorAll(".shipping-document-destination-badge").length !== (office ? 1 : 0)) {
    throw new Error(`Only office pickup should show a badge inside its destination address: ${test.type}`);
  }
  if (document.querySelector(".shipping-document-delivery-head .shipping-document-destination-badge")) {
    throw new Error("Shipping mode must not remain detached in the delivery section heading");
  }
  if (card.querySelector("strong").textContent !== deliveryContext.shippingDocumentDestinationContext(order).recipient ||
      !card.textContent.includes(deliveryContext.shippingDocumentDestinationContext(order).postalAddress) ||
      !card.textContent.includes(deliveryContext.shippingDocumentDestinationContext(order).phone) ||
      !document.querySelector(".shipping-document-delivery-facts").textContent.includes("123456789012") ||
      document.querySelector("script, img")) {
    throw new Error("Moving the shipping mode must preserve destination details, tracking and HTML escaping");
  }
}
requireFragment(css, ".shipping-document-destination-head { display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap;", "Destination mode and label must remain inside the address at narrow widths");

const shippingDocumentOrderContents = sourceBetween("function shippingDocumentOrderContentsHtml", "function renderShippingDocumentDetail");
for (const fragment of [
  't("shipping_document_shipment_items")',
  "shipping-document-order-items",
  "gltek_part_number",
  "genuine_part_number",
  "manufacturer_part_number",
  "salesOrderWarrantyCategoryLabel(orderItem)",
  "customerProductKindLabel(orderItem.product_kind)",
  't("customer_order_quantity")',
  "customerOrderItemCoreStatusLabel(order, orderItem)",
  't("customer_order_core_return_returned")',
  '"charged"',
  'tf("customer_catalog_count"'
]) requireFragment(shippingDocumentOrderContents, fragment, `Shipping document order contents contract is missing: ${fragment}`);
for (const forbidden of ["受注内容", "customerOrderCoreHandlingLabel(orderItem)", "コア代金", "core_charge_jpy"]) {
  if (shippingDocumentOrderContents.includes(forbidden)) throw new Error(`Shipment items must not expose billing details: ${forbidden}`);
}

const batchDefaultsSource = sourceBetween("function salesOrderAutoPrintIsEnabled", "async function enterShippingDocumentMgmt");
for (const fragment of [
  'input.value === "dispatch" ? !autoPrintEnabled : true',
  "受付時自動印刷：有効 / 出荷指示書は初期選択から除外",
  "受付時自動印刷：無効 / 出荷指示書を初期選択に含めます",
  "受付時自動印刷を確認できないため、出荷指示書を初期選択に含めます"
]) requireFragment(batchDefaultsSource, fragment);

function evaluateBatchDefaults(autoPrintEnabled, state) {
  const inputs = [{ value: "dispatch", checked: true }, { value: "warranty", checked: false }];
  const note = { textContent: "", className: "" };
  vm.runInNewContext(`${batchDefaultsSource}\nsyncShippingDocumentBatchDefaults(${JSON.stringify(state)});`, {
    salesOrderPrintSettings: { config: { auto_print_enabled: autoPrintEnabled } },
    document: {
      querySelectorAll: () => inputs,
      getElementById: () => note
    },
    updateShippingDocumentBatchControls: () => {}
  });
  return { inputs, note };
}
const autoDefaults = evaluateBatchDefaults(true, "loaded");
const manualDefaults = evaluateBatchDefaults(false, "loaded");
const errorDefaults = evaluateBatchDefaults(true, "error");
if (autoDefaults.inputs[0].checked || !autoDefaults.inputs[1].checked || !autoDefaults.note.textContent.includes("初期選択から除外")) {
  throw new Error("Enabled acceptance auto-print must exclude only the dispatch instruction from batch defaults");
}
if (!manualDefaults.inputs.every((input) => input.checked) || !manualDefaults.note.textContent.includes("初期選択に含めます")) {
  throw new Error("Disabled acceptance auto-print must include the dispatch instruction in batch defaults");
}
if (!errorDefaults.inputs.every((input) => input.checked) || !errorDefaults.note.textContent.includes("確認できないため")) {
  throw new Error("Unknown auto-print state must fail safe by including the dispatch instruction");
}

const lookupSource = sourceBetween("async function lookupShippingDocumentOrder", "async function loadShippingDocumentDetail");
for (const fragment of [
  'sb.rpc("get_sales_order_dispatch"',
  "target_dispatch_number: normalized",
  "shippingDocumentExactOrder",
  "loadShippingDocumentDetail",
  "shippingDocumentHasSearched = true"
]) requireFragment(lookupSource, fragment);
if (lookupSource.includes("loadShippingDocumentB2History")) {
  throw new Error("Order lookup must not issue a second B2-history search");
}

const detailLoadSource = sourceBetween("async function loadShippingDocumentDetail", "function shippingDocumentPrintJob");
for (const fragment of [
  "Promise.all([",
  'sb.rpc("get_sales_order_accounting_status"',
  'Promise.resolve(sb.rpc("get_sales_order_accounting_status"',
  "return { data: null, error: error }",
  "shippingDocumentDetail = Array.isArray(result.data)",
  'shippingDocumentDetail.sales_management_status = accountingData.sales_management_status || "unknown"',
  "shippingDocumentDetail.sales_management_registered_at = accountingData.registered_at || null",
  "shippingDocumentRows = shippingDocumentRows.map",
  "String(row.id) === String(shippingDocumentDetail.id)",
  "Object.assign({}, row, shippingDocumentDetail)",
  "renderShippingDocumentList()",
  "renderShippingDocumentDetail()"
]) requireFragment(detailLoadSource, fragment, `Loaded shipment details must synchronize the order list: ${fragment}`);
if (detailLoadSource.indexOf("renderShippingDocumentList()") > detailLoadSource.indexOf("renderShippingDocumentDetail()")) {
  throw new Error("The enriched shipping-document list must render before the order detail");
}

const printStatusRefreshSource = sourceBetween("async function refreshShippingDocumentPrintStatus", "function shippingDocumentStageHtml");
for (const fragment of [
  'refreshedOrder.sales_management_status = currentOrder.sales_management_status || "unknown"',
  "refreshedOrder.sales_management_batch_number = currentOrder.sales_management_batch_number || null",
  "refreshedOrder.sales_management_registered_at = currentOrder.sales_management_registered_at || null"
]) requireFragment(printStatusRefreshSource, fragment, `Print-status polling must preserve refreshed sales-management state: ${fragment}`);

const defaultDocuments = sourceBetween("function shippingDocumentDefaultStateHtml", "function shippingDocumentOutboundWaybillHtml");
for (const fragment of [
  "帳票の標準設定",
  "A4縦 / モノクロ / 受付時に自動発行",
  "B2クラウド / ヤマト宅急便 元払い",
  "A5横 / モノクロ / 商品数量分 / 印刷",
  "A5横 / モノクロ / コア返却必要時 / 印刷",
  "対象商品1個につき1枚 / 佐川急便 着払い",
  'carrierCode: "yamato_prepaid"',
  'carrierCode: "sagawa_collect"',
  "shipping-document-name-cell"
]) requireFragment(defaultDocuments, fragment);

const carrierBrand = sourceBetween("function shippingCarrierBrandHtml", "function syncShippingDocumentCarrierBrand");
for (const fragment of [
  "shipping-carrier-logo",
  "shipping-carrier-brand-copy",
  "<strong>"
]) requireFragment(carrierBrand, fragment);
if (carrierBrand.includes("<small>") || carrierBrand.includes("purpose")) {
  throw new Error("Carrier labels must contain only the logo and carrier name");
}

const temporaryOutput = sourceBetween("function shippingDocumentLocalOutputType", "function shippingDocumentDefaultStateHtml");
for (const fragment of [
  'return ["dispatch", "warranty", "core_return"].indexOf(type) >= 0',
  "shippingDocumentTemporaryOutputs",
  'mode === "browser" ? "表示・PDF" : "印刷"',
  "この画面でこの受注を開いている間だけ有効です",
  "自動印刷や保存済みの標準プリンターは変更しません",
  "印刷（保存済みの標準プリンター）",
  "表示・PDF（印刷画面でプリンターを選択）",
  "標準プリンターを変更",
  "shippingDocumentManualOutputActions"
]) requireFragment(temporaryOutput, fragment);
if (temporaryOutput.includes("sb.rpc(")) {
  throw new Error("Temporary output selection must not persist or mutate server-side print settings");
}

const printState = sourceBetween("function shippingDocumentPrintStateLabel", "function shippingDocumentStageHtml");
const stateViewContext = {};
vm.runInNewContext(sourceBetween("function salesOrderPrintJobStatusLabel", "function salesOrderDocumentTypeLabel"), stateViewContext);
vm.runInNewContext(sourceBetween("function shippingDocumentPrintStateView", "function stopShippingDocumentPrintStatusPolling"), stateViewContext);
for (const [status, label, tone] of [
  ["printed", "印刷済み", "success"], ["queued", "印刷待ち", "processing"],
  ["claimed", "印刷中", "processing"], ["error", "印刷エラー", "danger"],
  ["cancelled", "取消", "warning"], ["unknown", "未登録", "neutral"]
]) {
  const view = stateViewContext.shippingDocumentPrintStateView({ status, source: "accept_auto" });
  if (view.label !== label || view.tone !== tone || view.note !== "受付時自動発行") {
    throw new Error(`Print state presentation/source must remain distinct: ${status}`);
  }
}
if (stateViewContext.shippingDocumentPrintStateView(null).tone !== "warning"
  || stateViewContext.shippingDocumentPrintStateView(null).label !== "未発行"
  || stateViewContext.shippingDocumentPrintStateView({ status: "printed", source: "shipment_auto" }).note !== "出荷完了時自動発行") {
  throw new Error("Unissued documents must not look completed and automatic print sources must remain visible");
}
for (const fragment of [
  'job.source === "accept_auto"',
  'job.source === "shipment_auto"',
  "受付時自動発行",
  "出荷完了時自動発行",
  "未発行"
]) requireFragment(printState, fragment);
for (const fragment of [
  "function stopShippingDocumentPrintStatusPolling",
  "function shippingDocumentHasActivePrintJob",
  "function scheduleShippingDocumentPrintStatusRefresh",
  "function refreshShippingDocumentPrintStatus",
  'activeScreenId() !== "shipping-document-mgmt"',
  'sb.rpc("get_sales_order_detail"',
  'renderShippingDocumentList()',
  'renderShippingDocumentDetail()',
  'tf("shipping_sheet_done"',
  't("shipping_sheet_review")'
]) requireFragment(printState, fragment);

const stageSource = sourceBetween("function shippingDocumentStageHtml", "function shippingDocumentOrderB2HistoryHtml");
for (const fragment of [
  't("shipping_document_order_progress")',
  't("shipping_document_sales_progress")',
  "customerOrderStatusLabel(status)",
  "salesOrderAccountingStatusLabel(accountingStatus)",
  'label: "商品・シリアル照合"'
]) requireFragment(stageSource, fragment);
for (const duplicate of ['label: "帳票"', 'label: "B2 CSV"', 'outbound_tracking_number']) {
  if (stageSource.includes(duplicate)) throw new Error(`Progress repeats information owned by document rows or delivery: ${duplicate}`);
}
const stageContext = {
  salesOrderDispatch: (order) => order.dispatch || null,
  salesOrderStatusDetailLabel: () => "",
  customerOrderStatusLabel: (status) => ({accepted:"受付済み",shipped:"出荷済み"})[status] || status,
  t: (key) => ({shipping_document_order_progress:"出荷状況",shipping_document_sales_progress:"売上登録",sales_management_registered:"売上登録済",sales_management_unknown:"売上未確認"})[key] || key,
  esc: String
};
vm.runInNewContext(sourceBetween("function salesOrderAccountingApplies", "function salesOrderAccountingStatusHtml"), stageContext);
vm.runInNewContext(stageSource, stageContext);
const printedButUnshippedStage = stageContext.shippingDocumentStageHtml({
  status: "accepted",
  dispatch: { status: "preparing" },
  b2_exports: [{ created_at: "2026-09-10T00:00:00Z" }],
  revision_history: [],
  outbound_tracking_number: null
});
for (const expected of ["出荷状況</span><strong>受付済み", "商品・シリアル照合</span><strong>未完了"]) {
  if (!printedButUnshippedStage.includes(expected)) {
    throw new Error(`Printed documents must remain distinct from unfinished shipment work: ${expected}`);
  }
}
if (printedButUnshippedStage.includes("売上登録")) throw new Error("Pre-shipment orders must not display a sales registration result");
for (const status of ["registered", "unknown", "registration_pending", "not_exported"]) {
  const progress = stageContext.shippingDocumentStageHtml({status:"shipped",sales_management_status:status,dispatch:{status:"shipped"}});
  requireFragment(progress, `data-status='${status}'`);
  requireFragment(progress, "出荷状況</span><strong>出荷済み");
  requireFragment(progress, "商品・シリアル照合</span><strong>完了");
  if (status !== "registered" && progress.includes("売上登録済")) throw new Error("Unknown or pending sales registration cannot display success");
}

const requiredDocuments = sourceBetween("function shippingDocumentShipmentDocumentsHtml", "function shippingDocumentReturnWaybillHtml");
for (const fragment of [
  'key: "dispatch"',
  'key: "outbound_waybill"',
  'key: "warranty"',
  'key: "core_return"',
  'key: "return_waybill"',
  "shipping-document-required-list",
  "shipping-document-required-head",
  "用紙・発行方法",
  "shipping-document-standard-detail",
  "shipping-document-state-cell",
  "shipping-document-state-badge",
  "data-document-type=",
  "data-state=",
  "role='table'",
  'esc(row.state.label)',
  'esc(row.state.note)',
  'standard: outboundModeLabel, detail: outboundCarrierLabel',
  'shippingCarrierBrandKey(waybill.carrier_code || "sagawa_collect")',
  't("shipping_document_issuance_guidance")',
  "現在の状態",
  "発行操作",
  "data-shipping-document-open-settings='outbound'",
  "data-shipping-document-open-settings='return'",
  'shippingDocumentManualOutputActions(order, "dispatch"',
  'warrantyRequired ? shippingDocumentManualOutputActions(order, "warranty"',
  'shippingDocumentManualOutputActions(order, "core_return"',
  'var coreReturnReady = !!dispatch && !!order.core_return_required',
  'shippingDocumentManualOutputActions(order, "core_return", coreReturnReady)',
  'ready: coreReturnReady',
  '保証書・コア返却シートは発行できます。',
  'warrantyRequired ? shippingDocumentPrintStateView(warrantyJob, "未発行")',
  'label: "不要", tone: "neutral", note: "交換品"',
  'shippingDocumentPrintStateView(coreJob, "未発行")',
  "今回のみ:",
  'carrierCode: outboundWaybill.carrier_code || "yamato_prepaid"',
  'carrierCode: waybill.carrier_code || "sagawa_collect"',
  'waybill.handling_method || order.return_waybill_method || "handwritten"',
  'shippingDocumentReturnWaybillCopyCount(order)',
  'shippingDocumentWaybillNumberIsValid(outboundWaybill.tracking_number)',
  'shippingDocumentWaybillNumberIsValid(waybill.tracking_number)',
  'returnWaybillCopyCount + "枚", detail: returnCarrierLabel + " / 1商品1枚"',
  'var returnCanPrint = !!(dispatch && order.core_return_required && returnWaybillCopyCount > 0 && returnMethod === "dot_matrix"',
  'var returnCanHandwrite = !!(dispatch && order.core_return_required && returnWaybillCopyCount > 0 && returnMethod === "handwritten"',
  'esc(t("shipping_sheet_open"))',
  'shippingDocumentReturnSheetCount(returnSheets)',
  '手書き内容を表示（" + returnWaybillCopyCount + "枚）',
  "shippingCarrierBrandHtml(row.carrierCode, true)"
]) requireFragment(requiredDocuments, fragment);
if (requiredDocuments.includes('var returnCanPrint = !!(ready &&')) {
  throw new Error("Core-return multipart waybill printing must be available before shipment completion");
}
if (requiredDocuments.includes('var returnCanHandwrite = !!(ready &&')) {
  throw new Error("Core-return handwritten content must be available before shipment completion");
}
if (requiredDocuments.includes("待機中")) {
  throw new Error("Unissued shipment documents must be labeled as unissued, not as an active print wait state");
}
if (requiredDocuments.includes('shippingDocumentManualOutputActions(order, "core_return", shipmentReady)')) {
  throw new Error("Core-return sheet printing must not wait for shipment completion");
}
const orderContentsSource = sourceBetween("function shippingDocumentOrderContentsHtml", "function salesOrderWorkspaceNavigationHtml");
if (orderContentsSource.includes("orderItem.core_return_required === true || coreBilled")) {
  throw new Error("A billed charge must not force an item into the core-return-required state");
}
for (const fragment of [
  "var documentsPrinted = pendingDocumentCount === 0",
  'documentsPrinted ? "印刷済み" : "未印刷 " + pendingDocumentCount + "件"',
  "帳票の印刷は完了しています。次は商品と製造シリアルを照合してください。",
  "帳票の印刷は完了しています。次はB2発行済データを取り込んでください。"
]) requireFragment(requiredDocuments, fragment);

const salesOrderDocumentPrint = sourceBetween("async function printSalesOrderDocument", "async function loadSalesOrderDetail");
for (const forbidden of [
  'type === "core_return" && (dispatch.status !== "shipped"',
  "商品・製造シリアル照合とB2発行済データ取込の両方が完了してから"
]) {
  if (salesOrderDocumentPrint.includes(forbidden)) {
    throw new Error(`Core-return sheet browser printing must be available before shipment completion: ${forbidden}`);
  }
}
requireFragment(salesOrderDocumentPrint, 'type === "core_return" && !order.core_return_required');

const detailSource = sourceBetween("function renderShippingDocumentDetail", "function bindShippingDocumentDetailActions");
for (const fragment of [
  "shippingDocumentDefaultStateHtml()",
  "shippingDocumentOrderContentsHtml(order)",
  "shippingDocumentShipmentDocumentsHtml(order)",
  "scheduleShippingDocumentPrintStatusRefresh()",
  'salesOrderWorkspaceNavigationHtml("shipping-document")'
]) requireFragment(detailSource, fragment);
const shippingTools = parseHTML(html).document.querySelector("#shipping-document-tools");
if (!shippingTools?.querySelector("[data-order-print-readiness]") || !shippingTools.querySelector("#shipping-settings-progress")) {
  throw new Error("Shipping settings must contain print readiness and progress");
}
const settingsSource = sourceBetween("function renderShippingSettingsProgress", "function openShippingDocumentTools");
requireFragment(settingsSource, "shippingDocumentStageHtml(order)");
requireFragment(settingsSource, "String(order.id) === String(shippingDocumentSelectedId)");
requireFragment(source, 'setShippingDocumentLookupMessage(lookupRows.length ? "" : "条件に一致する注文はありません。"');
for (const forbidden of ["shippingDocumentStageHtml(order)", "salesOrderItemRowsHtml(order.items)", "shippingDocumentOutboundWaybillHtml(order)", "shippingDocumentReturnWaybillHtml(order)", "shipping-document-open-history", "salesOrderStatusSummaryHtml(order)"]) {
  if (detailSource.includes(forbidden)) throw new Error(`Shipping document initial detail must not include the sales screen row renderer or inline waybill settings: ${forbidden}`);
}

const overlaySource = sourceBetween("function openShippingDocumentSettings", "function syncShippingDocumentOutboundWaybillFields");
for (const fragment of [
  'shippingDocumentOverlayMode = mode',
  'mode === "outbound"',
  'mode === "return"',
  "shippingDocumentLocalOutputType(mode)",
  "shippingDocumentTemporaryOutputHtml(order, mode)",
  "applyShippingDocumentTemporaryOutput",
  "resetShippingDocumentTemporaryOutput",
  "shippingDocumentOutboundWaybillHtml(order)",
  "shippingDocumentReturnWaybillHtml(order)"
]) requireFragment(overlaySource, fragment);
if (source.includes('openShippingDocumentSettings("history")')) throw new Error("B2 history must stay inside the reissue dialog");

const outboundWaybill = sourceBetween("function shippingDocumentOutboundWaybillHtml", "function shippingDocumentShipmentDocumentsHtml");
for (const fragment of [
  "商品発送送り状",
  "ヤマト宅急便　元払い",
  "佐川急便　元払い",
  "B2クラウド",
  "手書き運用",
  "ドットプリンタ",
  "shipping-document-outbound-method",
  "shipping-document-outbound-carrier-brand",
  "shippingCarrierBrandHtml(carrier, false)"
]) requireFragment(outboundWaybill, fragment);

const returnWaybill = sourceBetween("function shippingDocumentReturnWaybillHtml", "function renderShippingDocumentDetail");
for (const fragment of [
  "var dispatchReady = !!dispatch",
  "出荷指示書を発行してから印刷できます。",
  't("shipping_sheet_batch")',
  "shipping-document-return-method"
]) requireFragment(returnWaybill, fragment);
for (const forbidden of [
  'dispatch.status === "shipped"',
  "order.outbound_tracking_number",
  "B2発行済データ取込の完了後"
]) {
  if (returnWaybill.includes(forbidden)) {
    throw new Error(`Core-return multipart waybill printing must not wait for shipment completion: ${forbidden}`);
  }
}

const returnSave = sourceBetween("async function saveShippingDocumentReturnWaybill", "async function queueShippingDocumentReturnWaybillPrint");
requireFragment(returnSave, "target_tracking_number: tracking || null");
requireFragment(returnSave, "if ((entry || input) && !tracking)");
requireFragment(returnSave, 'entry ? entry.value : saved.tracking_number');
for (const id of ["shipping-document-outbound-tracking", "shipping-document-return-tracking"]) {
  if (source.includes(id)) throw new Error("Number input must stay out of method settings: " + id);
}
requireFragment(requiredDocuments, "data-waybill-entry");
requireFragment(requiredDocuments, 'returnMethod === "handwritten" && !returnPrintBusy');
requireFragment(requiredDocuments, 'outboundMethod !== "b2_cloud" && dispatch');
requireFragment(source, 'id=\'waybill-entry-number\'');
if (returnSave.includes('method === "dot_matrix" && !shippingDocumentWaybillNumberIsValid')) {
  throw new Error("A return method must be saveable before its number is registered");
}

const returnWaybillPrint = sourceBetween("async function queueShippingDocumentReturnWaybillPrint", "function renderSalesOrderList");
requireFragment(returnWaybillPrint, 'waybill.handling_method !== "dot_matrix"');
requireFragment(returnWaybillPrint, "var number = shippingDocumentReturnSheetNumber(input)");
requireFragment(returnSave, "var tracking = shippingDocumentReturnSheetNumber(input)");
requireFragment(returnWaybillPrint, "target_unit_id: sheet.unit.id");
requireFragment(returnWaybillPrint, "target_tracking_number: number");
if (/var returnCanPrint = [^\n]*tracking_number/.test(requiredDocuments)) throw new Error("Opening a slip must be possible before registration");

const returnWaybillCountSource = sourceBetween(
  "function shippingDocumentReturnWaybillCopyCount",
  "function shippingDocumentShipmentDocumentsHtml"
);
const returnWaybillCountContext = {};
vm.createContext(returnWaybillCountContext);
vm.runInContext(returnWaybillCountSource, returnWaybillCountContext);
const returnWaybillCopyCount = returnWaybillCountContext.shippingDocumentReturnWaybillCopyCount;
for (const [input, expected] of [
  ["", ""], ["12345", ""], ["X12345678901", ""],
  ["123-4567-8901", "12345678901"], ["１２３４５６７８９０１２", "123456789012"],
  ["A012345678901A", "012345678901"], ["A123-4567-8901A", "12345678901"],
  ["Ａ０１２３４５６７８９０１Ａ", "012345678901"],
  ["a012345678901a", "012345678901"], ["a123-4567-8901A", "12345678901"],
  ["A012345678901a", "012345678901"], ["ａ０１２３４５６７８９０１ａ", "012345678901"],
  ["a12345678901", ""], ["12345678901a", ""], ["a12345a678901a", ""],
  ["A12345678901", ""], ["12345678901A", ""], ["AA12345678901AA", ""],
  ["A12345A678901A", ""], ["A1234567890123A", ""], ["A1234567890A", ""]
]) {
  if (returnWaybillCountContext.shippingDocumentReturnSheetNumber(input) !== expected) throw new Error("Single-slip scan validation failed");
}
for (const [order, expected] of [
  [{ core_return_required: true, core_return_units: [
    { order_item: { core_return_required: true } },
    { order_item: { core_return_required: true } }
  ] }, 2],
  [{ core_return_required: true, items: [
    { core_return_required: true, quantity: 3 },
    { core_return_required: false, quantity: 5 }
  ] }, 3],
  [{ core_return_required: false, items: [{ core_return_required: true, quantity: 2 }] }, 0],
  [{ core_return_required: false, items: [{ core_return_required: false, core_charge_jpy: 2000, quantity: 2 }] }, 0]
]) {
  const actual = returnWaybillCopyCount(order);
  if (actual !== expected) throw new Error(`Return-waybill copy count expected ${expected}, got ${actual}`);
}

const printItemRowsSource = sourceBetween("function salesOrderPrintItemRows", "async function ensureSalesOrderWarrantyPolicies");
if (printItemRowsSource.includes("orderItem.core_return_required === true || customerOrderBilledCoreChargePerUnit")) {
  throw new Error("Printed shipment instructions must show billed no-return items as return not required");
}

const outboundSave = sourceBetween("async function saveShippingDocumentOutboundWaybill", "async function queueShippingDocumentOutboundWaybillPrint");
for (const fragment of [
  "shippingDocumentReturnSheetNumber(entry.value)",
  "shippingDocumentWaybillNumberIsValid(tracking)",
  "3-4-4（11桁）または4-4-4（12桁）",
  'sb.rpc("save_sales_order_outbound_waybill"',
  "target_expected_version"
]) requireFragment(outboundSave, fragment);

const batchQueue = sourceBetween("async function queueSelectedShippingDocuments", "async function loadShippingDocumentOrders");
for (const fragment of [
  "shippingDocumentCheckedIdsState",
  "shippingDocumentSelectedTypes",
  'sb.rpc("queue_sales_order_fulfillment_documents"',
  "shippingDocumentHandwrittenTasks",
  "shippingDocumentDotMatrixOrderIds",
  "shippingDocumentSkippedSummary(skipped)",
  "shippingDocumentPrintStationWarning(queuedCount)",
  "await loadSalesOrderPrintSettings()",
  't("shipping_document_batch_skipped")',
  "openShippingHandwrittenWaybillFlow"
]) requireFragment(batchQueue, fragment);

const batchMessageHelpers = sourceBetween("function shippingDocumentSkippedSummary", "function updateShippingDocumentBatchControls");
for (const fragment of [
  "salesOrderDocumentTypeLabel(row.document_type)",
  'row.reason || t("shipping_document_batch_not_eligible")',
  'config.station_state === "ready"',
  'tf("shipping_document_batch_station_warning"'
]) requireFragment(batchMessageHelpers, fragment);

const waybillNumberHelpers = sourceBetween(
  "function shippingDocumentWaybillDigits",
  "function shippingDocumentDotMatrixOrderIds"
);
const waybillNumberContext = {};
vm.createContext(waybillNumberContext);
vm.runInContext(waybillNumberHelpers, waybillNumberContext);
for (const [value, valid, formatted] of [
  ["123-4567-8901", true, "123-4567-8901"],
  ["1234-5678-9012", true, "1234-5678-9012"],
  ["1234567890", false, "1234567890"],
  ["12345-6789-0123", false, "1234567890123"]
]) {
  const actualValid = waybillNumberContext.shippingDocumentWaybillNumberIsValid(value);
  const actualFormatted = waybillNumberContext.shippingDocumentWaybillNumberFormat(value);
  if (actualValid !== valid || actualFormatted !== formatted) {
    throw new Error(`Waybill helper mismatch for ${value}: ${actualValid} / ${actualFormatted}`);
  }
}

const handwrittenReadiness = sourceBetween("function shippingDocumentHandwrittenTaskReady", "function shippingDocumentHandwrittenTasks");
for (const fragment of [
  "!order.dispatch_id",
  'documentType === "outbound_waybill"',
  "return !!order.core_return_required"
]) requireFragment(handwrittenReadiness, fragment);
for (const forbidden of ["dispatch_status", "outbound_registered"]) {
  if (handwrittenReadiness.includes(forbidden)) {
    throw new Error(`Handwritten content preview must not wait for shipment completion: ${forbidden}`);
  }
}

const handwrittenFlow = sourceBetween("function shippingHandwrittenWaybillTask", "function shippingDocumentStatusValue");
for (const fragment of [
  "shippingWaybillPreviewData(layout, order, task.unit)",
  "shippingHandwrittenWaybillOrder.core_return_units",
  "returnUnits.map",
  "copyNumber: index + 1",
  'task.documentType === "return_waybill" && nextTask',
  "shipping-handwritten-waybill-canvas",
  "黄色の欄を複写伝票へ手書きしてください",
  "手書き完了・次へ",
  'sb.rpc("complete_sales_order_handwritten_waybill"',
  "shippingHandwrittenWaybillIndex += 1",
  "await prepareShippingHandwrittenWaybill()",
  "shipping-handwritten-waybill-brand",
  "shippingCarrierBrandHtml(layout.carrier_code || layout.layout_code, false)"
]) requireFragment(handwrittenFlow, fragment);

const workspaceNavigation = sourceBetween("function salesOrderWorkspaceNavigationHtml", "function renderShippingDocumentDetail");
for (const fragment of [
  "sales-order-workspace-switch",
  'activeWorkspace === "sales-order"',
  'id=\'shipping-document-open-order\'',
  'id=\'sales-order-open-shipping-documents\'',
  "sales_order_mgmt_title",
  "shipping_document_mgmt_title",
  "aria-current='page'"
]) requireFragment(workspaceNavigation, fragment);
const workspaceNavigationContext = {
  t: (key) => ({
    sales_order_mgmt_title: "受注・出荷管理",
    shipping_document_mgmt_title: "出荷帳票発行"
  })[key] || key,
  esc: String
};
vm.runInNewContext(workspaceNavigation, workspaceNavigationContext);
const salesWorkspaceNavigation = workspaceNavigationContext.salesOrderWorkspaceNavigationHtml("sales-order");
const documentWorkspaceNavigation = workspaceNavigationContext.salesOrderWorkspaceNavigationHtml("shipping-document");
for (const fragment of ["受注・出荷管理", "出荷帳票発行", "sales-order-open-shipping-documents", "aria-current='page'"]) {
  requireFragment(salesWorkspaceNavigation, fragment, `Sales-order navigation is incomplete: ${fragment}`);
}
for (const fragment of ["受注・出荷管理", "出荷帳票発行", "shipping-document-open-order", "aria-current='page'"]) {
  requireFragment(documentWorkspaceNavigation, fragment, `Shipping-document navigation is incomplete: ${fragment}`);
}
const enterSalesOrderSource = sourceBetween("async function enterSalesOrderMgmt", "async function enterInternalCustomerOrderEntry");
for (const fragment of [
  "options = options || {}",
  "options.orderId",
  "salesOrderSelectedId = isNaN(requestedOrderId) ? null : requestedOrderId",
  'salesOrderDetailView = "overview"',
  'document.getElementById("sales-order-search")',
  'document.getElementById("sales-order-status")',
  'orderStatus.value = "all"',
  "if (salesOrderSelectedId) await loadSalesOrderDetail(salesOrderSelectedId)"
]) requireFragment(enterSalesOrderSource, fragment);
const shippingDocumentDetailUi = sourceBetween("function renderShippingDocumentDetail", "function bindShippingDocumentDetailActions");
requireFragment(shippingDocumentDetailUi, 'salesOrderWorkspaceNavigationHtml("shipping-document")');
const salesOrderDetailUi = sourceBetween("function renderSalesOrderDetail", "async function openSalesOrderSerialWarranty");
requireFragment(salesOrderDetailUi, 'salesOrderWorkspaceNavigationHtml("sales-order")');
requireFragment(
  salesOrderDetailUi,
  "openSalesOrderShippingDocuments(order, shippingDocumentsButton)",
  "Shipping-document navigation must pass the rendered order to the click handler"
);
const openShippingDocumentsSource = sourceBetween("async function openSalesOrderShippingDocuments", "async function issueSalesOrderDispatch");
for (const fragment of [
  "var selectedOrder = order && order.id ? order : salesOrderDetail",
  't("shipping_document_open_order_missing")',
  't("shipping_document_open_failed")',
  "enterShippingDocumentMgmt({ order: selectedOrder })",
  "trigger.disabled = true",
  'trigger.setAttribute("aria-busy", "true")',
  'activeScreenId() === "shipping-document-mgmt"',
  "setShippingDocumentMessage(message, true)",
  'trigger.removeAttribute("aria-busy")'
]) requireFragment(openShippingDocumentsSource, fragment, `Shipping-document navigation behavior is incomplete: ${fragment}`);
if (openShippingDocumentsSource.includes("if (!canManageSalesOrders()")) {
  throw new Error("Shipping-document navigation must delegate permission feedback to enterShippingDocumentMgmt instead of failing silently");
}
requireFragment(source, 'enterSalesOrderMgmt({ order: order })');
if (source.includes('enterSalesOrderMgmt({ order: order, detailView:')) {
  throw new Error("Returning from shipping documents must not retain a non-default order-detail tab");
}
for (const fragment of [
  ".sales-order-workspace-switch",
  "white-space: nowrap",
  "flex: 1 1 50%"
]) requireFragment(css, fragment);

const issueSource = sourceBetween("async function issueSalesOrderB2Export", "async function downloadSalesOrderB2Batch");
if (issueSource.includes('sb.rpc("get_sales_order_b2_export"')) {
  throw new Error("B2 initial issue must use the audited issue RPC rather than the legacy preview RPC");
}
for (const fragment of ["target_reissue", "target_reason", "downloadSalesOrderB2Payload"]) {
  requireFragment(issueSource, fragment);
}

const b2ReissueSource = sourceBetween("function shippingDocumentLatestB2Export", "async function issueShippingDocumentB2");
for (const fragment of [
  "SHIPPING_DOCUMENT_B2_REISSUE_REASONS",
  'key === "other" && note.length < 5',
  'issueSalesOrderB2Export([order.id], true, reasonResult.reason)',
  'historyList.innerHTML = shippingDocumentOrderB2HistoryHtml(order)',
  'panel.hidden = !panel.hidden',
  'downloadSalesOrderB2Batch(batchId, setShippingDocumentB2ReissueMessage)',
  '発行履歴に理由を保存しました'
]) requireFragment(b2ReissueSource, fragment, `B2 reissue behavior is incomplete: ${fragment}`);
const b2IssueAction = sourceBetween("async function issueShippingDocumentB2", "async function saveShippingDocumentReturnWaybill");
requireFragment(b2IssueAction, "openShippingDocumentB2Reissue()");
requireFragment(b2IssueAction, "issueSalesOrderB2Export([order.id], false, null)");
if (b2IssueAction.includes("window.prompt")) {
  throw new Error("B2 reissue must use the in-app reason modal instead of a browser prompt");
}
for (const fragment of [
  'document.querySelectorAll("[data-shipping-document-b2-reissue-reason]")',
  'document.getElementById("shipping-document-b2-reissue-confirm")',
  'document.getElementById("shipping-document-b2-reissue-history")',
  'if (e.key === "Escape") closeShippingDocumentB2Reissue()'
]) requireFragment(source, fragment, `B2 reissue interaction is not bound: ${fragment}`);

const b2ReasonContext = {
  shippingDocumentB2ReissueReasonKey: "",
  SHIPPING_DOCUMENT_B2_REISSUE_REASONS: {
    damage: "送り状破損による再発行",
    lost: "送り状紛失による再発行",
    correction: "受注内容修正後の再印刷",
    other: "その他"
  },
  noteValue: "",
  document: { getElementById: () => ({ value: b2ReasonContext.noteValue }) }
};
vm.createContext(b2ReasonContext);
vm.runInContext(sourceBetween("function shippingDocumentB2ReissueReason", "function updateShippingDocumentB2ReissueControls"), b2ReasonContext);
b2ReasonContext.shippingDocumentB2ReissueReasonKey = "damage";
if (b2ReasonContext.shippingDocumentB2ReissueReason().reason !== "送り状破損による再発行") {
  throw new Error("The damaged-waybill preset must produce an auditable reason without free text");
}
b2ReasonContext.shippingDocumentB2ReissueReasonKey = "other";
b2ReasonContext.noteValue = "短い";
if (!b2ReasonContext.shippingDocumentB2ReissueReason().error) {
  throw new Error("Other B2 reissue reasons must require at least 5 characters");
}
b2ReasonContext.noteValue = "プリンター設定変更";
if (!b2ReasonContext.shippingDocumentB2ReissueReason().reason.includes("プリンター設定変更")) {
  throw new Error("A valid Other reason must be included in the audited reissue reason");
}

const printSource = sourceBetween("function salesOrderPrintItemRows", "async function loadSalesOrderDetail");
for (const fragment of [
  "manufacturing_serial",
  "製造シリアル",
  "salesOrderDispatchBarcodeDataUrl",
  'format: "CODE39"',
  "buildSalesOrderDispatchDocumentHtml",
  "buildSalesOrderDispatchPage",
  "items.slice(index * 4, index * 4 + 4)",
  "dispatch-sheet",
  "帳票セット明細（受注全体）",
  "buildSalesOrderWarrantyDocumentHtml",
  "hydrateSalesOrderWarrantyPrintData",
  'sb.rpc("get_product_warranty_policies")',
  "gltek_part_number",
  "salesOrderWarrantyUnits",
  "製 品 保 証 書",
  "保証期間",
  "製造シリアル",
  "販売店・取付店",
  "印鑑欄（任意）"
]) requireFragment(printSource, fragment);
for (const fragment of [
  "shippingDocumentDestinationContext(order)",
  "shipment-document-destination",
  "destination.label",
  "destination.badge",
  "destination.recipient",
  "destination.postalAddress",
  "destination.phone",
  't("customer_order_core_return_needed")',
  't("shipping_document_return_not_required")'
]) requireFragment(printSource, fragment, `Printed dispatch destination contract is missing: ${fragment}`);
if (printSource.includes("customerOrderCoreHandlingLabel(orderItem)")) {
  throw new Error("The printed dispatch document must not include a billed core-charge amount");
}
const warrantyPageSource = sourceBetween("function buildSalesOrderWarrantyCertificatePage", "function buildSalesOrderWarrantyDocumentHtml");
for (const fragment of ["unit.manufacturingSerial", "識別情報", "購入者／会社名", "車両型式", "販売店印", "取付店印"]) {
  requireFragment(warrantyPageSource, fragment, `Final warranty certificate field is missing: ${fragment}`);
}
const warrantyUnitsSource = sourceBetween("function salesOrderWarrantyUnits", "function salesOrderCoreReturnUnits");
for (const fragment of ["item.serials", "serials[index]", "manufacturingSerial"]) {
  requireFragment(warrantyUnitsSource, fragment, `Warranty serial mapping is missing: ${fragment}`);
}
for (const fragment of ["gltek-logo-print-transparent.png", "order.vehicle_information", "vehicle.vehicle_name", "vehicle.vehicle_model_code", "vehicle.engine_model"]) requireFragment(warrantyPageSource, fragment);
for (const forbidden of ["D-CATS", "STARTER / ALTERNATOR", "保証発行者", "order.customer_name", "order.shipping_address"] ) {
  if (warrantyPageSource.includes(forbidden)) throw new Error(`Warranty certificate must not print: ${forbidden}`);
}

for (const fragment of [
  ".shipping-document-workspace",
  ".shipping-document-stages",
  ".shipping-document-waybill-form",
  ".shipping-document-waybill-print-row",
  ".shipping-document-batch-panel",
  ".shipping-document-batch-default-note",
  ".shipping-document-row-check",
  ".shipping-document-order-id-label",
  ".shipping-document-detail-target",
  ".shipping-document-delivery",
  ".shipping-document-delivery-grid",
  ".shipping-document-outbound-service",
  ".shipping-document-destination-badge.direct",
  ".shipping-document-destination-badge.office",
  ".shipping-document-delivery-facts",
  ".shipping-document-order-contents",
  ".shipping-document-order-item",
  ".shipping-document-order-core.required",
  ".shipping-document-print-actions",
  ".shipping-document-required-list",
  ".shipping-document-required-head",
  ".shipping-document-required-row",
  ".shipping-document-temporary-setting",
  ".shipping-document-temporary-setting-actions",
  ".shipping-document-defaults",
  ".shipping-document-default-row",
  ".shipping-document-name-cell",
  ".shipping-carrier-brand",
  ".shipping-carrier-logo",
  ".shipping-document-carrier-context",
  ".shipping-document-settings-card",
  ".shipping-document-settings-heading",
  ".shipping-document-b2-reissue-card",
  ".shipping-document-b2-reissue-summary",
  ".shipping-document-b2-reissue-reasons",
  ".shipping-document-b2-reissue-reasons button.selected",
  ".shipping-document-b2-reissue-note",
  ".shipping-document-b2-reissue-message.error",
  ".shipping-document-b2-reissue-redownload",
  ".shipping-document-b2-reissue-footer",
  ".shipping-document-lookup-message",
  ".shipping-handwritten-waybill-card",
  ".shipping-handwritten-waybill-content",
  ".shipping-handwritten-waybill-brand",
  ".shipping-handwritten-waybill-canvas-wrap",
  ".shipping-handwritten-waybill-values"
]) requireFragment(css, fragment);

for (const fragment of [
  "grid-template-columns: minmax(150px, 1.35fr) minmax(105px, .9fr) minmax(125px, 1.05fr)",
  ".shipping-document-outbound-service dd",
  "word-break: keep-all",
  "white-space: nowrap"
]) requireFragment(css, fragment, `Shipping service no-wrap layout is missing: ${fragment}`);
requireFragment(source, "class='shipping-document-outbound-service'", "Outbound shipping service needs its dedicated no-wrap cell");
for (const fragment of [
  ".shipment-document-destination dt span",
  ".shipment-document-destination dd",
  ".shipment-document-destination dd strong"
]) requireFragment(printCss, fragment, `Printed destination styling is missing: ${fragment}`);
for (const fragment of [
  "grid-template-columns: repeat(4, minmax(0, 1fr));",
  "grid-template-columns: repeat(2, minmax(0, 1fr));",
  "max-height: calc(100dvh - 16px);"
]) requireFragment(css, fragment, `B2 reissue responsive design is missing: ${fragment}`);
for (const fragment of [
  "@media (min-width: 1081px)",
  "#screen-shipping-document-mgmt.active {",
  "height: 100dvh;",
  "overflow: hidden;",
  ".shipping-document-toolbar {",
  "min-height: 86px;",
  "grid-template-areas:",
  '"kicker actions"',
  "#screen-shipping-document-mgmt .shipping-document-title-actions {",
  ".shipping-document-list { flex: 1; min-height: 120px; overflow-y: auto; }",
  ".shipping-document-batch-panel { flex: 0 0 auto;",
  ".shipping-document-detail-pane { overflow-y: auto; padding: 11px 18px 14px; }",
  ".shipping-document-required-row { min-height: 52px; padding: 4px 8px; }",
  ".shipping-document-required-documents .shipping-document-section-head p { display: none; }"
]) requireFragment(css, fragment, `Desktop shipping-document workspace contract is missing: ${fragment}`);
for (const fragment of [
  '@media screen {',
  '#screen-shipping-document-mgmt { font-size: 14px; line-height: 1.5; }',
  '#screen-shipping-document-mgmt .shipping-document-filter-row :is(input, select, button) { height: 40px; font-size: 14px; }',
  '#screen-shipping-document-mgmt .shipping-document-date-filter > span { font-size: 12px; }',
  '#screen-shipping-document-mgmt .shipping-document-name-cell > strong { font-size: 15px; word-break: keep-all; overflow-wrap: anywhere; }',
  '#screen-shipping-document-mgmt .shipping-document-standard { font-size: 14px; line-height: 1.6; word-break: keep-all; overflow-wrap: anywhere; }',
  '#screen-shipping-document-mgmt .shipping-document-row-actions { flex-wrap: wrap; gap: 8px; }',
  '@media screen and (max-width: 1120px)',
  '@media screen and (max-width: 820px)',
  'grid-template-areas: "name state" "standard standard" "actions actions";'
]) requireFragment(css, fragment, `Shipping-document readability contract is missing: ${fragment}`);
for (const fragment of [
  '@media screen and (min-width: 1121px)',
  'grid-template-areas: "label number customer" "target target target";',
  '#screen-shipping-document-mgmt #shipping-document-message:empty { display: none; }',
  '#screen-shipping-document-mgmt .shipping-document-order-items { max-height: 100px; overflow-y: auto; }',
  '#screen-shipping-document-mgmt .shipping-document-required-row { min-height: 56px; padding: 6px 8px; }',
  'minmax(248px, 1.4fr);'
]) requireFragment(css, fragment, `Shipping-document compact desktop contract is missing: ${fragment}`);
for (const fragment of [
  ".shipping-document-name-cell { display: grid;",
  "flex: 0 0 132px;",
  "width: 132px;",
  "height: 42px;",
  ".shipping-carrier-brand.compact { flex: 0 0 104px; width: 104px; height: 30px;",
  ".shipping-carrier-brand.yamato .shipping-carrier-logo img { top: -36%; left: -24%; width: 147%; }",
  ".shipping-carrier-brand.sagawa .shipping-carrier-logo img { top: -50%; left: -30%; width: 160%; }",
  "place-items: center; min-width: 0;",
  "text-align: center; white-space: nowrap;"
]) requireFragment(css, fragment, `Carrier label size contract is missing: ${fragment}`);
if (css.includes(".shipping-carrier-brand-copy small")) {
  throw new Error("Carrier label purpose styling must be removed");
}
for (const fragment of [
  "@page dcats-dispatch { size: A4 portrait; margin: 0; }",
  ".dispatch-sheet { page: dcats-dispatch;",
  "width: 210mm; height: 297mm;",
  "@page dcats-warranty-a5 { size: A5 landscape; margin: 0; }",
  ".warranty-print-sheet",
  ".warranty-certificate",
  "width: 210mm; height: 148mm;",
  ".warranty-header h1",
  ".warranty-identification",
  ".warranty-stamp-box",
  ".warranty-dealer",
  ".document-warranty { background: transparent; }",
  ".warranty-print-sheet { margin: 0; background: transparent; }",
  "filter: grayscale(1);",
  "print-color-adjust: economy;"
]) requireFragment(printCss, fragment);

for (const fragment of [
  "API直接連携は、有料・大口契約向けのため導入を見送る",
  "ヤマト宅急便　着払い",
  "佐川急便着払い",
  "発行済み注文の重複出力は防止",
  "発行時のデータを再ダウンロード",
  "定型理由と補足を記録して再発行"
]) requireFragment(contract, fragment);

for (const fragment of [
  '"B2 CSVを再発行": "Reissue B2 CSV"',
  '"破損": "Damaged"',
  '"紛失": "Lost"',
  '"修正印刷": "Corrected Print"',
  '"B2 CSVを再発行": "重新发行B2 CSV"',
  '"破損": "破损"',
  '"紛失": "丢失"',
  '"修正印刷": "修正打印"'
]) requireFragment(i18n, fragment, `B2 reissue translation is missing: ${fragment}`);

for (const fragment of [
  'content="v1.1.1512"',
  'styles.css?v=1.1.1512',
  'app.js?v=1.1.1512'
]) requireFragment(html, fragment);
requireFragment(source, 'var APP_VERSION       = "v1.1.1512"');
requireFragment(source, 'sales_management_registered: "売上登録済"');
requireFragment(source, 'sales_management_unknown: "売上確認不可"');

if (/service[_-]?role|postgres(?:ql)?:\/\//i.test(source)) {
  throw new Error("Browser fulfillment document code must not contain server credentials");
}

console.log("Order fulfillment document UI verification passed.");

// First PDF output for an accepted internal order issues its dispatch exactly
// once, keeps WEB orders pending, and discards responses after account changes.
async function verifyInternalFirstOutput() {
  const assert = require('node:assert/strict');
  const calls=[], alerts=[],popups=[];let resolveIssue;
  const fixture={id:99,version:1,status:'accepted',order_source:'internal_entry'};
  const ctx=vm.createContext({salesOrderDetail:fixture,shippingDocumentDetail:fixture,salesOrderSaving:false,shippingDocumentSaving:false,
    currentUser:{id:'qa-user'},canManageSalesOrders:()=>true,t:k=>k,
    salesOrderDispatch:o=>o&&o.dispatch&&o.dispatch.id?o.dispatch:null,
    salesOrderWarrantyDocumentRequired:()=>true,hydrateSalesOrderWarrantyPrintData:async()=>{},
    hydrateDispatchGenuineNumbers:async () => {},
    hydrateSalesOrderInventory:async order=>{assert(order.dispatch,"Inventory must load after dispatch issuance");},
    renderSalesOrderDetail(){},renderShippingDocumentDetail(){},buildSalesOrderDocumentHtml:()=>'<html>synthetic</html>',
    alert:s=>alerts.push(s),window:{open(){const p={closed:false,addEventListener(){},close(){this.closed=true;},document:{open(){},write(){},close(){},getElementById(){return null;}}};popups.push(p);return p;}},
    sb:{rpc:(name,args)=>{calls.push({name,args});return new Promise(resolve=>{resolveIssue=resolve;});}}
  });
  vm.runInContext(sourceBetween("function orderPrintSkipped", "function shippingDocumentPendingCount")+salesOrderDocumentPrint,ctx);
  const pending=ctx.printSalesOrderDocument('dispatch',fixture);
  await ctx.printSalesOrderDocument('dispatch',fixture);assert.equal(calls.length,1);
  assert.equal(calls[0].name,'issue_sales_order_dispatch');assert.equal(calls[0].args.target_expected_version,1);
  resolveIssue({data:{...fixture,status:'shipping_ready',dispatch:{id:1}}});await pending;
  assert.equal(ctx.shippingDocumentSaving,false);assert.equal(ctx.salesOrderDetail.dispatch.id,1);
  await ctx.printSalesOrderDocument('dispatch',{...fixture,order_source:'customer_portal',status:'submitted'});assert.equal(calls.length,1);
  const stale=ctx.printSalesOrderDocument('dispatch',fixture);ctx.currentUser={id:'other-user'};
  resolveIssue({data:{...fixture,status:'shipping_ready',dispatch:{id:2}}});await stale;
  assert.equal(popups[1].closed,true);assert.equal(ctx.salesOrderDetail.dispatch.id,1);assert.equal(ctx.shippingDocumentSaving,false);
  ctx.currentUser={id:'qa-user'};const failed=ctx.printSalesOrderDocument('dispatch',fixture);
  resolveIssue({error:{message:'synthetic failure'}});await failed;
  assert.equal(popups[2].closed,true);assert.equal(ctx.shippingDocumentSaving,false);assert.equal(alerts.length,2);
  console.log('Accepted internal order first-PDF output: issuance, duplicate, WEB, account change and error checks passed.');
}
verifyInternalFirstOutput().catch(error=>{console.error(error);process.exitCode=1;});
async function verifyIntegratedB2History() {
  const panel = {hidden:true};
  const toggle = {setAttribute(name,value){this[name]=value;}};
  const note = {value:"入力した再発行理由"};
  const messages = [], globalMessages = [], rpcCalls = [];
  let releaseDirectory;
  const directory = new Promise(resolve => {releaseDirectory=resolve;});
  const context = {
    shippingDocumentB2ReissueBusy:false,shippingDocumentSaving:false,salesOrderSaving:false,
    shippingDocumentB2ReissueReasonKey:"other",
    shippingDocumentDetail:{id:77,status:"shipped",outbound_waybill:{handling_method:"b2_cloud"}},
    document:{getElementById(id){return id.endsWith("history-panel")?panel:id.endsWith("history")?toggle:note;}},
    canManageSalesOrders:()=>true,updateShippingDocumentB2ReissueControls(){},
    setShippingDocumentB2ReissueMessage:(message,error)=>messages.push({message,error}),
    setShippingDocumentMessage:(message,error)=>globalMessages.push({message,error}),
    prepareDcatsB2ExportDirectory:()=>directory,renderShippingDocumentDetail(){},
    salesOrderB2RpcWithTimeout:promise=>promise,
    sb:{rpc:async (name,args)=>{rpcCalls.push({name,args});return {data:{file_name:"existing.csv"}};}},
    downloadSalesOrderB2Payload:async()=>true,t:key=>key
  };
  vm.createContext(context);
  vm.runInContext(sourceBetween("function shippingDocumentCanIssueB2", "function shippingDocumentLatestB2Export"),context);
  vm.runInContext(sourceBetween("function openShippingDocumentB2ReissueHistory", "async function confirmShippingDocumentB2Reissue"),context);
  const downloadStart=source.indexOf("async function downloadSalesOrderB2Batch");
  const downloadEnd=source.indexOf("\nfunction ",downloadStart);
  vm.runInContext(source.slice(downloadStart,downloadEnd),context);
  context.openShippingDocumentB2ReissueHistory();
  if(panel.hidden||toggle["aria-expanded"]!=="true"||note.value!=="入力した再発行理由"||context.shippingDocumentB2ReissueReasonKey!=="other")throw new Error("Inline history must preserve reissue input");
  const pending=context.downloadShippingDocumentB2History(101);
  await context.downloadShippingDocumentB2History(101);
  if(!context.shippingDocumentB2ReissueBusy)throw new Error("History downloads must block duplicate actions while choosing a directory");
  releaseDirectory({synthetic:true});
  await pending;
  if(rpcCalls.length!==1||rpcCalls[0].name!=="get_sales_order_b2_export_batch"||rpcCalls[0].args.target_batch_id!==101)throw new Error("History redownload must read the existing batch without issuing a new export");
  if(context.shippingDocumentB2ReissueBusy||context.shippingDocumentSaving||globalMessages.length||!messages.some(x=>x.message==="business_workspace_b2_saved"))throw new Error("Integrated download feedback and busy cleanup failed");
  if(note.value!=="入力した再発行理由"||context.shippingDocumentB2ReissueReasonKey!=="other")throw new Error("Download must preserve reissue reason");
  context.prepareDcatsB2ExportDirectory=async()=>({synthetic:true});
  context.sb.rpc=async()=>({error:{message:"synthetic network failure"}});
  await context.downloadShippingDocumentB2History(101);
  if(!messages.some(x=>x.error&&x.message==="synthetic network failure")||context.shippingDocumentB2ReissueBusy)throw new Error("Download errors must stay visible in the dialog and restore controls");
  context.prepareDcatsB2ExportDirectory=async()=>{const error=new Error("cancel");error.name="AbortError";throw error;};
  await context.downloadShippingDocumentB2History(101);
  if(!messages.some(x=>x.message==="business_workspace_b2_cancelled"&&!x.error))throw new Error("Directory cancellation must remain cancellable without reissuing");
  for(const order of [{status:"cancelled"},{status:"completed"},{status:"shipped",outbound_waybill:{handling_method:"dot_matrix"}}]) {
    if(context.shippingDocumentCanIssueB2(order))throw new Error("History-only orders must not gain permission to reissue");
  }
  if(!context.shippingDocumentCanIssueB2({status:"shipped",outbound_waybill:{handling_method:"b2_cloud"}}))throw new Error("Eligible B2 orders must retain issuance");
  vm.runInContext(sourceBetween("async function confirmShippingDocumentB2Reissue", "async function issueShippingDocumentB2"),context);
  context.shippingDocumentDetail={id:77,status:"cancelled"};
  await context.confirmShippingDocumentB2Reissue();
}
verifyIntegratedB2History().then(()=>require("../tests/shipping-print-actions.cjs").verify(source)).then(()=>require("../tests/shipping-print-actions.cjs").verifyReadiness(source)).then(()=>console.log("Order fulfillment document UI verification passed.")).catch(error=>{console.error(error);process.exitCode=1;});

async function verifyRevisedDispatchPreview() {
  const assert = require('node:assert/strict');
  const before = {id: 23, version: 4, dispatch: {id: 7, items: ['removed', 'kept']}};
  let latest = {...before, version: 5, dispatch: {id: 7, items: ['kept']}};
  let click, rendered, prints = 0, closed = false;
  const button = {addEventListener(event, handler) { click = handler; }};
  const popup = {addEventListener(){},close() { closed = true; }, print() { prints++; },
    document: {open(){}, close(){}, write(){}, querySelectorAll: () => [], getElementById: () => button}};
  const ctx = vm.createContext({salesOrderSaving: false, shippingDocumentSaving: false,
    currentUser: {id: 'qa'}, canManageSalesOrders: () => true, salesOrderDispatch: o => o.dispatch,
    window: {open: () => popup}, alert(){}, hydrateSalesOrderInventory: async () => {},
    buildSalesOrderDocumentHtml(order) { rendered = order.dispatch.items; return ''; },
    sb: {rpc: async (name, args) => {
      assert.equal(name, 'get_sales_order_detail'); assert.equal(args.target_order_id, before.id);
      return {data: latest};
    }}});
  vm.runInContext(sourceBetween("function orderPrintSkipped", "function shippingDocumentPendingCount")+sourceBetween('async function hydrateDispatchGenuineNumbers', 'async function loadSalesOrderDetail'), ctx);
  const items = [12, 23, 12, 34].map(id => ({order_item: {dkd_shohin_id: id}}));
  items[3].order_item.genuine_part_number_2 = 'saved';
  ctx.sb.from = table => {
    assert.equal(table, 'core_products');
    return {select: columns => {
      assert.equal(columns, 'dkd_shohin_id,genuine_part_number_2');
      return {in: async (key, ids) => {
        assert.equal(key, 'dkd_shohin_id');
        assert.deepEqual([...ids], ['12', '23']);
        return {data: [{dkd_shohin_id: 12, genuine_part_number_2: 'ABC-2'}]};
      }};
    }};
  };
  await ctx.hydrateDispatchGenuineNumbers({dispatch: {items}}, 'qa');
  assert.deepEqual(items.map(e => e.order_item.genuine_part_number_2), ['ABC-2', '', 'ABC-2', 'saved']);
  assert.ok(source.includes('"純正２ " + (String(item.genuine_part_number_2 || "").trim() || "-")'));
  assert.ok(printCss.includes(".dispatch-items th:nth-child(2) { width: 96mm; }"), "Reserve the full dispatch reference width");
  assert.match(printCss, /\.dispatch-sheet td small\s*\{[^}]*font-size: inherit/);
  await ctx.printSalesOrderDocument('dispatch', before);
  assert.deepEqual(rendered, ['kept']);
  await click();
  assert.equal(prints, 1);
  latest = {...latest, version: 6};
  await click();
  assert.equal(prints, 1);
  assert.equal(closed, true);
  vm.runInContext(sourceBetween('function shippingDocumentPrintJob(', 'function shippingDocumentPrintStateLabel('), ctx);
  const job = {document_type:'dispatch', status:'cancelled', last_error:'受注修正のため再発行が必要です。'};
  const order = {cancellation_flow:'before_picking', print_jobs:[job]};
  assert.equal(ctx.shippingDocumentPrintJob(order, 'dispatch'), null);
  const warranty = {...job, document_type:'warranty', printed_at:'2026-12-11T05:37:02Z'};
  const display = (row, extra={}) => ctx.shippingDocumentPrintJob({print_jobs:[row], ...extra}, 'warranty');
  assert.equal(display(warranty).status, 'printed');
  assert.equal(warranty.status, 'cancelled');
  assert.equal(display({...warranty,printed_at:null}), null);
  assert.equal(display({...warranty,last_error:'other'}).status, 'cancelled');
  assert.equal(display(warranty,{status:'cancelled'}).status, 'cancelled');
  assert.equal(ctx.shippingDocumentPrintJob({...order,cancellation_flow:'after_picking'}, 'dispatch'), job);
  assert.equal(ctx.shippingDocumentPrintJob({...order,print_jobs:[{...job,last_error:'other'}]}, 'dispatch').status, 'cancelled');
}
verifyRevisedDispatchPreview().catch(error => { console.error(error); process.exitCode = 1; });

if (pendingCountContext.shippingDocumentPendingCount({core_return_required:true,return_waybill_method:"dot_matrix",print_options:{dispatch:false,warranty:false,core_return:false,return_waybill:false}})!==0) throw Error("Skipped documents counted");
