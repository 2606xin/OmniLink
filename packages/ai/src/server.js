import http from "node:http";
import { randomUUID } from "node:crypto";
import { createButler, createMockRuntime, DeviceRouter } from "./index.js";
import { createPersistentP2PExecutor } from "./p2p-persistent.js";
import { createChainRuntime, isChainConfigured } from "./chain-runtime.js";
import { loadEnv } from "./env.js";

loadEnv();

const PORT = Number(process.env.AI_PORT || 8787);
const HOST = process.env.AI_HOST || "0.0.0.0";
const displayClients = new Map();
const displayStates = new Map();
const boundDevices = new Map();

// AI_EXECUTOR=p2p 时使用真实 WebRTC P2P 下发；否则走 mock
const USE_P2P = (process.env.AI_EXECUTOR || "mock").toLowerCase() === "p2p";
// 持久 P2P 直连：首次握手后保持 DataChannel，命令 <50ms 送达
const p2pExecutor = USE_P2P ? createPersistentP2PExecutor({
  signalingUrl: process.env.SIGNALING_URL || "ws://localhost:8080",
  connectTimeoutMs: Number(process.env.AI_P2P_CONNECT_TIMEOUT || 10000),
  commandTimeoutMs: Number(process.env.AI_P2P_CMD_TIMEOUT || 5000),
}) : null;

// Chain runtime: auto-detect if DEVICE_REGISTRY_ADDRESS is configured
const USE_CHAIN = isChainConfigured();
let chainRuntime = null;

if (USE_CHAIN) {
  createChainRuntime().then(rt => {
    chainRuntime = rt;
    console.log("⛓️  Chain runtime ready (TRON DeviceRegistry)");
  }).catch(err => {
    console.warn("⚠️  Chain runtime init failed, falling back to mock:", err.message);
  });
}

const server = http.createServer(async (req, res) => {
  setCorsHeaders(res);
  const requestUrl = new URL(req.url ?? "/", `http://${req.headers.host ?? "localhost"}`);

  if (req.method === "OPTIONS") {
    res.writeHead(204);
    res.end();
    return;
  }

  try {
    if (req.method === "GET" && requestUrl.pathname === "/health") {
      sendJson(res, 200, {
        ok: true,
        service: "OmniLink AI API",
        chain: USE_CHAIN ? "tron-nile" : "mock",
        executor: USE_P2P ? "p2p" : "mock",
        displayClients: countDisplayClients(),
        mode: process.env.AI_MODE || "auto",
        openaiKeyConfigured: hasUsableApiKey(process.env.OPENAI_API_KEY),
      });
      return;
    }

    if (req.method === "GET" && requestUrl.pathname === "/devices") {
      const rt = chainRuntime || createMockRuntime();
      const devices = await rt.listDevices({ userAddress: "demo-owner" });
      sendJson(res, 200, { ok: true, devices: devices.map(toWebDevice) });
      return;
    }

    if (req.method === "GET" && requestUrl.pathname === "/display/events") {
      subscribeDisplay(requestUrl, req, res);
      return;
    }

    if (req.method === "GET" && requestUrl.pathname === "/display/state") {
      const deviceId = requestUrl.searchParams.get("deviceId") || "screen-office-001";
      sendJson(res, 200, getDisplayState(deviceId));
      return;
    }

    if (req.method === "POST" && requestUrl.pathname === "/devices/bind") {
      const body = await readJson(req);
      const result = bindDevice(body);
      if (!result.ok) {
        sendJson(res, 400, result);
        return;
      }
      sendJson(res, 200, result);
      return;
    }

    if (req.method === "POST" && requestUrl.pathname === "/access/check") {
      const body = await readJson(req);
      const rt = chainRuntime || createMockRuntime();
      const binding = boundDevices.get(body.deviceId);
      const allowed = binding?.owner === body.walletAddress || await rt.checkAccess(body.deviceId, body.walletAddress);
      sendJson(res, 200, { ok: true, allowed, walletAddress: body.walletAddress, deviceId: body.deviceId, expiresAt: allowed ? "permanent" : null, source: chainRuntime ? "chain" : "mock" });
      return;
    }

    if (req.method === "POST" && requestUrl.pathname === "/access/grant") {
      const body = await readJson(req);
      const rt = chainRuntime || createMockRuntime();
      const result = await rt.grantAccess({ deviceId: body.deviceId, userAddress: body.walletAddress, durationHours: body.durationHours });
      if (body.deviceId && body.walletAddress) {
        boundDevices.set(body.deviceId, {
          ...(boundDevices.get(body.deviceId) ?? {}),
          owner: body.walletAddress,
          grantedAt: new Date().toISOString(),
          txId: result.txId || `mock-grant-${Date.now()}`,
        });
      }
      sendJson(res, 200, { ok: true, ...result });
      return;
    }

    if (req.method === "POST" && requestUrl.pathname === "/commands") {
      const body = await readJson(req);
      const { deviceId, action } = body;
      if (!deviceId || !action) {
        sendJson(res, 400, { ok: false, error: "missing deviceId or action" });
        return;
      }
      if ((isDisplayDevice(deviceId) || isDisplayAction(action)) && !boundDevices.has(deviceId)) {
        sendJson(res, 403, {
          ok: false,
          error: "device must be bound before accepting display commands",
          code: "device_not_bound",
          deviceId,
          state: getDisplayState(deviceId),
        });
        return;
      }
      const result = await executeDeviceCommand(deviceId, body);
      sendJson(res, 200, { ok: true, ...result });
      return;
    }

    if (req.method === "POST" && requestUrl.pathname === "/chat") {
      const body = await readJson(req);
      const response = await handleChat(body);
      sendJson(res, 200, response);
      return;
    }

    sendJson(res, 404, { ok: false, error: "not found" });
  } catch (error) {
    sendJson(res, 500, { ok: false, error: error.message });
  }
});

