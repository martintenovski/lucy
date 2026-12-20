// What she is doing, from the name of the tool she uses: the input bar (renderer.js) and the chat window (chat.js) show it.
const DOING = { get_window_state: "Looking…", list_windows: "Looking…", get_desktop_state: "Looking…", zoom: "Looking…", screenshot: "Looking…",
  verify_state: "Checking…", click: "Clicking…", double_click: "Clicking…", right_click: "Clicking…", type_text: "Typing…", set_value: "Typing…",
  press_key: "Pressing keys…", hotkey: "Pressing keys…", scroll: "Scrolling…", drag: "Dragging…", launch_app: "Opening the app…",
  bring_to_front: "Switching windows…", set_agent_cursor_motion: "Getting ready…", move_cursor: "Moving…", run_steps: "Doing it…", WebSearch: "Searching the web…",
  Read: "Reading code…", Grep: "Looking through code…", Glob: "Looking through code…", Edit: "Editing…", Write: "Editing…", Bash: "Running checks…" }; // the last row: working on Lucy herself
const doingText = (name) => DOING[name] || (name.startsWith("browser_") ? "Using the browser…" : "Executing…");
