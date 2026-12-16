// The setup window: what Lucy needs, what's there, and buttons to get the rest.
const STEPS = [ // id, name, about, button, Segoe Fluent Icons glyph
  ["claude", "Claude Code", "Anthropic's official app. Lucy uses it to think.", "Install", ""],
  ["signin", "Sign in to Claude", "With your own Pro or Max plan.", "Sign in", ""],
  ["cua", "Cua Driver", "Lets Lucy click and type for you.", "Install", ""],
  ["speech", "Speech engine", "Required. Hears you right on this PC.", "Install", ""],
];
const $ = (id) => document.getElementById(id);
const all = $("all");
let current = ""; // the step the latest progress lines belong to

$("rows").innerHTML = STEPS.map(([id, name, about, , glyph]) =>
  `<div class="card" id="${id}"><span class="glyph">${glyph}</span><div class="what"><b>${name}</b><span>${about}</span><small class="note"></small></div>` +
  `<span class="state"></span><button data-step="${id}"></button></div>`).join("");
$("rows").onclick = (e) => { if (e.target.dataset.step) widget.do("setup-run", e.target.dataset.step); };
$("close").onclick = () => window.close();

widget.on((m) => {
  if (m.type === "icon") return void (logo.src = m.url); // follows Lucy's color
  if (m.type === "log") {
    const step = STEPS.find(([, name]) => m.line === `--- ${name} ---`);
    if (step) current = step[0];
    else if (current) $(current).querySelector(".note").textContent = m.line; // its latest progress, or why it stopped
  }
  if (m.type !== "state") return;
  $("speech").querySelector(".what span").textContent = m.gpu
    ? "Required. Hears you right on this PC, using your NVIDIA graphics card. Takes about 3.8 GB."
    : "Required. Hears you right on this PC. Takes about 0.8 GB.";
  for (const [id, , , action] of STEPS) {
    const card = $(id), done = m.state[id], working = m.running === id;
    const note = card.querySelector(".note");
    if (done) note.textContent = "";
    card.className = "card" + (working ? " run" : done ? " ok" : note.textContent ? " failed" : "");
    card.querySelector(".state").textContent = working ? "Working…" : done ? (id === "signin" ? "Signed in" : "Installed") : "";
    const button = card.querySelector("button");
    button.textContent = note.textContent && !working && !done ? "Try again" : action;
    button.hidden = done || working;
    button.disabled = !!m.running || (id === "signin" && !m.state.claude);
  }
  const ready = STEPS.every(([id]) => m.state[id]);
  all.hidden = ready;
  all.disabled = !!m.running;
  all.textContent = m.running ? "Setting up…" : "Set up everything";
  all.onclick = () => widget.do("setup-run", "all");
  $("close").textContent = ready ? "Done" : "Close";
  $("close").className = ready ? "accent" : "";
});
widget.do("setup-status");