server.listen(PORT, HOST, () => {
  console.log(`OmniLink AI API listening on http://${HOST}:${PORT}`);
  console.log(`Executor: ${USE_P2P ? "P2P (WebRTC via signaling)" : "Mock (in-memory)"}`);
  console.log(`Chain: ${USE_CHAIN ? "TRON (DeviceRegistry)" : "Mock (in-memory)"}`);
  console.log(`Health: http://localhost:${PORT}/health`);
  console.log(`Chat:   POST http://localhost:${PORT}/chat`);
});

async function handleChat(body) {
  const devices = Array.isArray(body.devices) ? body.devices : undefined;
  const runtime = createMockRuntime({ devices });

  // P2P 模式：用真实 executor 替换 mock executor，其余保持 mock runtime
  const routerOpts = USE_P2P
    ? {
        // If chain runtime is available, use its checkAccess and listDevices
        ...(chainRuntime ? { listDevices: chainRuntime.listDevices, checkAccess: chainRuntime.checkAccess, grantAccess: chainRuntime.grantAccess } : {}),
        ...runtime,
        // Override with chain if available (spread order: chain overrides mock)
        ...(chainRuntime ? { listDevices: chainRuntime.listDevices, checkAccess: chainRuntime.checkAccess, grantAccess: chainRuntime.grantAccess } : {}),
        executor: async (deviceId, command, context) => {
          return executeDeviceCommand(deviceId, command);
        },
      }
    : runtime;

  // Non-P2P mode: also overlay chain if available
  const finalOpts = (!USE_P2P && chainRuntime) ? { ...routerOpts, listDevices: chainRuntime.listDevices, checkAccess: chainRuntime.checkAccess, grantAccess: chainRuntime.grantAccess } : routerOpts;

  const router = new DeviceRouter(finalOpts);
  const butler = createButler({
    router,
    mode: process.env.AI_MODE || "auto",
  });

  const result = await butler.chatDetailed(body.message ?? "", {
    userAddress: body.account ?? body.userAddress ?? "demo-owner",
    sessionId: body.sessionId,
    devices,
  });

  return {
    ok: true,
    sessionId: body.sessionId ?? "demo-session",
    reply: result.reply,
    toolCall: toWebToolCall(result.toolResults),
    toolCalls: result.toolCalls,
    toolResults: result.toolResults,
    source: result.source,
    model: result.model,
    fallbackReason: result.fallbackReason,
  };
}

