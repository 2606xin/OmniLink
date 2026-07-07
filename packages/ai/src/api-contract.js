export function formatExecutedChatResponse({ sessionId, result }) {
  return {
    ok: true,
    execution: "completed",
    sessionId: sessionId ?? "demo-session",
    reply: result.reply,
    toolCalls: result.toolCalls ?? [],
    toolResults: result.toolResults ?? [],
    source: result.source,
    model: result.model,
    fallbackReason: result.fallbackReason,
  };
}
