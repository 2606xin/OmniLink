import assert from "node:assert/strict";
import net from "node:net";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { spawn, spawnSync } from "node:child_process";
import { chromium } from "playwright";
import { checkChainAccess } from "../packages/ai/src/chain-runtime.js";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const children = [];
const logs = new Map();

const signalingPort = await findFreePort();
const apiPort = await findFreePort();
const webPort = await findFreePort();
const signalingUrl = `ws://127.0.0.1:${signalingPort}`;
const apiUrl = `http://127.0.0.1:${apiPort}`;
const webUrl = `http://127.0.0.1:${webPort}`;
const walletAddress = "TMock8JbQWj5rG9A4Demo";

try {
  const signaling = startNode("signaling", "packages/device/src/signaling-server.js", {
    SIGNALING_PORT: String(signalingPort),
  });
  await waitForLog(signaling, "signaling server listening", 15000);

  const device = startNode("virtual-device", "packages/device/src/virtual-device.js", {
    DEVICE_ID: "omnilink-lock-001",
    DEVICE_TYPE: "lock",
    SIGNALING_URL: signalingUrl,
  });
  await waitForLog(device, "等待 P2P 连接", 15000);

  const ai = startNode("ai-api", "packages/ai/src/server.js", {
    AI_HOST: "127.0.0.1",
    AI_PORT: String(apiPort),
    AI_MODE: "local",
    AI_EXECUTOR: "p2p",
    SIGNALING_URL: signalingUrl,
    DEVICE_REGISTRY_ADDRESS: "",
    TRON_PRIVATE_KEY: "",
  });
  await waitForLog(ai, "OmniLink AI API listening", 15000);

  const vite = startNode("web", "node_modules/vite/bin/vite.js", {
    VITE_OMNILINK_API: apiUrl,
  }, ["--host", "127.0.0.1", "--port", String(webPort)], path.join(root, "packages/web"));
  await waitForHttp(webUrl, 20000);

  const health = await fetchJson(`${apiUrl}/health`);
  assert.equal(health.ok, true);
  assert.equal(health.executor, "p2p");
  assert.equal(health.chain, "mock");

  const beforeGrant = await postJson(`${apiUrl}/access/check`, {
    walletAddress,
    deviceId: "omnilink-lock-001",
  });
  assert.equal(beforeGrant.allowed, false);

  let invalidWalletReachedContract = false;
  const invalidWalletAllowed = await checkChainAccess({
    checkAccess() {
      invalidWalletReachedContract = true;
      return { call: async () => true };
    },
  }, "omnilink-lock-001", "invalid-wallet");
  assert.equal(invalidWalletAllowed, false);
  assert.equal(invalidWalletReachedContract, false);

  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 1366, height: 980 } });
    await page.goto(webUrl, { waitUntil: "networkidle" });
    await page.getByText("OmniLink 前端工作台").waitFor();

    await page.getByRole("button", { name: "连接钱包" }).click();
    await page.getByText(walletAddress).waitFor();

    await page.getByRole("button", { name: "检查授权" }).click();
    await page.getByText("钱包没有有效授权。", { exact: false }).last().waitFor();

    await page.getByRole("button", { name: "授权 24h" }).click();
    await page.getByText(/mock-tx-/).last().waitFor();

    const afterGrant = await postJson(`${apiUrl}/access/check`, {
      walletAddress,
      deviceId: "omnilink-lock-001",
    });
    assert.equal(afterGrant.allowed, true);

    const commandResponsePromise = page.waitForResponse((response) =>
      response.url() === `${apiUrl}/commands` && response.request().method() === "POST"
    );
    await page.getByRole("button", { name: "开锁" }).click();
    const commandResponse = await commandResponsePromise;
    const commandPayload = await commandResponse.json();
    assert.equal(commandResponse.ok(), true);
    assert.equal(commandPayload.transport, "p2p-direct");
    assert.equal(commandPayload.source, "p2p-persistent");
    await page.getByText(/locked: false/).waitFor();
    await page.getByText(commandPayload.requestId).last().waitFor();
    await page.getByText("p2p-persistent", { exact: true }).last().waitFor();
    await page.getByText("p2p-direct", { exact: true }).last().waitFor();

    const chatResponsePromise = page.waitForResponse((response) =>
      response.url() === `${apiUrl}/chat` && response.request().method() === "POST"
    );
    await page.getByRole("button", { name: "询问" }).click();
    const chatResponse = await chatResponsePromise;
    console.log("[integration] chat request", chatResponse.request().postData());
    const chatPayload = await chatResponse.json();
    console.log("[integration] chat response", JSON.stringify(chatPayload));
    assert.equal(chatResponse.ok(), true);
    assert.equal(chatPayload.execution, "completed");
    assert.equal(chatPayload.toolResults?.length, 1);
    assert.equal("toolCall" in chatPayload, false);
    await page.locator(".tool-result").getByText("control_device").waitFor();
    assert.equal(await page.getByRole("button", { name: "执行建议工具" }).count(), 0);

    await waitFor(() => countOccurrences(logs.get("virtual-device") ?? "", "收到指令") === 2, 15000);
    assert.equal(countOccurrences(logs.get("virtual-device") ?? "", "收到指令"), 2);

    await page.getByRole("button", { name: "EN" }).click();
    await page.getByText("OmniLink Frontend Workspace").waitFor();
    await page.getByText("Natural language control").waitFor();
    await page.getByRole("button", { name: "Ask" }).click();
    await waitFor(() => countOccurrences(logs.get("virtual-device") ?? "", "收到指令") === 3, 15000);
    assert.equal(countOccurrences(logs.get("virtual-device") ?? "", "收到指令"), 3);
  } finally {
    await browser.close();
  }

  console.log("OmniLink integration demo passed.");
} catch (error) {
  console.error(error);
  for (const [name, output] of logs) {
    console.error(`\n--- ${name} ---\n${output}`);
  }
  process.exitCode = 1;
} finally {
  cleanup();
}

