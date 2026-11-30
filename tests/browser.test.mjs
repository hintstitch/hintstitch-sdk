import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { promisify } from "node:util";
import { createServer } from "vite";

test("screenshot redaction and direct cross-origin API requests", async () => {
  const server = await createServer({ server: { host: "127.0.0.1", port: 0, hmr: false } });
  const profile = await mkdtemp(join(tmpdir(), "hintstitch-browser-"));
  try {
    await server.listen();
    const { port } = server.httpServer.address();
    const chrome = process.env.CHROME_BIN ?? (process.platform === "darwin"
      ? "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
      : "google-chrome");
    const { stdout } = await promisify(execFile)(chrome, [
      "--headless", "--disable-gpu", "--disable-background-networking",
      "--no-first-run", "--disable-dev-shm-usage", "--dump-dom",
      "--virtual-time-budget=10000", "--user-data-dir=" + profile,
      "http://127.0.0.1:" + port + "/tests/browser.html",
    ], { timeout: 30000 });
    assert.equal(stdout.match(/<output id="result">([^<]*)<\/output>/)?.[1], "passed");
  } finally {
    await server.close();
    await rm(profile, { recursive: true, force: true, maxRetries: 3 });
  }
});
