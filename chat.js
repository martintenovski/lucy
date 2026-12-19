// The chat window: the same chat as Lucy's bubble, in a regular chat layout. main.js keeps the talk and sends it here
// ("init", then "msg" for each new line); what you send goes to the same Claude as the input bar.
const $ = (id) => document.getElementById(id);
const msgs = $("msgs"), talk = $("talk"), input = $("input"), sendButton = $("send"), stopButton = $("stop");
let busy = false, doing = "", pics = [], chats = [], face = "icon.png", keep = true, lastDay = "";

const lum = (hex) => { const n = parseInt(hex.slice(1), 16); return ((n >> 16) * 299 + ((n >> 8) & 255) * 587 + (n & 255) * 114) / 1000; };
function look(color) {
  if (!/^#[0-9a-f]{6}$/i.test(color || "")) return;
  const accent = lum(color) < 60 ? "#e9e9ef" : color; // Ink would vanish here
  document.documentElement.style.setProperty("--accent", accent);
  document.documentElement.style.setProperty("--ink", lum(accent) > 150 ? "#1a1205" : "#fff");
}
const el = (tag, cls, text, parent) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; parent?.append(e); return e; };
const atBottom = () => talk.scrollHeight - talk.scrollTop - talk.clientHeight < 80;
const toBottom = (smooth) => talk.scrollTo({ top: talk.scrollHeight, behavior: smooth ? "smooth" : "auto" });
const clock = (t) => new Date(t).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
const avatar = (parent) => { const w = el("div", "who", null, parent); w.style.backgroundImage = `url("${face}")`; return w; };

