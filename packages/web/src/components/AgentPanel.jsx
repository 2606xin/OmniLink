import { Bot, Send } from "lucide-react";
import { useEffect, useState } from "react";
import { askAgent } from "../lib/aiClient";

export function AgentPanel({ wallet, devices, onEvent, onDeviceUpdate, t }) {
  const [message, setMessage] = useState(t("agent.defaultMessage"));
  const [agentState, setAgentState] = useState({
    reply: t("agent.ready"),
    toolResults: [],
  });
  const [isThinking, setIsThinking] = useState(false);

  useEffect(() => {
    setMessage(t("agent.defaultMessage"));
    setAgentState((current) => ({
      ...current,
      reply: current.toolResults?.length ? current.reply : t("agent.ready"),
    }));
  }, [t]);

  async function handleSubmit(event) {
    event.preventDefault();
    if (!message.trim()) return;

    setIsThinking(true);
    const result = await askAgent({ message, devices, account: wallet?.address });
    setAgentState(result);
    applyToolResults(result.toolResults, onDeviceUpdate);
    onEvent({
      title: t("demo.agentReplied"),
      detail: `${result.source ?? "agent"}${result.model ? ` · ${result.model}` : ""} · ${result.execution ?? "completed"}`,
    });
    if (result.fallbackReason) {
      onEvent({
        title: t("agent.fallbackTitle"),
        detail: `${t("agent.fallbackDetail")} ${result.fallbackReason}`,
      });
    }
    setIsThinking(false);
  }

  return (
    <section className="panel agent-panel">
      <div className="section-heading">
        <div>
          <p className="eyebrow">{t("agent.eyebrow")}</p>
          <h2>{t("agent.title")}</h2>
        </div>
        <Bot size={21} />
      </div>

      <div className="chat-output">
        <p>{agentState.reply}</p>
        {agentState.toolResults?.length > 0 && (
          <div className="tool-results">
            {agentState.toolResults.map((toolResult, index) => (
              <article className="tool-result" key={`${toolResult.name}-${index}`}>
                <strong>{toolResult.name}</strong>
                <small>
                  {toolResult.result?.ok ? "OK" : "ERROR"}
                  {" · "}
                  {toolResult.args?.deviceId ?? "-"}
                  {" · "}
                  {toolResult.args?.action ?? toolResult.result?.source ?? "-"}
                </small>
                <small>{JSON.stringify(toolResult.result)}</small>
              </article>
            ))}
          </div>
        )}
      </div>

      <form className="chat-form" onSubmit={handleSubmit}>
        <input
          value={message}
          onChange={(event) => setMessage(event.target.value)}
          placeholder={t("agent.placeholder")}
        />
        <button type="submit" disabled={isThinking}>
          <Send size={18} />
          {isThinking ? t("agent.thinking") : t("agent.ask")}
        </button>
      </form>
    </section>
  );
}

function applyToolResults(toolResults = [], onDeviceUpdate) {
  for (const toolResult of toolResults) {
    const result = toolResult.result;
    const deviceId = result?.deviceId ?? toolResult.args?.deviceId;
    if (!result?.ok || !deviceId) continue;
    onDeviceUpdate(deviceId, {
      state: result.state,
      access: result.granted ? "granted" : undefined,
      expiresAt: result.expiresAt,
      lastTxId: result.txId,
      lastRequestId: result.requestId,
      lastTransport: result.transport,
      lastSource: result.source,
    });
  }
}
