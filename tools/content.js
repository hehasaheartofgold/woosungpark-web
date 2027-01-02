#!/usr/bin/env node
/* 포트폴리오 내용 ↔ 노트(마크다운)
   node tools/content.js export <노트.md>   index.html 내용 → 노트로 쓰기
   node tools/content.js import <노트.md>   노트 → index.html의 DATA·about 바꾸기
   node tools/content.js apply <노트.md> <편집.json>   사이트 편집 모드(?edit)에서 내보낸 파일 → 노트 작품 부분 고쳐 쓰고 import
   노트 형식은 노트 맨 위 설명 참고. */
"use strict";
const fs = require("fs"), path = require("path");
const HTML = path.join(__dirname, "..", "index.html");
const WORK = path.join(__dirname, "..", "images", "work");   // 작품별 사진 폴더: thumb.jpg + 01.jpg, 02.mp4 …
const [, , cmd, notePath, editPath] = process.argv;
if (!["export", "import", "apply"].includes(cmd) || !notePath || (cmd === "apply" && !editPath)) {
  console.error("사용: node tools/content.js export|import <노트.md>  /  apply <노트.md> <편집.json>"); process.exit(1);
}
const html = fs.readFileSync(HTML, "utf8");
const D0 = html.indexOf("const DATA = ["), D1 = html.indexOf("\n];", D0) + 3;
const G = (html.match(/const G = "([^"]*)"/) || [])[1] || "";
const A0 = html.indexOf("<!-- about:start -->"), A1 = html.indexOf("<!-- about:end -->");

/* 작품 칸(라벨) ↔ 필드 */
const L = { y: "연도", sort: "정렬", tags: "태그", img: "썸네일", id: "주소",
  video: "영상", play: "임베드", fixed: "고정 크기", ratio: "화면 비율", photos: "사진", links: "링크", ref: "참고", keepImg: "사진도 보이기", slide: "슬라이드", noThumb: "썸네일은 목록에만", lazy: "클릭해서 시작", playImg: "플레이 화면", poster: "포스터", hideHome: "메인에서 빼기" };
const BY_LABEL = Object.fromEntries(Object.entries(L).map(([k, v]) => [v, k]));

function loadData() {
  return new Function(`const G = ${JSON.stringify(G)};` + html.slice(D0, D1) + ";return DATA")();
}

