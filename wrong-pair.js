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
    return !!s && session === s && dialog.open && s.owner === currentUser && s.profile === userProfile &&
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
      if (!session || session.busy || !body.contains(b)) return;
      if (!valid(session)) { expired(false); return; }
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
  function expired(write) {
    page("ログイン状態が変わりました");
    element("p",write ? "結果を表示できません。再送せず、管理者が削除履歴を確認してください。" :
      "未実行です。閉じて、管理者のログイン状態と権限を確認してください。");
  }
  function batchEvent(stage) {
    if (typeof logUserActivity !== "function") return;
    try {
      void Promise.resolve(logUserActivity("detail_open",{
        screen:"parts-mgmt",action:"dks_merge_"+stage
      })).catch(()=>{});
    } catch (_) { /* Logging must not interrupt confirmation. */ }
  }
  function newRequestId() {
    if (typeof window.crypto.randomUUID === "function") return window.crypto.randomUUID();
    const bytes=window.crypto.getRandomValues(new Uint8Array(16));
    bytes[6]=(bytes[6]&15)|64;
    bytes[8]=(bytes[8]&63)|128;
    return Array.from(bytes,(v,i)=>([4,6,8,10].includes(i)?"-":"")+v.toString(16).padStart(2,"0")).join("");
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
    if (!valid(s)) { expired(write); return; }
    status.textContent = "";
    if (!result || result.error || !result.data || (write &&
        (result.data.status !== action || (action === "merge_dks7" ? result.data.count!==7 || result.data.request!==args.request : Number(result.data.id) !== s.id) ||
        (action === "retire" && result.data.request !== args.request)))) {
      const code=result && result.error && result.error.code;
      if (action==="merge_dks7" && ["42501","P0001","55P03","57014","23505","23503","P0002","40001","40P01"].includes(code)) {
        batchEvent("rejected");
        page("一括統合は成立しませんでした");
        const why=code==="42501"?"商品削除権限を確認してください。":
          code==="57014"?"処理時間の上限に達しました。":
          ["55P03","40001","40P01"].includes(code)?"他の処理が商品を更新中です。":"商品状態の変更や処理済みの履歴を確認してください。";
        element("p",why+"（"+code+"）");
        element("p","今回の統合は0件です。");
        button("履歴を確認",()=>historyPage());
      } else if (args.confirm_dks1554 && ["42501","P0001","55P03","57014","23505","23503","P0002","40001","40P01"].includes(code)) {
        page("DKS移行と誤登録削除は未成立です");
        element("p","商品・権限・使用状況を再確認してください。"+"（"+code+"）");
        button("履歴を確認",()=>historyPage(String(args.id),0));
      } else if (write) {
        if (action==="merge_dks7") batchEvent("unknown");
        page("処理結果の確認");
        element("p", "完了を確認できません。再送せず、履歴と商品を確認してください。");
        button("履歴を確認", () => historyPage("", 0));
      } else if (action==="preview_dks7") {
        page("一括照合できませんでした");
        element("p","統合は未実行です。"+(code==="42501"?"管理者の削除権限を確認してください。":
          code==="P0001"?"対象商品や履歴が変更されています。":"通信状態とログインを確認してください。"));
        button("履歴を確認",()=>historyPage());
      } else if (action==="history") {
        page("削除履歴を取得できません");
        element("p","権限と通信状態を確認してください。");
        button("履歴を再確認",()=>historyPage(args.q || "",0));
      }
      else status.textContent = "照合できません。権限とメーカーを確認してください。分類が違う場合は純正品番とメーカー品番の一致が必要です。";
      return;
    }
    done(result.data);
  }
  function complete(data,transferred) {
    const s = session;
    page(transferred ? "DKS移行と誤登録削除が完了しました" : data.status === "restore" ? "復元しました" : data.status === "release" ? "再登録禁止を解除しました" : "誤登録削除しました");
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
    const why = field("理由（必須）", args.confirm_dks1554 ? "メーカー品番の誤登録" : "", 500);
    const ack = element("label", "");
    const check = element("input", "", ack);
    check.type = "checkbox";
    ack.append(args.confirm_dks1554 ? "移行先を確認し、移行元だけを利用停止します" : action === "retire" && args.confirm_categories ? "分類の違いを確認し、削除側だけの新規利用と再登録を止めます" :
      action === "retire" ? "履歴と構成部品を元に残し、新規利用と再登録を止めます" :
      action === "restore" ? "この商品の利用と再登録を再開します" : "商品は戻さず、再登録のみ許可します");
    const controls = row();
    button("戻る", back, controls);
    button(args.confirm_dks1554 ? "移行して誤登録削除" : title, () => {
      if (!why.value.trim() || !check.checked) { status.textContent = "理由を入力し、確認欄にチェックしてください。"; return; }
      call(action, {...args, reason:why.value.trim(), ack:true}, data=>complete(data,args.confirm_dks1554), true);
    }, controls, true);
  }
  function review(p, args, back) {
    if (p.kind==="dks1554") {
      page("DKS移行と誤登録削除");
      element("p", "削除 " + args.id + "　" + p.item.manufacturer_part_number + "　" + p.item.gltek_part_number);
      element("p", "残す " + args.target + "　" + p.target.manufacturer_part_number + "　" + p.target.gltek_part_number);
      element("p", "スタータ　" + p.target.genuine_part_number);
      element("p","構成は各18件。異なる本体・フロントブラケット・ヨークを含め、双方の構成とGLTEK品番を保持します。");
      const actions=row();
      button("選び直す",back,actions);
      if (p.occupied || p.conflict) {
        status.textContent="在庫・受注または重複を確認してください。";
        return;
      }
      button("次へ",()=>confirmAction("retire","DKS移行と誤登録削除",
        "DKS 1554・旧商品・登録元2件を "+args.id+" → "+args.target+" に移します。価格は移しません。単独復元はできません。",
        {...args,confirm_dks1554:true,fingerprint:p.fingerprint,request:newRequestId()},()=>review(p,args,back)),actions);
      return;
    }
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
    page("DKS重複7件を照合中");
    batchEvent("preview");
    call("preview_dks7",{},data=>{
      if (data.completed) {
        page("7件は統合済みです");
        button("履歴を確認",()=>historyPage());
        return;
      }
      const rows=data.rows;
      if (!Array.isArray(rows) || rows.length!==7 ||
          rows.some(r=>!r || !r.id || !r.destination || !r.cd || !r.fingerprint ||
            !r.short_no || !r.long_no || !r.oem || !category(r)) ||
          new Set(rows.flatMap(r=>[r.id,r.destination])).size!==14 ||
          new Set(rows.map(r=>r.cd)).size!==7 || rows.filter(r=>r.group_id).length!==3) {
        status.textContent="7組を確認できません。未実行です。";
        return;
      }
      function show(i) {
        page("DKS重複の照合（未実行）");
        const r=rows[i];
        element("p","三菱　"+category(r)+"　"+r.oem);
        element("strong","移行元 "+r.id+"　"+r.short_no);
        element("strong","残すID "+r.destination+"　"+r.long_no);
        element("p","DKS "+r.cd+"　互換グループ "+(r.group_id||"なし"));
        if (r.category_code==="starter") element("p","DKSの分類はオルタネータです。スタータのまま統合します。");
        const pager=row();
        button("前へ",()=>show(i-1),pager).disabled=i===0;
        element("span",(i+1)+" / 7",pager);
        if (i<6) button("次へ",()=>show(i+1),pager);
        else button("最終確認へ",()=>confirmBatch(rows,()=>show(6)),pager);
      }
      show(0);
    });
  }
  function confirmBatch(rows,back) {
    batchEvent("confirm");
    page("DKS重複7件の最終確認");
    element("p","DKS・旧商品・登録元と互換グループ3件を移し、移行元7件を利用停止します。");
    element("p","残す商品の分類と構成部品を維持します。統合後は単独で復元できません。");
    const reason=field("理由（必須）","DKSとカタログの重複解消",360);
    const ack=element("label","");
    const check=element("input","",ack);
    check.type="checkbox";
    ack.append("7組の移行先と分類を確認しました");
    const actions=row();
    button("戻る",back,actions);
    button("7件を統合する",()=>{
      if (!reason.value.trim() || !check.checked) {
        status.textContent="理由を入力し、確認欄にチェックしてください。";
        return;
      }
      let request;
      try { request=newRequestId(); }
      catch (_) { status.textContent="受付番号を発行できません。未送信です。最新版のブラウザで開いてください。"; return; }
      batchEvent("submit");
      call("merge_dks7",{request,reason:reason.value.trim(),ack:true,
        fingerprints:rows.map(r=>r.fingerprint)},()=>{
        batchEvent("completed");
        page("7件を統合しました");
        element("p","DKS7件と互換グループ3件を移行しました。");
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
      if (!q && !i) button("DKS重複7件を統合",previewBatch);
      const input=field("商品ID・品番で絞り込み",q);
      button("検索",()=>historyPage(input.value.trim(),0));
      if (!data.length) { status.textContent="該当する履歴はありません。"; return; }
      const h=data[0], text="ID "+h.item_id+"　"+label(h.item);
      session.id=Number(h.item_id);
      element("p",text+"　"+((h.kind==="dks7" || h.kind==="dks1554")?"統合済 → "+h.destination:h.restored_at?"復元済":h.released_at?"再登録可":"利用停止中"));
      const back=()=>historyPage(q,i);
      const actions=row();
      button("詳細",()=>{
        const entries=[[h.retired_at,h.actor,h.reason,(h.kind==="dks7" || h.kind==="dks1554")?"統合":"削除"],[h.released_at,h.released_by,h.release_reason,"禁止解除"],[h.restored_at,h.restored_by,h.restore_reason,"復元"]]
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
      if (!h.restored_at && h.kind!=="dks7" && h.kind!=="dks1554") {
        button("復元",()=>confirmAction("restore","復元",text,{request:h.request_id},back),actions);
        if (!h.released_at) button("禁止解除",()=>confirmAction("release","再登録禁止を解除",text,{request:h.request_id},back),actions);
      }
      paginate((i+1)+"件目",i,data.length>1,n=>historyPage(q,n),historyPage);
    });
  }
  function open(form,batch=false) {
    if (!allowed() || dialog.open || (form && (!unusedProductDeletionScopeValid(form)||unusedProductDeletionBusy()))) return;
    session={form,owner:currentUser,profile:userProfile,id:form && form.productId};
    page("誤登録削除履歴");
    dialog.showModal();
    if (batch) previewBatch(); else if (form) search(); else historyPage();
  }
  close.onclick=()=>dialog.close();
  dialog.oncancel=e=>{if(session.busy)e.preventDefault();};
  dialog.onclose=()=>{ if (dialog.open) return; session=null; body.replaceChildren(); };
  document.getElementById("pair-retire").onclick=()=>{ if(unusedProductDeletionState)open(unusedProductDeletionState); };
  document.getElementById("pair-batch").onclick=()=>open(null,true);
  document.getElementById("pair-history").onclick=()=>open(null);
})();
