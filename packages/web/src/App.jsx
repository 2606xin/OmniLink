import { useEffect, useMemo, useState } from "react";
import {
  Activity,
  ArrowRight,
  Bot,
  Boxes,
  Fingerprint,
  KeyRound,
  Monitor,
  RadioTower,
  ShieldCheck,
  Wallet,
} from "lucide-react";
import { fetchDevices } from "./lib/registry";
import { getRuntimeMode } from "./lib/config";
import { createTranslator, defaultLanguage } from "./lib/i18n";
import { connectTronWallet } from "./lib/wallet";
import { WalletPanel } from "./components/WalletPanel";
import { DeviceList } from "./components/DeviceList";
import { ControlPanel } from "./components/ControlPanel";
import { AgentPanel } from "./components/AgentPanel";
import { DemoConsole } from "./components/DemoConsole";
import { LanguageToggle } from "./components/LanguageToggle";
import { HeroTopology } from "./components/HeroTopology";
import { AmbientLinkGraph } from "./components/AmbientLinkGraph";

function App() {
  const [currentRoute, setCurrentRoute] = useState(() => window.location.pathname);
  const [language, setLanguage] = useState(() => localStorage.getItem("omnilink-language") ?? defaultLanguage);
  const [wallet, setWallet] = useState(null);
  const [devices, setDevices] = useState([]);
  const [selectedDeviceId, setSelectedDeviceId] = useState(null);
  const [eventLog, setEventLog] = useState([]);
  const t = useMemo(() => createTranslator(language), [language]);

  useEffect(() => {
    let cancelled = false;

    async function refreshDevices() {
      const nextDevices = await fetchDevices();
      if (cancelled) return;
      setDevices(nextDevices);
      setSelectedDeviceId((currentId) =>
        currentId && nextDevices.some((device) => device.id === currentId)
          ? currentId
          : nextDevices[0]?.id ?? null,
      );
    }

    refreshDevices();
    const refreshTimer = window.setInterval(refreshDevices, 5000);

    return () => {
      cancelled = true;
      window.clearInterval(refreshTimer);
    };
  }, []);

  useEffect(() => {
    localStorage.setItem("omnilink-language", language);
    setEventLog([
      {
        title: t("app.initialEventTitle"),
        detail: t("app.initialEventDetail"),
      },
    ]);
  }, [language, t]);

  const selectedDevice = useMemo(
    () => devices.find((device) => device.id === selectedDeviceId),
    [devices, selectedDeviceId],
  );
  const onlineDeviceCount = useMemo(() => devices.filter((device) => device.status === "online").length, [devices]);
  const runtimeMode = useMemo(() => getRuntimeMode(), []);
  const isDisplayRoute = currentRoute === "/d" || currentRoute === "/screen";
  const isConsoleRoute = currentRoute === "/console";

  useEffect(() => {
    function handlePopState() {
      setCurrentRoute(window.location.pathname);
    }

    window.addEventListener("popstate", handlePopState);
    return () => window.removeEventListener("popstate", handlePopState);
  }, []);

  useEffect(() => {
    if (isDisplayRoute) {
      window.location.replace("/display.html?deviceId=screen-office-001");
    }
  }, [isDisplayRoute]);

  function appendEvent(event) {
    setEventLog((current) => [event, ...current].slice(0, 8));
  }

  async function handleConnectWallet() {
    const nextWallet = await connectTronWallet();
    setWallet(nextWallet);
  }

  function navigateToRoute(event, route) {
    event.preventDefault();
    if (currentRoute !== route) {
      window.history.pushState({}, "", route);
      setCurrentRoute(route);
    }
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function markDeviceBound(result) {
    setDevices((current) =>
      current.map((device) =>
        device.id === result.deviceId
          ? {
              ...device,
              access: "granted",
              bound: true,
              owner: result.walletAddress ?? result.owner ?? device.owner,
              expiresAt: "Bound to wallet",
              bindTxId: result.txId,
              lastEvent: `Bound by ${result.walletAddress ?? result.owner ?? "wallet"}`,
            }
          : device,
      ),
    );
  }

  if (isDisplayRoute) {
    return null;
  }

  if (!isConsoleRoute) {
    const landingFlow = [
      {
        icon: Wallet,
        label: t("landing.flowWallet"),
        copy: t("landing.flowWalletCopy"),
      },
      {
        icon: Fingerprint,
        label: t("landing.flowIdentity"),
        copy: t("landing.flowIdentityCopy"),
      },
      {
        icon: KeyRound,
        label: t("landing.flowAccess"),
        copy: t("landing.flowAccessCopy"),
      },
      {
        icon: RadioTower,
        label: t("landing.flowControl"),
        copy: t("landing.flowControlCopy"),
      },
      {
        icon: Bot,
        label: t("landing.flowAutomation"),
        copy: t("landing.flowAutomationCopy"),
      },
    ];
    const walletSummary = getWalletSummary(wallet, t);
    const runtimeLabel = runtimeMode.label === "API mode" ? t("app.apiMode") : t("app.mockMode");

    return (
      <>
        <AmbientLinkGraph t={t} variant="landing" />
        <main className="landing-shell">
          <header className="landing-topbar">
            <div className="brand-lockup">
              <span className="brand-mark">
                <Boxes size={23} />
              </span>
              <div>
                <h1>OmniLink</h1>
                <p>{t("app.tagline")}</p>
              </div>
            </div>
            <div className="topbar-status">
              <span>
                <ShieldCheck size={16} />
                {t("app.nileReady")}
              </span>
              <LanguageToggle language={language} onLanguageChange={setLanguage} t={t} />
              <a className="nav-link" href="/console" onClick={(event) => navigateToRoute(event, "/console")}>
                {t("nav.console")}
              </a>
            </div>
          </header>

          <section className="landing-hero">
            <div className="landing-copy">
              <p className="hero-kicker">{t("landing.kicker")}</p>
              <h2>{t("landing.title")}</h2>
              <p>{t("landing.copy")}</p>

              <div className="landing-actions">
                <button className="primary-button landing-wallet-button" onClick={handleConnectWallet} type="button">
                  <Wallet size={18} />
                  {wallet ? t("landing.walletConnected") : t("landing.connectWallet")}
                </button>
                <a
                  className="secondary-button landing-console-link"
                  href="/console"
                  onClick={(event) => navigateToRoute(event, "/console")}
                >
                  <ArrowRight size={18} />
                  {t("landing.enterConsole")}
                </a>
              </div>

              <div className={`landing-wallet-note ${wallet ? "connected" : ""}`}>
                <Wallet size={16} />
                <span>{walletSummary}</span>
              </div>

              <div className="landing-status-strip">
                <span>{t("ambient.wallet")}</span>
                <span>{t("ambient.chain")}</span>
                <span>{t("ambient.agent")}</span>
                <span>{t("ambient.p2p")}</span>
              </div>
            </div>
          </section>

          <section className="landing-flow-section" aria-label={t("landing.flowAria")}>
            <div className="landing-section-heading">
              <p className="hero-kicker">{t("landing.flowKicker")}</p>
              <h2>{t("landing.flowTitle")}</h2>
              <p>{t("landing.flowCopy")}</p>
            </div>

            <div className="landing-flow-track">
              {landingFlow.map(({ icon: Icon, label, copy }, index) => (
                <article className="landing-flow-card" key={label}>
                  <span className="landing-flow-index">{index + 1}</span>
                  <span className="landing-flow-icon">
                    <Icon size={20} />
                  </span>
                  <strong>{label}</strong>
                  <p>{copy}</p>
                </article>
              ))}
            </div>
          </section>

          <section className="landing-preview-section">
            <div className="landing-preview-copy">
              <p className="hero-kicker">{t("landing.previewKicker")}</p>
              <h2>{t("landing.previewTitle")}</h2>
              <p>{t("landing.previewCopy")}</p>
              <a
                className="primary-button landing-preview-link"
                href="/console"
                onClick={(event) => navigateToRoute(event, "/console")}
              >
                <ArrowRight size={18} />
                {t("landing.enterConsole")}
              </a>
            </div>

            <div className="console-preview-card" aria-label={t("landing.previewAria")}>
              <div className="console-preview-head">
                <span>{t("demo.title")}</span>
                <strong>{runtimeLabel}</strong>
              </div>
              <div className="console-preview-grid">
                <article>
                  <small>{t("landing.previewWallet")}</small>
                  <strong>{wallet?.address ? shortAddress(wallet.address) : t("landing.walletDisconnected")}</strong>
                  <span>{wallet?.network ?? t("landing.walletRequired")}</span>
                </article>
                <article>
                  <small>{t("landing.previewDevice")}</small>
                  <strong>{selectedDevice?.name ?? t("topology.noDevice")}</strong>
                  <span>{selectedDevice ? `${selectedDevice.status} · ${selectedDevice.connection}` : "--"}</span>
                </article>
                <article>
                  <small>{t("landing.previewAccess")}</small>
                  <strong>{selectedDevice?.access ?? "--"}</strong>
                  <span>{t("landing.previewAccessCopy")}</span>
                </article>
                <article>
                  <small>{t("landing.previewAgent")}</small>
                  <strong>{t("topology.agentReady")}</strong>
                  <span>{t("landing.previewAgentCopy")}</span>
                </article>
              </div>
              <div className="console-preview-flow">
                <span>{t("demo.stepConnect")}</span>
                <span>{t("demo.stepGrant")}</span>
                <span>{t("demo.stepUnlock")}</span>
                <span>{t("demo.stepRunTool")}</span>
              </div>
            </div>
          </section>
        </main>
      </>
    );
  }

  return (
    <>
      <AmbientLinkGraph t={t} variant="console" />
      <main className="app-shell">
        <header className="topbar">
          <div className="brand-lockup">
            <span className="brand-mark">
              <Boxes size={23} />
            </span>
            <div>
              <h1>OmniLink</h1>
              <p>{t("app.tagline")}</p>
            </div>
          </div>
          <div className="topbar-status">
            <span>
              <ShieldCheck size={16} />
              {t("app.nileReady")}
            </span>
            <span>
              <Activity size={16} />
              {runtimeMode.label === "API mode" ? t("app.apiMode") : t("app.mockMode")}
            </span>
            <LanguageToggle language={language} onLanguageChange={setLanguage} t={t} />
            <a className="nav-link" href="/" onClick={(event) => navigateToRoute(event, "/")}>
              {t("nav.home")}
            </a>
            <a className="display-link" href="/display.html?deviceId=screen-office-001">
              <Monitor size={16} />
              {t("app.displayMode")}
            </a>
          </div>
        </header>

        <section className="hero">
          <div className="hero-copy">
            <p className="hero-kicker">{t("app.heroKicker")}</p>
            <h2>{t("app.heroTitle")}</h2>
            <p>{t("app.heroCopy")}</p>
            {runtimeMode.enabledAdapters.length > 0 && (
              <p className="runtime-note">
                {t("app.enabled")}: {runtimeMode.enabledAdapters.join(", ")}
              </p>
            )}
          </div>

          <HeroTopology
            wallet={wallet}
            selectedDevice={selectedDevice}
            deviceCount={devices.length}
            onlineDeviceCount={onlineDeviceCount}
            runtimeMode={runtimeMode}
            t={t}
          />
        </section>

        <DemoConsole
          wallet={wallet}
          onWalletChange={setWallet}
          devices={devices}
          selectedDevice={selectedDevice}
          onEvent={appendEvent}
          t={t}
        />

        <div className="workspace-grid">
          <div className="left-rail">
            <WalletPanel wallet={wallet} onWalletChange={setWallet} t={t} />
            <DeviceList devices={devices} selectedDeviceId={selectedDeviceId} onSelect={setSelectedDeviceId} t={t} />
          </div>
          <div className="main-rail">
            <ControlPanel
              wallet={wallet}
              device={selectedDevice}
              onEvent={appendEvent}
              onDeviceBound={markDeviceBound}
              t={t}
            />
            <AgentPanel wallet={wallet} devices={devices} onEvent={appendEvent} t={t} />
          </div>
        </div>

        <section className="panel event-panel">
          <div className="section-heading">
            <div>
              <p className="eyebrow">{t("app.integrationLog")}</p>
              <h2>{t("app.latestEvents")}</h2>
            </div>
          </div>
          <div className="event-list">
            {eventLog.map((event, index) => (
              <article key={`${event.title}-${index}`}>
                <strong>{event.title}</strong>
                <p>{event.detail}</p>
              </article>
            ))}
          </div>
        </section>
      </main>
    </>
  );
}

function getWalletSummary(wallet, t) {
  if (!wallet?.address) {
    return t("landing.walletDisconnected");
  }

  const balance = wallet.balance?.trx ? `${wallet.balance.trx} TRX` : null;
  return [shortAddress(wallet.address), wallet.network ?? wallet.source, balance].filter(Boolean).join(" · ");
}

function shortAddress(address) {
  if (!address || address.length <= 12) return address;
  return `${address.slice(0, 6)}...${address.slice(-4)}`;
}

export default App;
