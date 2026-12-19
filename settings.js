// The settings window. The shared parts (look, pickers, switches) are in common.js; the main process owns the values.

// ---- the sidebar: jumps to a section, and shows which one you are reading ----
const SECTIONS = [
  ["claude", "Claude", '<path d="M12 3v4M12 17v4M3 12h4M17 12h4M5.6 5.6l2.8 2.8M15.6 15.6l2.8 2.8M18.4 5.6l-2.8 2.8M8.4 15.6l-2.8 2.8"/>'],
  ["look", "Her look", '<circle cx="12" cy="12" r="8.5"/><circle cx="9" cy="9.5" r="1.2"/><circle cx="14.5" cy="8.5" r="1.2"/><path d="M8.5 15c1.8 1.6 5.2 1.6 7 0"/>'],
  ["shortcuts", "Shortcuts", '<rect x="2.5" y="6" width="19" height="12" rx="3"/><path d="M6.5 10h1M10.5 10h1M14.5 10h1M8 14h8"/>'],
  ["behavior", "Behavior", '<path d="M3 12s3.5-6 9-6 9 6 9 6-3.5 6-9 6-9-6-9-6z"/><circle cx="12" cy="12" r="2.5"/>'],
  ["chats", "Chat History", '<path d="M5 5h14a1.5 1.5 0 0 1 1.5 1.5v9A1.5 1.5 0 0 1 19 17H10l-4.5 3.5V17H5a1.5 1.5 0 0 1-1.5-1.5v-9A1.5 1.5 0 0 1 5 5z"/><path d="M8 9.5h8M8 12.5h5"/>'],
  ["setup", "Setup", '<path d="M14.5 6.5a4 4 0 0 0-5.3 5.3L3.5 17.5l3 3 5.7-5.7a4 4 0 0 0 5.3-5.3l-2.6 2.6-2.4-.6-.6-2.4z"/>'],
  ["updates", "Updates", '<path d="M12 4v11M7.5 10.5L12 15l4.5-4.5"/><path d="M5 19h14"/>'],
  ["about", "About", '<circle cx="12" cy="12" r="8.5"/><path d="M12 11v5M12 8h.01"/>'],
];
const main = document.querySelector("main");
$("nav").innerHTML = SECTIONS.map(([id, name, d]) => `<li data-id="${id}"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${d}</svg>${name}</li>`).join("");
let pinned = ""; // the section just jumped to stays lit, even when the page can't scroll it to the top
function jump(id, smooth = true) { // also called by the main process, to open at Updates
  pinned = id;
  $(id).scrollIntoView({ behavior: smooth ? "smooth" : "instant", block: "start" });
  spy();
}
$("nav").onclick = (e) => { const li = e.target.closest("li"); if (li) jump(li.dataset.id); };
for (const ev of ["wheel", "mousedown"]) main.addEventListener(ev, () => { pinned = ""; }, { passive: true });
addEventListener("keydown", () => { pinned = ""; });
function spy() {
  let on = SECTIONS[0][0];
  for (const [id] of SECTIONS) if ($(id).offsetTop - main.scrollTop <= 140) on = id;
  if (main.scrollTop + main.clientHeight >= main.scrollHeight - 4) on = SECTIONS[SECTIONS.length - 1][0]; // at the very end
  if (pinned) on = pinned;
  for (const li of $("nav").children) li.classList.toggle("on", li.dataset.id === on);
}
main.addEventListener("scroll", spy, { passive: true });
addEventListener("resize", spy);
spy();

// ---- buttons ----
$("setup-open").onclick = () => widget.do("setup-open");
$("tour").onclick = () => widget.do("welcome-open");
$("check").onclick = () => { $("check").disabled = true; $("update-text").textContent = "Checking…"; widget.do("update-check"); };
$("download").onclick = () => { $("download").disabled = $("check").disabled = true; $("update-text").textContent = "Starting the download…"; widget.do("update-download"); };
$("repo").onclick = () => widget.do("open-repo");
document.body.addEventListener("click", (e) => { if (e.target.dataset.url) widget.do("open-link", e.target.dataset.url); });