async function executeDeviceCommand(deviceId, command) {
  if (isDisplayDevice(deviceId) || isDisplayAction(command.action)) {
    return broadcastDisplayCommand(deviceId, command);
  }

  if (USE_P2P) {
    console.log(`[p2p] sending ${command.action} to ${deviceId}`);
    return p2pExecutor(deviceId, command);
  }

  const runtime = createMockRuntime();
  return runtime.executor(deviceId, command);
}

function isDisplayDevice(deviceId) {
  return String(deviceId ?? "").startsWith("screen-");
}

function isDisplayAction(action) {
  return ["show_message", "show_qr", "set_theme", "clear", "show_device_status"].includes(action);
}

function subscribeDisplay(requestUrl, req, res) {
  const deviceId = requestUrl.searchParams.get("deviceId") || "screen-office-001";
  res.writeHead(200, {
    "Content-Type": "text/event-stream",
    "Cache-Control": "no-cache",
    Connection: "keep-alive",
  });

  if (!displayClients.has(deviceId)) displayClients.set(deviceId, new Set());
  displayClients.get(deviceId).add(res);

  sendDisplayEvent(res, "hello", {
    deviceId,
    connectedAt: new Date().toISOString(),
    state: getDisplayState(deviceId),
  });

  req.on("close", () => {
    displayClients.get(deviceId)?.delete(res);
    if (displayClients.get(deviceId)?.size === 0) displayClients.delete(deviceId);
  });
}

function bindDevice(body = {}) {
  const deviceId = body.deviceId || "screen-office-001";
  const owner = body.walletAddress || body.owner || "demo-owner";
  const bindCode = body.bindCode || getDisplayBindCode(deviceId);
  const expectedBindCode = getDisplayBindCode(deviceId);
  if (bindCode !== expectedBindCode) {
    return {
      ok: false,
      error: "invalid bind code",
      code: "invalid_bind_code",
      deviceId,
      bindCode,
      expectedBindCode,
    };
  }

  const txId = `mock-bind-${Date.now().toString(16)}`;
  const binding = {
    deviceId,
    owner,
    bindCode,
    txId,
    source: "mock-chain-binding",
    boundAt: new Date().toISOString(),
  };

  boundDevices.set(deviceId, binding);

  const state = {
    ...getDisplayState(deviceId),
    bound: true,
    owner,
    bindTxId: txId,
    title: "Device Bound",
    message: `screen-office-001 is now bound to ${shortAddress(owner)}. Authorized commands are enabled.`,
    lastAction: "bind_device",
    updatedAt: new Date().toISOString(),
  };
  displayStates.set(deviceId, state);

  for (const client of displayClients.get(deviceId) ?? []) {
    sendDisplayEvent(client, "binding", { ...binding, state });
  }

  return { ok: true, ...binding };
}

function broadcastDisplayCommand(deviceId, command) {
  const state = reduceDisplayState(deviceId, command);
  const payload = {
    ok: true,
    requestId: randomUUID(),
    deviceId,
    action: command.action,
    value: command.value,
    message: command.message,
    title: command.title,
    theme: command.theme,
    state,
    transport: "display-sse",
    source: "display-bridge",
    receivedAt: new Date().toISOString(),
  };

  for (const client of displayClients.get(deviceId) ?? []) {
    sendDisplayEvent(client, "command", payload);
  }

  return payload;
}

function reduceDisplayState(deviceId, command) {
  const current = getDisplayState(deviceId);
  const next = {
    ...current,
    lastAction: command.action,
    updatedAt: new Date().toISOString(),
  };

  if (command.action === "clear") {
    next.title = "OmniLink Display";
    next.message = "Waiting for authorized command...";
    next.qr = "";
  }
  if (command.action === "show_message") {
    next.title = command.title || "OmniLink Authorized Message";
    next.message = command.message || command.value || "Authorization verified. Command accepted.";
    next.qr = "";
  }
  if (command.action === "show_qr") {
    next.title = command.title || "OmniLink QR";
    next.message = command.message || "Scan to join the demo.";
    next.qr = command.value || command.qr || "";
  }
  if (command.action === "set_theme") {
    next.theme = command.value || command.theme || "gold";
  }
  if (command.action === "show_device_status") {
    next.title = "OmniLink Device Status";
    next.message = command.message || "Wallet authorized. Display device is online.";
    next.qr = "";
  }

  displayStates.set(deviceId, next);
  return next;
}

