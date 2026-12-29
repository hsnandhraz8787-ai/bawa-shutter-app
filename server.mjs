import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const distDir = path.join(__dirname, "dist");
const port = Number(process.env.PORT) || 8080;

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".webmanifest": "application/manifest+json; charset=utf-8",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".svg": "image/svg+xml",
  ".ico": "image/x-icon",
  ".txt": "text/plain; charset=utf-8",
  ".woff2": "font/woff2",
};

const server = http.createServer((req, res) => {
  const reqUrl = (req.url || "/").split("?")[0];
  let safePath = path.normalize(decodeURIComponent(reqUrl)).replace(/^(\.\.(\/|\\|$))+/, "");
  if (safePath === "/" || safePath === "") safePath = "/index.html";

  let filePath = path.join(distDir, safePath);
  if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
    filePath = path.join(distDir, "index.html");
  }

  const ext = path.extname(filePath).toLowerCase();
  const baseName = path.basename(filePath);
  const noCache =
    ext === ".html" ||
    baseName === "sw.js" ||
    baseName.startsWith("workbox-") ||
    ext === ".webmanifest";
  const headers = {
    "Content-Type": MIME[ext] || "application/octet-stream",
    "Cache-Control": noCache
      ? "no-cache, no-store, must-revalidate"
      : "public, max-age=31536000, immutable",
    "X-Content-Type-Options": "nosniff",
  };
  res.writeHead(200, headers);
  fs.createReadStream(filePath).pipe(res);
});

server.listen(port, "0.0.0.0", () => {
  console.log(`BAWA Shutter Manager listening on :${port}`);
});
