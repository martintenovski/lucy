// lucy.../download: sends you straight to the newest Lucy installer on GitHub.
// Vercel caches the answer for 5 minutes, so GitHub's API is asked rarely.
const REPO = "martintenovski/lucy";
const FALLBACK = `https://github.com/${REPO}/releases/latest`;

module.exports = async (req, res) => {
  let url = FALLBACK;
  try {
    const r = await fetch(`https://api.github.com/repos/${REPO}/releases/latest`, {
      headers: { Accept: "application/vnd.github+json", "User-Agent": "lucy-site" },
    });
    if (r.ok) {
      const exe = ((await r.json()).assets || []).find((a) => /\.exe$/i.test(a.name));
      if (exe) url = exe.browser_download_url;
    }
  } catch { /* GitHub unreachable: the latest release page still works */ }
  res.statusCode = 302;
  res.setHeader("Location", url);
  res.setHeader("Cache-Control", "public, s-maxage=300, stale-while-revalidate=3600");
  res.end();
};