// ---- her words: paragraphs, lists, quotes, code, links, **bold**, *italics* and `code`. Built as nodes, never as HTML. ----
const INLINE = /\[([^\]\n]+)\]\((https?:\/\/[^\s)]+)\)|(https?:\/\/[^\s<>"')\]]+[^\s<>"')\].,;:!?])|\*\*([^*\n]+)\*\*|`([^`\n]+)`|(?<![\w*])\*(?!\s)([^*\n]+?)\*(?![\w*])/g;
function inline(text, parent) {
  let at = 0;
  for (const m of text.matchAll(INLINE)) {
    parent.append(text.slice(at, m.index));
    at = m.index + m[0].length;
    if (m[2] || m[3]) { const a = el("a", null, m[1] || m[3], parent); a.dataset.url = m[2] || m[3]; a.title = m[2] || m[3]; }
    else if (m[4]) el("b", null, m[4], parent);
    else if (m[5]) el("code", null, m[5], parent);
    else el("em", null, m[6], parent);
  }
  parent.append(text.slice(at));
}
function blocks(text, parent) {
  let para = [], list = null, m;
  const flush = () => { if (para.length) inline(para.join("\n"), el("p", null, null, parent)); para = []; };
  for (const line of text.split("\n")) {
    if (!line.trim()) { flush(); list = null; continue; }
    if ((m = line.match(/^#{1,4}\s+(.+)/))) { flush(); list = null; inline(m[1].replace(/\*\*/g, ""), el("h4", null, null, parent)); continue; }
    if ((m = line.match(/^\s{0,3}(?:[-*•]|(\d{1,3})[.)])\s+(.*)/))) {
      flush();
      const tag = m[1] ? "OL" : "UL";
      if (list?.tagName !== tag) { list = el(tag.toLowerCase(), null, null, parent); if (m[1] && m[1] !== "1") list.start = +m[1]; }
      inline(m[2], el("li", null, null, list));
      continue;
    }
    if (list && /^\s{2,}\S/.test(line)) { const li = list.lastElementChild; li.append("\n"); inline(line.trim(), li); continue; }
    if ((m = line.match(/^>\s?(.*)/))) { flush(); list = null; inline(m[1], el("blockquote", null, null, parent)); continue; }
    list = null; para.push(line);
  }
  flush();
}
function rich(text, parent) {
  let at = 0;
  for (const m of text.matchAll(/```([\w+#.-]*)[^\n]*\n?([\s\S]*?)(?:```|$)/g)) {
    blocks(text.slice(at, m.index), parent);
    at = m.index + m[0].length;
    const body = m[2].replace(/\n$/, ""), box = el("div", "code", null, parent), bar = el("div", "bar", null, box);
    el("span", null, m[1] || "code", bar);
    copyButton(bar, () => body);
    el("pre", null, body, box);
  }
  blocks(text.slice(at), parent);
}
function copyButton(parent, what) {
  const b = el("button", "mini", null, parent);
  b.innerHTML = '<svg width="13" height="13" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"><rect x="5" y="5" width="8.5" height="8.5" rx="2"/><path d="M11 5V3.5A1.5 1.5 0 0 0 9.5 2h-6A1.5 1.5 0 0 0 2 3.5v6A1.5 1.5 0 0 0 3.5 11H5"/></svg><span>Copy</span>';
  b.onclick = async () => {
    try { await navigator.clipboard.writeText(what()); } catch { return; }
    b.classList.add("done"); b.lastChild.textContent = "Copied";
    setTimeout(() => { b.classList.remove("done"); b.lastChild.textContent = "Copy"; }, 1400);
  };
  return b;
}
msgs.addEventListener("click", (e) => {
  const url = e.target.closest("a")?.dataset.url;
  if (url) widget.do("open-link", url);
  const img = e.target.closest(".shots img");
  if (img) { $("big").querySelector("img").src = img.src; $("big").classList.add("open"); }
});
$("big").onclick = () => $("big").classList.remove("open");

// ---- the talk ----
const IDEAS = [
  ["Work on your PC", "Play something chill on Spotify","Open Spotify and play something chill to focus.", '<rect x="2.5" y="3.5" width="15" height="10" rx="2"/><path d="M7 17h6M10 13.5V17"/>'],
  ["Tidy up", "Clean up my Downloads folder", "Clean up my Downloads folder: sort what's there into folders and tell me what you did.", '<path d="M3 6.5h14M5 6.5l1 10h8l1-10M8 6.5V4h4v2.5"/>'],
  ["Find it online", "Find a quick recipe for tonight","Find me a good chicken recipe for tonight, quick and simple.", '<circle cx="9" cy="9" r="5.5"/><path d="m13 13 4 4"/>'],
  ["Write for me", "A short, friendly reply to a message", "Write a short, friendly reply to this message: ", '<path d="M4 16h3l9-9-3-3-9 9z"/><path d="m11.5 5.5 3 3"/>'],
];
function greeting() { const h = new Date().getHours(); return h < 5 ? "Up late?" : h < 12 ? "Good morning" : h < 18 ? "Good afternoon" : "Good evening"; }
function hello() {
  if (msgs.querySelector(".msg, .note")) return msgs.querySelector(".hello")?.remove();
  if (msgs.querySelector(".hello")) return;
  const box = el("div", "hello", null, msgs);
  const img = el("img", null, null, el("div", "orb", null, box)); img.src = face;
  el("h2", null, greeting(), box);
  el("p", null, "Ask anything, or hand Lucy a task on your PC.", box);
  const grid = el("div", "ideas", null, box);
  for (const [title, text, fill, icon] of IDEAS) {
    const b = el("button", "idea", null, grid);
    el("div", "ic", null, b).innerHTML = `<svg width="17" height="17" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">${icon}</svg>`;
    const t = el("div", null, null, b); el("b", null, title, t); el("span", null, text, t);
    b.onclick = () => { input.value = fill; grow(); input.focus(); input.setSelectionRange(fill.length, fill.length); };
  }
  const tip = el("button", "droptip", null, box);
  tip.innerHTML = '<svg width="15" height="15" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><rect x="2.5" y="3.5" width="15" height="13" rx="3"/><circle cx="7.5" cy="8" r="1.6"/><path d="m3.5 15 4.5-4.5 3 3 2-2 3.5 3.5"/></svg>';
  el("span", null, "You can drop or paste pictures anywhere in here too", tip);
  tip.onclick = () => $("file").click();
}
function dayName(t) {
  const days = Math.round((new Date().setHours(0, 0, 0, 0) - new Date(t).setHours(0, 0, 0, 0)) / 86400000);
  return days <= 0 ? "Today" : days === 1 ? "Yesterday" : days < 7 ? new Date(t).toLocaleDateString([], { weekday: "long" }) : new Date(t).toLocaleDateString([], { day: "numeric", month: "long", year: days > 300 ? "numeric" : undefined });
}
function addMsg(m, live = true) {
  const stick = atBottom(), me = m.role === "me";
  msgs.querySelector(".hello")?.remove();
  const day = m.at ? new Date(m.at).toDateString() : lastDay;
  if (day && day !== lastDay) { working().before(el("div", "daymark", dayName(m.at))); lastDay = day; }
  const prev = working().previousElementSibling;
  const cont = prev?.classList.contains(me ? "me" : "lucy") && Math.abs((m.at || 0) - (prev.at || 0)) < 5 * 60e3;
  const row = el("div", "msg " + (me ? "me" : "lucy") + (cont ? " cont" : "") + (live ? " fresh" : ""));
  row.at = m.at;
  if (!me && !cont) { const head = el("div", "head", null, row); avatar(head); el("b", null, "Lucy", head); if (m.at) el("time", null, clock(m.at), head); }
  if (m.images?.length) { const shots = el("div", "shots", null, row); for (const url of m.images) { const img = el("img", null, null, shots); img.src = url; img.alt = "Picture"; } }
  if (m.text) { const body = el("div", "body", null, row); me ? inline(m.text, body) : rich(m.text, body); }
  const tools = el("div", "tools", null, row);
  if (me && m.at) el("time", null, clock(m.at), tools);
  if (m.text) copyButton(tools, () => m.text);
  working().before(row);
  if (live && (stick || me)) toBottom(true);
}
function note(text, error = false) {
  const stick = atBottom();
  msgs.querySelector(".hello")?.remove();
  working().before(el("div", "note" + (error ? " error" : ""), text));
  if (stick) toBottom(true);
}
// "Lucy is typing": her face, three dots and what she is doing, under the last message while she works
function working() {
  let w = msgs.querySelector(".working");
  if (!w) {
    w = el("div", "working", null, msgs);
    avatar(w);
    const dots = el("div", "dots", null, w); el("i", null, null, dots); el("i", null, null, dots); el("i", null, null, dots);
    el("span", "what", "", w);
  }
  w.hidden = !busy;
  w.querySelector(".what").textContent = doing || "Thinking…";
  return w;
}
function setBusy(on, what = "") {
  const stick = atBottom();
  busy = on; doing = what;
  working();
  stopButton.hidden = !on; sendButton.hidden = on;
  $("state").textContent = on ? doing || "Working…" : "";
  if (on && stick) toBottom(true);
}
function showAll(list) {
  msgs.replaceChildren(); lastDay = "";
  for (const m of list) addMsg(m, false);
  working();
  hello();
  toBottom(false);
  scrolled();
}
function usageNote(u) {
  if (!u) return note("No usage numbers yet. Claude sends them with my answers, so ask me something first.");
  msgs.querySelector(".hello")?.remove();
  const row = el("div", "msg lucy fresh"), head = el("div", "head", null, row);
  avatar(head); el("b", null, "Lucy", head);
  const b = el("div", "body usage", null, row);
  el("b", null, "Your Claude plan", b);
  for (const [name, s] of [["Session", u.session], ["This week", u.week]]) {
    if (!s) continue;
    const pct = s.resetsAt <= Date.now() ? 0 : Math.round(s.used * 100);
    const top = el("div", "top", null, b); el("em", null, name, top); el("b", null, pct + "%", top);
    el("i", null, null, el("div", "bar", null, b)).style.width = Math.min(100, pct) + "%";
  }
  working().before(row);
  toBottom(true);
}
// the header gets a line once the talk scrolls under it; the arrow shows when you are away from the newest
function scrolled() {
  document.body.classList.toggle("scrolled", talk.scrollTop > 4);
  $("down").classList.toggle("away", atBottom());
}
talk.addEventListener("scroll", scrolled, { passive: true });
$("down").onclick = () => toBottom(true);

// ---- your chats, on the left ----
function ago(t) {
  const s = (Date.now() - t) / 1000;
  if (s < 60) return "now";
  if (s < 3600) return Math.floor(s / 60) + "m";
  if (s < 86400) return Math.floor(s / 3600) + "h";
  const d = Math.floor(s / 86400);
  return d < 7 ? d + "d" : new Date(t).toLocaleDateString([], { day: "numeric", month: "short" });
}
function when(t) {
  const days = Math.floor((new Date().setHours(0, 0, 0, 0) - new Date(t).setHours(0, 0, 0, 0)) / 86400000);
  return days <= 0 ? "Today" : days === 1 ? "Yesterday" : days < 7 ? "This week" : days < 31 ? "This month" : "Older";
}
function showChats() {
  const q = $("find").value.toLowerCase().split(/\s+/).filter(Boolean), list = $("list");
  list.replaceChildren();
  const now = chats.find((c) => c.now);
  $("title").textContent = now?.title || "New chat";
  document.title = now?.title ? `${now.title} - Lucy` : "Lucy";
  if (!keep) return el("div", "empty", "Chats are off, so Lucy doesn't keep them. Turn them on in Settings → Chat History.", list);
  const shown = chats.filter((c) => q.every((w) => (c.title + " " + (c.last || "")).toLowerCase().includes(w)));
  if (!shown.length) return el("div", "empty", chats.length ? "No chat matches that." : "Your chats show up here.", list);
  let day = "";
  for (const c of shown) {
    if (when(c.at) !== day) el("div", "day", (day = when(c.at)), list);
    const item = el("div", "item" + (c.now ? " now" : ""), null, list);
    const top = el("div", "top", null, item);
    el("b", null, c.title, top);
    el("time", null, ago(c.at), top);
    el("small", null, c.last || "", item);
    item.title = c.title;
    item.onclick = () => { if (!c.now) widget.do("chat-open", c.id); closeDrawer(); };
  }
}
$("find").oninput = showChats;
$("new").onclick = $("new2").onclick = () => { widget.do("chat-new"); closeDrawer(); input.focus(); };
$("settings").onclick = () => widget.do("settings-open");
// Narrow window: the list slides in from the left.
const fit = () => { document.body.classList.toggle("narrow", innerWidth < 760); if (innerWidth >= 760) closeDrawer(); };
const closeDrawer = () => document.body.classList.remove("drawer");
addEventListener("resize", fit); fit();
$("side").onclick = () => document.body.classList.toggle("drawer");
$("scrim").onclick = closeDrawer;
setInterval(() => { if (!$("find").matches(":focus")) showChats(); }, 60e3); // keeps "5m" honest

// ---- writing ----
function grow() { input.style.height = "auto"; input.style.height = Math.min(220, input.scrollHeight) + "px"; sendButton.disabled = !input.value.trim() && !pics.length; }
function showPics() {
  const box = $("pics");
  box.replaceChildren(...pics.map((p, i) => {
    const t = el("div", "pic");
    t.style.backgroundImage = `url("${p.url}")`;
    const x = el("button", null, null, t);
    x.title = "Take it out";
    x.innerHTML = '<svg width="8" height="8" viewBox="0 0 9 9" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><path d="M1 1l7 7M8 1L1 8"/></svg>';
    x.onclick = () => { pics.splice(i, 1); showPics(); input.focus(); };
    return t;
  }));
  input.placeholder = pics.length ? "Ask about " + (pics.length > 1 ? "these pictures…" : "this picture…") : "Message Lucy…";
  grow();
}
async function addPics(transfer) {
  const got = await IMAGES.from(transfer);
  if (got.length) { pics = [...pics, ...got].slice(0, IMAGES.MAX_COUNT); showPics(); input.focus(); }
  if (pics.length >= IMAGES.MAX_COUNT) note(`Up to ${IMAGES.MAX_COUNT} pictures at a time.`);
}
function send() {
  const text = input.value.trim();
  if (!text && !pics.length) return;
  widget.do("send", text, pics.map(({ media_type, data }) => ({ media_type, data })));
  input.value = ""; pics = []; showPics();
}
input.oninput = grow;
input.onkeydown = (e) => {
  if (e.key === "Enter" && !e.shiftKey && !e.isComposing) { e.preventDefault(); send(); }
  if (e.key === "Escape" && busy) widget.do("stop");
};
input.addEventListener("paste", (e) => {
  if ([...(e.clipboardData?.items || [])].some((i) => i.kind === "file" && /^image\//.test(i.type))) { e.preventDefault(); addPics(e.clipboardData); }
});
sendButton.onclick = send;
stopButton.onclick = () => widget.do("stop");
$("attach").onclick = () => $("file").click();
$("file").onchange = async () => { await addPics({ files: $("file").files }); $("file").value = ""; };
let drags = 0;
addEventListener("dragenter", (e) => { if (IMAGES.has(e.dataTransfer)) { drags++; document.body.classList.add("dropping"); } });
addEventListener("dragleave", () => { if (--drags <= 0) { drags = 0; document.body.classList.remove("dropping"); } });
addEventListener("dragover", (e) => { e.preventDefault(); e.dataTransfer.dropEffect = IMAGES.has(e.dataTransfer) ? "copy" : "none"; });
addEventListener("drop", (e) => { e.preventDefault(); drags = 0; document.body.classList.remove("dropping"); addPics(e.dataTransfer); });
addEventListener("keydown", (e) => {
  if (e.key === "Escape") { $("big").classList.remove("open"); closeDrawer(); }
  if (e.ctrlKey && !e.shiftKey && !e.altKey && e.key.toLowerCase() === "k") { e.preventDefault(); if (document.body.classList.contains("narrow")) document.body.classList.add("drawer"); $("find").focus(); }
  // typing anywhere goes to the input
  if (e.key.length === 1 && !e.ctrlKey && !e.altKey && !e.metaKey && !/^(INPUT|TEXTAREA)$/.test(document.activeElement?.tagName) && !getSelection().toString()) input.focus();
});

// ---- model and effort for this chat ----
let pick = { model: "", effort: "" }, models = [], efforts = [], fallback = { model: "", effort: "" };
const nameOf = (list, id) => list.find(([k]) => k === id)?.[1] || id;
const CHEVRON = '<svg width="10" height="10" viewBox="0 0 10 10" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="m2.5 6.5 2.5-3 2.5 3"/></svg>';
function showPick() {
  const b = $("pick");
  b.innerHTML = "";
  el("b", null, nameOf(models, pick.model), b);
  if (pick.effort) el("small", null, "· " + nameOf(efforts, pick.effort), b);
  b.insertAdjacentHTML("beforeend", CHEVRON);
  if (!$("pick-pop").hidden) pickPop();
}
function pickPop() {
  const pop = $("pick-pop");
  pop.replaceChildren();
  el("h5", null, "Model for this chat", pop);
  for (const [id, label] of models) {
    const o = el("button", "opt" + (id === pick.model ? " on" : ""), null, pop);
    el("span", null, label, o);
    if (id === fallback.model) el("small", null, "default", o);
    el("span", "tick", "✓", o);
    o.onclick = () => widget.do("chat-pick", { model: id });
  }
  el("div", "sep", null, pop);
  el("h5", null, "Effort", pop);
  const chips = el("div", "chips", null, pop);
  for (const [id, label] of efforts) {
    const c = el("button", id === pick.effort ? "on" : "", label, chips);
    c.onclick = () => widget.do("chat-pick", { effort: id });
  }
  el("p", null, "Just for this chat. Your default for new chats is in Settings.", pop);
}
// ---- what this chat used, at the top right ----
let stats = null;
const short = (n) => n >= 1e6 ? (n / 1e6).toFixed(n >= 1e7 ? 0 : 1) + "M" : n >= 1e3 ? Math.round(n / 1e3) + "k" : String(n);
function showStats() {
  const b = $("meter");
  b.hidden = !stats;
  if (!stats) return closePops();
  const pct = stats.window ? Math.min(100, Math.round(stats.context / stats.window * 100)) : 0;
  b.querySelector(".ring").style.setProperty("--p", stats.window ? Math.max(2, pct) : 0);
  $("meter-text").textContent = stats.window ? pct + "%" : short(stats.tokens) + " tokens";
  b.title = "What this chat used";
  if (!$("meter-pop").hidden) meterPop();
}
function meterPop() {
  const pop = $("meter-pop");
  pop.replaceChildren();
  el("h5", null, "This chat", pop);
  const row = (k, v) => { const r = el("div", "stat", null, pop); el("span", null, k, r); el("b", null, v, r); };
  if (stats.window) {
    row("Memory used", `${short(stats.context)} of ${short(stats.window)}`);
    el("i", null, null, el("div", "track", null, pop)).style.width = Math.min(100, stats.context / stats.window * 100) + "%";
  }
  row("Answers", String(stats.turns));
  row("Tokens processed", short(stats.tokens));
  if (stats.cost > 0) row("Value at API prices", "$" + (stats.cost < 0.01 ? stats.cost.toFixed(4) : stats.cost.toFixed(2)));
  el("p", null, "Covered by your Claude plan. Memory is how much of this chat Claude keeps in mind; a new chat starts empty.", pop);
}
// ---- your plan's limits, in the sidebar ----
const PLANS = { pro: "Claude Pro", max: "Claude Max", team: "Claude Team", enterprise: "Claude Enterprise", free: "Claude Free" };
function until(t) {
  const m = Math.max(0, Math.round((t - Date.now()) / 60e3));
  if (m < 60) return `Resets in ${m} min`;
  if (m < 24 * 60) return `Resets in ${Math.floor(m / 60)} h ${m % 60} min`;
  return "Resets " + new Date(t).toLocaleDateString([], { weekday: "short" }) + " " + clock(t);
}
let planData = null;
function showPlan(m = planData) {
  planData = m;
  const box = $("plan"), u = m?.usage;
  const p = String(m?.plan || "").toLowerCase();
  $("plan-name").textContent = PLANS[Object.keys(PLANS).find((k) => p.includes(k))] || "Your chats";
  box.replaceChildren();
  if (!u || (!u.session && !u.week)) return el("div", "none", "Plan usage shows here after Lucy's first answer.", box);
  for (const [name, s] of [["Session", u.session], ["This week", u.week]]) {
    if (!s) continue;
    const gone = s.resetsAt <= Date.now(), pct = gone ? 0 : Math.round(s.used * 100);
    const r = el("div", "row2", null, box);
    el("em", null, name, r); el("b", null, pct + "%", r);
    const bar = el("i", pct >= 95 ? "full" : pct >= 80 ? "high" : "", null, el("div", "track", null, r));
    bar.style.width = Math.min(100, pct) + "%";
    el("small", null, gone ? "Fresh again" : until(s.resetsAt), r);
  }
}
setInterval(() => showPlan(), 60e3); // keeps "resets in" honest
// ---- the two popovers ----
function closePops() {
  $("pick-pop").hidden = $("meter-pop").hidden = true;
  $("pick").classList.remove("open"); $("meter").classList.remove("open");
}
function toggle(pop, btn, fill) {
  const open = pop.hidden;
  closePops();
  if (!open) return;
  fill(); pop.hidden = false; btn.classList.add("open");
}
$("pick").onclick = (e) => { e.stopPropagation(); toggle($("pick-pop"), $("pick"), pickPop); };
$("meter").onclick = (e) => {
  e.stopPropagation();
  toggle($("meter-pop"), $("meter"), meterPop);
  const r = $("meter").getBoundingClientRect(); // opens under the ring, kept inside the window
  Object.assign($("meter-pop").style, { left: Math.max(12, Math.min(r.left, innerWidth - 302)) + "px", right: "auto", top: r.bottom + 8 + "px" });
};
for (const p of ["pick-pop", "meter-pop"]) $(p).addEventListener("click", (e) => e.stopPropagation());
addEventListener("click", closePops);
addEventListener("keydown", (e) => { if (e.key === "Escape") closePops(); });
addEventListener("blur", closePops);

// ---- from main.js ----
widget.on((m) => {
  if (m.type === "icon") {
    face = m.url; $("logo").src = face;
    for (const w of document.querySelectorAll(".who")) w.style.backgroundImage = `url("${face}")`;
    const h = msgs.querySelector(".orb img"); if (h) h.src = face;
    return;
  }
  if (m.type === "look") return look(m.color);
  if (m.type === "init") {
    look(m.color); keep = m.on; chats = m.chats;
    busy = m.busy; showAll(m.talk); showChats(); setBusy(m.busy, m.doing || "");
    return input.focus();
  }
  if (m.type === "history") return showAll(m.talk);
  if (m.type === "chats") { chats = m.chatList; if ("on" in m) keep = m.on; return showChats(); }
  if (m.type === "msg") return addMsg(m);
  if (m.type === "task") return setBusy(true, "");
  if (m.type === "tool") return setBusy(true, doingText(m.name));
  if (m.type === "done") return setBusy(false);
  if (m.type === "stopped") { setBusy(false); return note("Stopped."); }
  if (m.type === "error") { setBusy(false); return note(m.text, true); }
  if (m.type === "note") return note(m.text);
  if (m.type === "usage") return usageNote(m.usage);
  if (m.type === "pick") { ({ pick, models, efforts, fallback } = m); return showPick(); }
  if (m.type === "stats") { stats = m.stats?.turns || m.stats?.tokens ? m.stats : null; return showStats(); }
  if (m.type === "plan") return showPlan(m);
  if (m.type === "pick-show") { if ($("pick-pop").hidden) $("pick").click(); return; } // "/model" typed here
  if (m.type === "chats-show") { if (document.body.classList.contains("narrow")) document.body.classList.add("drawer"); return $("find").focus(); }
});
widget.do("chat-window-ready");
