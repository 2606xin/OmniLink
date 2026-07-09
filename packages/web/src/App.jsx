import { useEffect, useMemo, useState } from "react";
import { Activity, Boxes, Monitor, ShieldCheck } from "lucide-react";
import { fetchDevices } from "./lib/registry";
import { getRuntimeMode } from "./lib/config";
import { createTranslator, defaultLanguage } from "./lib/i18n";
import { WalletPanel } from "./components/WalletPanel";
import { DeviceList } from "./components/DeviceList";
import { ControlPanel } from "./components/ControlPanel";
import { AgentPanel } from "./components/AgentPanel";
import { DemoConsole } from "./components/DemoConsole";
import { LanguageToggle } from "./components/LanguageToggle";
import { HeroTopology } from "./components/HeroTopology";

function App() {
  if (window.location.pathname === "/d" || window.location.pathname === "/screen") {
    window.location.replace("/display.html?deviceId=screen-office-001");
    return null;
  }

  const [language, setLanguage] = useState(() => localStorage.getItem("omnilink-language") ?? defaultLanguage);
  const [wallet, setWallet] = useState(null);
  const [devices, setDevices] = useState([]);
  const [selectedDeviceId, setSelectedDeviceId] = useState(null);
  const [eventLog, setEventLog] = useState([]);
  const t = useMemo(() => createTranslator(language), [language]);

  useEffect(() => {
    fetchDevices().then((nextDevices) => {
      setDevices(nextDevices);
      setSelectedDeviceId(nextDevices[0]?.id ?? null);
    });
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

  function appendEvent(event) {
    setEventLog((current) => [event, ...current].slice(0, 8));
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

  return (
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
  );
}

export default App;
