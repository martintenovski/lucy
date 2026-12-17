// The welcome tour: what Lucy is, what she needs, her look, her shortcuts and habits. The main process owns the
// values (same "settings" and "state" messages as Settings and the old setup window); this page shows them and sends changes.
const $ = (id) => document.getElementById(id);
const set = (change) => widget.do("settings-set", change);
const STEPS = [["welcome", "Welcome"], ["features", "What she does"], ["setup", "Install"], ["look", "Her look"], ["keys", "Shortcuts"], ["habits", "Habits"], ["ready", "All set"]];
const pages = [...document.querySelectorAll("section")];
let step = 0, seen = 0, s = null, setup = null, palette = [];

// ---- steps ----
$("steps").innerHTML = STEPS.map(([id, name], i) => `<li data-i="${i}"><span class="dot"><span>${i + 1}</span></span>${name}${id === "setup" ? '<i class="busy" hidden></i>' : ""}</li>`).join("");
$("steps").onclick = (e) => { const li = e.target.closest("li"); if (li) go(+li.dataset.i); };
function go(i) {
  if (recording) record(null);
  i = Math.max(0, Math.min(STEPS.length - 1, i));
  pages.forEach((p, n) => { p.classList.toggle("on", n === i); p.classList.toggle("back", n < i); });
  step = i; seen = Math.max(seen, i);
  [...$("steps").children].forEach((li, n) => { li.classList.toggle("on", n === i); li.classList.toggle("done", n !== i && n <= seen); });
  $("count").textContent = `Step ${i + 1} of ${STEPS.length}`;
  $("progress").style.width = `${((i + 1) / STEPS.length) * 100}%`;
  $("back").hidden = i === 0;
  if (STEPS[i][0] === "ready") cheats();
  nav();
}
function nav() {
  const id = STEPS[step][0], ready = setup && Object.values(setup.state).every(Boolean);
  $("next").textContent = id === "welcome" ? "Let's go" : id === "ready" ? "Meet Lucy" : id === "setup" && setup && !ready ? (setup.running ? "Continue while it installs" : "Skip for now") : "Next";
}
$("next").onclick = () => (STEPS[step][0] === "ready" ? widget.do("welcome-done") : go(step + 1));
$("back").onclick = () => go(step - 1);
$("skip").onclick = () => widget.do("welcome-done");

// ---- Lucy's color: the accent of this page, and the Lucy pictures ----
const lum = (hex) => { const n = parseInt(hex.slice(1), 16); return ((n >> 16) * 299 + ((n >> 8) & 255) * 587 + (n & 255) * 114) / 1000; };
const ink = (hex) => (lum(hex) > 150 ? "#14110a" : "#fff");
function paint(color) {
  const accent = lum(color) < 60 ? "#e9e9ef" : color; // Ink would vanish on this dark page
  document.documentElement.style.setProperty("--accent", accent);
  document.documentElement.style.setProperty("--ink", ink(accent));
  for (const f of document.querySelectorAll("iframe.lucy")) {
    const src = `character/index.html?embed&size=${f.dataset.size}&mood=awake&color=${color.slice(1)}`;
    if (f.getAttribute("src") !== src) f.src = src;
  }
}

