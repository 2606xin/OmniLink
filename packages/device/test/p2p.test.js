import { test } from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { spawn } from "node:child_process";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const packageRoot = path.resolve(__dirname, "..");

test("P2P smoke exchanges data through a real signaling process", async (t) => {
  const port = 18080 + Math.floor(Math.random() * 1000);
  const signalingUrl = `ws://127.0.0.1:${port}`;
  const signaling = spawn(process.execPath, ["src/signaling-server.js"], {
    cwd: packageRoot,
    env: { ...process.env, SIGNALING_PORT: String(port) },
    stdio: ["ignore", "pipe", "pipe"],
  });

  t.after(() => terminate(signaling));
  await waitForOutput(signaling, "signaling server listening", 10000);

  const smoke = spawn(process.execPath, ["src/p2p-smoke.js"], {
    cwd: packageRoot,
    env: {
      ...process.env,
      SIGNALING_URL: signalingUrl,
      P2P_SMOKE_ROOM: `test-${Date.now()}`,
    },
    stdio: ["ignore", "pipe", "pipe"],
  });

  const result = await collectExit(smoke, 20000);
  assert.equal(result.code, 0, result.output);
  assert.match(result.output, /P2P 双向消息互通成功/);
});

function waitForOutput(child, pattern, timeoutMs) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`Timed out waiting for: ${pattern}`)), timeoutMs);
    const onData = (chunk) => {
      const text = chunk.toString();
      if (text.includes(pattern)) {
        clearTimeout(timer);
        child.stdout.off("data", onData);
        resolve();
      }
    };
    child.stdout.on("data", onData);
    child.once("exit", (code) => {
      clearTimeout(timer);
      reject(new Error(`Signaling exited early with code ${code}`));
    });
  });
}

function collectExit(child, timeoutMs) {
  return new Promise((resolve, reject) => {
    let output = "";
    const timer = setTimeout(() => {
      terminate(child);
      reject(new Error(`Child process timed out:\n${output}`));
    }, timeoutMs);

    child.stdout.on("data", (chunk) => { output += chunk.toString(); });
    child.stderr.on("data", (chunk) => { output += chunk.toString(); });
    child.once("exit", (code) => {
      clearTimeout(timer);
      resolve({ code, output });
    });
  });
}

function terminate(child) {
  if (!child || child.exitCode !== null) return;
  child.kill();
}
