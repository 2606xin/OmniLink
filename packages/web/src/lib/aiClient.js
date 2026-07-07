import { apiConfig, buildUrl } from "./config";
import { requestJson } from "./http";

export async function askAgent({ message, devices, account }) {
  const url = buildUrl(apiConfig.aiBaseUrl, "/chat");
  if (url) {
    try {
      const result = await requestJson(url, {
        method: "POST",
        body: JSON.stringify({ message, devices, account }),
      });

      return {
        reply: result.reply ?? "Agent returned an empty reply.",
        toolCalls: result.toolCalls ?? [],
        toolResults: result.toolResults ?? [],
        model: result.model,
        execution: result.execution ?? "completed",
        source: result.source ?? "ai-api",
        fallbackReason: result.fallbackReason,
      };
    } catch (error) {
      console.warn("[OmniLink] AI API failed, using mock Agent result.", error);
      return mockAgentReply({ message, devices }, error.message);
    }
  }

  return mockAgentReply({ message, devices });
}

async function mockAgentReply({ message, devices }, fallbackReason) {
  await new Promise((resolve) => setTimeout(resolve, 520));

  const lowerMessage = message.toLowerCase();
  const device = lowerMessage.includes("light")
    ? devices.find((item) => item.type === "Light")
    : devices.find((item) => item.access === "granted") ?? devices[0];

  const action = lowerMessage.includes("unlock") || message.includes("开")
    ? "unlock"
    : lowerMessage.includes("light") || message.includes("灯")
      ? "turn_on"
      : "lock";

  const state = action === "unlock"
    ? { locked: false }
    : action === "lock"
      ? { locked: true }
      : action === "turn_on"
        ? { on: true }
        : {};

  return {
    reply: `Executed ${action.replace("_", " ")} for ${device.name} in mock mode.`,
    toolCalls: [{ name: "control_device", args: { deviceId: device.id, action } }],
    toolResults: [{
      name: "control_device",
      args: { deviceId: device.id, action },
      result: {
        ok: true,
        deviceId: device.id,
        action,
        state,
        source: "mock-ai",
        transport: "mock-executor",
        requestId: crypto.randomUUID(),
      },
    }],
    execution: "completed",
    source: "mock-ai",
    fallbackReason,
  };
}