// ---- install: the same steps as before, from each maker's official installer ----
const I = (d) => `<div class="icon"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${d}</svg></div>`;
const PARTS = [ // id, name, about, button, icon
  ["claude", "Claude Code", "Anthropic's official app. Lucy uses it to think.", "Install", I('<path d="M12 3v4M12 17v4M3 12h4M17 12h4M5.6 5.6l2.8 2.8M15.6 15.6l2.8 2.8M18.4 5.6l-2.8 2.8M8.4 15.6l-2.8 2.8"/>')],
  ["signin", "Sign in to Claude", "With your own Pro or Max plan.", "Sign in", I('<circle cx="12" cy="8" r="4"/><path d="M4.5 20.5a7.5 7.5 0 0 1 15 0"/>')],
  ["cua", "Cua Driver", "Lets Lucy click and type for you.", "Install", I('<path d="M5 3l13 7-6 1.6L9.5 18z"/>')],
  ["speech", "Speech engine", "Hears you right on this PC.", "Install", I('<path d="M4 10v4M8 7v10M12 4v16M16 8v8M20 11v2"/>')],
];
let current = ""; // the part the latest progress lines belong to
$("rows").innerHTML = PARTS.map(([id, name, about, , icon]) =>
  `<div class="card row" id="${id}">${icon}<div class="what"><b>${name}</b><span>${about}</span><small class="note"></small></div>` +
  `<span class="state"></span><button class="btn small" data-part="${id}"></button></div>`).join("");
$("rows").onclick = (e) => { if (e.target.dataset.part) widget.do("setup-run", e.target.dataset.part); };
$("all").onclick = () => widget.do("setup-run", "all");
function showSetup(m) {
  setup = m;
  $("speech").querySelector(".what span").textContent = m.gpu
    ? "Hears you right on this PC, using your NVIDIA graphics card. About 3.8 GB."
    : "Hears you right on this PC. About 0.8 GB.";
  for (const [id, , , action] of PARTS) {
    const row = $(id), done = m.state[id], working = m.running === id, note = row.querySelector(".note");
    if (done) note.textContent = "";
    row.className = "card row" + (working ? " run" : done ? " ok" : note.textContent ? " failed" : "");
    row.querySelector(".state").textContent = working ? "Working…" : done ? (id === "signin" ? "Signed in" : "Installed") : "";
    const button = row.querySelector("button");
    button.textContent = note.textContent && !working && !done ? "Try again" : action;
    button.hidden = done || working;
    button.disabled = !!m.running || (id === "signin" && !m.state.claude);
  }
  const ready = PARTS.every(([id]) => m.state[id]);
  $("all").hidden = ready;
  $("all").disabled = !!m.running;
  $("all").textContent = m.running ? "Setting up…" : "Set up everything";
  document.querySelector("#steps .busy").hidden = !m.running;
  nav();
  if (STEPS[step][0] === "ready") cheats();
}

// ---- her look ----
$("colors").onclick = (e) => {
  const sw = e.target.closest(".swatch");
  if (!sw) return;
  if (sw.classList.contains("custom")) return $("picker").showPicker?.() ?? $("picker").click();
  set({ color: sw.dataset.color });
};
$("picker").onchange = () => set({ color: $("picker").value }); // once, when the picker closes: each change reloads Lucy
for (const seg of ["bar", "theme"]) $(seg).onclick = (e) => { const b = e.target.closest("button"); if (b) set({ [seg]: b.dataset.v }); };
function showLook(m) {
  if (!palette.length && m.colors) {
    palette = m.colors;
    $("colors").innerHTML = palette.map(([hex, name]) => `<div class="swatch" data-color="${hex}" title="${name}" style="--c:${hex};--k:${ink(hex)}"></div>`).join("") +
      `<div class="swatch custom" title="Pick any color"></div>`;
  }
  const known = palette.find(([hex]) => hex === m.color);
  $("color-name").textContent = known ? known[1] : `Custom ${m.color.toUpperCase()}`;
  for (const sw of $("colors").children) sw.classList.toggle("on", sw.classList.contains("custom") ? !known : sw.dataset.color === m.color);
  const custom = $("colors").querySelector(".custom");
  custom.style.setProperty("--c", m.color); custom.style.setProperty("--k", ink(m.color));
  $("picker").value = m.color;
  for (const seg of ["bar", "theme"]) for (const b of $(seg).children) b.classList.toggle("on", b.dataset.v === m[seg]);
  $("preview").className = `preview ${m.bar} ${m.theme}`;
  paint(m.color);
}

