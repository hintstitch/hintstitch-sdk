import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { promisify } from "node:util";

const run = promisify(execFile);

test("a fresh React app installs the browser widget through @hintstitch/react", async () => {
  const dir = await mkdtemp(join(tmpdir(), "hintstitch-install-"));
  const routes = new Map();
  const registry = createServer((req, res) => {
    const payload = routes.get(decodeURIComponent(req.url));
    res.writeHead(payload ? 200 : 404);
    res.end(payload);
  });

  try {
    await new Promise(resolve => registry.listen(0, "127.0.0.1", resolve));
    const url = "http://127.0.0.1:" + registry.address().port;
    for (const name of ["browser", "react"]) {
      const manifest = JSON.parse(await readFile(`packages/${name}/package.json`, "utf8"));
      await run("npm", ["pack", "-w", manifest.name, "--pack-destination", dir]);
      const filename = `hintstitch-${name}-${manifest.version}.tgz`;
      const tarball = await readFile(join(dir, filename));
      const tarballPath = "/" + filename;
      const dist = {
        tarball: url + tarballPath,
        integrity: "sha512-" + createHash("sha512").update(tarball).digest("base64"),
      };
      routes.set(tarballPath, tarball);
      routes.set("/" + manifest.name, JSON.stringify({
        name: manifest.name,
        "dist-tags": { latest: manifest.version },
        versions: { [manifest.version]: { ...manifest, dist } },
      }));
    }

    await writeFile(join(dir, ".npmrc"), `@hintstitch:registry=${url}/\n`);
    await writeFile(join(dir, "package.json"), JSON.stringify({
      name: "react-consumer", private: true, type: "module",
      dependencies: { react: "^19", "react-dom": "^19" },
      devDependencies: { "@types/react": "^19", typescript: "~5.9.3" },
    }));
    await run("npm", ["install", "@hintstitch/react", "--no-audit", "--no-fund"], { cwd: dir });
    const installed = JSON.parse(await readFile(join(dir, "package.json"), "utf8"));
    assert.ok(installed.dependencies["@hintstitch/react"]);
    assert.ok(!installed.dependencies["@hintstitch/browser"]);
    await writeFile(join(dir, "button.tsx"), `
import { useFeedback } from "@hintstitch/react";
export function FeedbackButton() {
  const { open } = useFeedback({ projectId: "pilot", serverUrl: "http://localhost:8080" });
  return <button type="button" data-hintstitch-ignore="" onClick={open}>Feedback</button>;
}
`);
    await run("npm", ["exec", "--", "tsc", "--strict", "--jsx", "react-jsx", "--moduleResolution", "bundler",
      "--module", "esnext", "--target", "es2022", "button.tsx"], { cwd: dir });
    const { stdout } = await run(process.execPath, ["--input-type=module", "-e", `
      import { createElement } from "react";
      import { renderToString } from "react-dom/server";
      import { FeedbackButton } from "./button.js";
      console.log(renderToString(createElement(FeedbackButton)));
    `], { cwd: dir });
    assert.match(stdout, />Feedback<\/button>/);
  } finally {
    await new Promise(resolve => registry.close(resolve));
    await rm(dir, { recursive: true, force: true });
  }
});