/* ───── export ───── */
function aboutFromHtml() {
  const a = html.slice(A0, A1);
  const paras = [...a.matchAll(/<p>([\s\S]*?)<\/p>/g)].map(m => m[1].trim());
  const facts = [...a.matchAll(/<li><b>([\s\S]*?)<\/b><span>([\s\S]*?)<\/span><\/li>/g)].map(m => [m[1], m[2]]);
  const links = [...a.matchAll(/<li><a href="([^"]*)"[^>]*>([\s\S]*?)<\/a><\/li>/g)].map(m => [m[2], m[1]]);
  return { paras, facts, links };
}
function doExport() {
  const DATA = loadData(), ab = aboutFromHtml(), out = [];
  out.push(`---
updated: ${new Date().toISOString().slice(0, 10)}
---
# 포트폴리오 웹사이트 내용

woosungpark.xyz에 나오는 글을 여기서 고친다. 고친 뒤 Claude에게 "노트대로 웹 반영" 하면 이 노트를 읽어 사이트(index.html)에 넣고 올린다.

**쓰는 법**
- \`## 항목 이름 {#주소}\` = 상위 항목(게임 등).
- \`### 작품 제목\` 아래 \`- 라벨: 내용\` 한 줄씩. 순서를 바꾸면 그 항목 안 순서도 바뀐다(메인은 날짜순).
- 정해진 라벨: 연도 · 정렬(메인 정렬용, 화면엔 안 나옴) · 태그(\` | \`로 구분) · 썸네일(images/ 파일 이름) · 한 줄(목록·작품 페이지 설명) · 영상(yt:아이디 / vimeo:아이디, 여러 개면 \`, \`) · 임베드(작품 페이지에서 바로 실행할 주소 — 임베드·영상이 있으면 썸네일 사진은 안 나오는데, \`사진도 보이기: 예\`면 사진을 맨 위에 같이) · 고정 크기(폭, 높이, 아래 바) · 사진(images/gal/ 파일 이름, `, `로 구분, .mp4면 영상 — 작품 페이지에서 좌우로 넘김. 순서 바꾸면 넘기는 순서도 바뀜) · 화면 비율(임베드 칸 비율, 예 1024/600 — 게임이 그 비율로 고정돼 레터박스가 생길 때) · 주소(작품 페이지 #주소) · 링크 / 참고(\`이름 | 주소\`, 여러 줄 가능)
- 그 밖의 라벨(플레이, 조작, 도구 …)은 작품 페이지 칸 내용. 칸 목록에 없는 라벨은 안 보인다.
- 작품을 빼려면 그 \`###\` 덩어리를 지우고, 더하려면 같은 모양으로 적는다.

## about
`);
  ab.paras.forEach(p => out.push(`- 소개: ${p}`));
  ab.facts.forEach(([k, v]) => out.push(`- ${k}: ${v}`));
  ab.links.forEach(([n, u]) => out.push(`- 링크: ${n} | ${u}`));
  out.push("");
  out.push(...sectionsMd(DATA));
  fs.writeFileSync(notePath, out.join("\n"));
  console.log(`노트로 씀: ${notePath} (항목 ${DATA.length}, 작품 ${DATA.reduce((n, s) => n + s.items.length, 0)})`);
}
/* 항목·작품 부분(## 항목 {#주소} …)을 노트 글로 */
function sectionsMd(DATA) {
  const out = [];
  for (const s of DATA) {
    out.push(`## ${s.title} {#${s.id}}`);
    if (s.intro) out.push(`소개: ${s.intro}`);
    out.push("");
    for (const it of s.items) out.push(...itemMd(it));
  }
  return out;
}
/* 작품 하나 → ### 덩어리 (끝에 빈 줄) */
function itemMd(it) {
  const out = [];
      out.push(`### ${it.t}`);
      const line = (k, v) => out.push(`- ${k}: ${v}`);
      if (it.y != null) line(L.y, it.y);
      if (it.sort) line(L.sort, it.sort);
      if (it.tags) line(L.tags, it.tags);
      if (it.img) line(L.img, it.img);
      if (it.video) line(L.video, it.video.join(", "));
      if (it.keepImg) line(L.keepImg, "예");
      if (it.noThumb) line(L.noThumb, "예");
      if (it.lazy) line(L.lazy, "예");
      if (it.hideHome) line(L.hideHome, "예");
      if (it.playImg) line(L.playImg, it.playImg);
      if (it.poster) line(L.poster, it.poster);
      if (it.slide) line(L.slide, "예");
      if (it.play) line(L.play, it.play);
      if (it.fixed) line(L.fixed, it.fixed.join(", "));
      if (it.ratio) line(L.ratio, it.ratio);
      if (it.photos) line(L.photos, it.photos.join(", "));
      (it.links || []).forEach(([n, u]) => line(L.links, `${n} | ${u}`));
      (it.ref || []).forEach(([n, u]) => line(L.ref, `${n} | ${u}`));
      if (it.id) line(L.id, it.id);
      out.push("");
      if (it.text) out.push(it.text.trim(), "");   // 작품 글: 라벨 줄 아래 빈 줄 다음, 자유롭게
  return out;
}

