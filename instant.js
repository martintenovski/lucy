// Instant commands: short, plain requests Lucy does herself through Cua Driver, without asking Claude.
// The idea and the "tasky words" rule come from freefall's instant.py (MIT, github.com/walidboulanouar/freefall).
//
//   scroll up|down [a bit | a lot | more | N]     scroll to the top|bottom     page up|down     scroll down N pages
//   next tab | previous tab     new tab | close tab | reopen tab     go back | go forward | reload     find
//   zoom in | zoom out | reset zoom     undo | redo     press <keys> ("press ctrl shift t")     type <text>
//   open <app>     again | more | a little more (repeats the last scroll within 15 s)
//
// match(text, last) returns { label, steps, kind, browser } or null. Anything longer or with "and", "then", "to"...
// ("open Slack and message Anna", "type a reply to Anna") returns null and goes to Claude as before.
// steps: [{ tool, args }] for Cua Driver; main.js adds the target window. browser: only when a browser is in front.

const REPEAT_MS = 15000;
const TASKY = /\b(and|then|in|into|on|onto|to|with|for|from|at|about|after|before|until|so|that|which|if)\b|[,;:!?]/i;
const ARTICLE = /^(a|an|the|my|some|this|that|new)\b/i;

const scroll = (direction, amount) => ({ tool: "scroll", args: { direction, amount: Math.max(1, Math.min(30, Math.round(amount))) } });
const keys = (...k) => (k.length > 1 ? { tool: "hotkey", args: { keys: k } } : { tool: "press_key", args: { key: k[0] } });
const NUMBER = { a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10 };
const count = (word) => NUMBER[word] ?? Number(word);

// Each one key chord; browser: true only where the keys mean something else outside a browser (Ctrl+W, Alt+Left...)
const SHORTCUTS = [
  [/^(?:go\s+to\s+|switch\s+to\s+)?(?:the\s+)?next\s+tab$/, "Next tab", ["ctrl", "tab"]],
  [/^(?:go\s+to\s+|switch\s+to\s+)?(?:the\s+)?(?:previous|prev|last)\s+tab$/, "Previous tab", ["ctrl", "shift", "tab"]],
  [/^(?:open\s+)?(?:a\s+)?new\s+tab$/, "New tab", ["ctrl", "t"], true],
  [/^close\s+(?:this\s+|the\s+)?tab$/, "Close tab", ["ctrl", "w"], true],
  [/^(?:reopen|restore)\s+(?:the\s+)?(?:closed\s+|last\s+)?tab$/, "Reopen tab", ["ctrl", "shift", "t"], true],
  [/^(?:go\s+)?back$|^go\s+back\s+a\s+page$/, "Back", ["alt", "left"], true],
  [/^go\s+forward$/, "Forward", ["alt", "right"], true], // a bare "forward" could mean an email
  [/^(?:reload|refresh)(?:\s+(?:the|this)\s+page)?$/, "Reload", ["f5"], true],
  [/^find(?:\s+on\s+(?:this|the)\s+page)?$|^(?:open|show)\s+(?:the\s+)?find(?:\s+bar)?$/, "Find", ["ctrl", "f"], true],
  [/^zoom\s+in$/, "Zoom in", ["ctrl", "="]],
  [/^zoom\s+out$/, "Zoom out", ["ctrl", "-"]],
  [/^(?:reset|normal)\s+zoom$|^reset\s+(?:the\s+)?zoom$/, "Reset zoom", ["ctrl", "0"]],
  [/^undo(?:\s+(?:that|it|this))?$/, "Undo", ["ctrl", "z"]],
  [/^redo(?:\s+(?:that|it|this))?$/, "Redo", ["ctrl", "y"]],
  [/^(?:scroll|go)\s+(?:back\s+)?to\s+the\s+top(?:\s+of\s+the\s+page)?$/, "To the top", ["ctrl", "home"]],
  [/^(?:scroll|go)\s+(?:down\s+)?to\s+the\s+bottom(?:\s+of\s+the\s+page)?$/, "To the bottom", ["ctrl", "end"]],
];

