/* 소개 카드 — 메뉴 '소개'를 누르면 오른쪽 위에 줄로 매달린 카드가 툭 떨어짐.
   중력·흔들림은 Matter.js(처음 누를 때 불러옴). 줄은 고무줄처럼: 늘어지면 처지고, 당기면 조금 늘어났다 돌아옴.
   카드는 마우스/손가락으로 끌 수 있음. 바깥을 누르거나 Esc, '소개'를 다시 누르면 줄이 끊겨 아래로 떨어지며 닫힘.
   내용은 #about(숨김) 안의 사진·이름·소개·링크를 그대로 복사 — 글은 노트 「포트폴리오 웹사이트 내용」 about에서. */
(function () {
  const MATTER = "https://cdn.jsdelivr.net/npm/matter-js@0.20.0/build/matter.min.js";
  const ROPE_K = 0.00025;    // 줄 탄성(작을수록 더 늘어남 — 지금은 카드 무게에 4px쯤, 끌면 조금)
  const ROPE_DAMP = 0.0016;  // 줄 감쇠(클수록 덜 출렁임)
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  let loading = null, st = null, want = false;   // want: 열라고 한 상태(불러오는 중에 닫으면 안 열림)

  const css = document.createElement("style");
  css.textContent = `
  .ab-layer{position:fixed;inset:0;z-index:40;pointer-events:none}
  .ab-layer svg{position:absolute;inset:0;width:100%;height:100%;overflow:visible}
  .ab-card{position:absolute;left:0;top:0;pointer-events:auto;touch-action:none;cursor:grab;user-select:none;-webkit-user-select:none;
    width:min(297px,78vw);box-sizing:border-box;padding:27px 21.6px 18px;background:var(--bg);border:1.5px solid var(--line);border-radius:12px;
    box-shadow:0 0 22px 4px var(--glow, rgba(51,102,255,.22));font-size:17.1px;line-height:1.5;will-change:transform}
  .ab-card.drag{cursor:grabbing}
  .ab-card .hole{position:absolute;top:10px;left:50%;width:9px;height:9px;margin-left:-5.5px;border:1.5px solid var(--line);border-radius:50%;background:var(--bg)}
  .ab-card .profile{display:block;width:108px;height:auto;border-radius:8px;margin:0 0 12.6px;pointer-events:none}
  .ab-card h1{font-size:27px;margin:0 0 10.8px;line-height:1.1}
  .ab-card h1 span{display:block;font-size:15.3px;color:var(--dim);margin-top:3.6px}
  .ab-card .about p{margin:0 0 .7em}
  .ab-card .facts{margin:10.8px 0}
  .ab-card .facts:empty{display:none}
  .ab-card .facts li{grid-template-columns:5.5em 1fr;gap:9px}
  .ab-card a{cursor:pointer}`;
  document.head.appendChild(css);

  const loadMatter = () => window.Matter ? Promise.resolve() : loading || (loading = new Promise((ok, no) => {
    const s = document.createElement("script"); s.src = MATTER; s.onload = ok; s.onerror = () => { loading = null; no(); }; document.head.appendChild(s);
  }));
  const anchor = () => {
    const top = document.querySelector(".top"), y = top ? Math.max(0, top.getBoundingClientRect().bottom) : 0;
    return { x: innerWidth < 720 ? innerWidth / 2 : innerWidth - Math.min(240, innerWidth * 0.17), y };
  };

  async function open() {
    want = true;
    if (st && !st.closing) return;
    if (st) destroy();
    await loadMatter();
    if (!want) return;
    const { Engine, Bodies, Body, Composite, Vector } = Matter;
    const src = document.getElementById("about");
    const layer = document.createElement("div"); layer.className = "ab-layer";
    layer.innerHTML = `<svg aria-hidden="true"><path fill="none" stroke="var(--fg)" stroke-width="1.6" stroke-linecap="round"/><circle r="3.5" fill="var(--fg)"/></svg>`;
    const card = document.createElement("div"); card.className = "ab-card"; card.setAttribute("role", "dialog"); card.setAttribute("aria-label", "소개");
    card.innerHTML = `<span class="hole"></span>` + [...src.children].map(n => n.outerHTML).join("");
    card.style.visibility = "hidden";
    layer.appendChild(card); document.body.appendChild(layer);
    const img = card.querySelector("img"); if (img) await (img.decode ? img.decode().catch(() => {}) : Promise.resolve());
    if (!want) { layer.remove(); return; }
    const w = card.offsetWidth, h = card.offsetHeight;
    const a = anchor(), L = Math.max(60, Math.min(150, innerHeight - a.y - h - 40));
    const engine = Engine.create(); engine.gravity.y = 1;
    const body = Bodies.rectangle(a.x + (reduce ? 0 : 12), reduce ? a.y + L + h / 2 : Math.min(-h / 2 - 10, a.y - h / 2), w, h, { frictionAir: 0.022, density: 0.004 });
    Body.setInertia(body, body.inertia * 3);   // 무겁게: 잘 안 돎
    if (!reduce) Body.setAngle(body, -0.04);
    const tip = { x: 0, y: -h / 2 + 14 };     // 줄이 꿰인 구멍(카드 위 가운데)
    Composite.add(engine.world, body);
    const path = layer.querySelector("path"), pin = layer.querySelector("circle");
    st = { layer, card, body, engine, w, h, L, tip, path, pin, A: { ...a }, grab: null, closing: false, raf: 0, moved: 0 };
    document.body.classList.add("about-open");

    /* 줄·끌기는 직접 만든 용수철 힘(Matter 제약은 회전이 튀어서): 힘 = 늘어난 길이 × 탄성 − 속도 × 감쇠 */
    const world = r => Vector.add(body.position, Vector.rotate(r, body.angle));
    const velAt = p => { const r = Vector.sub(p, body.position), w0 = body.angularVelocity; return { x: body.velocity.x - w0 * r.y, y: body.velocity.y + w0 * r.x }; };
    const spring = (p, target, k, c, slack) => {
      const dv = Vector.sub(target, p), d = Vector.magnitude(dv);
      if (d <= slack || d === 0) return;
      const u = Vector.div(dv, d), v = velAt(p), m = body.mass;
      const stretch = d - slack, kk = k * (stretch > 40 ? 1 + (stretch - 40) / 20 : 1);   // 너무 늘어나면 점점 단단하게
      const f = kk * stretch * m - c * m * Vector.dot(v, u);
      Body.applyForce(body, p, Vector.mult(u, Math.max(f, -kk * stretch * m)));
    };
    const step = () => {
      if (!st || st.body !== body) return;
      if (!st.closing) {
        spring(world(tip), st.A, ROPE_K, ROPE_DAMP, L);                       // 줄: 당길 때만
        if (st.grab) spring(world(st.grab.r), st.grab.m, 0.00025, 0.0012, 0);   // 손
        const wv = Math.max(-0.06, Math.min(0.06, body.angularVelocity * 0.99));   // 빙글 돌지 않게
        Body.setAngularVelocity(body, wv);
      }
      Engine.update(engine, 1000 / 60);
      card.style.transform = `translate(${body.position.x - w / 2}px,${body.position.y - h / 2}px) rotate(${body.angle}rad)`;
      card.style.visibility = "";
      const A = st.A;
      pin.setAttribute("cx", A.x); pin.setAttribute("cy", A.y);
      if (!st.closing) {
        const p = world(tip), d = Vector.magnitude(Vector.sub(p, A)), sag = d < L ? Math.sqrt(L * L - d * d) * 0.55 : 0;
        path.setAttribute("d", `M${A.x},${A.y} Q${(A.x + p.x) / 2},${(A.y + p.y) / 2 + sag} ${p.x},${p.y}`);
      }
      if (st.closing && body.position.y - h > innerHeight + 40) { destroy(); return; }
      st.raf = requestAnimationFrame(step);
    };
    st.raf = requestAnimationFrame(step);

    /* 끌기: 잡은 곳(카드 기준 위치)을 손 쪽으로 당김 */
    card.addEventListener("pointerdown", e => {
      if (st.closing || e.button > 0) return;
      const m = { x: e.clientX, y: e.clientY };
      st.grab = { m, r: Vector.rotate(Vector.sub(m, body.position), -body.angle) }; st.moved = 0; st.down = m;
      card.setPointerCapture(e.pointerId); card.classList.add("drag");
    });
    card.addEventListener("pointermove", e => {
      if (!st || !st.grab) return;
      st.grab.m = { x: e.clientX, y: e.clientY };
      st.moved = Math.max(st.moved, Math.hypot(e.clientX - st.down.x, e.clientY - st.down.y));
    });
    const up = () => { if (!st || !st.grab) return; st.grab = null; card.classList.remove("drag"); };
    card.addEventListener("pointerup", up); card.addEventListener("pointercancel", up);
    card.addEventListener("click", e => { if (st && st.moved > 5) { e.preventDefault(); e.stopPropagation(); } }, true);   // 끌었으면 링크 안 눌림
  }

  function close() {
    want = false;
    if (!st || st.closing) return;
    const { Body } = Matter;
    st.closing = true; st.grab = null;                             // 줄이 끊김(더는 안 당김) → 툭 떨어지며 사라짐
    st.path.setAttribute("d", ""); st.card.style.pointerEvents = "none";
    Body.setVelocity(st.body, { x: st.body.velocity.x, y: Math.max(st.body.velocity.y, 8) });
    Body.setAngularVelocity(st.body, (Math.random() - 0.5) * 0.08);
    st.card.style.transition = "opacity .4s"; st.card.style.opacity = "0"; st.pin.style.opacity = "0";
    const me = st; setTimeout(() => { if (st === me) destroy(); }, 450);
    document.body.classList.remove("about-open");
    if (reduce) destroy();
  }
  function destroy() {
    if (!st) return;
    cancelAnimationFrame(st.raf); st.layer.remove(); st = null;
    document.body.classList.remove("about-open");
  }
  addEventListener("resize", () => { if (st && !st.closing) st.A = anchor(); });

  window.AboutCard = { open, close, active: () => want, isOpen: () => !!st && !st.closing, inCard: el => !!(st && st.card.contains(el)) };
})();