widget.on((m) => {
  if (m.type === "icon") return void ($("logo").src = $("about-logo").src = m.url); // follows Lucy's color
  if (m.type === "recorded") return pick(m.keys); // caught by keys.py, before Windows could act on it
  if (m.type === "usage") { usage = m.usage; return showUsage(); }
  if (m.type === "account") return showAccount(m.account, m.signingIn);
  if (m.type === "chats") return showChats(m.chatList);
  if (m.type === "settings") {
    usage = m.usage || null;
    showUsage();
    if (!signingIn) showAccount(m.account);
    if (!document.querySelector('.seg[data-key="model"]').childElementCount) {
      segButtons("model", m.models);
      segButtons("effort", m.efforts);
    }
    showCommon(m);
    $("keepchats").checked = m.keepChats;
    $("gamekeys").checked = !!m.gameKeys;
    const key = (m.hotkey || "the shortcut").replace(/Control/g, "Ctrl").replace(/Super/g, "Win").replace(/^Mouse4$/, "the mouse back button").replace(/^Mouse5$/, "the mouse forward button");
    $("gamekeys-text").textContent = `On: ${key} opens Lucy even while a fullscreen or borderless game is in front. Off: the game gets it.`;
    $("chats").classList.toggle("off", !m.keepChats);
    showChats(m.chatList);
    $("copyright").textContent = `© ${new Date().getFullYear()} Martin Tenovski`;
    $("setup-state").textContent = m.setupReady ? "Ready" : "Needs attention";
    $("setup-card").className = "card row" + (m.setupReady ? " ok" : " warn");
    $("setup-open").className = "btn small" + (m.setupReady ? "" : " primary");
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
    $("update-card").classList.toggle("run", !!m.newer);
    setBadge(!!m.newer);
    $("update-title").textContent = m.error ? "Couldn't check for updates" : m.newer ? `Lucy ${m.latest} is available` : "You're up to date";
    $("update-text").textContent = m.error ? m.error : m.newer ? `You have ${m.version}. Lucy downloads it, installs it and restarts. Your settings stay.` : `Version ${m.version} is the latest.`;
    if (m.notes) showNotes(m);
  }
});
// ---- account: Lucy's own Claude sign-in. Switch account opens Claude's sign-in page; the new login replaces the old ----
let signingIn = false, shownAccount;
const PLANS = { pro: "Claude Pro", max: "Claude Max", team: "Claude Team", enterprise: "Claude Enterprise", free: "Claude Free" };
function showAccount(a, waiting = false) {
  signingIn = waiting;
  shownAccount = a;
  const b = $("account-switch");
  $("account-email").textContent = a?.email || (a === undefined ? "Checking…" : "Not signed in");
  $("account-plan").textContent = waiting ? "Finish signing in on Claude's page that opened…"
    : a ? `${PLANS[a.plan] || "Claude"} plan · Lucy uses this account's limits` : "Sign in with your own Pro or Max plan.";
  b.textContent = waiting ? "Waiting…" : a ? "Switch account" : "Sign in";
  b.disabled = waiting;
  b.className = "btn small" + (a || waiting ? "" : " primary");
}
$("account-switch").onclick = () => { showAccount(shownAccount, true); widget.do("account-switch"); };

// ---- plan usage: what Claude reported with her last reply (main.js keeps it) ----
let usage = null;
const clock = (t) => new Date(t).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
function untilText(t) {
  const min = Math.max(1, Math.round((t - Date.now()) / 60000));
  if (min < 60) return `in ${min} min`;
  const h = Math.floor(min / 60), m = min % 60;
  return h < 24 ? `in ${h} h${m ? ` ${m} min` : ""}` : "";
}
function resetText(t, week) {
  const d = new Date(t), today = new Date().toDateString() === d.toDateString();
  const when = today ? clock(t) : `${d.toLocaleDateString(undefined, { weekday: "long" })} at ${clock(t)}`;
  const soon = untilText(t);
  return week && !soon ? `Resets ${when}` : `Resets ${soon}${today ? `, at ${when}` : `, ${when}`}`;
}
function agoText(t) {
  const min = Math.round((Date.now() - t) / 60000);
  if (min < 1) return "Updated just now";
  if (min < 60) return `Updated ${min} min ago`;
  const h = Math.round(min / 60);
  return h < 24 ? `Updated ${h} h ago` : `Updated ${new Date(t).toLocaleDateString(undefined, { day: "numeric", month: "short" })}`;
}
function showUsage() {
  const empty = !usage;
  $("usage").classList.toggle("empty", empty);
  $("usage-when").textContent = empty ? "Shows up after your first task" : agoText(usage.at);
  for (const [id, slot, week] of [["use-session", usage?.session, false], ["use-week", usage?.week, true]]) {
    const el = $(id), past = slot && slot.resetsAt <= Date.now(); // the window reset since: it starts fresh
    const used = !slot ? 0 : past ? 0 : slot.used;
    const pct = Math.round(used * 100);
    el.querySelector(".pct").textContent = slot ? `${pct}%` : "";
    el.querySelector(".bar i").style.width = `${Math.min(100, Math.max(used > 0 ? 2 : 0, pct))}%`;
    el.classList.toggle("high", pct >= 75 && pct < 95);
    el.classList.toggle("full", pct >= 95);
    el.querySelector(".reset").textContent = !slot ? (week ? "Your weekly limit" : "Your 5-hour limit")
      : past ? `Reset at ${clock(slot.resetsAt)}, fresh again` : resetText(slot.resetsAt, week);
  }
}
setInterval(() => usage && showUsage(), 30000); // keeps "in 20 min" and "Updated 5 min ago" true

