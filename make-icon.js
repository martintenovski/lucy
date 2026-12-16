// Draws the app icon from Lucy herself: electron make-icon.js  ->  lucy.ico
const { app, BrowserWindow } = require("electron");
const fs = require("fs");
const path = require("path");

app.whenReady().then(async () => {
  const win = new BrowserWindow({ width: 512, height: 512, useContentSize: true, show: false, frame: false, transparent: true, webPreferences: { offscreen: true } });
  await win.loadFile(path.join(__dirname, "make-icon.html"));
  await new Promise((done) => setTimeout(done, 2500));
  // Happy squint and rosy cheeks: her head-pat look, caught before its little hearts appear.
  await win.webContents.executeJavaScript('document.querySelector("iframe").contentWindow.lucy.anim("pet:head", 0, true)');
  await new Promise((done) => setTimeout(done, 260));
  const big = await win.webContents.capturePage();
  const sizes = [256, 128, 64, 48, 32, 24, 16];
  const images = sizes.map((s) => big.resize({ width: s, height: s, quality: "best" }).toPNG());
  // an .ico is a small directory followed by the PNG files
  const head = Buffer.alloc(6 + 16 * sizes.length);
  head.writeUInt16LE(1, 2);
  head.writeUInt16LE(sizes.length, 4);
  let offset = head.length;
  sizes.forEach((s, i) => {
    const at = 6 + 16 * i;
    head.writeUInt8(s % 256, at); head.writeUInt8(s % 256, at + 1);
    head.writeUInt16LE(1, at + 4); head.writeUInt16LE(32, at + 6);
    head.writeUInt32LE(images[i].length, at + 8); head.writeUInt32LE(offset, at + 12);
    offset += images[i].length;
  });
  fs.writeFileSync(path.join(__dirname, "lucy.ico"), Buffer.concat([head, ...images]));
  fs.writeFileSync(path.join(__dirname, "icon.png"), images[0]);
  app.quit();
});
