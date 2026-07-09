import { apiConfig, buildUrl } from "./config";
import { requestJson } from "./http";

export async function sendDeviceCommand({ deviceId, action, value, message, title, theme }) {
  const url = buildUrl(apiConfig.peerBaseUrl, "/commands");
  if (url) {
    try {
      const result = await requestJson(url, {
        method: "POST",
        body: JSON.stringify({ deviceId, action, value, message, title, theme }),
      });

      return {
        ok: Boolean(result.ok),
        requestId: result.requestId,
        deviceId: result.deviceId ?? deviceId,
        action: result.action ?? action,
        value: result.value ?? value,
        message: result.message ?? message,
        transport: result.transport ?? "p2p-api",
        receivedAt: result.receivedAt ?? new Date().toLocaleTimeString(),
        source: "peer-api",
      };
    } catch (error) {
      if (error.payload?.code === "device_not_bound") {
        return {
          ok: false,
          deviceId,
          action,
          error: error.payload.error,
          code: error.payload.code,
          source: "peer-api",
        };
      }
      console.warn("[OmniLink] peer API failed, using mock command result.", error);
      return mockDeviceCommand({ deviceId, action, value, message }, error.message);
    }
  }

  return mockDeviceCommand({ deviceId, action, value, message });
}

async function mockDeviceCommand({ deviceId, action, value, message }, fallbackReason) {
  await new Promise((resolve) => setTimeout(resolve, 420));

  return {
    ok: true,
    requestId: crypto.randomUUID(),
    deviceId,
    action,
    value,
    message,
    transport: "mock-p2p",
    receivedAt: new Date().toLocaleTimeString(),
    source: "mock-peer",
    fallbackReason,
  };
}
