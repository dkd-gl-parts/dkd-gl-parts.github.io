(function () {
  "use strict";
  const byId = id => document.getElementById(id);
  const dialog = byId("stock-report");
  const open = byId("stock-report-open");
  if (!dialog || !open) return;
  const fields = dialog.querySelector("fieldset");
  const status = dialog.querySelector("[role=status]");
  const action = byId("sr-action");
  const control = name => byId("sr-" + name);
  const source = name => byId("product-kind-stock-" + name);
  const label = name => control(name).selectedOptions[0].textContent;
  const dirty = () => Object.values(productKindStockDirtyMap).some(Boolean);
  let generation = 0;
  let report = null;

  function reset() {
    generation++;
    report = null;
    action.textContent = "件数を確認";
    fields.disabled = action.disabled = false;
    status.textContent = "登録済みの全件が対象です。未保存の変更は印刷されません。";
  }

  open.addEventListener("click", () => {
    if (!currentUser || !canViewProductKindStockMgmt()) return alert(t("err_perm"));
    reset();
    for (const name of ["category", "kind"]) {
      const select = control(name);
      select.replaceChildren(...Array.from(source(name).options, option => option.cloneNode(true)));
      select.value = source(name).value;
    }
    control("query").value = source("search").value;
    control("state").value = source("state").value || "stocked";
    control("location").value = "";
    control("order").value = "location";
    if (dirty()) status.textContent = "未保存の変更があります。保存済みの値だけを印刷します。";
    dialog.showModal();
  });
  fields.addEventListener("input", reset);
  fields.addEventListener("change", reset);
  control("close").addEventListener("click", () => dialog.close());
  dialog.addEventListener("close", reset);

  function options() {
    const q = control("query").value.trim();
    const location = control("location").value.trim();
    return {
      q: normalizePartQuery(q),
      location: normalizeAsciiWidth(location).toUpperCase(),
      category: control("category").value,
      kind: control("kind").value,
      state: control("state").value,
      order: control("order").value,
      description: [q && "品番等 " + q, location && "置場 " + location,
        "カテゴリ " + label("category"), label("kind"), label("state"), label("order")].filter(Boolean).join(" ／ ")
    };
  }

  async function collect(filter, check) {
    const rows = [];
    const seen = new Set();
    let expected;
    for (let start = 0; ; ) {
      check();
      const query = sb.from("core_product_variants")
        .select("product_variant_id,dkd_shohin_id,product_kind,stock_qty,stock_location,stock_note", { count: "exact" })
        .order("product_variant_id");
      const result = await applyProductKindStockVariantFilters(query, filter.kind, filter.state)
        .range(start, start + 499);
      check();
      if (result.error || !Number.isInteger(result.count)) throw Error("stock");
      if (start === 0) expected = result.count;
      if (result.count !== expected || (!result.data.length && start < expected)) throw Error("changed");
      for (const row of result.data) {
        if (seen.has(row.product_variant_id)) throw Error("duplicate");
        seen.add(row.product_variant_id);
        if (normalizeAsciiWidth(row.stock_location).toUpperCase().includes(filter.location)) rows.push(row);
      }
      start += result.data.length;
      if (start >= expected) break;
    }

    const products = new Map();
    const ids = Array.from(new Set(rows.map(r => r.dkd_shohin_id)));
    for (let i = 0; i < ids.length; i += 200) {
      check();
      const result = await sb.from("core_products")
        .select("dkd_shohin_id,category_code,category,genuine_part_number,genuine_part_number_2,manufacturer_part_number,manufacturer")
        .in("dkd_shohin_id", ids.slice(i, i + 200));
      check();
      if (result.error) throw Error("products");
      for (const p of result.data) products.set(String(p.dkd_shohin_id), p);
    }
    const items = [];
    for (const row of rows) {
      const id = String(row.dkd_shohin_id);
      const p = products.get(id);
      if (!p) throw Error("incomplete");
      if (filter.category && filter.category !== (p.category_code || p.category)) continue;
      const pn = [p.genuine_part_number, p.genuine_part_number_2].filter(Boolean);
      if (filter.q && ![...pn, p.manufacturer_part_number, p.manufacturer, "DKD" + id]
        .some(value => normalizePartQuery(value).includes(filter.q))) continue;
      items.push([id, pn.join(" / "), p.manufacturer_part_number, p.manufacturer,
        productKindLabel(row.product_kind), Number(row.stock_qty ?? 0), row.stock_location || "", row.stock_note]);
    }
    const compare = new Intl.Collator("ja", { numeric: true }).compare;
    items.sort((a,b) => (filter.order === "location" && compare(a[6] || "￿", b[6] || "￿")) ||
      compare(a[1], b[1]) || compare(a[2], b[2]) || compare(a[0], b[0]) || compare(a[4], b[4]));
    return items;
  }

  function sheet(data) {
    function add(parent, tag, value) {
      const node = document.createElement(tag);
      node.textContent = value ?? "";
      parent.append(node);
      return node;
    }
    const table = document.createElement("table");
    const columns = add(table, "colgroup");
    const head = add(table, "thead");
    const title = add(add(head, "tr"), "th");
    title.colSpan = 8;
    add(title, "strong", "在庫一覧表");
    add(title, "span", data.summary + "　" + data.time + " 取得");
    add(title, "div", data.filter.description);
    const header = add(head, "tr");
    for (const name of ["DKD", "純正品番", "メーカー品番", "メーカー", "在庫区分", "在庫数", "置場", "在庫メモ"]) {
      add(columns, "col");
      add(header, "th", name).scope = "col";
    }
    const body = add(table, "tbody");
    for (const values of data.items) {
      const tr = add(body, "tr");
      for (const value of values) add(tr, "td", value);
    }
    return table;
  }

  action.addEventListener("click", async () => {
    const token = generation;
    const actor = currentUser && currentUser.id;
    const filter = options();
    function check() {
      if (!dialog.open || token !== generation || !actor || currentUser?.id !== actor ||
          !canViewProductKindStockMgmt()) throw Error("session");
    }
    try {
      check();
      if (report && report.actor === actor && JSON.stringify(report.filter) === JSON.stringify(filter)) {
        const content = sheet(report);
        dialog.close();
        printCoreSheet("stock-report-sheet", "stock-reporting", "在庫一覧表", content);
        return;
      }
      fields.disabled = action.disabled = true;
      status.textContent = "在庫を取得しています…";
      const items = await collect(filter, check);
      check();
      if (!items.length) {
        status.textContent = "該当する登録済み在庫はありません。";
        return;
      }
      const total = items.reduce((sum, row) => sum + row[5], 0);
      const summary = items.length.toLocaleString("ja-JP") + "件　合計 " + total.toLocaleString("ja-JP") + "個";
      report = { actor, filter, items, summary, time: new Date().toLocaleString("ja-JP") };
      status.textContent = summary + " ／ A4横" + (dirty() ? "（未保存の変更を除く）" : "");
      action.textContent = "印刷";
    } catch (error) {
      if (generation !== token) return;
      report = null;
      action.textContent = "件数を確認";
      if (!dialog.open) return alert("印刷画面を開けませんでした。");
      status.textContent = error.message === "session" ? "ログイン状態と閲覧権限を確認してください。" :
        "全件を取得できませんでした。もう一度件数を確認してください。";
    } finally {
      if (generation === token) fields.disabled = action.disabled = false;
    }
  });
})();
