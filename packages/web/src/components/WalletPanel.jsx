import { Wallet, RefreshCw } from "lucide-react";
import { connectTronWallet } from "../lib/wallet";

export function WalletPanel({ wallet, onWalletChange, t }) {
  async function handleConnect() {
    const nextWallet = await connectTronWallet();
    onWalletChange(nextWallet);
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

      <button className="primary-button" onClick={handleConnect}>
        <RefreshCw size={18} />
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
