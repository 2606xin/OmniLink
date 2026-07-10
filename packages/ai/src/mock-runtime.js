import { randomUUID } from "node:crypto";

const DEFAULT_USER = "demo-owner";

const defaultDevices = [
  {
    deviceId: "omnilink-lock-001",
    id: "omnilink-lock-001",
    name: "Lab Door Lock",
    type: "Smart Lock",
    access: "granted",
    status: "online",
    state: { locked: true },
  },
  {
    deviceId: "lamp-demo-002",
    id: "lamp-demo-002",
    name: "Booth Light",
    type: "Light",
    access: "pending",
    status: "online",
    state: { brightness: 0 },
  },
  {
    deviceId: "midesklamp-pro-e2c6",
    id: "midesklamp-pro-e2c6",
    name: "Mi Desk Lamp Pro E2C6",
    type: "Light",
    access: "pending",
    status: "online",
    state: { brightness: 0, on: false, bridge: "homekit-candidate" },
  },
  {
    deviceId: "screen-office-001",
    id: "screen-office-001",
    name: "Office Demo Screen",
    type: "Display",
    access: "pending",
    status: "online",
    bindCode: "481185",
    state: { message: "Waiting for authorized command", theme: "gold", bound: false },
  },
  {
    deviceId: "esp32-paid-light-001",
    id: "esp32-paid-light-001",
    name: "ESP32 Paid Light",
    type: "ESP32 Device",
    access: "pending",
    status: "offline",
    state: { on: false, pulses: 0, bridge: "esp32-ws-standby" },
  },
  {
    deviceId: "ac-living-room-001",
    id: "ac-living-room-001",
    name: "Living Room AC",
    type: "Air Conditioner",
    access: "pending",
    status: "offline",
    state: { temperature: 26, on: false, mode: "cool", bridge: "ir-bridge-needed" },
  },
  {
    deviceId: "speaker-room-003",
    id: "speaker-room-003",
    name: "Meeting Speaker",
    type: "Speaker",
    access: "expired",
    status: "offline",
    state: {},
  },
];

export function createMockRuntime(options = {}) {
  const devices = normalizeDevices(options.devices?.length ? options.devices : defaultDevices);
  const access = new Map();

  for (const device of devices) {
    if (device.access === "granted") {
      access.set(accessKey(DEFAULT_USER, device.deviceId), Number.MAX_SAFE_INTEGER);
    }
  }

  return {
    listDevices: async (context = {}) => {
      const userAddress = context.userAddress ?? DEFAULT_USER;
      return devices.map((device) => ({
        ...device,
        access: isAllowed(access, userAddress, device.deviceId, device.access) ? "granted" : device.access,
      }));
    },

    checkAccess: async (deviceId, userAddress = DEFAULT_USER, context = {}) => {
      const device = findDevice(devices, deviceId);
      if (!device) return false;
      return isAllowed(access, userAddress, device.deviceId, device.access)
        || context.allowMockAccess === true;
    },

    executor: async (deviceId, command) => {
      const device = findDevice(devices, deviceId);
      if (!device) return { ok: false, error: "device not found", code: "device_not_found", deviceId };
      if (device.status === "offline") {
        return { ok: false, error: "device offline", code: "device_offline", deviceId };
      }

      const now = new Date().toISOString();
      const action = command.action;

      if (action === "lock") device.state.locked = true;
      if (action === "unlock") device.state.locked = false;
      if (action === "turn_on") device.state.on = true;
      if (action === "turn_off") device.state.on = false;
      if (action === "pulse") {
        device.state.on = false;
        device.state.pulses = Number(device.state.pulses ?? 0) + 1;
      }
      if (action === "show_message") device.state.message = command.message ?? command.value ?? "Authorization verified.";
      if (action === "show_qr") device.state.qr = command.value ?? command.qr ?? "";
      if (action === "set_theme") device.state.theme = command.value ?? command.theme ?? "gold";
      if (action === "clear") device.state.message = "";
      if (action === "show_device_status") device.state.message = "Display device is online.";
      if (action === "set_brightness") device.state.brightness = clamp(Number(command.value ?? 100), 0, 100);
      if (action === "set_temperature") device.state.temperature = Number(command.value ?? 24);
      if (!["lock", "unlock", "turn_on", "turn_off", "pulse", "status", "set_brightness", "set_temperature", "show_message", "show_qr", "set_theme", "clear", "show_device_status"].includes(action)) {
        return { ok: false, error: `unknown action: ${action}`, code: "unknown_action", deviceId, action };
      }

      return {
        ok: true,
        requestId: randomUUID(),
        deviceId: device.deviceId,
        action,
        state: { ...device.state },
        transport: "mock-executor",
        receivedAt: now,
        source: "mock-ai-runtime",
      };
    },

    grantAccess: async ({ deviceId, userAddress, expiry, durationHours }, context = {}) => {
      const device = findDevice(devices, deviceId);
      if (!device) return { ok: false, error: "device not found", code: "device_not_found", deviceId };

      const grantedTo = userAddress ?? context.userAddress ?? "visitor-demo";
      const expiresAtMs = expiry
        ? Number(expiry) * 1000
        : Date.now() + Number(durationHours ?? 4) * 60 * 60 * 1000;
      access.set(accessKey(grantedTo, device.deviceId), Math.floor(expiresAtMs / 1000));

      return {
        ok: true,
        granted: true,
        txId: `mock-grant-${randomUUID().slice(0, 8)}`,
        deviceId: device.deviceId,
        userAddress: grantedTo,
        expiry: Math.floor(expiresAtMs / 1000),
        expiresAt: new Date(expiresAtMs).toISOString(),
        source: "mock-ai-runtime",
      };
    },
  };
}

function normalizeDevices(devices) {
  return devices.map((device) => ({
    ...device,
    deviceId: device.deviceId ?? device.id,
    id: device.id ?? device.deviceId,
    name: device.name ?? device.deviceId ?? device.id,
    type: device.type ?? "Unknown",
    access: device.access ?? "granted",
    status: device.status ?? "online",
    state: {
      locked: inferLocked(device),
      ...(device.state ?? {}),
    },
  }));
}

function inferLocked(device) {
  if (typeof device.locked === "boolean") return device.locked;
  if (device.state && "locked" in device.state) return device.state.locked;
  return `${device.type ?? ""} ${device.name ?? ""}`.toLowerCase().includes("lock") ? true : undefined;
}

function findDevice(devices, deviceId) {
  return devices.find((device) => device.deviceId === deviceId || device.id === deviceId);
}

function accessKey(userAddress, deviceId) {
  return `${userAddress ?? DEFAULT_USER}:${deviceId}`;
}

function isAllowed(access, userAddress, deviceId, defaultAccess) {
  if (defaultAccess === "granted") return true;
  const expiry = access.get(accessKey(userAddress, deviceId));
  return Boolean(expiry && expiry > Math.floor(Date.now() / 1000));
}

function clamp(value, min, max) {
  if (Number.isNaN(value)) return min;
  return Math.max(min, Math.min(max, value));
}
