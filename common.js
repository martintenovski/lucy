// Shared by the welcome tour and Settings. The main process owns the values; these pages show them and send changes.
// Here: Lucy's color as the page accent, her look (palette, bar, mode), the segmented choices and the shortcut pickers.
const $ = (id) => document.getElementById(id);
const set = (change) => widget.do("settings-set", change);

// ---- Lucy's color: the accent of the page, and the Lucy pictures ----
const lum = (hex) => { const n = parseInt(hex.slice(1), 16); return ((n >> 16) * 299 + ((n >> 8) & 255) * 587 + (n & 255) * 114) / 1000; };
const ink = (hex) => (lum(hex) > 150 ? "#14110a" : "#fff");
function paint(color) {
  const accent = lum(color) < 60 ? "#e9e9ef" : color; // Ink would vanish on these dark pages
  document.documentElement.style.setProperty("--accent", accent);
  document.documentElement.style.setProperty("--ink", ink(accent));
  for (const f of document.querySelectorAll("iframe.lucy")) {
    const src = `character/index.html?embed&size=${f.dataset.size}&mood=awake&color=${color.slice(1)}`;
    if (f.getAttribute("src") !== src) f.src = src;
  }
}

// ---- segmented choices: <div class="seg" data-key="bar"><button data-v="glass">… ----
const segs = () => document.querySelectorAll(".seg[data-key]");
document.addEventListener("click", (e) => {
  const b = e.target.closest(".seg[data-key] button");
  if (b && !b.classList.contains("on")) set({ [b.parentElement.dataset.key]: b.dataset.v });
});
const segButtons = (key, list) => { document.querySelector(`.seg[data-key="${key}"]`).innerHTML = list.map(([v, name]) => `<button data-v="${v}"><b>${name}</b></button>`).join(""); };
function showSegs(m) { for (const seg of segs()) for (const b of seg.children) b.classList.toggle("on", b.dataset.v === String(m[seg.dataset.key] ?? "")); }

// ---- her look: bloub's palette plus any custom color ----
let palette = [];
$("colors").onclick = (e) => {
  const sw = e.target.closest(".swatch");
  if (!sw) return;
  if (sw.classList.contains("custom")) return $("picker").showPicker?.() ?? $("picker").click();
  if (sw.classList.contains("dropper")) return widget.do("dropper-open"); // any color on any screen, see main.js
  set({ color: sw.dataset.color });
};
$("picker").onchange = () => set({ color: $("picker").value }); // once, when the picker closes: each change reloads Lucy
widget.on((m) => { if (m.type === "picked" && m.color) set({ color: m.color }); });
const DROPPER = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">' +
  '<path d="M14.5 5.5l4 4"/><path d="M17.3 3.7a2.4 2.4 0 0 1 3.4 3.4l-2.2 2.2-3.4-3.4z"/><path d="M15.1 8.9L6.6 17.4 4 20l2.6-2.6"/><path d="M13 7l-8 8v4h4l8-8"/></svg>';
function showLook(m) {
  if (!palette.length && m.colors) {
    palette = m.colors;
    $("colors").innerHTML = palette.map(([hex, name]) => `<div class="swatch" data-color="${hex}" title="${name}" style="--c:${hex};--k:${ink(hex)}"></div>`).join("") +
      `<div class="swatch custom" title="Pick any color"></div><div class="swatch dropper" title="Pick a color from your screen">${DROPPER}</div>`;
  }
  const known = palette.find(([hex]) => hex === m.color);
  $("color-name").textContent = known ? known[1] : `Custom ${m.color.toUpperCase()}`;
  for (const sw of $("colors").children) sw.classList.toggle("on", sw.classList.contains("custom") ? !known : sw.dataset.color === m.color);
  const custom = $("colors").querySelector(".custom");
  custom.style.setProperty("--c", m.color); custom.style.setProperty("--k", ink(m.color));
  $("picker").value = m.color;
  $("preview").className = `preview ${m.bar} ${m.theme}`;
  paint(m.color);
}

// ---- shortcut pickers: press the keys (or a mouse side button), they become an Electron accelerator ----
// Two pickers: "hotkey" (opens the input bar) and "ptt" (push to talk). While one listens, the main process catches keys
// before Windows does (keys.py) and sends them as "recorded"; the keydown/mousedown handlers below are the fallback.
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
function showKeys(m) {
  keys = { hotkey: m.hotkey || "", ptt: m.ptt || "" };
  errors = { hotkey: m.hotkeyError || "", ptt: m.pttError || "" };
  for (const w of ["hotkey", "ptt"]) showPicker(w);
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
function pick(combo) { // a full shortcut was pressed while a picker listens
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

// ---- switches ----
$("autohide").onchange = () => set({ autoHide: $("autohide").checked });
$("autostart").onchange = () => set({ startWithWindows: $("autostart").checked });
function showCommon(m) {
  showLook(m);
  showSegs(m);
  showKeys(m);
  $("autohide").checked = m.autoHide;
  $("autostart").checked = m.startWithWindows;
  $("autostart-card").hidden = !m.packaged; // only an installed Lucy can start with Windows
  $("version").textContent = `Version ${m.version}`;
}
