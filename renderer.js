// What Lucy does for each thing the widget is doing, plus the status pill and message card.
const $ = (id) => document.getElementById(id);
const frame = $("lucy"), hit = $("hit"), text = $("text"), cmd = $("cmd"), card = $("card"), reply = $("reply"), stopButton = $("stop"), micButton = $("mic");
const lucy = () => frame.contentWindow?.lucy;

const QUIET_AFTER = 900, CARD_MS = 7000;
let coding = false, mic = "off", ptt = false, busy = false, task = "", doing = "", flash = null, flashTimer = 0, cardTimer = 0;
let lastLoud = 0, holdUntil = 0, answered = false, anim = "";

// hold: how long the listening looks must leave this animation alone
const play = (key, hold = 0) => { anim = key; holdUntil = Date.now() + hold; lucy()?.anim(key, 0, true); };

// Listening looks from her anims.js: she leans in while you are quiet; while you talk she takes turns between
// all ears (eyes grow with your voice), nodding along and a curious head tilt.
const QUIET_LOOK = "listen:2", TALK_LOOKS = ["listen:0", "listen:3", "listen:0", "listen:1"];
let lookIndex = 0, lookSince = 0;
function listenAnim(talking) {
  if (!talking) { if (anim !== QUIET_LOOK) play(QUIET_LOOK); return; }
  if (TALK_LOOKS.includes(anim) && Date.now() - lookSince < 2600) return;
  if (TALK_LOOKS.includes(anim)) lookIndex = (lookIndex + 1) % TALK_LOOKS.length;
  lookSince = Date.now();
  if (anim !== TALK_LOOKS[lookIndex]) play(TALK_LOOKS[lookIndex]);
}

// Her whole body bounces and squashes with your voice.
let target = 0, shown = 0;
(function bounce() {
  shown += (target - shown) * (target > shown ? 0.35 : 0.1); // quick to rise, slow to settle
  target *= 0.92;
  const wobble = Math.sin(performance.now() / 90) * shown;
  frame.style.transform = shown < 0.01 ? ""
    : `translateY(${-9 * shown}px) rotate(${3 * wobble}deg) scale(${1 + 0.2 * shown + 0.04 * wobble}, ${1 + 0.2 * shown - 0.05 * wobble})`;
  requestAnimationFrame(bounce);
})();

// While the speech engine loads (a few seconds), the pill moves through these.
const STARTING = ["Preparing…", "Starting…", "Warming up…", "Almost ready…"];
let loadingSince = 0;

// One place decides her mood, the pill text and the buttons. She is always awake.
function render() {
  const talking = mic === "on" && Date.now() - lastLoud < QUIET_AFTER;
  const mood = flash || (busy ? "busy" : mic === "on" ? "listening" : "awake");
  lucy()?.set(mood);
  if (Date.now() < holdUntil) { /* let a short reaction finish */ }
  else if (mic === "on" && !busy && !flash) listenAnim(talking);
  else if (anim.startsWith("listen:")) play("");
  text.textContent = busy ? doing : mic === "loading" ? STARTING[Math.min(STARTING.length - 1, Math.floor((Date.now() - loadingSince) / 900))] : mic === "on" ? "Listening…" : mic === "ready" ? "Hold to talk" : coding ? "Coding · say “done”" : "Start talking with Lucy →"; // ready: push to talk, waiting for the key
  stopButton.disabled = !busy;
  $("pill").classList.toggle("short", busy || mic !== "off"); // what she is doing fits in the short width too (doing.js)
  // Push to talk loaded: the button doesn't light up (holding the key is what listens) and offers listening all the time.
  micButton.classList.toggle("on", !ptt && (mic === "on" || mic === "loading")); // inverted colors while the mic is on
  micButton.classList.toggle("loading", !ptt && mic === "loading");
  micButton.classList.toggle("ptt", ptt);
  checkTuck();
  micButton.title = ptt ? "Listen all the time (push to talk is on)" : mic === "on" || mic === "loading" ? "Turn the mic off" : "Turn the mic on";
}

function flashMood(mood, ms) {
  clearTimeout(flashTimer);
  flash = mood;
  flashTimer = setTimeout(() => { flash = null; render(); }, ms);
}

