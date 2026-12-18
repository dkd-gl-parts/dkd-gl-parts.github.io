// Product retirement uses a separate, permission-checked RPC. Never retry a write.
(function () {
  "use strict";
  const dialog = document.getElementById("pair-dialog");
  const body = document.getElementById("pair-body");
  const status = document.getElementById("pair-status");
  const close = document.getElementById("pair-close");
  let session;
  function allowed() {
    return canDeleteUnusedCoreProduct() && !isBusinessInspectionProfile(userProfile);
  }
  function valid(s) {
    return session === s && dialog.open && s.owner === currentUser && s.profile === userProfile &&
      allowed() && (!s.form || (unusedProductDeletionScopeValid(s.form) && !unusedProductDeletionBusy()));
  }
  function element(tag, value, parent = body) {
    const el = document.createElement(tag);
    el.textContent = value;
    parent.append(el);
    return el;
  }
  function row() { return element("div", ""); }
  function button(label, fn, parent = body, danger = false) {
    const b = element("button", label, parent);
    b.type = "button";
    b.className = danger ? "pair-danger" : "";
    b.onclick = () => {
      if (!valid(session) || session.busy) return;
      fn();
    };
    return b;
  }
  function field(label, value = "", size = 80) {
    const text = element("label", label);
    const input = element("input", "", text);
    input.maxLength = size;
    input.value = value;
    input.autocomplete = "off";
    return input;
  }
  function page(title) {
    body.replaceChildren();
    status.textContent = "";
    document.getElementById("pair-title").textContent = title;
  }
  function category(p) {
    const code = (p.category_code || "").trim().toLowerCase();
    return code === "starter" ? "スタータ" : code === "alternator" ? "オルタネータ" : code;
  }
  function label(p) { return (category(p) ? category(p) + "　" : "") + p.genuine_part_number + " × " + p.manufacturer_part_number; }
  function paginate(text, n, next, show) {
    const controls = row();
    button("前へ", () => show(n - 1), controls).disabled = !n;
    element("span", text, controls);
    button("次へ", () => show(n + 1), controls).disabled = !next;
  }
  async function call(action, args, done, write = false) {
    const s = session;
    if (!valid(s) || s.busy) return;
    s.busy = true;
    body.inert = true;
    close.disabled = true;
    status.textContent = write ? "処理中…" : "確認中…";
    let result;
    try {
      result = await sb.rpc("manage_wrong_pair", {p_action:action, p_args:args});
    } catch (_) { result = null; }
    s.busy = false;
    if (s !== session) return;
    close.disabled = false;
    body.inert = false;
    if (!valid(s)) { dialog.close(); return; }
    status.textContent = "";
    if (!result || result.error || !result.data || (write &&
        (result.data.status !== action || (action === "retire_33" ? result.data.count!==33 || result.data.request!==args.request : Number(result.data.id) !== s.id) ||
        (action === "retire" && result.data.request !== args.request)))) {
      if (write) {
        page("処理結果の確認");
        element("p", "完了を確認できません。再送せず、履歴と商品を確認してください。");
        button("履歴を確認", () => historyPage("", 0));
      } else if (action==="preview_33") status.textContent="33組を照合できません。権限・商品変更・処理履歴を確認してください。";
      else status.textContent = "照合できません。権限とメーカーを確認してください。分類が違う場合は純正品番とメーカー品番の一致が必要です。";
      return;
    }
    done(result.data);
  }
  function complete(data) {
    const s = session;
    page(data.status === "restore" ? "復元しました" : data.status === "release" ? "再登録禁止を解除しました" : "誤登録削除しました");
    element("p", "商品ID " + data.id + "　履歴に記録しました。");
    if (data.status === "retire") {
      const keep = p => Number(productDkdId(p)) !== s.id;
      allProducts = allProducts.filter(keep);
      partsMgmtData = partsMgmtData.filter(keep);
      productionRows = productionRows.filter(keep);
      const context = s.form.context;
      s.form = null;
      resetUnusedProductDeletion();
      document.getElementById("part-form-overlay").classList.remove("show");
      currentProduct = null;
      if (context === "sales") { closePanel(); runProductSearch(); }
      if (context === "production") {
        currentProductionRow = null;
        productionDetailRequestSeq++;
        renderProductionList();
        renderProductionDetail(null);
      }
    }
    if (document.getElementById("screen-parts-mgmt").classList.contains("active")) loadPartsMgmt();
    button("履歴を見る", () => historyPage("", 0));
  }
  function confirmAction(action, title, detail, args, back) {
    page(title);
    element("p", detail);
    const why = field("理由（必須）", "", 500);
    const ack = element("label", "");
    const check = element("input", "", ack);
    check.type = "checkbox";
    ack.append(action === "retire" && args.confirm_categories ? "分類の違いを確認し、削除側だけの新規利用と再登録を止めます" :
      action === "retire" ? "履歴と構成部品を元に残し、新規利用と再登録を止めます" :
      action === "restore" ? "この商品の利用と再登録を再開します" : "商品は戻さず、再登録のみ許可します");
    const controls = row();
    button("戻る", back, controls);
    button(title, () => {
      if (!why.value.trim() || !check.checked) { status.textContent = "理由を入力し、確認欄にチェックしてください。"; return; }
      call(action, {...args, reason:why.value.trim(), ack:true}, complete, true);
    }, controls, true);
  }
  function review(p, args, back) {
    const different = Boolean(p.target.category_code) && category(p.item) !== category(p.target);
    page(different ? "誤登録削除の確認（分類違い）" : "誤登録削除の確認");
    const text = "削除 " + args.id + "　" + label(p.item) + "（" + (p.item.gltek_part_number || "未採番") + "）";
    element("p", text);
    const target = "正しい商品 " + args.target + "　" + label(p.target);
    element("p", target);
    element("p", "出典 " + p.sources + "件 ・ 販売王コード " + p.codes + "件");
    const parts = p.components.slice().sort((a,b) => Number(a.matched)-Number(b.matched));
    if (parts.length) button("構成部品 " + parts.length + "件（照合先にない部品 " + parts.filter(x=>!x.matched).length + "件）", () => {
      function show(i) {
        page("構成部品の照合");
        const c = parts[i];
        element("p", (c.matched ? "同じ部品IDあり" : "照合先に該当なし") + "　ID " + c.id);
        element("p", (c.name || "名称未登録") + "　数量 " + c.qty);
        element("p", "必要な部品は正しい商品の構成部品画面で確認・登録してください。自動移行はしません。");
        paginate((i+1)+" / "+parts.length,i,i+1<parts.length,show);
        button("戻る", () => review(p,args,back));
      }
      show(0);
    });
    const controls = row();
    button("選び直す", back, controls);
    if (p.occupied || p.conflict) {
      status.textContent = p.occupied ? "在庫・引当・未完了の受注を先に確認してください。" : "同じ組み合わせが複数あります。";
      return;
    }
    button("次へ", () => confirmAction("retire","誤登録削除",text+" ／ "+target,
      {...args,confirm_categories:different,fingerprint:p.fingerprint,request:crypto.randomUUID()}, () => review(p,args,back)),controls);
  }
  function search(q="",i=0,rows) {
    page("正しい商品を選択");
    const input = field("純正品番・メーカー品番・GLTEK品番・商品ID",q);
    function find(n) {
      const key = input.value.trim();
      if (key.length<2) { status.textContent = "2文字以上の品番を入力してください。"; return; }
      call("find",{q:key,offset:n},data=>search(key,n,data));
    }
    input.onkeydown = e => { if (e.key==="Enter" && !e.isComposing) find(0); };
    button("完全一致で検索",()=>find(0));
    if (!rows) return;
    if (!rows.length) { status.textContent="該当商品がありません。"; return; }
    const p = rows[0];
    element("p",p.manufacturer+"　ID "+p.dkd_shohin_id+"　"+(p.gltek_part_number||""));
    element("p",label(p));
    paginate((i+1)+"件目",i,rows.length>1,find);
    if (Number(p.dkd_shohin_id)!==session.id) button("この商品と照合",()=>{
      const args={id:session.id,target:p.dkd_shohin_id};
      call("preview",args,d=>review(d,args,()=>search(q,i,rows)));
    });
    else status.textContent="削除対象です。別の商品を選んでください。";
  }
  function previewBatch() {
    call("preview_33",{},data=>{
      if (data.history_id) {
        page("一括処理の履歴を確認");
        element("p","商品ID "+data.history_id+" に削除履歴があります。復元後も一括処理は再実行できません。");
        button("履歴を確認",()=>historyPage(String(data.history_id),0));
        return;
      }
      const rows=data.rows;
      if (!Array.isArray(rows) || rows.length!==33 ||
          new Set(rows.flatMap(r=>[r.id,r.destination])).size!==66 ||
          rows.some(r=>!r.id||!r.destination||!r.fingerprint||!r.item||!r.target||
            !Array.isArray(r.active)||!Array.isArray(r.components))) {
        status.textContent="33組を確認できません。処理は開始していません。";
        return;
      }
      const blocked=rows.find(r=>r.occupied || r.conflict || !r.active.length || r.components.length);
      if (blocked) {
        page("一括削除を中止しました");
        element("p","商品ID "+blocked.id+" の"+(blocked.occupied?"在庫・引当・受注":blocked.conflict?"重複":blocked.components.length?"構成部品":"商品区分")+"を確認してください。33件とも未処理です。");
        button("履歴へ戻る",()=>historyPage());
        return;
      }
      function show(i) {
        page("分類違いの照合　33件");
        for (const r of rows.slice(i*3,i*3+3)) {
          const p=element("p",r.item.manufacturer+"　純正 "+r.item.genuine_part_number);
          element("br","",p);
          element("strong","削除 "+r.id+" "+category(r.item),p);
          p.append(" "+r.item.manufacturer_part_number);
          element("br","",p);
          element("strong","残す "+r.destination+" "+category(r.target),p);
          p.append(" "+r.target.manufacturer_part_number);
        }
        paginate((i+1)+" / 11",i,i<10,show);
        const actions=row();
        button("履歴へ戻る",()=>historyPage(),actions);
        if (i===10) button("最終確認へ",()=>confirmBatch(rows,()=>show(10)),actions);
        else status.textContent="保留7件は対象外です。最後のページで確定に進めます。";
      }
      show(0);
    });
  }
  function confirmBatch(rows,back) {
    page("33件の一括誤登録削除");
    element("p","スタータを残す26件、オルタネータを残す7件。保留7件は変更しません。");
    element("p","削除側の新規利用と再登録を停止します。伝票・外部コードは移動しません。復元は履歴から1件ずつ行います。");
    const reason=field("理由（必須）","スタータとオルタネータの分類誤り",360);
    const ack=element("label","");
    const check=element("input","",ack);
    check.type="checkbox";
    ack.append("33組の削除側と残す側のID・分類を確認しました");
    const actions=row();
    button("戻る",back,actions);
    button("33件を誤登録削除",()=>{
      if (!reason.value.trim() || !check.checked) {
        status.textContent="理由を入力し、確認欄にチェックしてください。";
        return;
      }
      const request=crypto.randomUUID();
      call("retire_33",{request,reason:reason.value.trim(),ack:true,confirm_categories:true,
        fingerprints:rows.map(r=>r.fingerprint)},()=>{
        page("33件を誤登録削除しました");
        element("p","正しい商品33件と保留7件は変更していません。");
        button("履歴を見る",()=>historyPage());
        const removed=new Set(rows.map(r=>r.id));
        const keep=p=>!removed.has(Number(productDkdId(p)));
        allProducts=allProducts.filter(keep);
        partsMgmtData=partsMgmtData.filter(keep);
        productionRows=productionRows.filter(keep);
        if (currentProduct && !keep(currentProduct)) currentProduct=null;
        if (document.getElementById("screen-parts-mgmt").classList.contains("active")) loadPartsMgmt();
      },true);
    },actions,true);
  }
  function historyPage(q="",i=0) {
    call("history",{q,offset:i},data=>{
      page("誤登録削除履歴");
      if (!q && !i) button("分類違い33件を一括照合",previewBatch);
      const input=field("商品ID・品番で絞り込み",q);
      button("検索",()=>historyPage(input.value.trim(),0));
      if (!data.length) { status.textContent="該当する履歴はありません。"; return; }
      const h=data[0], text="ID "+h.item_id+"　"+label(h.item);
      session.id=Number(h.item_id);
      element("p",text+"　"+(h.restored_at?"復元済":h.released_at?"再登録可":"利用停止中"));
      const back=()=>historyPage(q,i);
      const actions=row();
      button("詳細",()=>{
        const entries=[[h.retired_at,h.actor,h.reason,"削除"],[h.released_at,h.released_by,h.release_reason,"禁止解除"],[h.restored_at,h.restored_by,h.restore_reason,"復元"]]
          .filter(e=>e[0]).flatMap(([date,actor,reason,title])=>Array.from(reason).reduce((a,c,j)=>{
            if(j%60===0)a.push([title,date,actor,""]); a[a.length-1][3]+=c; return a;
          },[]));
        function show(n) {
          page("履歴の詳細");
          const [title,date,actor,part]=entries[n];
          element("p",title+"　"+new Date(date).toLocaleString("ja-JP")+"　実行者 "+actor);
          element("p","正しい商品 "+h.destination+"　"+label(h.target));
          element("p",part);
          paginate((n+1)+" / "+entries.length,n,n+1<entries.length,show);
          button("戻る",back);
        }
        show(0);
      },actions);
      if (!h.restored_at) {
        button("復元",()=>confirmAction("restore","復元",text,{request:h.request_id},back),actions);
        if (!h.released_at) button("禁止解除",()=>confirmAction("release","再登録禁止を解除",text,{request:h.request_id},back),actions);
      }
      paginate((i+1)+"件目",i,data.length>1,n=>historyPage(q,n),historyPage);
    });
  }
  function open(form) {
    if (!allowed() || dialog.open || (form && (!unusedProductDeletionScopeValid(form)||unusedProductDeletionBusy()))) return;
    session={form,owner:currentUser,profile:userProfile,id:form && form.productId};
    page("誤登録削除履歴");
    dialog.showModal();
    if (form) search(); else historyPage();
  }
  close.onclick=()=>dialog.close();
  dialog.oncancel=e=>{if(session.busy)e.preventDefault();};
  dialog.onclose=()=>{ session=null; body.replaceChildren(); };
  document.getElementById("pair-retire").onclick=()=>{ if(unusedProductDeletionState)open(unusedProductDeletionState); };
  document.getElementById("pair-history").onclick=()=>open(null);
})();
