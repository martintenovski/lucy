// Lucy's website: the live demo (she works through little scenes on her own), her settings panel, and the download links.
const $ = (id) => document.getElementById(id);
const REPO = "martintenovski/lucy";

// ---- her character: the same calls as renderer.js in the app ----
const frame = $("lucy"), frame2 = $("lucy2");
const lucy = () => frame.contentWindow?.lucy;
const lucy2 = () => frame2?.contentWindow?.lucy;
let anim = "", holdUntil = 0, busy = false;
const play = (key, hold = 0) => { anim = key; holdUntil = Date.now() + hold; lucy()?.anim(key, 0, true); };

// Her whole body bounces with your voice (as in the app).
let target = 0, shown = 0;
(function bounce() {
  shown += (target - shown) * (target > shown ? 0.35 : 0.1);
  target *= 0.92;
  const wobble = Math.sin(performance.now() / 90) * shown;
  frame.style.transform = shown < 0.01 ? ""
    : `translateY(${-9 * shown}px) rotate(${3 * wobble}deg) scale(${1 + 0.2 * shown + 0.04 * wobble}, ${1 + 0.2 * shown - 0.05 * wobble})`;
  requestAnimationFrame(bounce);
})();

// ---- what you can set (the same lists as the app) ----
const MODELS = [["sonnet", "Sonnet", "Smart and quick", 1], ["opus", "Opus", "Thinks deeper", 1.35], ["fable", "Fable", "The biggest brain", 1.5], ["haiku", "Haiku", "The fastest", 0.55]];
const EFFORTS = [["", "Default", "She decides", 1], ["low", "Low", "Short and snappy", 0.6], ["medium", "Medium", "Balanced", 0.9],
  ["high", "High", "More careful, more detail", 1.3], ["xhigh", "Extra high", "Very thorough", 1.6], ["max", "Max", "Everything she's got", 2]];
const COLORS = [["#f5a524", "Honey"], ["#f08a24", "Orange"], ["#e8483f", "Red"], ["#e152b0", "Pink"], ["#8b5cf6", "Purple"], ["#3b93f0", "Blue"],
  ["#2fbfa0", "Teal"], ["#3ecf8e", "Green"], ["#8b5e3c", "Brown"], ["#a3a3a3", "Gray"], ["#f1efe9", "Cream"], ["#0a0a0c", "Ink"]];
const state = { model: "sonnet", effort: "", color: "#f5a524", bar: "glass", theme: "dark" };

const lum = (hex) => { const n = parseInt(hex.slice(1), 16); return ((n >> 16) * 299 + ((n >> 8) & 255) * 587 + (n & 255) * 114) / 1000; };
const ink = (hex) => (lum(hex) > 150 ? "#14110a" : "#fff");
function paint(color) {
  const accent = lum(color) < 60 ? "#e9e9ef" : color; // Ink would vanish on this dark page
  document.documentElement.style.setProperty("--accent", accent);
  document.documentElement.style.setProperty("--ink", ink(accent));
  lucy()?.look({ color });
  lucy2()?.look({ color });
}

function setSeg(key, value) {
  for (const b of document.querySelectorAll(`.seg[data-key="${key}"] button`)) b.classList.toggle("on", b.dataset.v === value);
}
function apply(change) {
  Object.assign(state, change);
  for (const key of ["model", "effort", "bar", "theme"]) setSeg(key, state[key]);
  const m = MODELS.find(([id]) => id === state.model), e = EFFORTS.find(([id]) => id === state.effort);
  $("model-note").textContent = m[2];
  $("effort-note").textContent = e[2];
  const w = $("widget");
  w.classList.toggle("w-solid", state.bar === "solid");
  w.classList.toggle("w-light", state.theme === "light");
  w.classList.toggle("w-dark", state.theme !== "light");
  // colors
  const known = COLORS.find(([c]) => c === state.color);
  for (const s of $("colors").children) {
    const on = s.dataset.c ? s.dataset.c === state.color : !known;
    s.classList.toggle("on", on);
    if (s.classList.contains("custom")) { s.style.setProperty("--c", known ? "" : state.color); s.style.setProperty("--k", ink(state.color)); }
  }
  $("color-name").textContent = known ? known[1] : state.color.toUpperCase();
  if ("color" in change) paint(state.color);
}

