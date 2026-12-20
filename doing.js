// What she is doing, from the name of the tool she uses: the input bar (renderer.js) and the chat window (chat.js) show it.
const DOING = { get_window_state: "Looking…", list_windows: "Looking…", get_desktop_state: "Looking…", zoom: "Looking…", screenshot: "Looking…",
  verify_state: "Checking…", click: "Clicking…", double_click: "Clicking…", right_click: "Clicking…", type_text: "Typing…", set_value: "Typing…",
  press_key: "Pressing keys…", hotkey: "Pressing keys…", scroll: "Scrolling…", drag: "Dragging…", launch_app: "Opening…",
  bring_to_front: "Switching…", set_agent_cursor_motion: "Getting ready…", move_cursor: "Moving…", run_steps: "Doing it…", WebSearch: "Searching…",
  Read: "Reading code…", Grep: "Searching…", Glob: "Searching…", Edit: "Editing…", Write: "Editing…", Bash: "Checking…" }; // the last row: working on Lucy herself
const doingText = (name) => DOING[name] || (name.startsWith("browser_") ? "Browsing…" : "Executing…");