// ---- shortcuts: the same rules as the pickers in Settings ----
const NAMES = { Control: "Ctrl", Super: "Win", Capslock: "Caps Lock", Scrolllock: "Scroll Lock", PrintScreen: "Print Screen", Space: "Space" };
const MOUSE = { Mouse4: "Mouse back button", Mouse5: "Mouse forward button" };
const mouseIcon = '<svg width="14" height="18" viewBox="0 0 14 18" fill="none" stroke="currentColor" stroke-width="1.5"><rect x="1" y="1" width="12" height="16" rx="6"/><path d="M7 4v3"/></svg>';
const caps = (accel, small) => !accel ? '<span class="none">Not set</span>'
  : MOUSE[accel] ? `<kbd class="mouse${small ? " sm" : ""}">${mouseIcon}${MOUSE[accel]}</kbd>`
  : accel.split("+").map((k) => `<kbd${small ? ' class="sm"' : ""}>${NAMES[k] || k}</kbd>`).join("<i>+</i>");
const label = (accel) => MOUSE[accel] || accel.split("+").map((k) => NAMES[k] || k).join("+");
const HINT = { hotkey: "Opens her input bar from any app, so you can type to her.", ptt: "Hold it to talk, let go to send. Optional." };
let recording = null, keys = { hotkey: "", ptt: "" }, errors = { hotkey: "", ptt: "" };
function showPicker(which) {
  const on = recording === which;
  $(`${which}-card`).classList.toggle("recording", on);
  $(which).innerHTML = on ? '<span class="listening">Press keys or a side button…</span>' : caps(keys[which]);
  $(`${which}-change`).textContent = on ? "Cancel" : which === "ptt" && !keys.ptt ? "Set a key" : "Change";
  if (which === "ptt") $("ptt-off").hidden = on || !keys.ptt;
  $(`${which}-text`).textContent = errors[which] || HINT[which];
  $(`${which}-text`).classList.toggle("error", !!errors[which]);
}
function record(which) {
  const was = recording;
  recording = which;
  for (const w of ["hotkey", "ptt"]) showPicker(w);
  if (!!which !== !!was) widget.do("hotkey-pause", !!which); // so the current shortcut can be pressed again without waking Lucy
}
$("hotkey-change").onclick = () => record(recording === "hotkey" ? null : "hotkey");
$("ptt-change").onclick = () => record(recording === "ptt" ? null : "ptt");
$("ptt-off").onclick = () => set({ ptt: "" });
const ALONE = /^(F\d{1,2}|Insert|Capslock|Scrolllock|PrintScreen)$/; // keys that never type text work on their own
function pick(combo) {
  if (!recording) return;
  if (combo === "Escape") return record(null);
  const parts = combo.split("+"), key = parts.pop(), mods = parts;
  if (!/^Mouse/.test(key) && !ALONE.test(key) && (!mods.length || (mods.length === 1 && mods[0] === "Shift"))) {
    errors[recording] = "Use Ctrl, Alt or Win with a key, a key like Insert or F8 on its own, or a mouse side button, so it doesn't get in the way of typing.";
    return showPicker(recording);
  }
  const which = recording;
  errors[which] = "";
  record(null);
  set({ [which]: combo });
}
function keyName(e) {
  if (/^Key[A-Z]$/.test(e.code)) return e.code.slice(3);
  if (/^Digit\d$/.test(e.code)) return e.code.slice(5);
  if (/^F\d{1,2}$/.test(e.code)) return e.code;
  return { Space: "Space", ArrowUp: "Up", ArrowDown: "Down", ArrowLeft: "Left", ArrowRight: "Right", Home: "Home", End: "End",
    PageUp: "PageUp", PageDown: "PageDown", Insert: "Insert", CapsLock: "Capslock", ScrollLock: "Scrolllock", PrintScreen: "PrintScreen", Delete: "Delete", Backquote: "`", Minus: "-", Equal: "=",
    BracketLeft: "[", BracketRight: "]", Semicolon: ";", Quote: "'", Comma: ",", Period: ".", Slash: "/", Backslash: "\\" }[e.code];
}
addEventListener("keydown", (e) => {
  if (!recording) return;
  e.preventDefault();
  if (e.key === "Escape") return record(null);
  const key = keyName(e);
  if (!key) return; // still holding only modifiers
  pick([e.ctrlKey && "Control", e.altKey && "Alt", e.shiftKey && "Shift", e.metaKey && "Super", key].filter(Boolean).join("+"));
});
addEventListener("mousedown", (e) => { if (recording && (e.button === 3 || e.button === 4)) { e.preventDefault(); pick(e.button === 3 ? "Mouse4" : "Mouse5"); } });
addEventListener("mouseup", (e) => { if (e.button === 3 || e.button === 4) e.preventDefault(); }); // no "back" in this window