// build the panel
$("colors").innerHTML = COLORS.map(([c, name]) => `<button class="swatch" data-c="${c}" title="${name}" aria-label="${name}" style="--c:${c};--k:${ink(c)}"></button>`).join("")
  + `<button class="swatch custom" title="Pick any color" aria-label="Pick any color"></button>`;
$("colors").onclick = (e) => {
  const s = e.target.closest(".swatch"); if (!s) return;
  if (s.dataset.c) apply({ color: s.dataset.c }); else $("picker").click();
  if (!busy) play("act:smile", 1200);
};
$("picker").oninput = (e) => apply({ color: e.target.value });
document.querySelector('.seg[data-key="model"]').innerHTML = MODELS.map(([v, label]) => `<button data-v="${v}">${label}</button>`).join("");
document.querySelector('.seg[data-key="effort"]').innerHTML = EFFORTS.map(([v, label]) => `<button data-v="${v}">${label}</button>`).join("");
document.addEventListener("click", (e) => {
  const b = e.target.closest(".seg[data-key] button"); if (!b) return;
  apply({ [b.parentElement.dataset.key]: b.dataset.v });
  if (!busy) play(b.parentElement.dataset.key === "model" ? "act:aha" : "act:smile", 1200);
});

// ---- little reactions ----
let clicks = [], angryUntil = 0, pets = 0;
function angry() {
  angryUntil = Date.now() + 3800;
  lucy()?.look({ color: state.color === "#e8483f" ? "#b3261e" : "#e8483f" });
  play("angry", 3800);
  setTimeout(() => lucy()?.look({ color: state.color }), 3600);
}
// Resting the mouse on her is a pet, a click makes her happy, four quick clicks make her furious.
const PETS = ["pet:head", "pet:gentle", "pet:chin"];
let meltTimer = 0, lastPet = "";
$("hit").onmouseenter = () => {
  if (busy || Date.now() < angryUntil) return;
  let i = Math.floor(Math.random() * PETS.length);
  if (PETS[i] === lastPet) i = (i + 1) % PETS.length;
  lastPet = PETS[i];
  play(PETS[i], Infinity);
  meltTimer = setTimeout(() => { if (anim.startsWith("pet:")) play("pet:melt", Infinity); }, 4000);
};
$("hit").onmouseleave = () => { clearTimeout(meltTimer); if (anim.startsWith("pet:")) play("act:smile", 1200); };
$("hit").onclick = () => {
  const now = Date.now();
  if (now < angryUntil) return;
  clicks = clicks.filter((t) => now - t < 2500).concat(now);
  if (clicks.length >= 4) { clicks = []; clearTimeout(meltTimer); return angry(); }
  pets = (pets + 1) % 2;
  play(pets ? "rx:kiss" : "rx:giggle", pets ? 1300 : 1800);
};