// Words for "press ..." in Cua Driver's key names. Anything not in here sends the request to Claude instead.
const MODS = { ctrl: "ctrl", control: "ctrl", shift: "shift", alt: "alt", win: "win", windows: "win" };
const KEYS = { enter: "return", return: "return", escape: "escape", esc: "escape", tab: "tab", space: "space", spacebar: "space",
  delete: "delete", del: "delete", home: "home", end: "end", up: "up", down: "down", left: "left", right: "right",
  pageup: "pageup", pagedown: "pagedown" };

function pressed(words) {
  const list = words.replace(/\bpage\s+(up|down)\b/g, "page$1").replace(/\barrow\b|\bkey\b|\bbutton\b/g, " ")
    .replace(/[+]|\bplus\b/g, " ").replace(/(\w)-(\w)/g, "$1 $2").split(/\s+/).filter(Boolean);
  const mods = [], rest = [];
  for (const w of list) (MODS[w] ? mods : rest).push(MODS[w] || w);
  if (rest.length !== 1) return null;
  const key = KEYS[rest[0]] || (/^(?:[a-z0-9]|f(?:[1-9]|1[0-2]))$/.test(rest[0]) ? rest[0] : null);
  if (!key || new Set(mods).size !== mods.length) return null;
  return keys(...mods, key);
}

function clean(text) {
  return String(text || "").trim().toLowerCase()
    .replace(/^(?:(?:please|hey\s+lucy|lucy|okay|ok|can\s+you|could\s+you)[,\s]+)+/, "")
    .replace(/[\s,]+please$/, "").replace(/[.!]+$/, "").replace(/\s+/g, " ").trim();
}

