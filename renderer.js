// What Lucy does for each thing the widget is doing, plus the status pill and message card.
const $ = (id) => document.getElementById(id);
const frame = $("lucy"), hit = $("hit"), text = $("text"), cmd = $("cmd"), card = $("card"), reply = $("reply"), stopButton = $("stop");
const lucy = () => frame.contentWindow?.lucy;

const AWAKE_MS = 6000, QUIET_AFTER = 900, CARD_MS = 7000;
let mic = "off", busy = false, task = "", doing = "", flash = null, flashTimer = 0, cardTimer = 0;
let lastLoud = 0, lastUsed = 0, holdUntil = 0, answered = false, anim = "";

// hold: how long the listening looks must leave this animation alone
const play = (key, hold = 0) => { anim = key; holdUntil = Date.now() + hold; lucy()?.anim(key, 0, true); };
const asleep = () => mic === "off" && !busy && !flash && Date.now() - lastUsed > AWAKE_MS;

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

// One place decides her mood, the pill text and the stop button.
function render() {
  const talking = mic === "on" && Date.now() - lastLoud < QUIET_AFTER;
  const mood = flash || (busy ? "busy" : mic === "on" ? "listening" : asleep() ? "asleep" : "awake");
  lucy()?.set(mood);
  if (Date.now() < holdUntil) { /* let the waking or yawning finish */ }
  else if (mic === "on" && !busy && !flash) listenAnim(talking);
  else if (anim.startsWith("listen:")) play("");
  text.textContent = mic === "loading" ? "Waking up…" : busy ? doing : mic === "on" ? "Listening…" : asleep() ? "Tap Lucy to wake her" : "Tap Lucy to talk";
  stopButton.disabled = !busy;
}

function flashMood(mood, ms) {
  clearTimeout(flashTimer);
  flash = mood;
  flashTimer = setTimeout(() => { flash = null; render(); }, ms);
}