// A card taller than the window's spare room (the chats list) asks main.js to grow the window while it is open.
let roomPx = 0, roomTimer = 0;
function needRoom(px) {
  clearTimeout(roomTimer);
  if (px > 0) widget.do("room", px);
  else if (roomPx) roomTimer = setTimeout(() => widget.do("room", 0), 350); // after the card's fade
}
const fitAbove = () => ($("above").style.height = 150 + (document.body.classList.contains("up") ? roomPx : 0) + "px");
function openCard(ms, again) { // again: while the mouse is on it, it stays
  card.classList.add("open");
  clearTimeout(cardTimer);
  cardTimer = setTimeout(() => (card.matches(":hover") ? again() : hideCard()), ms);
}
function showCard(message) {
  usageOpen = modelOpen = false;
  needRoom(0);
  reply.className = "";
  reply.textContent = message
    .replace(/\n+\s*Sources?:[\s\S]*$/i, "")        // web search answers end with a source list: too long for the card
    .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")         // [label](url) → label
    .replace(/\*\*|__|`|^#+\s*/gm, "").trim();       // the card is plain text: drop Markdown marks
  openCard(Math.max(CARD_MS, message.length * 75), () => showCard(message)); // longer answers stay up long enough to read
}
function hideCard() { clearTimeout(cardTimer); card.classList.remove("open"); usageOpen = modelOpen = false; needRoom(0); }

// ---- the usage card: "/usage" or "what's my usage". The numbers are the ones Claude sent with her last answer. ----
let usageOpen = false;
const lum = (hex) => { const n = parseInt(hex.slice(1), 16); return ((n >> 16) * 299 + ((n >> 8) & 255) * 587 + (n & 255) * 114) / 1000; };
const clock = (t) => new Date(t).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
function resets(t, week) {
  const min = Math.max(1, Math.round((t - Date.now()) / 60000)), h = Math.floor(min / 60);
  if (min < 60) return `resets in ${min} min`;
  if (h < 24 && !week) return `resets in ${h} h${min % 60 ? ` ${min % 60} min` : ""}`;
  if (h < 24) return `resets in ${h} h`;
  return `resets ${new Date(t).toLocaleDateString(undefined, { weekday: "short" })} ${clock(t)}`;
}
function ago(t) {
  const min = Math.round((Date.now() - t) / 60000);
  return min < 1 ? "just now" : min < 60 ? `${min} min ago` : min < 1440 ? `${Math.round(min / 60)} h ago` : new Date(t).toLocaleDateString(undefined, { day: "numeric", month: "short" });
}
function usageCard(u, again = false) {
  if (!u) return showCard("No usage numbers yet. Claude sends them with my answers, so ask me something first and try again.");
  const el = (tag, cls, txt, parent = reply) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; parent.append(e); return e; };
  const light = document.body.classList.contains("light"), L = lum(herColor);
  reply.style.setProperty("--use", !light && L < 60 ? "#e9e9ef" : light && L > 200 ? "#33363f" : herColor); // Ink and Cream would vanish
  needRoom(0);
  reply.classList.add("usage");
  modelOpen = false;
  reply.replaceChildren();
  const head = el("div", "u-head"); el("b", null, "Your Claude plan", head); el("span", null, ago(u.at), head);
  if (u.email) el("div", "u-who", u.email); // whose plan: Lucy's own sign-in
  const fills = [];
  for (const [name, s, week] of [["Session", u.session, false], ["This week", u.week, true]]) {
    if (!s) continue;
    const past = s.resetsAt <= Date.now(), pct = past ? 0 : Math.round(s.used * 100); // reset since: fresh again
    const row = el("div", "u-row" + (pct >= 95 ? " full" : pct >= 75 ? " high" : ""));
    const top = el("div", "u-top", null, row), label = el("span", null, name, top);
    el("em", null, ` · ${past ? "fresh again" : resets(s.resetsAt, week)}`, label);
    el("b", null, `${pct}%`, top);
    fills.push([el("i", null, null, el("div", "u-bar", null, row)), `${Math.min(100, Math.max(pct ? 3 : 0, pct))}%`]);
  }
  const fill = () => fills.forEach(([i, w]) => (i.style.width = w));
  if (again) fill(); else requestAnimationFrame(() => requestAnimationFrame(fill)); // the bars grow in
  usageOpen = true;
  openCard(12000, () => usageCard(u, true));
}

// ---- chats: "/chats" lists them (main.js keeps them), a click goes back into one ----
const accent = () => { const light = document.body.classList.contains("light"), L = lum(herColor); return !light && L < 60 ? "#e9e9ef" : light && L > 200 ? "#33363f" : herColor; };
function when(t) {
  const d = new Date(t), days = Math.floor((new Date().setHours(0, 0, 0, 0) - new Date(t).setHours(0, 0, 0, 0)) / 86400000);
  const min = Math.round((Date.now() - t) / 60000);
  if (min < 60) return min < 1 ? "just now" : `${min} min ago`;
  if (days === 0) return clock(t);
  if (days === 1) return "Yesterday";
  if (days < 7) return d.toLocaleDateString(undefined, { weekday: "short" });
  return d.toLocaleDateString(undefined, { day: "numeric", month: "short" });
}
function chatsCard(m) {
  const el = (tag, cls, txt, parent = reply) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; parent.append(e); return e; };
  usageOpen = modelOpen = false;
  reply.style.setProperty("--use", accent());
  reply.style.setProperty("--use-ink", lum(accent()) > 150 ? "#1a1205" : "#fff");
  reply.className = "hist";
  reply.replaceChildren();
  const head = el("div", "h-head"); el("b", null, "Your chats", head); el("span", null, m.chats.length ? `${m.chats.length} saved` : "", head);
  if (!m.on) el("div", "h-empty", "Chats are off, so Lucy doesn't keep them. Turn them on in Settings → Chats.");
  else if (!m.chats.length) el("div", "h-empty", "No chats yet. Talk to me and the chat shows up here.");
  let search = null;
  if (m.chats.length > 3) {
    const box = el("label", "h-search");
    box.insertAdjacentHTML("afterbegin", '<svg width="13" height="13" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><circle cx="7" cy="7" r="4.5"/><path d="M10.5 10.5 14 14"/></svg>');
    search = el("input", null, null, box);
    Object.assign(search, { placeholder: "Search your chats", spellcheck: false, value: m.query || "" });
  }
  const list = el("div", "h-list"), items = [];
  for (const c of m.chats) {
    const item = el("div", "h-item" + (c.now ? " now" : ""), null, list);
    const name = el("b", null, c.title, item);
    if (c.now) el("i", null, "now", name);
    el("time", null, when(c.at), item);
    el("small", null, c.last ? `“${c.last}”` : "", item);
    el("span", "n", `${c.count} msg${c.count === 1 ? "" : "s"}`, item);
    item.onclick = () => { hideCard(); away(); widget.do("chat-open", c.id); };
    items.push([item, (c.title + " " + (c.last || "")).toLowerCase()]);
  }
  const none = el("div", "h-empty", "No chat matches that.", list);
  const filter = () => {
    const q = (search?.value || "").toLowerCase().split(/\s+/).filter(Boolean);
    let shown = 0;
    for (const [item, text] of items) { item.hidden = !q.every((w) => text.includes(w)); shown += !item.hidden; }
    none.hidden = shown || !items.length;
  };
  filter();
  if (search) {
    search.oninput = filter;
    search.onkeydown = (e) => {
      if (e.key === "Escape") { hideCard(); away(); }
      if (e.key === "Enter") items.find(([item]) => !item.hidden)?.[0].click();
    };
  }
  if (m.on) {
    const add = el("div", "h-new");
    el("i", null, null, add).innerHTML = '<svg width="10" height="10" viewBox="0 0 10 10" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M5 1.5v7M1.5 5h7"/></svg>'; // drawn, so it sits dead center
    add.append("New chat");
    add.onclick = () => { hideCard(); away(); widget.do("chat-new"); };
  }
  // room: below her the window has ~255 px for a card, above her ~165 px
  const spare = document.body.classList.contains("up") ? 165 : 255;
  needRoom(Math.max(0, card.offsetHeight - spare + 12));
  // open while the mouse is on it or you type in its search
  const tick = () => { cardTimer = setTimeout(() => (card.matches(":hover") || document.activeElement === search ? tick() : hideCard()), 20000); };
  card.classList.add("open");
  clearTimeout(cardTimer);
  tick();
}
// ---- "/model": a small card to pick the model and effort for this chat (main.js pickForChat) ----
let modelOpen = false;
function modelCard(m, again = false) {
  const el = (tag, cls, txt, parent = reply) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; parent.append(e); return e; };
  usageOpen = false;
  reply.style.setProperty("--use", accent());
  reply.style.setProperty("--use-ink", lum(accent()) > 150 ? "#1a1205" : "#fff");
  reply.className = "hist";
  reply.replaceChildren();
  const head = el("div", "h-head"); el("b", null, "Model for this chat", head);
  const list = el("div", "m-list");
  for (const [id, label] of m.models) {
    const o = el("div", "m-opt" + (id === m.pick.model ? " on" : ""), label, list);
    if (id === m.fallback.model) el("small", null, "default", o);
    o.onclick = () => widget.do("chat-pick", { model: id });
  }
  el("div", "m-label", "Effort");
  const chips = el("div", "m-chips");
  for (const [id, label] of m.efforts) el("span", id === m.pick.effort ? "on" : "", label, chips).onclick = () => widget.do("chat-pick", { effort: id });
  el("div", "m-foot", "Just this chat. Your default is in Settings.");
  modelOpen = true;
  if (!again) {
    const spare = document.body.classList.contains("up") ? 165 : 255;
    needRoom(Math.max(0, card.offsetHeight - spare + 12));
  }
  const tick = () => { cardTimer = setTimeout(() => (card.matches(":hover") ? tick() : hideCard()), 12000); };
  card.classList.add("open");
  clearTimeout(cardTimer);
  tick();
}
// Back in a chat: its name, and her last answer there as a reminder (no Claude needed for that)
function chatTag(title, text) {
  showCard(text);
  reply.style.setProperty("--use", accent());
  const tag = document.createElement("div");
  tag.className = "r-tag";
  tag.textContent = title;
  reply.prepend(tag);
  openCard(Math.max(CARD_MS, text.length * 75), () => chatTag(title, text));
}

// What the pill says while she works: "Working…" when a command goes in, then what she is doing (doing.js).
const WORKING = { type_text: "act:type", set_value: "act:type", press_key: "act:type", hotkey: "act:type",
  get_window_state: "act:scan", list_windows: "act:scan", get_desktop_state: "act:scan", zoom: "act:scan",
  click: "act:focus", double_click: "act:focus", run_steps: "act:focus", launch_app: "act:aha", WebSearch: "act:scan" };

widget.on((m) => {
  if (m.type === "look") { // from Settings: her color, the bar's style and light or dark
    document.body.classList.toggle("light", m.theme === "light");
    document.body.classList.toggle("solid", m.bar === "solid");
    herColor = m.color;
    document.body.style.setProperty("--drop", m.color);
    const src = `character/index.html?embed&size=0.66&mood=awake&color=${m.color.slice(1)}`;
    if (frame.getAttribute("src") !== src) { frame.src = src; anim = ""; }
    return;
  }
  if (m.type === "hover") return hoverLucy(m.on);
  if (m.type === "level") {
    const level = Math.min(1, m.value * 9);
    if (m.value > 0.015) lastLoud = Date.now();
    lucy()?.level(level);
    target = m.value > 0.015 ? level : 0;
    return render();
  }
  if (m.type === "mic") {
    mic = m.state; ptt = !!m.ptt; flash = null;
    if (m.state === "loading") { loadingSince = Date.now(); play("show", 1800); cmd.value = ""; typing(false); cmd.blur(); } // eyes wide, then a happy hop; voice replaces a half-typed message
    if (m.state === "off") play("act:smile", 1500);
  }
  if (m.type === "task") { busy = true; task = m.text; doing = "Working…"; flash = null; answered = false; hideCard(); play("voice" in m ? "heard" : "think"); }
  if (m.type === "tool") { busy = true; doing = doingText(m.name); play(WORKING[m.name] || "act:think"); }
  // quiet: you are in the chat window, which shows it there, so no card pops up here
  if (m.type === "reply") {
    const message = m.text.trim();
    if (message === "…" || message === "...") { answered = false; hideCard(); }       // talk that wasn't meant for her
    else { answered = true; if (!m.quiet) showCard(message); if (message.endsWith("?")) flashMood("needs", 6000); }
  }
  if (m.type === "usage") { answered = true; if (!m.quiet) usageCard(m.usage); if (!busy) play("act:smile", 1400); }
  if (m.type === "chats") { answered = true; if (!m.quiet) chatsCard(m); if (!busy) play("act:smile", 1400); }
  if (m.type === "chat-open") { answered = true; if (!m.quiet) chatTag(`Back in: ${m.title}`, m.reply ? m.reply : "Picking up where we left off. What's next?"); play("act:aha", 1400); }
  if (m.type === "chat-new") { answered = true; if (!m.quiet) chatTag("New chat", "Fresh start. What can I do for you?"); play("show", 1400); }
  if (m.type === "model") { answered = true; modelCard(m); if (!busy) play("act:smile", 1400); }
  if (m.type === "pick") { // the bar's label, and the open card, follow every pick
    const name = (list, id) => list.find(([k]) => k === id)?.[1] || "";
    $("pick").textContent = [name(m.models, m.pick.model), m.pick.effort ? name(m.efforts, m.pick.effort) : ""].filter(Boolean).join(" · ");
    if (modelOpen && card.classList.contains("open")) modelCard(m, true);
    return;
  }
  if (m.type === "usage-fresh") { if (usageOpen && card.classList.contains("open")) usageCard(m.usage, true); return; }
  if (m.type === "done") { busy = false; if (answered && flash !== "needs") play("done"); else play(""); }
  if (m.type === "error") { busy = false; play(""); flashMood("failed", 4000); if (!m.quiet) showCard(m.text); }
  if (m.type === "stopped") { busy = false; hideCard(); play("rx:flinch@1"); }
  if (m.type === "type") { if (cmd.hidden || closing) typing(true); else away(); } // the typing shortcut; again closes it
  if (m.type === "coding") { coding = m.on; render(); return; } // working on her own code (main.js startCoding)
  if (m.type === "autohide") { autoHide = m.on; if (m.on && m.hidden && !tucked) { tucked = true; document.body.classList.add("tucked"); } } // starts hidden
  if (m.type === "untuck") lingerUntil = Date.now() + LINGER; // called from the shortcut, push to talk or the tray
  if (m.type === "side") { document.body.classList.toggle("up", m.up); if (m.up) $("above").append(card); else $("pill").after(card); fitAbove(); }
  if (m.type === "room") { roomPx = m.px; fitAbove(); } // low on the screen: the card opens above her
  render();
});

// ---- pointer ----

// The window ignores the mouse except over Lucy, the pill and the card: tell the main process where those are.
setInterval(() => {
  widget.do("areas", [...document.querySelectorAll(tucked ? "#card.open" : "#hit, #pill, #card.open")].map((el) => { // popped out: only her message, if any
    const { x, y, width, height } = el.getBoundingClientRect();
    return { x, y, width, height, lucy: el === hit };
  }));
}, 200);

let drag = null, pets = 0, clicks = [], angryUntil = 0, herColor = "#f5a524";

// A click makes her happy; four clicks within 2.5 s make her furious: red fur, angry face, steam. She calms down after.
function petLucy() {
  const now = Date.now();
  if (now < angryUntil) return;
  clicks = clicks.filter((t) => now - t < 2500).concat(now);
  if (clicks.length >= 4) {
    clicks = [];
    angryUntil = now + 3800;
    lucy()?.look({ color: herColor === "#e8483f" ? "#b3261e" : "#e8483f" });
    play("angry", 3800);
    return setTimeout(() => lucy()?.look({ color: herColor }), 3600);
  }
  pets = (pets + 1) % 2;
  play(pets ? "rx:kiss" : "rx:giggle", pets ? 1300 : 1800);
}
// Resting the mouse on her is a pet: she enjoys it (head pat, chin scratch or a gentle stroke, with hearts)
// for as long as it stays, and melts after a few seconds. She ignores it while she works or is angry.
const PETS = ["pet:head", "pet:gentle", "pet:chin"], MELT_AFTER = 4000;
let hovering = false, meltTimer = 0, lastPet = 0;
function hoverLucy(on) {
  hovering = on;
  clearTimeout(meltTimer);
  if (!on) {
    if (anim.startsWith("pet:")) { play("act:smile", 1200); render(); } // a little smile as you leave
    return;
  }
  if (busy || drag || Date.now() < angryUntil) return;
  let i = Math.floor(Math.random() * PETS.length);
  if (PETS[i] === lastPet) i = (i + 1) % PETS.length; // a different one than last time
  lastPet = PETS[i];
  play(PETS[i], Infinity); // loops until the mouse leaves
  meltTimer = setTimeout(() => { if (hovering && anim.startsWith("pet:")) play("pet:melt", Infinity); }, MELT_AFTER);
}

addEventListener("mousemove", (e) => {
  if (!drag) return;
  const dx = e.screenX - drag.x, dy = e.screenY - drag.y;
  if (drag.moved || Math.abs(dx) + Math.abs(dy) > 4) {
    if (!drag.moved && anim.startsWith("pet:")) { clearTimeout(meltTimer); play(""); } // picked up: no more petting
    widget.do("drag");
    drag = { x: e.screenX, y: e.screenY, moved: true };
  }
});
hit.addEventListener("mousedown", (e) => { if (e.button === 0) { drag = { x: e.screenX, y: e.screenY, moved: false }; widget.do("grab"); } });
addEventListener("mouseup", () => {
  if (drag) widget.do("drop", drag.moved); // let go; after a drag main also saves where she is now
  if (drag && !drag.moved && !busy && mic !== "on") petLucy(); // the mic is its own button
  drag = null;
});
addEventListener("contextmenu", (e) => { e.preventDefault(); lingerUntil = Date.now() + 8000; widget.do("menu"); });

stopButton.onclick = () => widget.do("stop");
$("dismiss").onclick = hideCard;
$("expand").onclick = () => { hideCard(); widget.do("chat-window"); }; // the chat in a big window
// Opening pours the field out (CSS "pour"); closing runs the same spring back down to the text's width, then swaps.
let closing = null;
// The input fits what you type: it opens short (just the placeholder), grows wider with the text up to the room the
// window gives the bar, then wraps and grows taller, up to 5 lines; past that it scrolls. From the 5th letter the model
// label hides (index.html "long") and the input takes its room at once, so the bar doesn't jump.
const LINE = 18, PAD = 9, MAX_LINES = 5, measure = document.createElement("canvas").getContext("2d");
let pickRoom = 0;
function fitCmd() {
  const pill = $("pill"), pick = $("pick");
  if (getComputedStyle(pick).display !== "none") pickRoom = pick.offsetWidth + 5; // the label and its gap
  const long = cmd.value.length >= 5;
  pill.classList.toggle("long", long);
  if (cmd.hidden) return;
  measure.font = getComputedStyle(cmd).font;
  const textW = Math.max(...(cmd.value || cmd.placeholder).split("\n").map((l) => measure.measureText(l).width));
  const least = measure.measureText(cmd.placeholder).width + 4 + (long || pics.length ? pickRoom : 0);
  const room = innerWidth - 16 - (pill.offsetWidth - cmd.offsetWidth); // 8 px from each window edge
  cmd.style.width = Math.round(Math.min(room, Math.max(textW + 4, least))) + "px";
  fitHeight();
}
function fitHeight() {
  cmd.style.height = "0";
  const h = cmd.value ? cmd.scrollHeight : LINE + PAD, most = MAX_LINES * LINE + PAD; // empty is one line (the placeholder could wrap mid-animation)
  cmd.style.height = Math.min(h, most) + "px";
  cmd.style.overflowY = h > most ? "auto" : "hidden";
  $("pill").classList.toggle("multi", h > LINE + PAD + 1);
}
cmd.addEventListener("input", fitCmd);
cmd.addEventListener("transitionend", (e) => { if (e.propertyName === "width") fitHeight(); }); // wrap at the final width
cmd.addEventListener("animationend", fitCmd); // opening ("pour") squeezes it while it runs: fit again after
function typing(on) {
  fitCmd();
  if (on) {
    if (closing) { closing.cancel(); closing = null; }
    cmd.hidden = false; text.hidden = true; fitCmd(); cmd.focus();
    return;
  }
  if (cmd.hidden || closing) return;
  setPics([]); // closing the bar drops the pictures with the text
  const px = (el, k) => parseFloat(getComputedStyle(el)[k]) || 0;
  const to = px(text, "width") + px(text, "paddingRight") - px(cmd, "paddingLeft") - px(cmd, "paddingRight");
  closing = cmd.animate([{ width: cmd.getBoundingClientRect().width - px(cmd, "paddingLeft") - px(cmd, "paddingRight") + "px" }, { width: to + "px", opacity: 0 }],
    { duration: 450, easing: "cubic-bezier(.3,1.5,.5,1)" });
  cmd.blur();
  closing.onfinish = () => {
    closing = null; cmd.hidden = true; text.hidden = false;
    cmd.style.height = ""; $("pill").classList.remove("multi");
    text.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 160 });
  };
}
function away() { typing(false); setPics([]); widget.do("away"); } // done typing: the app you were in gets the keyboard back
$("pick").onmousedown = (e) => e.preventDefault(); // keep a half-typed message
$("pick").onclick = () => widget.do("model-card");
micButton.onmousedown = (e) => e.preventDefault(); // don't take focus from the input
micButton.onclick = () => widget.do("mic");
text.onclick = () => typing(true); // the pill's text is the input field
cmd.onpointerdown = () => { if (closing) typing(true); }; // caught it while it was closing
cmd.onblur = () => { if (!cmd.value.trim() && !pics.length) typing(false); }; // clicked away without typing
cmd.onkeydown = (e) => {
  if (e.key === "Escape") away();
  if (e.key === "Backspace" && !cmd.value && pics.length) setPics(pics.slice(0, -1)); // like deleting a letter
  if (e.key === "Enter" && !e.shiftKey) e.preventDefault(); // Enter sends, Shift+Enter is a new line
  if (e.key === "Enter" && !e.shiftKey && (cmd.value.trim() || pics.length)) {
    widget.do("send", cmd.value.trim(), pics.map(({ media_type, data }) => ({ media_type, data })));
    cmd.value = ""; away();
  }
};

// ---- pictures in the input bar: paste one (Ctrl+V, also a copied image) or drop it on Lucy or the bar ----
// Small thumbnails sit at the start of the bar; Backspace or a click on one takes it out.
let pics = [];
function setPics(list) {
  pics = list.slice(0, IMAGES.MAX_COUNT);
  const box = $("pics");
  box.replaceChildren(...pics.slice(0, 2).map((p, i) => {
    const t = document.createElement("i");
    t.style.backgroundImage = `url("${p.url}")`;
    t.title = "Take this picture out";
    t.onmousedown = (e) => e.preventDefault();
    t.onclick = () => { setPics(pics.filter((_, j) => j !== i)); cmd.focus(); };
    return t;
  }));
  if (pics.length > 2) box.append(Object.assign(document.createElement("b"), { textContent: `+${pics.length - 2}` }));
  box.hidden = !pics.length;
  $("pill").classList.toggle("has-pics", !!pics.length);
  cmd.placeholder = pics.length ? "Ask about this picture" : "Type a command";
  fitCmd();
}
async function addPics(transfer) {
  const got = await IMAGES.from(transfer);
  if (!got.length) return false;
  typing(true);
  setPics([...pics, ...got]);
  return true;
}
cmd.addEventListener("paste", (e) => {
  if ([...(e.clipboardData?.items || [])].some((i) => i.kind === "file" && /^image\//.test(i.type))) { e.preventDefault(); addPics(e.clipboardData); }
});
// A drop anywhere else must not open the file in her window.
addEventListener("dragover", (e) => {
  e.preventDefault();
  const on = IMAGES.has(e.dataTransfer) && !!e.target.closest?.("#hit, #pill, #card");
  e.dataTransfer.dropEffect = on ? "copy" : "none";
  $("pill").classList.toggle("dropping", on);
});
addEventListener("dragleave", (e) => { if (!e.relatedTarget) $("pill").classList.remove("dropping"); });
addEventListener("drop", (e) => {
  e.preventDefault();
  $("pill").classList.remove("dropping");
  if (e.target.closest?.("#hit, #pill, #card")) { lingerUntil = Date.now() + LINGER; widget.do("focus-bar"); addPics(e.dataTransfer); }
});

// ---- auto-hide ----
// She is needed while you type, she works, her message shows, the mic listens all the time (or the push-to-talk key is held),
// and while the mouse is on her. A little after none of that is true she pops out, and pops back in when it is
// (but not for the mouse: passing over the spot where she hides doesn't bring her back).
let autoHide = false, tucked = false, tuckTimer = 0, lingerUntil = 0, tucking = [];
const TUCK_AFTER = 1500, LINGER = 3000;
const needed = () => !cmd.hidden || busy || card.classList.contains("open") || mic === "loading" ||
  mic === "on" || !!drag || (hovering && !tucked) || Date.now() < lingerUntil ||
  !!document.querySelector("#pill:hover, #card:hover");
function checkTuck() {
  if (!autoHide || needed()) { clearTimeout(tuckTimer); tuckTimer = 0; if (tucked) untuck(); return; }
  if (!tucked && !tuckTimer) tuckTimer = setTimeout(() => { tuckTimer = 0; if (autoHide && !needed()) tuck(); }, TUCK_AFTER);
}
setInterval(checkTuck, 300);
// Out: a little squash, then she shrinks down into the bar and the bar folds away. In: the bar pops open, she springs up.
const SMALL_STAGE = "translateY(26px) scale(.15)", SMALL_PILL = "scale(.2, .5)";
function tuck() {
  tucked = true;
  tucking = [
    $("stage").animate([{ transform: "none", opacity: 1 }, { transform: "translateY(-6px) scale(1.06, .94)", opacity: 1, offset: .3 }, { transform: SMALL_STAGE, opacity: 0 }],
      { duration: 440, easing: "ease-in", fill: "forwards" }),
    $("pill").animate([{ transform: "none", opacity: 1 }, { transform: "scale(1.04, 1.08)", opacity: 1, offset: .25 }, { transform: SMALL_PILL, opacity: 0 }],
      { duration: 360, delay: 120, easing: "ease-in", fill: "forwards" }),
  ];
  tucking[1].onfinish = () => {
    if (!tucked) return;
    document.body.classList.add("tucked");
    tucking.forEach((a) => a.cancel()); tucking = [];
    widget.do("tuck");
  };
}
function untuck() {
  tucked = false;
  tucking.forEach((a) => a.cancel()); tucking = [];
  document.body.classList.remove("tucked");
  widget.do("untuck");
  $("pill").animate([{ transform: SMALL_PILL, opacity: 0 }, { transform: "scale(1.05, .95)", opacity: 1, offset: .55 }, { transform: "scale(.98, 1.02)", opacity: 1, offset: .8 }, { transform: "none", opacity: 1 }],
    { duration: 460, easing: "ease-out" });
  $("stage").animate([{ transform: SMALL_STAGE, opacity: 0 }, { transform: "translateY(-10px) scale(1.07, .95)", opacity: 1, offset: .5 }, { transform: "translateY(2px) scale(.97, 1.03)", opacity: 1, offset: .75 }, { transform: "none", opacity: 1 }],
    { duration: 620, delay: 90, easing: "ease-out", fill: "backwards" });
  if (!busy && mic === "off" && Date.now() >= holdUntil) play("show", 1400); // eyes wide, a happy hop
}

// Now and then an idle Lucy does something (her embed mode leaves that to the host).
const IDLE = ["act:wink", "act:smirk", "act:take", "act:smile", "act:hum"];
(function fidget() {
  setTimeout(() => {
    if (mic === "off" && !busy && !flash && Date.now() >= holdUntil) {
      play(IDLE[Math.floor(Math.random() * IDLE.length)]);
    }
    fidget();
  }, 9000 + Math.random() * 9000);
})();
setInterval(render, 300); // notices quiet, the next starting step and a late-loading Lucy
