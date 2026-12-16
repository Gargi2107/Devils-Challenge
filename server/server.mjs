import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { extname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { createAuthHandler } from "./auth.mjs";

const clientRoot = fileURLToPath(new URL("../client/", import.meta.url));
const assets = new Set(["index.html", "styles.css", "app.mjs", "engine.mjs", "sw.js", "manifest.webmanifest", "icon.svg", "opening-scene.jpg"]);
const requestedPort = Number.parseInt(process.env.PORT ?? "3000", 10);
const port = Number.isInteger(requestedPort) && requestedPort > 0 ? requestedPort : 3000;
const types = {
  ".html": "text/html",
  ".css": "text/css",
  ".js": "text/javascript",
  ".mjs": "text/javascript",
  ".json": "application/json",
  ".webmanifest": "application/manifest+json",
  ".svg": "image/svg+xml",
  ".jpg": "image/jpeg",
  ".mp3": "audio/mpeg"
};

export function createGameServer() {
  const handleAuth = createAuthHandler();
  return createServer(async (request, response) => {
    response.setHeader("X-Content-Type-Options", "nosniff");
    const url = new URL(request.url, "http://localhost");
    if (url.pathname.startsWith("/api/auth/")) {
      try { await handleAuth(request, response, url.pathname); }
      catch {
        response.writeHead(500, { "Content-Type": "application/json", "Cache-Control": "no-store" });
        response.end(JSON.stringify({ error: "Sign-in service unavailable." }));
      }
      return;
    }
    try {
      const relativePath = url.pathname === "/" ? "index.html" : decodeURIComponent(url.pathname.slice(1));
      if (!assets.has(relativePath) && !/^audio_effects\/[\w,#.% -]+\.mp3$/.test(relativePath)) throw new Error("Unknown asset");
      const file = join(clientRoot, relativePath);
      const data = await readFile(file);
      response.writeHead(200, { "Content-Type": types[extname(file)], "Cache-Control": "no-cache" });
      response.end(data);
    } catch {
      response.writeHead(404);
      response.end("Not found");
    }
  });
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const server = createGameServer();
  server.on("error", error => {
    if (error.code === "EADDRINUSE") {
      console.error(`Port ${port} is already in use.`);
      console.error(`If the game is already open, visit http://localhost:${port}`);
      console.error("From the project folder, run: $env:PORT=3001; npm.cmd start");
      process.exitCode = 1;
      return;
    }
    throw error;
  });

  server.listen(port, () => {
    console.log(`The Devil's Challenge: http://localhost:${port}`);
  });
}
