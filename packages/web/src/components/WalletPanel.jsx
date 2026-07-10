import { ArrowRight, Check, Link2, RefreshCw, ShieldCheck, Wallet } from "lucide-react";
import { useEffect, useState } from "react";
import { connectTronWallet } from "../lib/wallet";

export function WalletPanel({ wallet, onWalletChange, t }) {
  const [connectionPhase, setConnectionPhase] = useState(wallet ? "connected" : "idle");

  useEffect(() => {
    if (wallet) setConnectionPhase("connected");
  }, [wallet]);

  async function handleConnect() {
    setConnectionPhase("requesting");
    try {
      const nextWallet = await connectTronWallet();
      onWalletChange(nextWallet);
      setConnectionPhase("connected");
    } catch (error) {
      console.error("[OmniLink] wallet connection failed", error);
      setConnectionPhase("failed");
    }
  }

  const providerNote = wallet?.fallbackKey
    ? t(wallet.fallbackKey)
    : wallet?.source
      ? `${t("wallet.providerReady")} · ${wallet.source}`
      : null;
  const networkNote = getNetworkNote(wallet, t);
  const balanceNote = getBalanceNote(wallet, t);

  return (
    <section className="panel wallet-panel">
      <div>
        <p className="eyebrow">{t("wallet.eyebrow")}</p>
        <h2>{t("wallet.title")}</h2>
        <p className="muted">{t("wallet.copy")}</p>
      </div>

      <div className="wallet-card">
        <Wallet size={22} />
        <div>
          <span>{wallet?.address ?? t("wallet.none")}</span>
          <small>{wallet?.network ?? t("wallet.connectFirst")}</small>
          {providerNote && (
            <small className={`wallet-provider-note ${wallet?.fallbackKey ? "warning" : ""}`}>
              {providerNote}
            </small>
          )}
          {networkNote && <small className="wallet-network-note warning">{networkNote}</small>}
          {balanceNote && (
            <small className={`wallet-balance-note ${balanceNote.warning ? "warning" : ""}`}>
              {balanceNote.label}
            </small>
          )}
        </div>
      </div>

      {connectionPhase !== "idle" && (
        <div className={`wallet-action-flow ${connectionPhase}`} role="status" aria-live="polite">
          <div className={`wallet-action-step ${connectionPhase === "requesting" || connectionPhase === "connected" ? "complete" : ""}`}>
            <Wallet size={16} />
            <span>{t("wallet.flowRequest")}</span>
          </div>
          <ArrowRight className="wallet-action-arrow" size={16} />
          <div className={`wallet-action-step ${connectionPhase === "requesting" ? "active" : connectionPhase === "connected" ? "complete" : ""}`}>
            <ShieldCheck size={16} />
            <span>{t("wallet.flowApprove")}</span>
          </div>
          <ArrowRight className="wallet-action-arrow" size={16} />
          <div className={`wallet-action-step ${connectionPhase === "connected" ? "complete" : ""}`}>
            {connectionPhase === "connected" ? <Check size={16} /> : <Link2 size={16} />}
            <span>{t("wallet.flowConnected")}</span>
          </div>
          <p>{t(connectionPhase === "requesting" ? "wallet.flowWaiting" : connectionPhase === "failed" ? "wallet.flowFailed" : "wallet.flowComplete")}</p>
        </div>
      )}

      <button className="primary-button" onClick={handleConnect} disabled={connectionPhase === "requesting"}>
        <RefreshCw className={connectionPhase === "requesting" ? "is-spinning" : ""} size={18} />
        {wallet ? t("wallet.reconnect") : t("wallet.connect")}
      </button>
    </section>
  );
}

function getNetworkNote(wallet, t) {
  if (!wallet || wallet.source === "mock" || wallet.networkStatus === "nile") {
    return null;
  }

  if (wallet.networkStatus === "mainnet") {
    return t("wallet.networkMainnet");
  }

  return t("wallet.networkUnknown");
}

function getBalanceNote(wallet, t) {
  if (!wallet || wallet.source === "mock") {
    return null;
  }

  if (wallet.balance?.status === "zero") {
    return {
      label: `${t("wallet.balance")}: 0 TRX · ${t("wallet.balanceZero")}`,
      warning: true,
    };
  }

  if (wallet.balance?.status === "funded" && wallet.balance.trx) {
    return {
      label: `${t("wallet.balance")}: ${wallet.balance.trx} TRX`,
      warning: false,
    };
  }

  if (wallet.balance?.status === "unavailable") {
    return {
      label: t("wallet.balanceUnavailable"),
      warning: true,
    };
  }

  return null;
}