// ---- habits ----
$("autohide").onchange = () => set({ autoHide: $("autohide").checked });
$("autostart").onchange = () => set({ startWithWindows: $("autostart").checked });

// ---- all set: a cheat sheet from the choices made ----
function cheats() {
  if (!s) return;
  const line = (doIt, what) => `<div class="card cheat"><div class="do">${doIt}</div><span>${what}</span></div>`;
  const word = (w) => `<span class="word">${w}</span>`;
  let html = line(keys.hotkey ? caps(keys.hotkey, true) : word("Click Lucy's bar"), "Opens her bar. Type, then press Enter.")
    + (keys.ptt ? line(caps(keys.ptt, true) + "<i>hold</i>", "Talk while you hold it, let go to send.") : "")
    + line(word("Click her mic"), keys.ptt ? "She listens all the time, until you click it again." : "Just talk. Click it again to stop.")
    + line(word("Right-click Lucy"), "Her menu, with Settings, model and Hide Lucy.")
    + line(word("Drag Lucy"), "Put her anywhere. She remembers the spot.");
  if (setup) {
    const missing = PARTS.filter(([id]) => !setup.state[id]).map(([, name]) => name);
    if (missing.length) html += `<div class="pending${setup.running ? "" : " stopped"}">${setup.running
      ? `Still installing: ${missing.join(", ")}. Lucy is ready as soon as it finishes.`
      : `Not installed yet: ${missing.join(", ")}. Go back to Install to finish, Lucy needs it.`}</div>`;
  }
  $("cheats").innerHTML = html;
}

widget.on((m) => {
  if (m.type === "icon") return void ($("logo").src = m.url); // follows Lucy's color
  if (m.type === "goto") return go(STEPS.findIndex(([id]) => id === m.step));
  if (m.type === "recorded") return pick(m.keys); // caught by keys.py, before Windows could act on it
  if (m.type === "log") {
    const part = PARTS.find(([, name]) => m.line === `--- ${name} ---`);
    if (part) current = part[0];
    else if (current) $(current).querySelector(".note").textContent = m.line; // its latest progress, or why it stopped
  }
  if (m.type === "state") showSetup(m);
  if (m.type !== "settings") return;
  s = m;
  showLook(m);
  keys = { hotkey: m.hotkey || "", ptt: m.ptt || "" };
  errors = { hotkey: m.hotkeyError || "", ptt: m.pttError || "" };
  for (const w of ["hotkey", "ptt"]) showPicker(w);
  for (const el of document.querySelectorAll(".k-type")) el.textContent = keys.hotkey ? label(keys.hotkey) : "your shortcut";
  $("autohide").checked = m.autoHide;
  $("autostart").checked = m.startWithWindows;
  $("autostart-card").hidden = !m.packaged; // only an installed Lucy can start with Windows
  $("version").textContent = `Version ${m.version}`;
  if (STEPS[step][0] === "ready") cheats();
});

go(Math.max(0, STEPS.findIndex(([id]) => id === new URLSearchParams(location.search).get("step"))));
widget.do("setup-status");
