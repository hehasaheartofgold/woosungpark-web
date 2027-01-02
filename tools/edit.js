/* 편집 모드 — 주소 뒤에 ?edit 를 붙이면 켜짐 (예: woosungpark.xyz/?edit#nails, 또는 index.html?edit)
   작품 페이지 아래에 고치는 칸이 생김: 제목·연도·한 줄·태그(추가/삭제)·세부 칸·링크.
   고친 건 이 브라우저에만 저장되고(다른 사람에겐 안 보임), [내보내기]로 받은 파일을 Claude에게 알려 주면
   node tools/content.js apply <노트.md> <받은 파일.json> 으로 노트·사이트에 들어감.
   ?edit 없이 열면 이 파일은 아무 일도 안 함. */
(function () {
  if (!/[?&]edit\b/.test(location.search)) return;
  const KEY = "woosungpark-edit";
  const strip = d => JSON.parse(JSON.stringify(d, (k, v) => (k === "_id" || k === "_sec") ? undefined : v));
  const hash = s => { let h = 0; for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0; return String(h); };
  let ORIG, base, warn = "";

  const EDIT = window.EDIT = {
    /* DATA가 만들어진 직후 불림: 저장해 둔 편집본이 있으면 그걸로 바꿔 끼움 */
    load(DATA) {
      ORIG = strip(DATA); base = hash(JSON.stringify(ORIG));
      let st = null; try { st = JSON.parse(localStorage.getItem(KEY)); } catch (e) {}
      if (!st || !Array.isArray(st.data)) return;
      if (JSON.stringify(st.data) === JSON.stringify(ORIG)) { localStorage.removeItem(KEY); return; }   // 이미 사이트에 반영됨
      if (st.base !== base) warn = "사이트 내용이 편집을 시작한 뒤로 바뀌었어요. 지금 보이는 건 내 편집본이에요.";
      if (!sameShape(st.data, ORIG)) { warn = "사이트의 항목·작품 구성이 바뀌어 예전 편집본을 쓸 수 없어요. [전부 되돌리기]로 새로 시작하세요."; return; }
      DATA.length = 0; st.data.forEach(s => DATA.push(s));
    },
    /* 작품 페이지가 그려진 뒤 불림 */
    work(it) { renderForm(it); }
  };
  const sameShape = (a, b) => a.length === b.length && a.every((s, i) => s.id === b[i].id && s.items.length === b[i].items.length);
  const current = () => strip(window.__DATA || []);
  const save = data => { localStorage.setItem(KEY, JSON.stringify({ base, data, at: new Date().toISOString() })); };
  const changedCount = data => { let n = 0; data.forEach((s, i) => s.items.forEach((it, j) => { const o = ORIG[i] && ORIG[i].items[j]; if (JSON.stringify(it) !== JSON.stringify(o)) n++; })); return n; };

  /* ───── 스타일 ───── */
  const css = document.createElement("style");
  css.textContent = `
  .ed-bar{position:fixed;right:14px;bottom:14px;z-index:50;background:#111;color:#fff;border-radius:10px;padding:10px 12px;font-size:15px;display:flex;gap:8px;align-items:center;flex-wrap:wrap;max-width:min(560px,calc(100vw - 28px));box-shadow:0 4px 18px rgba(0,0,0,.25)}
  .ed-bar b{font-weight:400;color:#FF9A6B}
  .ed-bar button,.ed-form button{font:inherit;font-size:14px;border:1px solid currentColor;background:none;color:inherit;border-radius:6px;padding:4px 10px;cursor:pointer}
  .ed-bar button:hover{background:#fff;color:#111}
  .ed-bar .warn{flex-basis:100%;color:#FFD36B;font-size:13px}
  .ed-form{margin:40px 0 80px;padding:22px;border:2px dashed var(--accent);border-radius:10px;font-size:17px;background:#fffaf7}
  .ed-form h3{margin:0 0 14px;font-size:20px;color:var(--accent);font-weight:400}
  .ed-row{display:grid;grid-template-columns:140px 1fr;gap:10px;align-items:start;margin-bottom:10px}
  .ed-row>label{padding-top:6px;color:var(--dim)}
  .ed-row small{display:block;font-size:12px;color:var(--dim)}
  .ed-form input[type=text],.ed-form textarea{font:inherit;font-size:16px;width:100%;box-sizing:border-box;border:1px solid #ccc;border-radius:6px;padding:6px 8px;background:#fff}
  .ed-form textarea{resize:vertical;min-height:38px;line-height:1.5}
  .ed-form input:focus,.ed-form textarea:focus{outline:2px solid var(--accent);border-color:transparent}
  .ed-tags{display:flex;flex-wrap:wrap;gap:6px;align-items:center}
  .ed-tags .chip{background:#fff;border:1px solid var(--accent);color:var(--accent);border-radius:99px;padding:2px 4px 2px 10px;font-size:15px}
  .ed-tags .chip button{border:0;padding:0 6px;font-size:15px;color:inherit}
  .ed-tags input{width:180px!important}
  .ed-act{display:flex;gap:8px;margin-top:16px;align-items:center;flex-wrap:wrap}
  .ed-act .save{background:var(--accent);color:#fff;border-color:var(--accent)}
  .ed-act .hint{color:var(--dim);font-size:13px}
  .ed-dup{font-size:14px;color:var(--dim);margin:-6px 0 14px}
  .ed-dup a{color:var(--accent)}
  .ed-changed{outline:3px solid #FF9A6B;outline-offset:3px;border-radius:6px}`;
  document.head.appendChild(css);

  /* ───── 아래 고정 막대 ───── */
  function bar() {
    let b = document.querySelector(".ed-bar");
    if (!b) { b = document.createElement("div"); b.className = "ed-bar"; document.body.appendChild(b); }
    const n = changedCount(current());
    b.innerHTML = `<span>편집 모드 · 바뀐 작품 <b>${n}</b>개</span>
      <button data-ed="export">내보내기</button>
      <button data-ed="reset">전부 되돌리기</button>
      <button data-ed="off">편집 끄기</button>
      ${warn ? `<span class="warn">${warn}</span>` : ""}
      ${n ? `<span class="warn" style="color:#bbb">다 고쳤으면 [내보내기] → 받은 파일을 Claude에게 "편집 반영"이라고 알려 주세요.</span>` : `<span class="warn" style="color:#bbb">작품을 눌러 들어가면 맨 아래에 고치는 칸이 있어요.</span>`}`;
  }
  document.addEventListener("click", e => {
    const a = e.target.closest("[data-ed]"); if (!a) return;
    const k = a.dataset.ed;
    if (k === "export") {
      const data = current(), blob = new Blob([JSON.stringify({ kind: "woosungpark-edit", at: new Date().toISOString(), changed: changedCount(data), data }, null, 1)], { type: "application/json" });
      const u = URL.createObjectURL(blob), x = document.createElement("a");
      x.href = u; x.download = "woosungpark-편집.json"; document.body.appendChild(x); x.click(); x.remove(); setTimeout(() => URL.revokeObjectURL(u), 1000);
    } else if (k === "reset") {
      a.textContent = "정말? 한 번 더"; a.dataset.ed = "reset2";
    } else if (k === "reset2") {
      localStorage.removeItem(KEY); location.reload();
    } else if (k === "off") {
      location.href = location.pathname + location.hash;
    }
  });
  /* 메뉴·카드 링크를 눌러도 ?edit 가 유지됨(주소의 # 만 바뀌므로) */
  document.addEventListener("DOMContentLoaded", () => setTimeout(bar, 0));

  /* ───── 작품 고치는 칸 ───── */
  function renderForm(it) {
    const work = document.getElementById("work"); if (!work) return;
    const DATA = window.__DATA, si = DATA.indexOf(it._sec), ii = it._sec.items.indexOf(it);
    const sec = it._sec, f = it.f || {};
    const fieldNames = (sec.fields || []).map(n => n.replace("?", ""));
    const extra = Object.keys(f).filter(k => !fieldNames.includes(k));
    const allTags = [...new Set(DATA.flatMap(s => s.items.flatMap(x => (x.tags || "").split("|").map(t => t.trim()).filter(Boolean))))].sort((a, b) => a.localeCompare(b, "ko"));
    const dups = DATA.flatMap(s => s.items.filter(x => x !== it && x.t === it.t).map(x => x));
    const E = s => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/"/g, "&quot;");
    const row = (label, html, hint) => `<div class="ed-row"><label>${label}${hint ? `<small>${hint}</small>` : ""}</label><div>${html}</div></div>`;
    const inp = (k, v, ph) => `<input type="text" data-k="${k}" value="${E(v)}" placeholder="${E(ph || "")}">`;
    const ta = (k, v) => `<textarea data-k="${k}" rows="${Math.min(8, Math.max(1, Math.ceil(String(v || "").length / 60)))}">${E(v)}</textarea>`;
    const linesOf = a => (a || []).map(([n, u]) => `${n} | ${u}`).join("\n");
    const form = document.createElement("div");
    form.className = "ed-form";
    form.innerHTML = `<h3>✎ 이 작품 고치기 <span style="color:var(--dim);font-size:14px">(${E(sec.title)} 항목)</span></h3>
      ${dups.length ? `<p class="ed-dup">같은 작품이 ${dups.map(x => `<a href="#${x._id}">${E(x._sec.title)}</a>`).join(", ")}에도 있어요 — 따로 저장되니 거기서도 고쳐 주세요.</p>` : ""}
      ${row("제목", inp("t", it.t))}
      ${row("연도", inp("y", it.y), "작품 페이지엔 그대로, 목록엔 연도만")}
      ${row("정렬", inp("sort", it.sort, "예: 2026.12"), "메인 순서용, 화면엔 안 나옴")}
      ${row("한 줄", ta("d", it.d))}
      ${row("태그", `<div class="ed-tags" data-tags>${tagChips(it.tags)}<input type="text" list="ed-taglist" placeholder="태그 더하기 + Enter"></div><datalist id="ed-taglist">${allTags.map(t => `<option value="${E(t)}">`).join("")}</datalist>`, "× 로 빼기")}
      ${(sec.fields || []).map(n => { const k = n.replace("?", ""); return row(E(k), ta("f:" + k, f[k]), n.endsWith("?") ? "비워 두면 숨김" : ""); }).join("")}
      ${extra.map(k => row(E(k), ta("f:" + k, f[k]), "칸 목록에 없어 화면엔 안 보임")).join("")}
      ${row("링크", `<textarea data-k="links" rows="${Math.max(1, (it.links || []).length)}" placeholder="이름 | 주소  (한 줄에 하나)">${E(linesOf(it.links))}</textarea>`, "이름 | 주소")}
      ${row("참고", `<textarea data-k="ref" rows="${Math.max(1, (it.ref || []).length)}" placeholder="이름 | 주소">${E(linesOf(it.ref))}</textarea>`, "이름 | 주소")}
      <div class="ed-act"><button class="save">저장</button><button class="undo">이 작품 원래대로</button><span class="hint">⌘/Ctrl + Enter = 저장 · 사진은 images/work/${E(it.img || "…")}/ 폴더에서</span></div>`;
    work.appendChild(form);

    const tagsBox = form.querySelector("[data-tags]"), tagIn = tagsBox.querySelector("input");
    const addTag = v => { v = v.trim().replace(/^#/, ""); if (!v) return; const have = [...tagsBox.querySelectorAll(".chip")].map(c => c.dataset.t); if (!have.includes(v)) tagIn.insertAdjacentHTML("beforebegin", tagChips(v)); tagIn.value = ""; };
    tagIn.addEventListener("keydown", e => { if (e.key === "Enter" && !e.isComposing) { e.preventDefault(); addTag(tagIn.value); } if (e.key === "Backspace" && !tagIn.value) { const c = tagsBox.querySelectorAll(".chip"); if (c.length) c[c.length - 1].remove(); } });
    tagIn.addEventListener("change", () => { if (allTags.includes(tagIn.value.trim())) addTag(tagIn.value); });
    tagsBox.addEventListener("click", e => { const x = e.target.closest(".chip button"); if (x) { e.preventDefault(); e.stopPropagation(); x.parentNode.remove(); } }, true);
    form.querySelectorAll("textarea").forEach(t => t.addEventListener("input", () => { t.style.height = "auto"; t.style.height = t.scrollHeight + 2 + "px"; }));

    const doSave = () => {
      if (tagIn.value.trim()) addTag(tagIn.value);
      const data = current(), x = data[si].items[ii];
      const val = k => form.querySelector(`[data-k="${CSS.escape(k)}"]`).value.trim();
      const setOrDel = (k, v) => { if (v === "" || v == null) delete x[k]; else x[k] = v; };
      setOrDel("t", val("t") || it.t);
      const y = val("y"); setOrDel("y", /^\d{4}$/.test(y) ? +y : y);
      setOrDel("sort", val("sort")); setOrDel("d", val("d"));
      setOrDel("tags", [...tagsBox.querySelectorAll(".chip")].map(c => c.dataset.t).join(" | "));
      const nf = {};
      [...fieldNames, ...extra].forEach(k => { const v = val("f:" + k); if (v) nf[k] = v; });
      Object.keys(nf).length ? x.f = nf : delete x.f;
      const pairs = k => val(k).split("\n").map(l => l.trim()).filter(Boolean).map(l => { const i = l.indexOf("|"); return i < 0 ? [l, ""] : [l.slice(0, i).trim(), l.slice(i + 1).trim()]; });
      const L = pairs("links"), R = pairs("ref");
      L.length ? x.links = L : delete x.links; R.length ? x.ref = R : delete x.ref;
      save(data); location.reload();
    };
    form.querySelector(".save").addEventListener("click", doSave);
    form.addEventListener("keydown", e => { if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) { e.preventDefault(); doSave(); } });
    form.querySelector(".undo").addEventListener("click", () => {
      const data = current(); data[si].items[ii] = JSON.parse(JSON.stringify(ORIG[si].items[ii])); save(data); location.reload();
    });
    if (JSON.stringify(current()[si].items[ii]) !== JSON.stringify(ORIG[si] && ORIG[si].items[ii])) form.querySelector("h3").insertAdjacentHTML("beforeend", ` <span style="color:#FF9A6B;font-size:14px">· 고친 작품</span>`);
    bar();
  }
  function tagChips(t) {
    return String(t || "").split("|").map(x => x.trim()).filter(Boolean)
      .map(x => `<span class="chip" data-t="${x.replace(/"/g, "&quot;")}">#${x}<button aria-label="${x} 빼기">×</button></span>`).join("");
  }
})();