// ---- Chat History: Continue opens it in Lucy, the bin forgets it (the chat and Claude's copy of it) ----
$("gamekeys").onchange = () => set({ gameKeys: $("gamekeys").checked });
$("keepchats").onchange =() => { $("chats").classList.toggle("off", !$("keepchats").checked); set({ keepChats: $("keepchats").checked }); };
let chatTimer = 0;
function chatWhen(t) {
  const days = Math.floor((new Date().setHours(0, 0, 0, 0) - new Date(t).setHours(0, 0, 0, 0)) / 86400000), min = Math.round((Date.now() - t) / 60000);
  if (min < 60) return min < 1 ? "Just now" : `${min} min ago`;
  if (days === 0) return `Today at ${clock(t)}`;
  if (days === 1) return "Yesterday";
  if (days < 7) return new Date(t).toLocaleDateString(undefined, { weekday: "long" });
  return new Date(t).toLocaleDateString(undefined, { day: "numeric", month: "short" });
}
let lastChats = [];
function showChats(list = []) {
  lastChats = list;
  const box = $("chat-list"), el = (tag, cls, txt, parent) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; parent.append(e); return e; };
  box.replaceChildren();
  $("chat-count").textContent = list.length ? `${list.length} saved` : "";
  $("chat-clear").hidden = !list.length;
  $("chat-clear").classList.remove("sure");
  $("chat-clear").textContent = "Delete all chats";
  if (!list.length) el("div", "card chat-empty", "No chats yet. Talk to Lucy and they show up here.", box);
  for (const c of list) {
    const row = el("div", "card row", null, box), what = el("div", "what", null, row);
    const name = el("b", null, c.title, what);
    if (c.now) el("i", null, "now", name);
    el("span", null, `${chatWhen(c.at)} · ${c.count} message${c.count === 1 ? "" : "s"}${c.last ? ` · “${c.last}”` : ""}`, what);
    const go = el("button", "btn small", "Continue", row);
    go.onclick = () => widget.do("chat-open", c.id);
    const bin = el("button", "btn small icon-btn", null, row);
    bin.title = "Delete this chat";
    bin.innerHTML = '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4.5 7h15M9.5 7V4.5h5V7M6.5 7l1 13h9l1-13"/></svg>';
    bin.onclick = () => { bin.disabled = go.disabled = true; widget.do("chat-delete", c.id); };
  }
}
$("chat-clear").onclick = () => { // asks once: a second click within 4 s deletes them all
  const b = $("chat-clear");
  if (!b.classList.contains("sure")) { b.classList.add("sure"); b.textContent = "Click again to delete all"; clearTimeout(chatTimer); chatTimer = setTimeout(() => { b.classList.remove("sure"); b.textContent = "Delete all chats"; }, 4000); return; }
  clearTimeout(chatTimer);
  b.disabled = true;
  widget.do("chat-delete-all");
  setTimeout(() => (b.disabled = false), 800);
};
setInterval(() => lastChats.length && showChats(lastChats), 60000); // keeps "12 min ago" true

function setBadge(on) {
  const li = $("nav").querySelector('[data-id="updates"]');
  li.querySelector(".badge")?.remove();
  if (on) li.insertAdjacentHTML("beforeend", '<i class="badge" title="An update is ready"></i>');
}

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
