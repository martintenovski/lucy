// The settings window. The main process owns the values; this page shows them and sends changes.
const $ = (id) => document.getElementById(id);
const set = (change) => widget.do("settings-set", change);
const options = (select, list) => { select.innerHTML = list.map(([id, label]) => `<option value="${id}">${label}</option>`).join(""); };

$("model").onchange = () => set({ model: $("model").value });
$("effort").onchange = () => set({ effort: $("effort").value });
$("bar").onchange = () => set({ bar: $("bar").value });
$("theme").onchange = () => set({ theme: $("theme").value });
$("autostart").onchange = () => set({ startWithWindows: $("autostart").checked });
// ---- color picker: bloub's palette plus any custom color ----
let palette = [];
const ink = (hex) => { const n = parseInt(hex.slice(1), 16); return ((n >> 16) * 299 + ((n >> 8) & 255) * 587 + (n & 255) * 114) / 1000 > 150 ? "#1a1205" : "#fff"; };
$("colors").onclick = (e) => {
  const swatch = e.target.closest(".swatch");
  if (!swatch) return;
  if (swatch.classList.contains("custom")) return $("picker").showPicker?.() ?? $("picker").click();
  set({ color: swatch.dataset.color });
};
$("picker").onchange = () => set({ color: $("picker").value }); // once, when the picker closes: each change reloads Lucy
function showColor(color) {
  const known = palette.find(([hex]) => hex === color);
  $("color-name").textContent = known ? known[1] : `Custom ${color.toUpperCase()}`;
  for (const s of $("colors").children) {
    const on = s.classList.contains("custom") ? !known : s.dataset.color === color;
    s.classList.toggle("on", on);
    if (s.classList.contains("custom")) { s.querySelector("i").style.setProperty("--c", color); s.querySelector("i").style.setProperty("--ink", ink(color)); }
  }
  $("picker").value = color;
}
$("setup").onclick = () => widget.do("setup-open");
$("check").onclick = () => { $("check").disabled = true; $("update-text").textContent = "Checking…"; widget.do("update-check"); };
$("download").onclick = () => { $("download").disabled = $("check").disabled = true; $("update-text").textContent = "Starting the download…"; widget.do("update-download"); };
$("repo").onclick = () => widget.do("open-repo");
$("close").onclick = () => window.close();
document.body.onclick = (e) => { if (e.target.dataset.url) widget.do("open-link", e.target.dataset.url); };

// ---- shortcut picker: press the keys, we turn them into an Electron accelerator ----
const label = (accel) => accel.replace(/Control/g, "Ctrl").replace(/Super/g, "Win");
let recording = false, current = "";
function record(on) {
  recording = on;
  $("hotkey").classList.toggle("recording", on);
  $("hotkey").textContent = on ? "Press keys…" : label(current) || "None";
  $("hotkey-change").textContent = on ? "Cancel" : "Change";
  widget.do("hotkey-pause", on); // so the current shortcut can be pressed again without waking Lucy
}
$("hotkey-change").onclick = () => record(!recording);
function keyName(e) {
  if (/^Key[A-Z]$/.test(e.code)) return e.code.slice(3);
  if (/^Digit\d$/.test(e.code)) return e.code.slice(5);
  if (/^F\d{1,2}$/.test(e.code)) return e.code;
  return { Space: "Space", ArrowUp: "Up", ArrowDown: "Down", ArrowLeft: "Left", ArrowRight: "Right", Home: "Home", End: "End",
    PageUp: "PageUp", PageDown: "PageDown", Insert: "Insert", Delete: "Delete", Backquote: "`", Minus: "-", Equal: "=",
    BracketLeft: "[", BracketRight: "]", Semicolon: ";", Quote: "'", Comma: ",", Period: ".", Slash: "/", Backslash: "\\" }[e.code];
}
addEventListener("keydown", (e) => {
  if (!recording) return;
  e.preventDefault();
  if (e.key === "Escape") return record(false);
  const key = keyName(e);
  if (!key) return; // still holding only modifiers
  const mods = [e.ctrlKey && "Control", e.altKey && "Alt", e.shiftKey && "Shift", e.metaKey && "Super"].filter(Boolean);
  if (!mods.length || (mods.length === 1 && mods[0] === "Shift" && !/^F\d/.test(key))) {
    $("hotkey-text").textContent = "Use Ctrl, Alt or Win with a key, so it doesn't get in the way of typing.";
    $("hotkey-text").classList.add("error");
    return;
  }
  recording = false;
  $("hotkey-change").textContent = "Change";
  $("hotkey").classList.remove("recording");
  set({ hotkey: [...mods, key].join("+") });
});