function match(raw, last = null, now = Date.now()) {
  const original = String(raw || "").trim().replace(/[.!]+$/, "");
  const t = clean(raw);
  if (!t || t.length > 80) return null;

  // again / more: the last scroll, within 15 s
  if (last && now - last.at < REPEAT_MS && /^(?:again|more|(?:a\s+)?little\s+more|a\s+bit\s+more|one\s+more\s+time|do\s+it\s+again)$/.test(t)) {
    const half = /little|bit/.test(t);
    const step = last.step.tool === "scroll" && half ? scroll(last.step.args.direction, last.step.args.amount / 2) : last.step;
    return { label: "Again", steps: [step], kind: "scroll" };
  }

  let m = t.match(/^scroll\s+(up|down)(?:\s+(?:by\s+)?(\d{1,2}|a|one|two|three|four|five|six|seven|eight|nine|ten)(?:\s+(times|notches|steps|lines))?|\s+(a\s+(?:little\s+)?bit|a\s+little|a\s+lot|more|some))?$/);
  if (m) {
    const amount = m[2] ? count(m[2]) : m[4] === "a lot" ? 15 : /bit|little/.test(m[4] || "") ? 2 : 5;
    return { label: m[1] === "up" ? "Scrolling up" : "Scrolling down", steps: [scroll(m[1], amount)], kind: "scroll" };
  }
  m = t.match(/^page\s+(up|down)$/) ||
    t.match(/^(?:scroll|go|move)\s+(up|down)\s+(?:by\s+)?(a|one|two|three|four|five|\d)\s+(?:full\s+|whole\s+)?(?:page|screen)s?$/);
  if (m) {
    const n = Math.min(5, m[2] ? count(m[2]) : 1);
    return { label: m[1] === "up" ? "Page up" : "Page down", steps: Array(n).fill(keys(m[1] === "up" ? "pageup" : "pagedown")) };
  }

  for (const [rx, label, chord, browser] of SHORTCUTS) if (rx.test(t)) return { label, steps: [keys(...chord)], browser: !!browser };

  m = t.match(/^(?:press|hit|push)\s+(?:the\s+)?(.+)$/);
  if (m) { const step = pressed(m[1]); return step ? { label: "Pressing keys", steps: [step] } : null; }

  // type <text>: what you said after "type", as you said it (not lowercased). A phrase about the text goes to Claude.
  m = original.match(/^(?:(?:please|hey\s+lucy|lucy|okay|ok)[,\s]+)*type\s+(.+)$/i);
  if (m) {
    const text = m[1].replace(/^["']|["']$/g, "").trim();
    if (!text || text.length > 200 || TASKY.test(text) || ARTICLE.test(text)) return null;
    return { label: "Typing", steps: [{ tool: "type_text", args: { text } }] };
  }

  m = t.match(/^(?:open|launch|start)\s+(?:up\s+)?(?:the\s+)?(.+?)(?:\s+app)?$/);
  if (m) {
    const name = m[1];
    if (name.length > 40 || TASKY.test(name) || !/^[\w .'&+-]+$/.test(name) || /\b(file|folder|tab|window|page|link|site|website|settings for)\b/.test(name)) return null;
    return { label: "Opening the app", steps: [{ tool: "launch_app", args: { name } }], kind: "open" };
  }
  return null;
}

const BROWSERS = /^(chrome|msedge|firefox|brave|opera|opera_gx|vivaldi|arc|zen|librewolf|waterfox|floorp|chromium|thorium|whale|yandex|comet|dia)(\.exe)?$/i;
const isBrowser = (exe) => BROWSERS.test(String(exe || "").split(/[\\/]/).pop());

module.exports = { match, isBrowser };

// node instant.js --selftest
if (require.main === module && process.argv.includes("--selftest")) {
  const assert = require("assert");
  const tool = (s) => match(s)?.steps.map((x) => `${x.tool}:${JSON.stringify(x.args)}`).join(" ");
  assert.equal(tool("Scroll down."), 'scroll:{"direction":"down","amount":5}');
  assert.equal(tool("scroll up a bit"), 'scroll:{"direction":"up","amount":2}');
  assert.equal(tool("Lucy, scroll down 3 times please"), 'scroll:{"direction":"down","amount":3}');
  assert.equal(tool("page down"), 'press_key:{"key":"pagedown"}');
  assert.equal(match("scroll down two pages").steps.length, 2);
  assert.equal(tool("Next tab."), 'hotkey:{"keys":["ctrl","tab"]}');
  assert.equal(match("go back").browser, true);
  assert.equal(match("undo").browser, false);
  assert.equal(tool("Press Ctrl+Shift+T."), 'hotkey:{"keys":["ctrl","shift","t"]}');
  assert.equal(tool("press control-t"), 'hotkey:{"keys":["ctrl","t"]}');
  assert.equal(tool("press enter"), 'press_key:{"key":"return"}');
  assert.equal(tool("press page down"), 'press_key:{"key":"pagedown"}');
  assert.equal(tool("press F5"), 'press_key:{"key":"f5"}');
  assert.equal(tool("Type Hello world."), 'type_text:{"text":"Hello world"}');
  assert.equal(tool("open Notepad"), 'launch_app:{"name":"notepad"}');
  assert.equal(tool("Open the calculator app."), 'launch_app:{"name":"calculator"}');
  assert.equal(tool("zoom in"), 'hotkey:{"keys":["ctrl","="]}');
  assert.equal(tool("scroll to the top"), 'hotkey:{"keys":["ctrl","home"]}');
  // these are tasks for Claude
  for (const s of ["open Slack and message Anna", "type a reply to Anna", "type hi, how are you", "open the downloads folder",
    "press the blue button", "scroll down until you see the price", "go back to the inbox", "what's the weather", "press it",
    "open youtube in a new tab", "find the cheapest flight", "zoom in on the map", "close the window", "type"])
    assert.equal(match(s), null, s);
  // again: only after a scroll, within 15 s
  const last = { step: match("scroll down a lot").steps[0], at: 1000 };
  assert.equal(match("again", last, 5000).steps[0].args.amount, 15);
  assert.equal(match("a little more", last, 5000).steps[0].args.amount, 8);
  assert.equal(match("again", last, 99999), null);
  assert.equal(match("again"), null);
  assert.ok(isBrowser("C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe") && isBrowser("msedge.exe") && !isBrowser("Code.exe"));
  console.log("instant selftest ok");
}
