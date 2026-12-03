"use strict";

window.DcatsQzReturn = (function () {
  function windows() {
    return /Windows/i.test(navigator.userAgentData?.platform || navigator.userAgent);
  }

  function storageKey() {
    return windows() && currentUser && canManageSalesOrders() ? "dcats.qzReturnPrinter.v1." + currentUser.id : "";
  }

  function selected() {
    try { return storageKey() ? localStorage.getItem(storageKey()) || "" : ""; }
    catch (_) { return ""; }
  }

  function connection() {
    const worker = new Worker(new URL("assets/print/qz-return-worker.js?v=1", document.baseURI));
    let pending = null;
    function finish(value) {
      if (!pending) return;
      clearTimeout(pending.timer);
      const resolve = pending.resolve;
      pending = null;
      resolve(value);
    }
    worker.onmessage = event => finish(event.data);
    worker.onerror = event => { event.preventDefault(); finish({ state: "unavailable" }); };
    return {
      request(message) {
        return new Promise(resolve => {
          const timer = setTimeout(() => {
            worker.terminate();
            finish({ state: message.action === "print" ? "uncertain" : "unavailable" });
          }, 90000);
          pending = { resolve, timer };
          worker.postMessage(message);
        });
      },
      close() { worker.terminate(); finish({ state: "unavailable" }); }
    };
  }

  async function connectionMessage(state) {
    if (state === "denied") return "qz_denied";
    if (navigator.permissions) {
      for (const name of ["loopback-network", "local-network-access"]) {
        try { if ((await navigator.permissions.query({ name })).state === "denied") return "qz_loopback_blocked"; }
        catch (_) { /* Earlier browsers use the QZ prompt alone. */ }
      }
    }
    return "qz_missing";
  }

  function setupHtml() {
    return "<details class='qz-return-setup' name='return-printer-panel' open><summary>" + esc(t("qz_setup")) + "</summary>" +
      "<div class='qz-return-controls'><p data-qz-status role='status'></p><div class='return-printer-buttons'>" +
      "<a data-qz-install href='https://qz.io/download/?os=windows' target='_blank' rel='noopener noreferrer'>" + esc(t("qz_install")) + "</a>" +
      "<a data-qz-launch href='qz:launch' hidden>" + esc(t("qz_launch")) + "</a>" +
      "<button type='button' data-qz-scan>" + esc(t("qz_scan")) + "</button></div>" +
      "<label data-qz-choices hidden><span>" + esc(t("printer_pc_device")) + "</span><select data-qz-queue></select></label>" +
      "<div class='return-printer-buttons'><button type='button' data-qz-save class='btn-primary' hidden>" + esc(t("qz_save")) + "</button>" +
      "<button type='button' data-qz-clear hidden>" + esc(t("qz_clear")) + "</button></div></div></details>";
  }

  function bind(editor) {
    const panel = editor.querySelector(".qz-return-setup");
    if (!panel) return;
    const key = storageKey();
    const status = panel.querySelector("[data-qz-status]"), scan = panel.querySelector("[data-qz-scan]");
    const choices = panel.querySelector("[data-qz-choices]"), list = panel.querySelector("select");
    const save = panel.querySelector("[data-qz-save]"), clear = panel.querySelector("[data-qz-clear]");
    let names = [];
    const current = () => key && key === storageKey() && panel.isConnected;
    function initial() {
      const name = selected();
      clear.hidden = !name;
      status.textContent = name ? t("qz_registered").replace("{printer}", () => name) : t("qz_first");
    }
    initial();
    scan.onclick = async function () {
      if (scan.disabled || !current()) return;
      choices.hidden = save.hidden = true;
      panel.querySelector("[data-qz-launch]").hidden = true;
      names = []; scan.disabled = true; status.textContent = t("qz_allow");
      let link;
      try {
        link = connection();
        const response = await link.request({ action: "discover" });
        if (!current()) return;
        if (response.state !== "devices") {
          const key = await connectionMessage(response.state);
          if (current()) { status.textContent = t(key); panel.querySelector("[data-qz-launch]").hidden = key !== "qz_missing"; }
          return;
        }
        names = response.names;
        if (!names.length) { status.textContent = t("qz_no_queue"); return; }
        list.replaceChildren(...names.map(name => new Option(name, name)));
        if (names.includes(selected())) list.value = selected();
        choices.hidden = save.hidden = false;
        status.textContent = t("qz_choose");
      } catch (_) { if (current()) status.textContent = t("qz_missing"); }
      finally { if (link) link.close(); if (current()) scan.disabled = false; }
    };
    save.onclick = function () {
      if (!current() || !names.includes(list.value)) return;
      try {
        const name = list.value;
        localStorage.setItem(key, name);
        if (selected() !== name) throw Error();
        choices.hidden = save.hidden = true;
        initial(); refreshReturnPrinterSetup();
      } catch (_) { status.textContent = t("browser_printer_save_error"); }
    };
    clear.onclick = function () {
      if (!current()) return;
      try { localStorage.removeItem(key); choices.hidden = save.hidden = true; initial(); refreshReturnPrinterSetup(); }
      catch (_) { status.textContent = t("browser_printer_save_error"); }
    };
  }

  async function sheetImage(svg, width, height) {
    if (![width,height].every(n => Number.isFinite(n) && n >= 20 && n <= 500)) throw Error(t("browser_sheet_layout_error"));
    const doc = svg.ownerDocument, view = doc.defaultView;
    const canvas = doc.createElement("canvas"), copy = svg.cloneNode(true);
    canvas.width = Math.round(width * 12); canvas.height = Math.round(height * 12);
    copy.setAttribute("width", String(canvas.width)); copy.setAttribute("height", String(canvas.height));
    const url = view.URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(copy)], {type:"image/svg+xml;charset=utf-8"}));
    try {
      const img = new view.Image();
      img.src = url; await img.decode();
      const ctx = canvas.getContext("2d");
      ctx.fillStyle = "white"; ctx.fillRect(0,0,canvas.width,canvas.height);
      ctx.drawImage(img,0,0,canvas.width,canvas.height);
      return canvas.toDataURL("image/png").split(",")[1];
    } finally { view.URL.revokeObjectURL(url); }
  }

  async function issue({ win, note, button, svg, layout, printer, params, active, canSend, completed }) {
    let attempt = null, link, busy = false;
    const display = (key) => { note.textContent = t(key).replace("{printer}", () => printer); };
    const rpc = async (action) => {
      if (!active()) throw Error(t("qz_session"));
      const args = Object.assign({}, params, {target_action:action,target_attempt:attempt,target_layout_version:layout.version});
      delete args.target_confirm;
      const result = await sb.rpc("qz_return_sheet_attempt", args);
      if (result.error || !result.data) throw Error(result.error?.message || t("qz_unknown"));
      return result.data;
    };
    const ok = button("browser_sheet_confirm", () => settle(true));
    const cancel = button("qz_not_printed", () => settle(false));
    button("browser_sheet_close", () => win.close());
    function review(show) { ok.hidden = cancel.hidden = !show; }
    async function settle(printed) {
      if (busy || !active() || !attempt) return;
      if (!printed && !win.confirm(t("qz_release_prompt"))) return;
      busy = true; ok.disabled = cancel.disabled = true;
      try {
        const reply = await rpc(printed ? "confirm" : "release");
        if (printed ? !reply.recorded : reply.state !== "released") throw Error(t("qz_unknown"));
        if (active()) await completed(printed);
      } catch (e) { if (active()) note.textContent = e.message || t("qz_unknown"); }
      finally { busy = false; ok.disabled = cancel.disabled = false; }
    }
    review(false);
    win.addEventListener("pagehide", () => { if (link) link.close(); }, { once:true });
    try {
      const status = await rpc("inspect");
      if (!active()) return;
      if (status.state === "review") { attempt = status.attempt; display("qz_review"); review(true); return; }
      if (status.state !== "idle" || !canSend()) { display("qz_selection_changed"); return; }
      display("qz_allow");
      link = connection();
      const devices = await link.request({action:"discover"});
      if (!active()) return;
      if (devices.state !== "devices") { display(await connectionMessage(devices.state)); return; }
      if (!devices.names.includes(printer)) { display("qz_no_registered"); return; }
      const width = Number(layout.paper_width_mm), height = Number(layout.paper_height_mm);
      const image = await sheetImage(svg, width, height);
      if (!active() || !canSend()) { display("qz_selection_changed"); return; }
      const hold = await rpc("reserve");
      attempt = hold.attempt;
      if (!attempt || !["review","reserved"].includes(hold.state)) throw Error(t("qz_unknown"));
      if (!active()) return;
      if (hold.state === "review") { display("qz_review"); review(true); return; }
      if (!canSend()) { await rpc("release"); display("qz_selection_changed"); return; }
      display("qz_sending");
      const result = await link.request({action:"print",name:printer,width,height,image});
      if (!active()) return;
      display(result.state === "spooled" ? "qz_spooled" : result.state === "denied" ? "qz_print_denied" : "qz_unknown");
      review(true);
    } catch (e) {
      if (active()) { note.textContent = e.message || t("qz_unknown"); review(!!attempt); }
    } finally { if (link) link.close(); }
  }

  return { windows, selected, setupHtml, bind, issue };
})();
