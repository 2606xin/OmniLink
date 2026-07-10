import { apiConfig, buildUrl } from "./config";
import { requestJson } from "./http";

export async function sendDeviceCommand({
  deviceId,
  action,
  value,
  message,
  title,
  theme,
  walletAddress,
  paymentSessionId,
}) {
  const url = buildUrl(apiConfig.peerBaseUrl, "/commands");
  if (url) {
    try {
      const result = await requestJson(url, {
        method: "POST",
        body: JSON.stringify({ deviceId, action, value, message, title, theme, walletAddress, paymentSessionId }),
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
        error: result.error,
        code: result.code,
        state: result.state,
        paymentProof: result.paymentProof,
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
      if (error.payload?.code === "payment_required") {
        return {
          ok: false,
          deviceId,
          action,
          error: error.payload.error,
          code: error.payload.code,
          payment: error.payload.payment,
          source: "peer-api",
        };
      }
      console.warn("[OmniLink] peer API failed, using mock command result.", error);
      return mockDeviceCommand({ deviceId, action, value, message }, error.message);
    }
  }

  return mockDeviceCommand({ deviceId, action, value, message });
}

export async function confirmCommandPayment({ quoteId, walletAddress, signature, txId }) {
  const url = buildUrl(apiConfig.peerBaseUrl, "/payments/confirm");
  if (url) {
    try {
      const result = await requestJson(url, {
        method: "POST",
        body: JSON.stringify({ quoteId, walletAddress, signature, txId }),
      });

      return {
        ok: Boolean(result.ok),
        paymentSessionId: result.paymentSessionId,
        txId: result.txId,
        paymentProof: result.paymentProof,
        source: result.source ?? "peer-api",
      };
    } catch (error) {
      return {
        ok: false,
        error: error.payload?.error ?? error.message,
        code: error.payload?.code,
        quoteId,
        source: "peer-api",
      };
    }
  }

  return {
    ok: true,
    paymentSessionId: "mock-payment-session-" + Math.random().toString(16).slice(2, 10),
    txId: "mock-pay-" + Math.random().toString(16).slice(2, 10),
    source: "mock-peer",
  };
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
