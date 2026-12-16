// The settings window. The main process owns the values; this page shows them and sends changes.
const $ = (id) => document.getElementById(id);
const options = (select, list) => { select.innerHTML = list.map(([id, label]) => `<option value="${id}">${label}</option>`).join(""); };

$("model").onchange = () => widget.do("settings-set", { model: $("model").value });
$("effort").onchange = () => widget.do("settings-set", { effort: $("effort").value });
$("autostart").onchange = () => widget.do("settings-set", { startWithWindows: $("autostart").checked });
$("setup").onclick = () => widget.do("setup-open");
$("check").onclick = () => { $("check").disabled = true; $("update-text").textContent = "Checking…"; widget.do("update-check"); };
$("download").onclick = () => widget.do("update-download");
$("repo").onclick = () => widget.do("open-repo");
$("close").onclick = () => window.close();
document.body.onclick = (e) => { if (e.target.dataset.url) widget.do("open-link", e.target.dataset.url); };

widget.on((m) => {
  if (m.type === "settings") {
    if (!$("model").options.length) { options($("model"), m.models); options($("effort"), m.efforts); }
    $("model").value = m.model;
    $("effort").value = m.effort;
    $("autostart").checked = m.startWithWindows;
    $("autostart-label").textContent = m.startWithWindows ? "On" : "Off";
    $("autostart-card").hidden = !m.packaged; // only an installed Lucy can start with Windows
    $("version").textContent = `Version ${m.version}`;
    $("copyright").textContent = `© ${new Date().getFullYear()} Martin Tenovski`;
    $("hotkey").textContent = m.hotkey || "Not available (taken by another app)";
    $("setup-state").textContent = m.setupReady ? "Ready" : "Needs attention";
    $("setup-card").className = "card" + (m.setupReady ? " ok" : " failed");
  }
  if (m.type === "update") {
    $("check").disabled = false;
    $("download").hidden = !m.newer;
    $("update-title").textContent = m.error ? "Couldn't check for updates" : m.newer ? `Lucy ${m.latest} is available` : "You're up to date";
    $("update-text").textContent = m.error ? m.error : m.newer ? `You have ${m.version}. Download the new installer and run it; your settings stay.` : `Version ${m.version} is the latest.`;
  }
});
widget.do("settings-get");
