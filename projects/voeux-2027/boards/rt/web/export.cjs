const { chromium } = require("playwright");
const fs = require("fs");
const http = require("http");
const path = require("path");
(async () => {
  fs.mkdirSync(path.join(__dirname, "../model"), { recursive: true });
  const root = path.join(__dirname, "../../.."); // the project: the page uses its models and logos
  const types = {
    ".html": "text/html",
    ".js": "text/javascript",
    ".png": "image/png",
    ".ttf": "font/ttf",
  };
  const srv = http
    .createServer((q, r) => {
      const f = path.join(root, decodeURIComponent(q.url.split("?")[0]));
      if (!f.startsWith(root) || !fs.existsSync(f)) {
        r.writeHead(404);
        return r.end();
      }
      r.writeHead(200, { "content-type": types[path.extname(f)] || "application/octet-stream" });
      fs.createReadStream(f).pipe(r);
    })
    .listen(0);
  const b = await chromium.launch();
  const p = await b.newPage();
  p.on("console", (m) => console.log("page:", m.text()));
  p.on("pageerror", (e) => console.log("error:", e.message));
  await p.goto(`http://localhost:${srv.address().port}/boards/rt/web/export.html`);
  await p.waitForFunction(() => window.ready, null, { timeout: 90000 });
  for (const w of ["robo", "alphetta"]) {
    const d = await p.evaluate((w) => window.dump(w), w);
    fs.writeFileSync(path.join(__dirname, "../model", w + ".json"), JSON.stringify(d));
    console.log(
      w,
      d.f0,
      d.f1,
      d.nodes.length,
      d.geos.length,
      d.mats.length,
      "hose",
      d.hose,
      d.hoses.length,
    );
  }
  await b.close();
  srv.close();
})();
