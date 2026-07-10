import {
  ArrowRight,
  Check,
  CircleDollarSign,
  KeyRound,
  Lock,
  MessageSquare,
  Monitor,
  Power,
  QrCode,
  Send,
  Snowflake,
  Sun,
  Unlock,
  Wallet,
  Zap,
} from "lucide-react";
import { useEffect, useState } from "react";
import { bindDevice, checkAccess, grantAccess } from "../lib/registry";
import { confirmCommandPayment, sendDeviceCommand } from "../lib/peer";

export function ControlPanel({ wallet, device, onEvent, onDeviceBound, t }) {
  const [pendingPayment, setPendingPayment] = useState(null);
  const [paymentFlow, setPaymentFlow] = useState(null);

  useEffect(() => {
    setPendingPayment(null);
    setPaymentFlow(null);
  }, [device?.id]);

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
    const command = { deviceId: device.id, action, value, message, walletAddress: wallet?.address };
    const result = await sendDeviceCommand(command);
    if (result.code === "payment_required" && result.payment) {
      setPendingPayment({ payment: result.payment, command });
      setPaymentFlow({ phase: "quote", payment: result.payment });
      onEvent({
        title: t("control.paymentRequired"),
        detail: `${result.payment.amount} ${result.payment.currency} ${t("for")} ${device.id}. ${t("source")}: ${result.source}.`,
      });
      return;
    }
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

  async function handleConfirmPayment() {
    if (!pendingPayment || !wallet?.address) return;

    setPaymentFlow({ phase: "authorizing", payment: pendingPayment.payment });

    const payment = await confirmCommandPayment({
      quoteId: pendingPayment.payment.quoteId,
      walletAddress: wallet.address,
      signature: `mock-confirm:${wallet.address}:${pendingPayment.payment.quoteId}`,
    });

    if (!payment.ok) {
      setPaymentFlow({ phase: "failed", payment: pendingPayment.payment });
      onEvent({
        title: t("control.paymentFailed"),
        detail: `${payment.error ?? "Payment confirmation failed"} ${t("for")} ${device.id}. ${t("source")}: ${payment.source}.`,
      });
      return;
    }

    await visualBeat(420);
    setPaymentFlow({ phase: "delivering", payment: pendingPayment.payment, txId: payment.txId });

    const result = await sendDeviceCommand({
      ...pendingPayment.command,
      walletAddress: wallet.address,
      paymentSessionId: payment.paymentSessionId,
    });

    if (!result.ok) {
      setPaymentFlow({ phase: "failed", payment: pendingPayment.payment, txId: payment.txId });
      onEvent({
        title: t("control.commandBlocked"),
        detail: `${result.error ?? "Command rejected"} ${t("for")} ${device.id}. ${t("source")}: ${result.source}.`,
      });
      return;
    }

    await visualBeat(620);
    setPendingPayment(null);
    setPaymentFlow({
      phase: "delivered",
      payment: pendingPayment.payment,
      txId: payment.txId,
      result,
    });
    onEvent({
      title: t("control.paymentConfirmed"),
      detail: `${payment.txId} ${t("for")} ${result.deviceId}. ${t("source")}: ${payment.source}.`,
    });
    onEvent({
      title: t("control.commandSent"),
      detail: `${result.action} -> ${result.deviceId} ${t("via")} ${result.transport}. ${t("source")}: ${result.source}.`,
    });
  }

  const commandButtons = getCommandButtons(device.type);
  const isDisplay = device.type === "Display";
  const isBound = !isDisplay || device.bound === true || device.access === "granted";
  const quote = pendingPayment?.payment;
  const activePayment = quote ?? paymentFlow?.payment;
  const paymentPhase = paymentFlow?.phase ?? (quote ? "quote" : null);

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

      {activePayment && (
        <div className={`payment-banner payment-${paymentPhase}`}>
          <div>
            <strong>{t("control.paymentTitle")}</strong>
            <p>{t("control.paymentCopy")}</p>
          </div>

          <div className={`payment-delivery-flow ${paymentPhase}`} role="status" aria-live="polite">
            <div className={`payment-flow-step ${getPaymentStepState(paymentPhase, 0)}`}>
              <Wallet size={17} />
              <span>{t("control.paymentWalletStep")}</span>
              <small>{shortValue(wallet?.address) ?? "--"}</small>
            </div>
            <div className="payment-flow-link">
              <ArrowRight size={16} />
              <span className="delivery-packet">
                <CircleDollarSign size={14} />
              </span>
            </div>
            <div className={`payment-flow-step ${getPaymentStepState(paymentPhase, 1)}`}>
              <Send size={17} />
              <span>{t("control.paymentDeliveryStep")}</span>
              <small>
                {activePayment.amount} {activePayment.currency}
              </small>
            </div>
            <div className="payment-flow-link">
              <ArrowRight size={16} />
              <span className="delivery-packet delivery-packet-device">
                <CircleDollarSign size={14} />
              </span>
            </div>
            <div className={`payment-flow-step ${getPaymentStepState(paymentPhase, 2)}`}>
              {paymentPhase === "delivered" ? <Check size={17} /> : <Monitor size={17} />}
              <span>{t("control.paymentDeviceStep")}</span>
              <small>{device.name}</small>
            </div>
            <p>{t(getPaymentPhaseLabelKey(paymentPhase))}</p>
          </div>

          <dl className="payment-meta">
            <div>
              <dt>{t("control.paymentAmount")}</dt>
              <dd>
                {activePayment.amount} {activePayment.currency}
              </dd>
            </div>
            <div>
              <dt>{t("control.paymentAction")}</dt>
              <dd>{activePayment.action}</dd>
            </div>
            <div>
              <dt>{t("control.paymentPayTo")}</dt>
              <dd>{shortValue(activePayment.payTo)}</dd>
            </div>
            <div>
              <dt>{t("control.paymentQuote")}</dt>
              <dd>{shortValue(activePayment.quoteId)}</dd>
            </div>
          </dl>
          {quote ? (
            <div className="payment-actions">
              <button
                className="primary-button"
                onClick={handleConfirmPayment}
                disabled={!wallet || paymentPhase === "authorizing" || paymentPhase === "delivering"}
              >
                <Zap size={18} />
                {t(paymentPhase === "authorizing" ? "control.paymentAuthorizing" : paymentPhase === "delivering" ? "control.paymentDelivering" : "control.paymentConfirm")}
              </button>
              <button
                className="secondary-button"
                onClick={() => {
                  setPendingPayment(null);
                  setPaymentFlow(null);
                }}
              >
                {t("control.paymentCancel")}
              </button>
            </div>
          ) : (
            <div className="payment-receipt">
              <span>
                <Check size={16} />
                {t("control.paymentDelivered")} · {shortValue(paymentFlow?.txId) ?? "--"}
              </span>
              <button className="secondary-button" onClick={() => setPaymentFlow(null)}>
                {t("control.paymentClose")}
              </button>
            </div>
          )}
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

  if (type === "ESP32 Device") {
    return [
      { action: "pulse", icon: Zap, labelKey: "control.pulse" },
      { action: "turn_on", icon: Power, labelKey: "control.turnOn" },
      { action: "turn_off", icon: Power, labelKey: "control.turnOff" },
      { action: "status", icon: Monitor, labelKey: "control.status" },
    ];
  }

  return [
    { action: "unlock", icon: Unlock, labelKey: "control.unlock" },
    { action: "lock", icon: Lock, labelKey: "control.lock" },
  ];
}

function shortValue(value) {
  if (!value || value.length <= 18) return value;
  return `${value.slice(0, 10)}...${value.slice(-6)}`;
}

function getPaymentStepState(phase, step) {
  if (phase === "failed") return "failed";
  if (step === 0) return phase === "quote" || phase === "authorizing" ? "active" : "complete";
  if (step === 1) return phase === "delivering" ? "active" : phase === "delivered" ? "complete" : "pending";
  return phase === "delivered" ? "complete" : "pending";
}

function getPaymentPhaseLabelKey(phase) {
  if (phase === "authorizing") return "control.paymentFlowAuthorizing";
  if (phase === "delivering") return "control.paymentFlowDelivering";
  if (phase === "delivered") return "control.paymentFlowDelivered";
  if (phase === "failed") return "control.paymentFlowFailed";
  return "control.paymentFlowQuote";
}

function visualBeat(milliseconds) {
  return new Promise((resolve) => window.setTimeout(resolve, milliseconds));
}
