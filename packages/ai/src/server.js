import http from "node:http";
import { randomUUID } from "node:crypto";
import { WebSocket, WebSocketServer } from "ws";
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
const paymentQuotes = new Map();
const paymentSessions = new Map();
const PAYMENT_TTL_MS = 5 * 60 * 1000;
const edgeDevices = new Map();
const EDGE_COMMAND_TIMEOUT_MS = Number(process.env.EDGE_COMMAND_TIMEOUT_MS || 5000);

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
        edgeDevices: countOnlineEdgeDevices(),
        paymentQuotes: paymentQuotes.size,
        paymentSessions: paymentSessions.size,
        mode: process.env.AI_MODE || "auto",
        openaiKeyConfigured: hasUsableApiKey(process.env.OPENAI_API_KEY),
      });
      return;
    }

    if (req.method === "GET" && requestUrl.pathname === "/devices") {
      const rt = chainRuntime || createMockRuntime();
      let devices = await rt.listDevices({ userAddress: "demo-owner" });
      if (!Array.isArray(devices) || devices.length === 0) {
        devices = await createMockRuntime().listDevices({ userAddress: "demo-owner" });
      }
      sendJson(res, 200, { ok: true, devices: mergeEdgeDeviceStates(devices.map(toWebDevice)) });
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

    if (req.method === "POST" && requestUrl.pathname === "/payments/confirm") {
      const body = await readJson(req);
      const result = confirmPayment(body);
      if (!result.ok) {
        sendJson(res, 400, result);
        return;
      }
      sendJson(res, 200, result);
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
      const paymentSession = getValidPaymentSession(body);
      if (requiresCommandPayment(body) && !paymentSession) {
        sendJson(res, 402, {
          ok: false,
          error: "payment required before executing this device capability",
          code: "payment_required",
          payment: createPaymentQuote(body),
        });
        return;
      }
      const command = paymentSession
        ? {
            ...body,
            paymentProof: toPaymentProof(paymentSession),
          }
        : body;
      const result = await executeDeviceCommand(deviceId, command);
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

const edgeDeviceWss = new WebSocketServer({ noServer: true });

server.on("upgrade", (req, socket, head) => {
  const requestUrl = new URL(req.url ?? "/", `http://${req.headers.host ?? "localhost"}`);
  if (requestUrl.pathname !== "/device/ws") {
    socket.destroy();
    return;
  }

  edgeDeviceWss.handleUpgrade(req, socket, head, (ws) => {
    edgeDeviceWss.emit("connection", ws, req);
  });
});

edgeDeviceWss.on("connection", registerEdgeDevice);

server.listen(PORT, HOST, () => {
  console.log(`OmniLink AI API listening on http://${HOST}:${PORT}`);
  console.log(`Executor: ${USE_P2P ? "P2P (WebRTC via signaling)" : "Mock (in-memory)"}`);
  console.log(`Chain: ${USE_CHAIN ? "TRON (DeviceRegistry)" : "Mock (in-memory)"}`);
  console.log(`ESP32:  ws://localhost:${PORT}/device/ws?deviceId=esp32-paid-light-001`);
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

  if (isEdgeDevice(deviceId)) {
    return sendEdgeDeviceCommand(deviceId, command);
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

function isEdgeDevice(deviceId) {
  return String(deviceId ?? "").startsWith("esp32-") || edgeDevices.has(deviceId);
}

function isPaidEdgeCapability(command = {}) {
  return isEdgeDevice(command.deviceId) && ["pulse"].includes(command.action);
}

function requiresCommandPayment(command = {}) {
  const { deviceId, action } = command;
  if (["clear", "status"].includes(action)) return false;
  return isDisplayDevice(deviceId) || isDisplayAction(action) || isPaidEdgeCapability(command);
}

function createPaymentQuote(command = {}) {
  cleanupExpiredPayments();

  const quoteId = `quote-${randomUUID()}`;
  const { deviceId, action, walletAddress } = command;
  const price = getCapabilityPrice(action);
  const binding = boundDevices.get(deviceId);
  const quote = {
    protocol: "omnilink-x402-v0",
    quoteId,
    amount: price.amount,
    currency: price.currency,
    network: "tron-nile",
    payTo: binding?.owner || "device-owner-wallet",
    walletAddress: walletAddress || "",
    deviceId,
    action,
    memo: `Pay to execute ${action} on ${deviceId}`,
    expiresAt: new Date(Date.now() + PAYMENT_TTL_MS).toISOString(),
  };

  paymentQuotes.set(quoteId, quote);
  return quote;
}

function confirmPayment(body = {}) {
  cleanupExpiredPayments();

  const quote = paymentQuotes.get(body.quoteId);
  if (!quote) {
    return {
      ok: false,
      code: "quote_not_found",
      error: "payment quote not found or expired",
    };
  }

  if (isExpired(quote.expiresAt)) {
    paymentQuotes.delete(quote.quoteId);
    return {
      ok: false,
      code: "quote_expired",
      error: "payment quote expired",
      quoteId: quote.quoteId,
    };
  }

  const walletAddress = body.walletAddress || quote.walletAddress;
  if (!walletAddress) {
    return {
      ok: false,
      code: "wallet_required",
      error: "wallet address is required to confirm payment",
      quoteId: quote.quoteId,
    };
  }

  const paymentSessionId = `pay-${randomUUID()}`;
  const session = {
    paymentSessionId,
    quote,
    walletAddress,
    signature: body.signature || "mock-wallet-confirmation",
    txId: body.txId || `mock-pay-${Date.now().toString(16)}`,
    source: "mock-x402-payment",
    confirmedAt: new Date().toISOString(),
    expiresAt: quote.expiresAt,
  };

  paymentSessions.set(paymentSessionId, session);
  return {
    ok: true,
    paymentSessionId,
    txId: session.txId,
    source: session.source,
    paymentProof: toPaymentProof(session),
  };
}

function getValidPaymentSession(command = {}) {
  cleanupExpiredPayments();

  const paymentSessionId = command.paymentSessionId;
  if (!paymentSessionId) return null;

  const session = paymentSessions.get(paymentSessionId);
  if (!session || isExpired(session.expiresAt)) return null;

  const quote = session.quote;
  const walletMatches = !command.walletAddress || command.walletAddress === session.walletAddress;
  const commandMatches = quote.deviceId === command.deviceId && quote.action === command.action;
  return walletMatches && commandMatches ? session : null;
}

function toPaymentProof(session) {
  const quote = session.quote;
  return {
    protocol: quote.protocol,
    paymentSessionId: session.paymentSessionId,
    quoteId: quote.quoteId,
    amount: quote.amount,
    currency: quote.currency,
    network: quote.network,
    payer: session.walletAddress,
    payTo: quote.payTo,
    txId: session.txId,
    deviceId: quote.deviceId,
    action: quote.action,
    source: session.source,
    confirmedAt: session.confirmedAt,
  };
}

function getCapabilityPrice(action) {
  const prices = {
    show_message: "0.01",
    show_qr: "0.02",
    show_device_status: "0.005",
    set_theme: "0.005",
    pulse: "0.01",
  };

  return {
    amount: prices[action] || "0.01",
    currency: "USDT",
  };
}

function cleanupExpiredPayments() {
  for (const [quoteId, quote] of paymentQuotes) {
    if (isExpired(quote.expiresAt)) paymentQuotes.delete(quoteId);
  }
  for (const [sessionId, session] of paymentSessions) {
    if (isExpired(session.expiresAt)) paymentSessions.delete(sessionId);
  }
}

function isExpired(expiresAt) {
  return Boolean(expiresAt && Date.parse(expiresAt) <= Date.now());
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
    paymentProof: command.paymentProof,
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
    paymentProof: command.paymentProof ?? current.paymentProof ?? null,
    updatedAt: new Date().toISOString(),
  };

  if (command.action === "clear") {
    next.title = "OmniLink Display";
    next.message = "Waiting for authorized command...";
    next.qr = "";
    next.paymentProof = null;
  }
  if (command.action === "show_message") {
    next.title = command.title || (command.paymentProof ? "Paid Capability Executed" : "OmniLink Authorized Message");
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
    paymentProof: null,
    lastAction: "boot",
    updatedAt: new Date().toISOString(),
  };
}

function toWebDevice(device) {
  const deviceId = device.deviceId ?? device.id;
  const binding = boundDevices.get(deviceId);
  const edge = edgeDevices.get(deviceId);
  const base = {
    ...device,
    id: deviceId,
    deviceId,
    owner: device.owner ?? (deviceId === "screen-office-001" ? "Company demo space" : "demo-owner"),
    expiresAt: device.expiresAt ?? (device.access === "granted" ? "Demo session" : "Not granted"),
    connection: device.connection ?? getDeviceConnection(device),
    lastEvent: device.lastEvent ?? getDeviceLastEvent(device),
  };

  const withEdge = edge
    ? {
        ...base,
        name: edge.name || base.name,
        type: edge.deviceType || base.type,
        status: "online",
        connection: "esp32-ws-live",
        lastEvent: `ESP32 heartbeat ${new Date(edge.lastSeen).toLocaleTimeString()}`,
        state: edge.state ?? base.state,
      }
    : base;

  if (!binding) return withEdge;

  return {
    ...withEdge,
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
  const deviceId = String(device.id ?? device.deviceId ?? "");
  if (deviceId.startsWith("esp32-")) return edgeDevices.has(deviceId) ? "esp32-ws-live" : "esp32-ws-standby";
  if (device.type === "Display") return "display-sse";
  if (device.type === "Light" && deviceId.startsWith("midesk")) return "homekit-candidate";
  if (device.type === "Air Conditioner") return "ir-bridge-needed";
  return device.status === "online" ? "p2p-ready" : "offline";
}

function getDeviceLastEvent(device) {
  const deviceId = String(device.id ?? device.deviceId ?? "");
  if (deviceId.startsWith("esp32-")) return "ESP32 WebSocket gateway ready; flash the demo sketch to make it physically respond";
  if (device.type === "Display") return "Open /d on the big screen, then bind this device from the control panel";
  if (device.type === "Light" && deviceId.startsWith("midesk")) return "Discovered via HomeKit mDNS; pairing required before real control";
  if (device.type === "Air Conditioner") return "Old AC needs an IR bridge such as BroadLink or ESP32 IR";
  return device.status === "online" ? "Ready for demo command" : "Device offline";
}

function registerEdgeDevice(ws, req) {
  const requestUrl = new URL(req.url ?? "/", `http://${req.headers.host ?? "localhost"}`);
  const deviceId = requestUrl.searchParams.get("deviceId") || `esp32-${randomUUID().slice(0, 8)}`;
  const previous = edgeDevices.get(deviceId);
  if (previous) {
    cleanupEdgeDevice(previous, "replaced");
    previous.ws.close();
  }
  const record = {
    deviceId,
    ws,
    name: requestUrl.searchParams.get("name") || "ESP32 Paid Light",
    deviceType: requestUrl.searchParams.get("deviceType") || "ESP32 Device",
    capabilities: splitCsv(requestUrl.searchParams.get("capabilities")) || ["pulse", "turn_on", "turn_off", "status"],
    state: { on: false, pulses: 0 },
    connectedAt: new Date().toISOString(),
    lastSeen: Date.now(),
    pending: new Map(),
  };

  edgeDevices.set(deviceId, record);
  console.log(`[edge] ${deviceId} connected via ESP32 WebSocket`);

  sendEdgeJson(record, {
    type: "registered",
    deviceId,
    gateway: "omnilink-edge-ws",
    heartbeatMs: 15000,
  });

  ws.on("message", (raw) => handleEdgeDeviceMessage(record, raw));
  ws.on("close", () => {
    cleanupEdgeDevice(record, "closed");
  });
  ws.on("error", (error) => {
    console.warn(`[edge] ${deviceId} websocket error:`, error.message);
    cleanupEdgeDevice(record, "error");
  });
}

function handleEdgeDeviceMessage(record, raw) {
  record.lastSeen = Date.now();
  let payload;
  try {
    payload = JSON.parse(String(raw));
  } catch {
    return;
  }

  if (payload.type === "hello" || payload.type === "state" || payload.type === "heartbeat") {
    record.name = payload.name || record.name;
    record.deviceType = payload.deviceType || payload.typeLabel || record.deviceType;
    record.capabilities = Array.isArray(payload.capabilities) ? payload.capabilities : record.capabilities;
    record.state = payload.state ?? record.state;
    record.rssi = payload.rssi ?? record.rssi;
    return;
  }

  if (payload.type !== "result" && payload.type !== "ack") return;
  const pending = record.pending.get(payload.requestId);
  if (!pending) return;

  clearTimeout(pending.timeout);
  record.pending.delete(payload.requestId);
  record.state = payload.state ?? record.state;
  pending.resolve({
    ok: payload.ok !== false,
    requestId: payload.requestId,
    deviceId: record.deviceId,
    action: payload.action ?? pending.command.action,
    state: payload.state ?? record.state,
    error: payload.error,
    code: payload.code,
    transport: "esp32-websocket",
    source: "edge-device-gateway",
    receivedAt: new Date().toISOString(),
  });
}

function sendEdgeDeviceCommand(deviceId, command) {
  const record = edgeDevices.get(deviceId);
  if (!record || record.ws.readyState !== WebSocket.OPEN) {
    return {
      ok: false,
      error: "ESP32 device is not connected to the local gateway",
      code: "device_offline",
      deviceId,
      action: command.action,
      transport: "esp32-websocket",
      source: "edge-device-gateway",
      receivedAt: new Date().toISOString(),
    };
  }

  const requestId = randomUUID();
  return new Promise((resolve) => {
    const timeout = setTimeout(() => {
      record.pending.delete(requestId);
      resolve({
        ok: false,
        error: "ESP32 command timed out",
        code: "device_timeout",
        requestId,
        deviceId,
        action: command.action,
        transport: "esp32-websocket",
        source: "edge-device-gateway",
        receivedAt: new Date().toISOString(),
      });
    }, EDGE_COMMAND_TIMEOUT_MS);

    record.pending.set(requestId, { resolve, timeout, command });
    sendEdgeJson(record, {
      type: "command",
      requestId,
      deviceId,
      command: {
        action: command.action,
        value: command.value,
        message: command.message,
        title: command.title,
        paymentProof: command.paymentProof,
      },
    }, (error) => {
      if (!error) return;
      clearTimeout(timeout);
      record.pending.delete(requestId);
      resolve({
        ok: false,
        error: error.message,
        code: "device_send_failed",
        requestId,
        deviceId,
        action: command.action,
        transport: "esp32-websocket",
        source: "edge-device-gateway",
        receivedAt: new Date().toISOString(),
      });
    });
  });
}

function mergeEdgeDeviceStates(devices) {
  const seen = new Set();
  const merged = devices.map((device) => {
    seen.add(device.id);
    return device;
  });

  for (const record of edgeDevices.values()) {
    if (seen.has(record.deviceId)) continue;
    merged.push({
      id: record.deviceId,
      deviceId: record.deviceId,
      name: record.name,
      type: record.deviceType,
      owner: "ESP32 local owner",
      status: "online",
      access: "pending",
      expiresAt: "Grant access before command",
      connection: "esp32-ws-live",
      lastEvent: `ESP32 heartbeat ${new Date(record.lastSeen).toLocaleTimeString()}`,
      state: record.state,
    });
  }

  return merged;
}

function cleanupEdgeDevice(record, reason) {
  if (edgeDevices.get(record.deviceId) !== record) return;
  edgeDevices.delete(record.deviceId);
  for (const pending of record.pending.values()) {
    clearTimeout(pending.timeout);
    pending.resolve({
      ok: false,
      error: `ESP32 disconnected before command completed (${reason})`,
      code: "device_disconnected",
      deviceId: record.deviceId,
      action: pending.command.action,
      transport: "esp32-websocket",
      source: "edge-device-gateway",
      receivedAt: new Date().toISOString(),
    });
  }
  console.log(`[edge] ${record.deviceId} disconnected (${reason})`);
}

function sendEdgeJson(record, payload, callback) {
  record.ws.send(JSON.stringify(payload), callback);
}

function splitCsv(value) {
  if (!value) return null;
  return value.split(",").map((item) => item.trim()).filter(Boolean);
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

function countOnlineEdgeDevices() {
  let count = 0;
  for (const record of edgeDevices.values()) {
    if (record.ws.readyState === WebSocket.OPEN) count += 1;
  }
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
  res.setHeader("Access-Control-Allow-Headers", "Content-Type, X-Payment, X-Payment-Session");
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
