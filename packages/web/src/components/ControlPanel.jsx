import { KeyRound, Lock, MessageSquare, Monitor, Power, QrCode, Snowflake, Sun, Unlock, Zap } from "lucide-react";
import { bindDevice, checkAccess, grantAccess } from "../lib/registry";
import { sendDeviceCommand } from "../lib/peer";

export function ControlPanel({ wallet, device, onEvent, onDeviceBound, t }) {
  if (!device) {
    return (
      <section className="panel empty-state">
        <h2>{t("control.emptyTitle")}</h2>
        <p className="muted">{t("control.emptyCopy")}</p>
      </section>
    );
  }

  async function handleCheckAccess() {
    const result = await checkAccess(wallet?.address, device.id);
    onEvent({
      title: t("control.accessChecked"),
      detail: `${result.allowed ? t("control.activeAccess") : t("control.noAccess")} ${t("source")}: ${result.source}.`,
    });
  }

  async function handleGrantAccess() {
    const result = await grantAccess({
      walletAddress: wallet?.address,
      deviceId: device.id,
      durationHours: 24,
    });
    onEvent({
      title: result.source === "registry-api" ? t("control.grantSent") : t("control.grantMocked"),
      detail: `${result.txId} ${t("for")} ${device.id}. ${t("source")}: ${result.source}.`,
    });
  }

  async function handleBindDevice() {
    const result = await bindDevice({
      walletAddress: wallet?.address,
      deviceId: device.id,
      bindCode: device.bindCode ?? "481185",
    });
    if (!result.ok) {
      onEvent({
        title: t("control.bindingFailed"),
        detail: `${result.error ?? "Binding rejected"} ${t("for")} ${device.id}. ${t("source")}: ${result.source}.`,
      });
      return;
    }
    onEvent({
      title: t("control.deviceBound"),
      detail: `${result.txId} ${t("for")} ${device.id}. ${t("source")}: ${result.source}.`,
    });
    if (result.ok) onDeviceBound?.(result);
  }

  async function handleCommand(action) {
    const value = action === "set_temperature" ? 26 : action === "set_brightness" ? 100 : undefined;
    const message = action === "show_message" ? "OmniLink authorization verified. Welcome to the demo." : undefined;
    const result = await sendDeviceCommand({ deviceId: device.id, action, value, message });
    if (!result.ok) {
      onEvent({
        title: t("control.commandBlocked"),
        detail: `${result.error ?? "Command rejected"} ${t("for")} ${device.id}. ${t("source")}: ${result.source}.`,
      });
      return;
    }
    onEvent({
      title: t("control.commandSent"),
      detail: `${result.action} -> ${result.deviceId} ${t("via")} ${result.transport}. ${t("source")}: ${result.source}.`,
    });
  }

  const commandButtons = getCommandButtons(device.type);
  const isDisplay = device.type === "Display";
  const isBound = !isDisplay || device.bound === true || device.access === "granted";

  return (
    <section className="panel control-panel">
      <div className="section-heading">
        <div>
          <p className="eyebrow">{t("control.eyebrow")}</p>
          <h2>{device.name}</h2>
        </div>
        <span className={`access-pill ${device.access}`}>{device.access}</span>
      </div>

      <div className="device-live-strip">
        <span>
          <span className={`status-dot ${device.status}`} />
          {device.status}
        </span>
        <strong>{device.connection}</strong>
        <p>{device.lastEvent}</p>
      </div>

      <dl className="device-meta">
        <div>
          <dt>{t("control.deviceId")}</dt>
          <dd>{device.id}</dd>
        </div>
        <div>
          <dt>{t("control.owner")}</dt>
          <dd>{device.owner}</dd>
        </div>
        <div>
          <dt>{t("control.expires")}</dt>
          <dd>{device.expiresAt}</dd>
        </div>
        <div>
          <dt>{t("control.connection")}</dt>
          <dd>{device.connection}</dd>
        </div>
        {isDisplay && (
          <div className="binding-card">
            <dt>{t("control.bindCode")}</dt>
            <dd>{device.bindCode ?? "481185"}</dd>
          </div>
        )}
      </dl>

      {isDisplay && (
        <div className={`binding-banner ${isBound ? "bound" : ""}`}>
          <strong>{t("control.bindingTitle")}</strong>
          <p>{isBound ? t("control.bindingBoundCopy") : t("control.bindingCopy")}</p>
        </div>
      )}

      <div className="button-grid">
        {isDisplay && (
          <button onClick={handleBindDevice} disabled={!wallet || isBound}>
            <KeyRound size={18} />
            {isBound ? t("control.deviceBound") : t("control.bind")}
          </button>
        )}
        <button onClick={handleCheckAccess}>
          <KeyRound size={18} />
          {t("control.check")}
        </button>
        <button onClick={handleGrantAccess} disabled={!wallet}>
          <Zap size={18} />
          {t("control.grant")}
        </button>
        {commandButtons.map(({ action, icon: Icon, labelKey }) => (
          <button key={action} onClick={() => handleCommand(action)} disabled={device.status !== "online" || !isBound}>
            <Icon size={18} />
            {t(labelKey)}
          </button>
        ))}
      </div>
    </section>
  );
}

function getCommandButtons(type) {
  if (type === "Light") {
    return [
      { action: "turn_on", icon: Power, labelKey: "control.turnOn" },
      { action: "turn_off", icon: Power, labelKey: "control.turnOff" },
      { action: "set_brightness", icon: Sun, labelKey: "control.brightness" },
    ];
  }

  if (type === "Air Conditioner") {
    return [
      { action: "turn_on", icon: Power, labelKey: "control.turnOn" },
      { action: "turn_off", icon: Power, labelKey: "control.turnOff" },
      { action: "set_temperature", icon: Snowflake, labelKey: "control.temp26" },
    ];
  }

  if (type === "Display") {
    return [
      { action: "show_message", icon: MessageSquare, labelKey: "control.showMessage" },
      { action: "show_device_status", icon: Monitor, labelKey: "control.showStatus" },
      { action: "show_qr", icon: QrCode, labelKey: "control.showQr" },
      { action: "clear", icon: Power, labelKey: "control.clear" },
    ];
  }

  return [
    { action: "unlock", icon: Unlock, labelKey: "control.unlock" },
    { action: "lock", icon: Lock, labelKey: "control.lock" },
  ];
}