function showCard(message) {
  reply.textContent = message.replace(/\*\*|__|`/g, ""); // the card is plain text: drop Markdown marks
  card.classList.add("open");
  clearTimeout(cardTimer);
  cardTimer = setTimeout(() => (card.matches(":hover") ? showCard(message) : hideCard()), CARD_MS);
}
function hideCard() { clearTimeout(cardTimer); card.classList.remove("open"); }

// What the pill says while she works: "Working…" when a command goes in, then what she is doing.
const DOING = { get_window_state: "Looking…", list_windows: "Looking…", get_desktop_state: "Looking…", zoom: "Looking…", screenshot: "Looking…",
  verify_state: "Checking…", click: "Clicking…", double_click: "Clicking…", right_click: "Clicking…", type_text: "Typing…", set_value: "Typing…",
  press_key: "Pressing keys…", hotkey: "Pressing keys…", scroll: "Scrolling…", drag: "Dragging…", launch_app: "Opening the app…",
  bring_to_front: "Switching windows…", set_agent_cursor_motion: "Getting ready…", move_cursor: "Moving…" };
const WORKING = { type_text: "act:type", set_value: "act:type", press_key: "act:type", hotkey: "act:type",
  get_window_state: "act:scan", list_windows: "act:scan", get_desktop_state: "act:scan", zoom: "act:scan",
  click: "act:focus", double_click: "act:focus", launch_app: "act:aha" };

widget.on((m) => {
  if (m.type === "look") { // from Settings: her color, the bar's style and light or dark
    document.body.classList.toggle("light", m.theme === "light");
    document.body.classList.toggle("solid", m.bar === "solid");
    const src = `character/index.html?embed&size=0.66&mood=${asleep() ? "asleep" : "awake"}&color=${m.color.slice(1)}`;
    if (frame.getAttribute("src") !== src) { frame.src = src; anim = ""; }
    return;
  }
  if (m.type === "level") {
    const level = Math.min(1, m.value * 9);
    if (m.value > 0.015) lastLoud = Date.now();
    lucy()?.level(level);
    target = m.value > 0.015 ? level : 0;
    return render();
  }
  lastUsed = Date.now();
  if (m.type === "mic") {
    mic = m.state; flash = null;
    if (m.state === "loading") play("show", 1800); // wakes up: eyes wide, then a happy hop
    if (m.state === "off") { play("act:yawn", 3400); lastUsed = Date.now() - AWAKE_MS + 3500; } // yawns, then dozes off
  }
  if (m.type === "task") { busy = true; task = m.text; doing = "Working…"; flash = null; answered = false; hideCard(); play("voice" in m ? "heard" : "think"); }
  if (m.type === "tool") { busy = true; doing = DOING[m.name] || (m.name.startsWith("browser_") ? "Using the browser…" : "Executing…"); play(WORKING[m.name] || "act:think"); }
  if (m.type === "reply") {
    const message = m.text.trim();
    if (message === "…" || message === "...") { answered = false; hideCard(); }       // talk that wasn't meant for her
    else { answered = true; showCard(message); if (message.endsWith("?")) flashMood("needs", 6000); }
  }
  if (m.type === "done") { busy = false; if (answered && flash !== "needs") play("done"); else play(""); }
  if (m.type === "error") { busy = false; play(""); flashMood("failed", 4000); showCard(m.text); }
  if (m.type === "stopped") { busy = false; hideCard(); play("rx:flinch@1"); }
  render();
});

// ---- pointer ----

// The window ignores the mouse except over Lucy, the pill and the card: tell the main process where those are.
setInterval(() => {
  widget.do("areas", [...document.querySelectorAll("#hit, #pill, #card.open")].map((el) => {
    const { x, y, width, height } = el.getBoundingClientRect();
    return { x, y, width, height };
  }));
}, 200);

let drag = null;
addEventListener("mousemove", (e) => {
  if (!drag) return;
  const dx = e.screenX - drag.x, dy = e.screenY - drag.y;
  if (drag.moved || Math.abs(dx) + Math.abs(dy) > 4) {
    widget.do("drag", dx, dy);
    drag = { x: e.screenX, y: e.screenY, moved: true };
  }
});
hit.addEventListener("mousedown", (e) => { if (e.button === 0) drag = { x: e.screenX, y: e.screenY, moved: false }; });
addEventListener("mouseup", () => {
  if (drag && !drag.moved) { lastUsed = Date.now(); console.log("lucy clicked"); widget.do("mic"); }
  drag = null;
});
addEventListener("contextmenu", (e) => { e.preventDefault(); widget.do("menu"); });

stopButton.onclick = () => widget.do("stop");
$("dismiss").onclick = hideCard;
function typing(on) {
  cmd.hidden = !on;
  text.hidden = on;
  if (on) cmd.focus();
}
$("type").onmousedown = (e) => e.preventDefault(); // keep focus in the input, so the button toggles it cleanly
$("type").onclick = () => typing(cmd.hidden);
text.onclick = () => typing(true); // the pill's text is the input field too
cmd.onblur = () => { if (!cmd.value.trim()) typing(false); }; // clicked away without typing
cmd.onkeydown = (e) => {
  if (e.key === "Escape") typing(false);
  if (e.key === "Enter" && cmd.value.trim()) { widget.do("send", cmd.value.trim()); cmd.value = ""; typing(false); }
};

// Now and then an idle Lucy does something (her embed mode leaves that to the host).
const IDLE = ["act:wink", "act:smirk", "act:take", "act:smile", "act:hum"];
const DOZING = ["act:bubble", "act:dream", "act:stir", "act:smack"];
(function fidget() {
  setTimeout(() => {
    if (mic === "off" && !busy && !flash && Date.now() >= holdUntil) {
      const acts = asleep() ? DOZING : IDLE;
      play(acts[Math.floor(Math.random() * acts.length)]);
    }
    fidget();
  }, 9000 + Math.random() * 9000);
})();
setInterval(render, 500); // notices quiet, bedtime and a late-loading Lucy