// ---- the scenes she plays on her own ----
const ESC = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" };
const esc = (s) => s.replace(/[&<>"]/g, (c) => ESC[c]);
const NOTE = "Happy birthday, Sam!\n\nAnother year of being the best person in every room. Hope today is full of cake, naps and zero emails.\n\nLove you lots!";
const SCENES = [
  { label: "Write a birthday note", say: "Write a birthday note for Sam in Notepad",
    tools: [["Opening the app…", "act:aha", 900, () => openApp("Untitled - Notepad", `<div class="notepad" id="pad"></div>`)],
            ["Typing…", "act:type", 0, (t) => typeInto($("pad"), NOTE, 22, t)]],
    reply: ["Done! Your note for Sam is open in Notepad.",
            "Done! I opened Notepad and wrote Sam a short, warm birthday note. It ends with a little joke about naps and emails. Want me to make it funnier, or copy it so you can paste it into a message?"] },
  { label: "18% of 250?", voice: true, say: "What's 18 percent of 250?",
    tools: [],
    reply: ["45.", "18% of 250 is 45. A quick way to do it in your head: 10% is 25, 8% is 20, and together that's 45."] },
  { label: "Play something chill", say: "Play some chill music",
    tools: [["Opening the app…", "act:aha", 900, () => openApp("Music", `<div class="player"><div class="art"></div><div><b>Lo-fi Mornings</b><small>Chill playlist · 42 songs</small><div class="eq"><i></i><i></i><i></i><i></i></div></div></div><div class="bar"><i></i></div>`)],
            ["Looking…", "act:scan", 800], ["Clicking…", "act:focus", 700]],
    reply: ["Playing Lo-fi Mornings. Enjoy!", "Playing your Lo-fi Mornings playlist, 42 songs of slow beats. I kept the volume where you had it. Say \"skip\" or \"stop the music\" whenever you like."] },
  { label: "Good morning in Italian", say: "How do you say good morning in Italian?",
    tools: [],
    reply: ["Buongiorno!", "Buongiorno! You say it like bwon-JOR-no. From the late afternoon on, Italians switch to buonasera, which means good evening."] },
  { label: "Find flights to Rome", voice: true, say: "Find me flights to Rome in May",
    tools: [["Searching the web…", "act:scan", 1000],
            ["Using the browser…", "act:focus", 1400, () => openApp("Browser", `<div class="browser"><div class="url caret" id="url"></div><div id="results"><div class="skel" style="width:70%"></div><div class="skel" style="width:90%"></div><div class="skel" style="width:55%"></div></div></div>`)],
            ["Typing…", "act:type", 0, async (t) => { await typeInto($("url"), "flights to Rome in May", 40, t); $("url").classList.remove("caret");
              $("results").innerHTML = ["Morning flight · 1 stop", "Direct · evening", "Cheapest · 2 stops"].map((r, i) => `<div class="result" style="animation-delay:${i * 0.15}s"><span>${r}</span><b>See prices</b></div>`).join(""); }],
            ["Looking…", "act:scan", 900]],
    reply: ["Here are flights to Rome in May. I won't book anything without asking you first.",
            "I opened flight results for Rome in May and sorted them by price. The cheapest one has two stops, the direct ones fly in the evening. Tell me which one you like and I'll fill in the details, but I'll always ask before booking or paying."] },
  { label: "Tidy up my desktop", say: "Tidy up my desktop",
    tools: [["Looking…", "act:scan", 900], ["Dragging…", "act:focus", 1300, () => $("desk").classList.add("tidy")]],
    reply: ["All tidy! Your files are in a folder called Desktop stuff.",
            "All tidy! I moved your 5 loose files into a new folder called Desktop stuff, right where they were. Nothing was deleted. Want me to sort them by type too?"] },
];
$("prompts").innerHTML = SCENES.map((s, i) => `<button data-i="${i}">${s.voice
  ? '<svg width="13" height="13" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"><rect x="5.5" y="1.5" width="5" height="8.5" rx="2.5"/><path d="M3 7.5a5 5 0 0 0 10 0M8 12.5v2"/></svg>'
  : '<svg width="14" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><rect x="2.5" y="6" width="19" height="12" rx="3"/><path d="M7 14h10"/></svg>'}${s.label}</button>`).join("");

let run = 0, queued = null, dismissed = false;
class Cancel extends Error {}
const wait = (ms, t) => new Promise((ok, fail) => setTimeout(() => (t === run ? ok() : fail(new Cancel())), ms));
const speed = () => MODELS.find(([id]) => id === state.model)[3] * EFFORTS.find(([id]) => id === state.effort)[3];
const detailed = () => ["high", "xhigh", "max"].includes(state.effort) || (state.effort === "" && ["opus", "fable"].includes(state.model));

const text = $("text"), cmd = $("cmd"), pill = $("pill"), card = $("card"), mic = $("mic"), stop = $("stop");
function idleBar() {
  busy = false; text.textContent = "Start talking with Lucy →"; text.hidden = false; cmd.hidden = true;
  pill.classList.remove("short"); mic.classList.remove("on"); stop.disabled = true; lucy()?.set("awake");
}
function openApp(title, html) {
  const app = $("app");
  app.classList.remove("out"); app.hidden = false;
  $("app-title").textContent = title; $("app-body").innerHTML = html;
  app.style.animation = "none"; void app.offsetWidth; app.style.animation = "";
}
function closeApp() { const app = $("app"); if (!app.hidden) { app.classList.add("out"); setTimeout(() => { if (app.classList.contains("out")) app.hidden = true; }, 300); } }
async function typeInto(el, s, ms, t) {
  for (let i = 1; i <= s.length; i++) { el.textContent = s.slice(0, i); await wait(ms + (s[i - 1] === " " ? ms : 0), t); }
}
function reset() {
  idleBar(); card.classList.remove("open"); $("thought").classList.remove("on"); closeApp(); $("desk").classList.remove("tidy");
  listening = false; target = 0;
}

// Listening looks from her anims: she leans in, then takes turns between nodding and a curious head tilt.
let listening = false, lookIndex = 0;
const TALK = ["listen:0", "listen:3", "listen:0", "listen:1"];
setInterval(() => {
  if (!listening) return;
  const v = 0.35 + Math.random() * 0.55;
  target = Math.max(target, v * 0.6);
  lucy()?.level(v);
}, 110);

async function perform(s, t) {
  reset();
  for (const b of $("prompts").children) b.classList.toggle("on", SCENES[b.dataset.i] === s);
  await wait(700, t);
  if (s.voice) {
    mic.classList.add("on"); pill.classList.add("short"); text.textContent = "Listening…";
    lucy()?.set("listening"); play("listen:2"); await wait(700, t);
    listening = true;
    const words = s.say.split(" ").length;
    for (let i = 0; i < Math.ceil(words / 2); i++) { play(TALK[lookIndex++ % TALK.length]); await wait(650, t); }
    listening = false; lucy()?.level(0);
    play("listen:2"); await wait(500, t);
    mic.classList.remove("on"); pill.classList.remove("short");
    play("heard");
  } else {
    play("show", 1400);
    text.hidden = true; cmd.hidden = false; cmd.innerHTML = `<span class="ph">Type a command</span>`; cmd.classList.add("caret");
    await wait(800, t);
    cmd.textContent = "";
    await typeInto(cmd, s.say, 42, t);
    await wait(450, t);
    cmd.classList.remove("caret"); cmd.hidden = true; text.hidden = false;
    play("think");
  }
  // working
  busy = true; text.textContent = "Working…"; stop.disabled = false; lucy()?.set("busy");
  const started = performance.now();
  await wait(1100 * speed(), t);
  for (const [status, look, ms, fx] of s.tools) {
    text.textContent = status; play(look);
    const done = fx?.(t);
    if (done?.then) await done;
    await wait(ms * Math.sqrt(speed()), t);
  }
  if (!s.tools.length) { play("act:think"); text.textContent = "Thinking…"; await wait(700 * speed(), t); }
  // the answer
  const reply = s.reply[detailed() ? 1 : 0];
  const secs = ((performance.now() - started) / 1000).toFixed(1);
  const m = MODELS.find(([id]) => id === state.model)[1], e = EFFORTS.find(([id]) => id === state.effort)[1];
  $("thought").innerHTML = `Done in <b>${secs} s</b> · ${m} · ${e === "Default" ? "default effort" : e.toLowerCase() + " effort"}`;
  $("thought").classList.add("on");
  idleBar();
  $("reply").textContent = reply; $("reply").scrollTop = 0;
  card.classList.add("open");
  play("done");
  dismissed = false;
  const until = Date.now() + Math.max(5200, reply.length * 60);
  while ((Date.now() < until || card.matches(":hover")) && !dismissed) await wait(200, t);
  card.classList.remove("open"); $("thought").classList.remove("on");
  await wait(500, t);
  closeApp(); $("desk").classList.remove("tidy");
  await wait(1800, t);
  if (Math.random() < 0.6 && !anim.startsWith("pet:")) play(["act:wink", "act:smirk", "act:smile", "act:hum"][Math.floor(Math.random() * 4)]);
  await wait(1600, t);
}

$("dismiss").onclick = () => { dismissed = true; };
let stopped = false;
$("stop").onclick = () => { if (!busy) return; run++; queued = null; reset(); play("rx:flinch@1"); stopped = true; };
$("prompts").onclick = (e) => {
  const b = e.target.closest("button"); if (!b) return;
  queued = SCENES[b.dataset.i]; run++; // ends the scene that's playing
};

async function loop() {
  // wait for her page to load
  while (!lucy()) await new Promise((r) => setTimeout(r, 150));
  paint(state.color); // her page remembers the last color it had: always start from the one shown here
  await new Promise((r) => setTimeout(r, 900));
  play("show", 1400);
  let i = 0;
  for (;;) {
    const s = queued || SCENES[i++ % SCENES.length];
    if (queued) i = SCENES.indexOf(queued) + 1;
    queued = null;
    try { await perform(s, ++run); }
    catch (err) {
      if (!(err instanceof Cancel)) console.error(err);
      if (stopped) { stopped = false; await new Promise((r) => setTimeout(r, 2500)); }
    }
  }
}

apply({});
loop();

$("year").textContent = new Date().getFullYear();

// the taskbar clock
const tick = () => { $("clock").textContent = new Date().toLocaleTimeString([], { hour: "numeric", minute: "2-digit" }); };
tick(); setInterval(tick, 20000);

// ---- the Lucy at the bottom waves when you get there ----
if (frame2) {
  frame2.addEventListener("load", () => setTimeout(() => lucy2()?.look({ color: state.color }), 300));
  new IntersectionObserver(([e]) => { if (e.isIntersecting) setTimeout(() => lucy2()?.anim("show", 0, true), 300); }, { threshold: 0.6 }).observe(frame2);
  setInterval(() => lucy2()?.anim(["act:wink", "act:smile", "act:hum", "act:smirk"][Math.floor(Math.random() * 4)], 0, true), 11000);
}

// ---- reveal sections as you scroll ----
const seen = new IntersectionObserver((list) => { for (const e of list) if (e.isIntersecting) { e.target.classList.add("seen"); seen.unobserve(e.target); } }, { threshold: 0.12 });
document.querySelectorAll(".section > *, .final > *").forEach((el, i) => { el.classList.add("reveal"); el.style.transitionDelay = (i % 4) * 60 + "ms"; seen.observe(el); });
document.querySelectorAll(".grid > *, .steps > *, .faq > *").forEach((el, i) => { el.classList.add("reveal"); el.style.transitionDelay = (i % 3) * 80 + "ms"; seen.observe(el); });

// ---- the download button always points at the newest installer on GitHub ----
function showRelease(r) {
  const exe = (r.assets || []).find((a) => /\.exe$/i.test(a.name));
  if (!exe) return;
  const version = String(r.tag_name || "").replace(/^v/, "");
  const mb = Math.round(exe.size / 1048576);
  const date = r.published_at ? new Date(r.published_at).toLocaleDateString("en", { month: "long", day: "numeric", year: "numeric" }) : "";
  for (const a of document.querySelectorAll("[data-download]")) { a.href = exe.browser_download_url; a.title = `Lucy ${version} for Windows (${mb} MB)`; }
  const badge = document.querySelector("[data-release]");
  badge.href = r.html_url;
  document.querySelector("[data-version-text]").textContent = `Lucy ${version} is out · see what's new`;
  document.querySelector("[data-meta]").textContent = `Version ${version} · ${mb} MB · Works with Claude Pro or Max`;
  document.querySelector("[data-size]").textContent = `${mb} MB`;
  document.querySelector("[data-date]").textContent = `Version ${version}${date ? ", " + date : ""}`;
  document.querySelector("[data-meta2]").textContent = `Version ${version}, always the newest straight from GitHub`;
}
(async () => {
  try {
    const cached = JSON.parse(sessionStorage.getItem("lucy-release") || "null");
    if (cached && Date.now() - cached.at < 10 * 60 * 1000) return showRelease(cached.r);
    const res = await fetch(`https://api.github.com/repos/${REPO}/releases/latest`, { headers: { Accept: "application/vnd.github+json" } });
    if (!res.ok) return; // the buttons keep pointing at the latest release page
    const r = await res.json();
    sessionStorage.setItem("lucy-release", JSON.stringify({ at: Date.now(), r: { tag_name: r.tag_name, html_url: r.html_url, published_at: r.published_at, assets: r.assets.map(({ name, size, browser_download_url }) => ({ name, size, browser_download_url })) } }));
    showRelease(r);
  } catch { /* offline or rate limited: the fallback link still works */ }
})();