widget.on((m) => {
  if (m.type === "icon") return void (logo.src = m.url); // follows Lucy's color
  if (m.type === "settings") {
    if (!$("model").options.length) {
      options($("model"), m.models);
      options($("effort"), m.efforts);
      palette = m.colors;
      $("colors").innerHTML = m.colors.map(([hex, name]) =>
        `<div class="swatch" data-color="${hex}" title="${name}"><i style="--c:${hex};--ink:${ink(hex)}"></i>${name}</div>`).join("") +
        `<div class="swatch custom" title="Pick any color"><i></i>Custom</div>`;
    }
    $("model").value = m.model;
    $("effort").value = m.effort;
    $("bar").value = m.bar;
    $("theme").value = m.theme;
    showColor(m.color);
    $("autostart").checked = m.startWithWindows;
    $("autostart-label").textContent = m.startWithWindows ? "On" : "Off";
    $("autostart-card").hidden = !m.packaged; // only an installed Lucy can start with Windows
    $("version").textContent = `Version ${m.version}`;
    $("copyright").textContent = `© ${new Date().getFullYear()} Martin Tenovski`;
    current = m.hotkey;
    if (!recording) record(false);
    $("hotkey-text").textContent = m.hotkeyError || "Turns the mic on or off, from any app.";
    $("hotkey-text").classList.toggle("error", !!m.hotkeyError);
    $("setup-state").textContent = m.setupReady ? "Ready" : "Needs attention";
    $("setup-card").className = "card" + (m.setupReady ? " ok" : " failed");
  }
  if (m.type === "update-progress") {
    if (m.error) {
      $("download").disabled = $("check").disabled = false;
      $("update-title").textContent = "Couldn't update";
      $("update-text").textContent = m.error;
    } else if (m.dryRun) {
      $("update-text").textContent = `Downloaded (test run, not installed): ${m.dryRun}`;
    } else {
      $("update-title").textContent = m.installing ? "Installing the update…" : "Downloading the update…";
      $("update-text").textContent = m.installing ? "Lucy will close and start again in a moment." : `${m.percent}%`;
    }
  }
  if (m.type === "update") {
    $("download").disabled = false;
    $("check").disabled = false;
    $("download").hidden = !m.newer;
    $("update-title").textContent = m.error ? "Couldn't check for updates" : m.newer ? `Lucy ${m.latest} is available` : "You're up to date";
    $("update-text").textContent = m.error ? m.error : m.newer ? `You have ${m.version}. Lucy downloads it, installs it and restarts. Your settings stay.` : `Version ${m.version} is the latest.`;
    if (m.notes) showNotes(m);
  }
});
// Release notes come as GitHub Markdown. Only what the notes use is turned into elements (paragraphs, "- " lists,
// **bold**, [links](…) as plain text), and always as text nodes, never as HTML.
function inline(parent, text) {
  text = text.replace(/\[([^\]]+)\]\([^)]+\)/g, "$1").replace(/`/g, "");
  text.split(/(\*\*[^*]+\*\*)/).forEach((part) => {
    if (/^\*\*[^*]+\*\*$/.test(part)) parent.appendChild(document.createElement("b")).textContent = part.slice(2, -2);
    else if (part) parent.appendChild(document.createTextNode(part));
  });
}
function showNotes(m) {
  const box = $("notes");
  box.replaceChildren();
  for (const note of m.notes) {
    if (m.notes.length > 1) {
      const h = box.appendChild(document.createElement("h3"));
      h.textContent = `Lucy ${note.version}`;
      if (note.date) h.appendChild(document.createElement("small")).textContent = new Date(note.date).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });
    }
    let list = null;
    for (const raw of note.body.split(/\r?\n/)) {
      const line = raw.trim();
      if (!line || line.startsWith("**Update:**") || /^#+\s*$/.test(line)) { list = null; continue; } // the "how to update" line is this page
      const item = line.match(/^[-*]\s+(.*)/);
      if (item) {
        list ||= box.appendChild(document.createElement("ul"));
        inline(list.appendChild(document.createElement("li")), item[1]);
      } else {
        list = null;
        inline(box.appendChild(document.createElement("p")), line.replace(/^#+\s*/, ""));
      }
    }
  }
  $("notes-title").textContent = m.newer ? (m.notes.length > 1 ? "What's new in these updates" : `What's new in ${m.latest}`) : `What's new in ${m.version}`;
  $("notes-sub").textContent = m.newer ? "What you get when you update." : "The version you have.";
  $("notes-card").hidden = !box.childElementCount;
}

widget.do("settings-get");
