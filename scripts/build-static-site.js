const fs = require("fs");
const path = require("path");
const { renderSupabaseOrigin, writeSupabaseOrigin } = require("./sync-supabase-origin.js");

const root = path.resolve(__dirname, "..");
const output = path.join(root, "dist");
const files = [
  "_headers",
  "_routes.json",
  "app.js",
  "wrong-pair.js",
  "claim-cases.js",
  "sales-slips-readonly.js",
  "sales-slips-readonly.css",
  "reception-management.js",
  "claim-cases.css",
  "claim-return-print.js",
  "category-warranty-settings.js",
  "packing-boxes.js",
  "product-photo-tools.js",
  "product-photo-tools.css",
  "core-valuation.js",
  "core-valuation.css",
  "ec-cost-list-targets.js",
  "ec-cost-list-targets.css",
  "recycle-orders.js",
  "factoring-pricing.js",
  "recycle-orders.css",
  "sales-order-revision.js",
  "sales-pricing-lists.js",
  "sales-pricing-lists.css",
  "install-app.js",
  "apple-touch-icon.png",
  "box-label-print.css",
  "customer-invite-print.css",
  "customer-price-list-print.css",
  "customer-price-report.css",
  "customer-price-report-print.css",
  "customer-price-report.js",
  "container-stock-import.js",
  "warehouse-stock.js",
  "warehouse-stock.css",
  "product-data-research.js",
  "product-data-research.css",
  "partsfan-research.js",
  "partsfan-queue.js",
  "partsfan-research.css",
  "index.html",
  "label-print-window.js",
  "legacy-i18n.js",
  "manufacturing-ranking-report.js",
  "manufacturing-cost-import.js",
  "manufacturing-cost-workspace.css",
  "product-3d.js",
  "product-3d-prepared-inputs.js",
  "product-3d-fal-selection.js",
  "product-3d-input-worker.mjs",
  "product-3d-local-glb.js",
  "product-3d-viewer.js",
  "print.css",
  "ranking-report-print-landscape.css",
  "ranking-report-print-portrait.css",
  "ranking-report-print.css",
  "shipment-instruction-print.css",
  "shipping-rate-print.css",
  "shipping-rate-print.js",
  "favicon.ico",
  "site.webmanifest",
  "styles.css",
];

const renderedOrigins = renderSupabaseOrigin(root);

fs.rmSync(output, { recursive: true, force: true });
fs.mkdirSync(output, { recursive: true });

for (const file of files) {
  const source = path.join(root, file);
  if (!fs.existsSync(source)) throw new Error(`Missing deploy asset: ${file}`);
  fs.copyFileSync(source, path.join(output, file));
}

fs.cpSync(path.join(root, "vendor"), path.join(output, "vendor"), { recursive: true });
fs.cpSync(path.join(root, "assets"), path.join(output, "assets"), { recursive: true });
const scanflow = path.join(root, "scanflow");
if (fs.existsSync(scanflow)) {
  fs.cpSync(scanflow, path.join(output, "scanflow"), { recursive: true });
}
writeSupabaseOrigin(output, renderedOrigins);
console.log(`Static site build complete (${files.length} files + vendor + assets${fs.existsSync(scanflow) ? " + scanflow" : ""})`);