function startNode(name, script, env = {}, args = [], cwd = root) {
  const child = spawn(process.execPath, [path.resolve(root, script), ...args], {
    cwd,
    env: { ...process.env, ...env },
    stdio: ["ignore", "pipe", "pipe"],
  });
  children.push(child);
  logs.set(name, "");
  child.stdout.on("data", (chunk) => appendLog(name, chunk));
  child.stderr.on("data", (chunk) => appendLog(name, chunk));
  return child;
}

function appendLog(name, chunk) {
  const text = chunk.toString();
  logs.set(name, `${logs.get(name) ?? ""}${text}`);
  process.stdout.write(`[${name}] ${text}`);
}

function waitForLog(child, text, timeoutMs) {
  const name = children.findIndex((item) => item === child);
  return waitFor(() => {
    if (child.exitCode !== null) {
      throw new Error(`Process exited before readiness: ${text}`);
    }
    return [...logs.values()][name]?.includes(text);
  }, timeoutMs);
}

async function waitForHttp(url, timeoutMs) {
  await waitFor(async () => {
    try {
      const response = await fetch(url);
      return response.ok;
    } catch {
      return false;
    }
  }, timeoutMs);
}

async function waitFor(predicate, timeoutMs, intervalMs = 100) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (await predicate()) return;
    await new Promise((resolve) => setTimeout(resolve, intervalMs));
  }
  throw new Error(`Timed out after ${timeoutMs}ms`);
}

async function fetchJson(url) {
  const response = await fetch(url);
  assert.equal(response.ok, true, `${url} returned HTTP ${response.status}`);
  return response.json();
}

async function postJson(url, body) {
  const response = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  assert.equal(response.ok, true, `${url} returned HTTP ${response.status}`);
  return response.json();
}

function findFreePort() {
  return new Promise((resolve, reject) => {
    const server = net.createServer();
    server.unref();
    server.once("error", reject);
    server.listen(0, "127.0.0.1", () => {
      const { port } = server.address();
      server.close(() => resolve(port));
    });
  });
}

function countOccurrences(value, search) {
  return value.split(search).length - 1;
}

function cleanup() {
  for (const child of children.reverse()) {
    if (child.exitCode !== null) continue;
    if (process.platform === "win32") {
      spawnSync("taskkill", ["/PID", String(child.pid), "/T", "/F"], { stdio: "ignore" });
    } else {
      child.kill("SIGTERM");
    }
  }
}
