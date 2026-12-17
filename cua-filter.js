// Sits between Claude and Cua Driver and lets through only the tools Lucy uses (an allowlist).
// Every tool Claude can see is re-sent with every step, and Cua has 60+ of them: showing only these
// cuts each step's context by about 70%. A tool that a future Cua adds stays hidden until it is listed here.
// Lucy runs this with her own Electron as plain Node: Lucy.exe cua-filter.js <cua-driver.exe>
const { spawn } = require("child_process");
const readline = require("readline");

const KEEP = new Set([
  "list_windows", "launch_app", "bring_to_front", "get_window_state", "zoom", // find and read windows
  "run_steps",                                                                  // every click, key, type, scroll and drag
  "invoke_menu",                                                                // app menus such as File > Save as
  "set_agent_cursor_motion",                                                    // the quick 0.3 s glide
]);

const cua = spawn(process.argv[2], ["mcp"], { stdio: ["pipe", "pipe", "inherit"], windowsHide: true });
const listIds = new Set();
const toClaude = (m) => process.stdout.write(JSON.stringify(m) + "\n");

readline.createInterface({ input: process.stdin }).on("line", (line) => {
  let m;
  try { m = JSON.parse(line); } catch { return cua.stdin.write(line + "\n"); }
  if (m.method === "tools/list") listIds.add(m.id);
  if (m.method === "tools/call" && !KEEP.has(m.params?.name)) {
    return toClaude({ jsonrpc: "2.0", id: m.id, error: { code: -32602, message: `Lucy doesn't use the tool ${m.params?.name}.` } });
  }
  cua.stdin.write(line + "\n");
}).on("close", () => cua.stdin.end());

readline.createInterface({ input: cua.stdout }).on("line", (line) => {
  let m;
  try { m = JSON.parse(line); } catch { return process.stdout.write(line + "\n"); }
  if (listIds.delete(m.id) && Array.isArray(m.result?.tools)) m.result.tools = m.result.tools.filter((t) => KEEP.has(t.name));
  toClaude(m);
});

cua.stdin.on("error", () => {});
cua.on("exit", (code) => process.exit(code ?? 0));
cua.on("error", (e) => { process.stderr.write(`Cua Driver didn't start: ${e.message}\n`); process.exit(1); });