function getDisplayState(deviceId) {
  const binding = boundDevices.get(deviceId);
  return displayStates.get(deviceId) ?? {
    deviceId,
    title: "Bind This Display",
    message: "Use OmniLink control panel to bind this screen before sending commands.",
    theme: "gold",
    qr: "",
    bindCode: getDisplayBindCode(deviceId),
    bound: Boolean(binding),
    owner: binding?.owner ?? "",
    bindTxId: binding?.txId ?? "",
    lastAction: "boot",
    updatedAt: new Date().toISOString(),
  };
}

function toWebDevice(device) {
  const deviceId = device.deviceId ?? device.id;
  const binding = boundDevices.get(deviceId);
  const base = {
    ...device,
    id: deviceId,
    deviceId,
    owner: device.owner ?? (deviceId === "screen-office-001" ? "Company demo space" : "demo-owner"),
    expiresAt: device.expiresAt ?? (device.access === "granted" ? "Demo session" : "Not granted"),
    connection: device.connection ?? getDeviceConnection(device),
    lastEvent: device.lastEvent ?? getDeviceLastEvent(device),
  };

  if (!binding) return base;

  return {
    ...base,
    access: "granted",
    bound: true,
    owner: binding.owner,
    expiresAt: "Bound to wallet",
    bindCode: binding.bindCode,
    bindTxId: binding.txId,
    lastEvent: `Bound by ${shortAddress(binding.owner)}`,
  };
}

function getDeviceConnection(device) {
  if (device.type === "Display") return "display-sse";
  if (device.type === "Light" && String(device.id ?? device.deviceId).startsWith("midesk")) return "homekit-candidate";
  if (device.type === "Air Conditioner") return "ir-bridge-needed";
  return device.status === "online" ? "p2p-ready" : "offline";
}

function getDeviceLastEvent(device) {
  if (device.type === "Display") return "Open /d on the big screen, then bind this device from the control panel";
  if (device.type === "Light" && String(device.id ?? device.deviceId).startsWith("midesk")) return "Discovered via HomeKit mDNS; pairing required before real control";
  if (device.type === "Air Conditioner") return "Old AC needs an IR bridge such as BroadLink or ESP32 IR";
  return device.status === "online" ? "Ready for demo command" : "Device offline";
}

function getDisplayBindCode(deviceId) {
  let hash = 0;
  for (const char of String(deviceId)) hash = (hash * 31 + char.charCodeAt(0)) % 1_000_000;
  return String(hash).padStart(6, "0");
}

function shortAddress(address) {
  if (!address || address.length < 10) return address;
  return `${address.slice(0, 7)}...${address.slice(-4)}`;
}

function sendDisplayEvent(res, event, payload) {
  res.write(`event: ${event}\n`);
  res.write(`data: ${JSON.stringify(payload)}\n\n`);
}

function countDisplayClients() {
  let count = 0;
  for (const clients of displayClients.values()) count += clients.size;
  return count;
}

function toWebToolCall(toolResults = []) {
  const control = toolResults.find((item) => item.name === "control_device" && item.result?.ok === true);
  if (!control) return null;
  const { deviceId, action, value } = control.args;
  return {
    name: "sendDeviceCommand",
    arguments: {
      deviceId,
      action,
      value,
    },
  };
}

function setCorsHeaders(res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET,POST,OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");
}

function sendJson(res, statusCode, payload) {
  res.writeHead(statusCode, { "Content-Type": "application/json" });
  res.end(JSON.stringify(payload));
}

async function readJson(req) {
  const chunks = [];
  for await (const chunk of req) chunks.push(chunk);
  const raw = Buffer.concat(chunks).toString("utf8");
  return raw ? JSON.parse(raw) : {};
}

function hasUsableApiKey(apiKey) {
  return Boolean(apiKey && apiKey !== "your_openai_api_key_here");
}
