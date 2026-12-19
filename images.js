// Pictures you paste, drop or pick, for the input bar (renderer.js) and the chat window (chat.js).
// Each one is shrunk to at most MAX_SIDE px (what Claude looks at anyway) and sent as base64:
// { media_type, data, url } where url is the same picture as a data: URL, for thumbnails.
const IMAGES = (() => {
  const MAX_SIDE = 1568, MAX_COUNT = 5, MAX_BYTES = 3.6 * 1024 * 1024, TYPES = ["image/png", "image/jpeg", "image/gif", "image/webp"];
  const load = (blob) => new Promise((done, fail) => {
    const url = URL.createObjectURL(blob), img = new Image();
    img.onload = () => done(img);
    img.onerror = () => fail(new Error("That file isn't a picture Lucy can read."));
    img.src = url;
  });
  async function read(blob) {
    if (!/^image\//.test(blob.type || "")) throw new Error("Only pictures can go in.");
    const img = await load(blob);
    const scale = Math.min(1, MAX_SIDE / Math.max(img.naturalWidth, img.naturalHeight));
    const w = Math.max(1, Math.round(img.naturalWidth * scale)), h = Math.max(1, Math.round(img.naturalHeight * scale));
    const canvas = Object.assign(document.createElement("canvas"), { width: w, height: h });
    const g = canvas.getContext("2d");
    if (blob.type === "image/jpeg") { g.fillStyle = "#fff"; g.fillRect(0, 0, w, h); }
    g.drawImage(img, 0, 0, w, h);
    URL.revokeObjectURL(img.src);
    // Screenshots stay sharp as PNG; photos (and PNGs too big to send) go as JPEG.
    let url = blob.type === "image/jpeg" ? "" : canvas.toDataURL("image/png");
    if (!url || url.length * 0.75 > MAX_BYTES) {
      g.globalCompositeOperation = "destination-over"; g.fillStyle = "#fff"; g.fillRect(0, 0, w, h); // no see-through in a JPEG
      for (const q of [0.9, 0.8, 0.65]) { url = canvas.toDataURL("image/jpeg", q); if (url.length * 0.75 <= MAX_BYTES) break; }
    }
    const [, media_type, data] = url.match(/^data:([^;]+);base64,(.*)$/);
    return { media_type, data, url };
  }
  // Files and pictures from a paste or a drop. A picture dragged out of a browser may come only as its web address.
  async function from(transfer) {
    const blobs = [...(transfer?.files || [])].filter((f) => /^image\//.test(f.type));
    if (!blobs.length) for (const item of transfer?.items || []) if (item.kind === "file" && /^image\//.test(item.type)) { const f = item.getAsFile(); if (f) blobs.push(f); }
    if (!blobs.length) {
      const link = (transfer?.getData?.("text/uri-list") || "").split("\n").find((l) => /^https?:\/\//.test(l.trim()));
      if (link) { try { const res = await fetch(link.trim()); const b = await res.blob(); if (res.ok && TYPES.includes(b.type)) blobs.push(b); } catch {} }
    }
    const out = [];
    for (const b of blobs) { try { out.push(await read(b)); } catch {} }
    return out;
  }
  const has = (transfer) => [...(transfer?.types || [])].some((t) => t === "Files" || t === "text/uri-list");
  return { read, from, has, MAX_COUNT };
})();