/* ───── import ───── */
function parseNote(md) {
  md = md.replace(/^---\n[\s\S]*?\n---\n/, "");
  const DATA = [], about = { paras: [], facts: [], links: [] };
  let sec = null, it = null, inAbout = false;
  const texts = new Map();
  const kv = l => { const m = l.match(/^-\s+([^:]+?):\s?(.*)$/); return m ? [m[1].trim(), m[2].trim()] : null; };
  for (const raw of md.split("\n")) {
    const l = raw.trimEnd();
    let m;
    if ((m = l.match(/^## (.+?)\s*\{#([\w-]+)\}\s*$/))) { sec = { id: m[2], title: m[1], fields: [], items: [] }; DATA.push(sec); it = null; inAbout = false; continue; }
    if (/^## about\s*$/.test(l)) { inAbout = true; sec = null; it = null; continue; }
    if (/^## /.test(l)) { inAbout = false; sec = null; it = null; continue; }
    if (inAbout) {
      const p = kv(l); if (!p) continue;
      if (p[0] === "소개") about.paras.push(p[1]);
      else if (p[0] === "링크") { const [n, u] = p[1].split(/\s*\|\s*/); about.links.push([n, u]); }
      else about.facts.push(p);
      continue;
    }
    if (!sec) continue;
    if ((m = l.match(/^### (.+)$/))) { it = { t: m[1].trim() }; sec.items.push(it); texts.set(it, []); continue; }
    if (!it) {
      if ((m = l.match(/^칸:\s*(.*)$/))) sec.fields = m[1].split(/\s*,\s*/).filter(Boolean);
      else if ((m = l.match(/^소개:\s*(.*)$/))) sec.intro = m[1];
      continue;
    }
    const p = kv(l), k = p && BY_LABEL[p[0]];
    if (!k) { texts.get(it).push(raw.replace(/\r$/, "")); continue; }   // 정해진 라벨이 아닌 줄은 전부 작품 글
    const v = p[1];
    if (k === "y") it.y = /^\d{4}$/.test(v) ? +v : v;
    else if (k === "video") it.video = v.split(/\s*,\s*/).filter(Boolean);
    else if (k === "keepImg" || k === "slide" || k === "noThumb" || k === "lazy" || k === "hideHome") { if (v && v !== "아니오") it[k] = true; }
    else if (k === "photos") it.photos = v.split(/\s*,\s*/).filter(Boolean);
    else if (k === "fixed") it.fixed = v.split(/\s*,\s*/).map(Number);
    else if (k === "links" || k === "ref") { const i = v.indexOf("|"); (it[k] = it[k] || []).push([v.slice(0, i).trim(), v.slice(i + 1).trim()]); }
    else it[k] = v;
  }
  texts.forEach((ls, x) => { const t = ls.join("\n").trim(); if (t) x.text = t; });
  return { DATA, about };
}
const J = v => JSON.stringify(v);
function itemJs(it) {
  const order = ["t", "tags", "y", "sort", "img", "video", "text", "keepImg", "slide", "noThumb", "lazy", "hideHome", "playImg", "poster", "play", "fixed", "ratio", "photos", "links", "ref", "id"];
  const parts = order.filter(k => it[k] != null).map(k => {
    let v = it[k];
    if (k === "links" || k === "ref") v = "[" + v.map(([n, u]) => `[${J(n)},${J(u)}]`).join(",") + "]";
    else if (k === "video" || k === "fixed" || k === "photos") v = J(v);
    else v = typeof v === "string" ? J(v) : v;
    return `${k}:${v}`;
  });
  return "    { " + parts.join(", ") + " },";
}
/* 작품 폴더 훑기: thumb.jpg·poster.jpg(전시 칸 카드용)·*-poster.jpg 빼고 이름순. 폴더가 정본(지우면 빠지고, 이름 바꾸면 순서 바뀜) */
function folderPhotos(img) {
  const d = path.join(WORK, img || "");
  if (!img || !fs.existsSync(d)) return null;
  return fs.readdirSync(d).filter(f => /\.(jpe?g|png|webp|gif|mp4)$/i.test(f) && f !== "thumb.jpg" && f !== "poster.jpg" && !/-poster\.jpg$/i.test(f))
    .sort((a, b) => a.localeCompare(b, "ko", { numeric: true }))
    .map(f => /\.jpg$/i.test(f) ? f.replace(/\.jpg$/i, "") : f);
}
/* 노트의 '- 사진:' 줄을 폴더 내용으로 고쳐 쓰기 (### 순서 = 작품 순서) */
function syncNotePhotos(md, items) {
  const lines = md.split("\n"), out = []; let k = -1, inItem = false, wrote = false, labelEnd = 0;
  const flush = () => { if (inItem && !wrote && items[k] && items[k].photos && items[k].photos.length) out.splice(labelEnd, 0, "- 사진: " + items[k].photos.join(", ")); };
  for (const l of lines) {
    if (/^### /.test(l)) { flush(); k++; inItem = true; wrote = false; out.push(l); labelEnd = out.length; continue; }
    if (/^## /.test(l)) { flush(); inItem = false; out.push(l); continue; }
    if (inItem && /^-\s+사진:/.test(l)) { wrote = true; const p = items[k].photos; if (p && p.length) out.push("- 사진: " + p.join(", ")); labelEnd = out.length; continue; }
    out.push(l);
    if (inItem) { const m = l.match(/^-\s+([^:]+?):/); if (m && BY_LABEL[m[1].trim()]) labelEnd = out.length; }
  }
  flush();
  return out.join("\n");
}
function doImport() {
  const md0 = fs.readFileSync(notePath, "utf8");
  const { DATA, about } = parseNote(md0);
  const all = DATA.flatMap(s => s.items);
  let changed = 0;
  all.forEach(it => { const p = folderPhotos(it.img); if (p === null) return; const before = JSON.stringify(it.photos || []);
    if (p.length) it.photos = p; else delete it.photos; if (JSON.stringify(it.photos || []) !== before) changed++; });
  const md1 = syncNotePhotos(md0, all);
  if (md1 !== md0) fs.writeFileSync(notePath, md1);
  if (changed) console.log(`폴더 기준으로 사진 목록 바뀐 작품: ${changed}`);
  if (!DATA.length) { console.error("노트에서 항목을 못 찾음 — 중단"); process.exit(1); }
  const js = "const DATA = [\n" + DATA.map(s =>
    `  { id:${J(s.id)}, title:${J(s.title)},` + (s.intro ? `\n    intro:${J(s.intro)},` : "") +
    "\n    items:[\n" + s.items.map(itemJs).join("\n") + "\n  ]},").join("\n") + "\n];";
  let out = html.slice(0, D0) + js + html.slice(D1);
  if (A0 > -1 && A1 > -1 && (about.paras.length || about.facts.length || about.links.length)) {
    const a0 = out.indexOf("<!-- about:start -->"), a1 = out.indexOf("<!-- about:end -->");
    const ab = `<!-- about:start -->
  <div class="about">
${about.paras.map(p => `    <p>${p}</p>`).join("\n")}
  </div>

  <ul class="facts">
${about.facts.map(([k, v]) => `    <li><b>${k}</b><span>${v}</span></li>`).join("\n")}
  </ul>

  <ul class="links">
${about.links.map(([n, u]) => `    <li><a href="${u}"${/^https?:/.test(u) ? ' target="_blank" rel="noopener"' : ""}>${n}</a></li>`).join("\n")}
  </ul>
  `;
    out = out.slice(0, a0) + ab + out.slice(a1);
  }
  new Function(`const G="";` + out.slice(out.indexOf("const DATA = ["), out.indexOf("\n];", out.indexOf("const DATA = [")) + 3) + ";return DATA")();   // 문법 확인
  fs.writeFileSync(HTML, out);
  console.log(`index.html에 반영: 항목 ${DATA.length}, 작품 ${DATA.reduce((n, s) => n + s.items.length, 0)}`);
}
/* ───── apply: 편집 모드에서 내보낸 JSON → 노트의 항목 부분만 새로 쓰기(머리말·about은 그대로) → import ───── */
function doApply() {
  const j = JSON.parse(fs.readFileSync(editPath, "utf8"));
  const E = Array.isArray(j) ? j : j.data;
  if (!Array.isArray(E) || !E.every(s => s && s.id && Array.isArray(s.items))) { console.error("편집 파일 모양이 이상함 — 중단"); process.exit(1); }
  const md = fs.readFileSync(notePath, "utf8"), before = parseNote(md).DATA;
  if (before.length !== E.length || before.some((s, i) => s.id !== E[i].id || s.items.length !== E[i].items.length)) { console.error("노트와 편집 파일의 항목·작품 구성이 다름(그새 노트가 바뀜?) — 중단"); process.exit(1); }
  const norm = o => JSON.stringify(o, (k, v) => k === "photos" ? undefined : (v && typeof v === "object" && !Array.isArray(v)) ? Object.fromEntries(Object.keys(v).sort().map(x => [x, v[x]])) : v);
  /* 노트를 줄 단위로 훑어 ### 덩어리 위치를 찾고, 바뀐 작품 덩어리만 새 글로 바꿈 (나머지 줄은 손대지 않음) */
  const lines = md.split("\n"), blocks = []; let si = -1, ii = -1, cur = null, inSec = false;
  lines.forEach((l, n) => {
    if (/^## .+\{#[\w-]+\}\s*$/.test(l)) { if (cur) cur.end = n; cur = null; si++; ii = -1; inSec = true; return; }
    if (/^## /.test(l)) { if (cur) cur.end = n; cur = null; inSec = false; return; }
    if (inSec && /^### /.test(l)) { if (cur) cur.end = n; ii++; cur = { si, ii, start: n, end: lines.length }; blocks.push(cur); }
  });
  const names = [];
  for (const bl of blocks.slice().reverse()) {
    const it = E[bl.si].items[bl.ii], o = before[bl.si].items[bl.ii];
    if (norm(it) === norm(o)) continue;
    names.unshift(`${E[bl.si].title} › ${it.t}`);
    const keep = { ...it }; if (o.photos) keep.photos = o.photos; else delete keep.photos;   // 사진은 폴더가 정본
    lines.splice(bl.start, bl.end - bl.start, ...itemMd(keep));
  }
  fs.writeFileSync(notePath, lines.join("\n"));
  console.log(`노트에 편집 반영: ${names.length}개 작품${names.length ? "\n  - " + names.join("\n  - ") : ""}`);
  doImport();
}
cmd === "export" ? doExport() : cmd === "apply" ? doApply() : doImport();
