// The welcome tour: what Lucy is, what she needs, her look, her shortcuts and habits. The shared parts (look, pickers,
// switches) are in common.js; the main process sends the same "settings" and "state" messages as to Settings.
const STEPS = [["welcome", "Welcome"], ["features", "What she does"], ["setup", "Install"], ["look", "Her look"], ["keys", "Shortcuts"], ["habits", "Habits"], ["ready", "All set"]];
const pages = [...document.querySelectorAll("section")];
let step = 0, seen = 0, s = null, setup = null;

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
  showCommon(m);
  for (const el of document.querySelectorAll(".k-type")) el.textContent = keys.hotkey ? label(keys.hotkey) : "your shortcut";
  if (STEPS[step][0] === "ready") cheats();
});

go(Math.max(0, STEPS.findIndex(([id]) => id === new URLSearchParams(location.search).get("step"))));
widget.do("setup-status");
