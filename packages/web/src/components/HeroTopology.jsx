import { Bot, RadioTower, ShieldCheck, Wallet } from "lucide-react";

export function HeroTopology({ wallet, selectedDevice, deviceCount, onlineDeviceCount, runtimeMode, t }) {
  const runtimeLabel = runtimeMode.label === "API mode" ? t("app.apiMode") : t("app.mockMode");
  const walletDetail = wallet?.address
    ? `${shortAddress(wallet.address)} · ${wallet.network ?? wallet.source ?? t("topology.walletConnected")}`
    : t("topology.walletFallback");
  const deviceDetail = selectedDevice
    ? `${selectedDevice.status} · ${selectedDevice.access}`
    : t("topology.noDeviceDetail");

  const stats = [
    { label: t("app.demoDevices"), value: deviceCount },
    { label: t("app.onlineDevices"), value: onlineDeviceCount },
    { label: t("app.accessState"), value: selectedDevice?.access ?? "--" },
    { label: t("app.runtimeState"), value: runtimeLabel },
  ];

  return (
    <div className="hero-topology" aria-label={t("topology.aria")}>
      <div className="topology-stage">
        <svg className="topology-lines" viewBox="0 0 600 320" aria-hidden="true">
          <defs>
            <linearGradient id="topologyLine" x1="0" x2="1" y1="0" y2="1">
              <stop offset="0%" stopColor="#4285f4" stopOpacity="0.26" />
              <stop offset="52%" stopColor="#00d4ff" stopOpacity="0.56" />
              <stop offset="100%" stopColor="#34a853" stopOpacity="0.34" />
            </linearGradient>
          </defs>
          <path className="topology-path base" d="M118 184 C214 160 238 132 310 128" />
          <path className="topology-path base" d="M344 142 C430 146 462 184 524 198" />
          <path className="topology-path base" d="M372 72 C440 82 486 128 524 182" />
          <path className="topology-path pulse pulse-one" d="M118 184 C214 160 238 132 310 128" />
          <path className="topology-path pulse pulse-two" d="M344 142 C430 146 462 184 524 198" />
          <path className="topology-path pulse pulse-three" d="M372 72 C440 82 486 128 524 182" />
        </svg>

        <TopologyNode
          className="wallet"
          icon={Wallet}
          label={t("topology.wallet")}
          value={walletDetail}
        />
        <TopologyNode
          className="registry"
          icon={ShieldCheck}
          label={t("topology.registry")}
          value={`${t("app.nileReady")} · ${runtimeLabel}`}
        />
        <TopologyNode
          className="device"
          icon={RadioTower}
          label={t("topology.device")}
          value={selectedDevice?.name ?? t("topology.noDevice")}
          meta={deviceDetail}
        />
        <TopologyNode
          className="agent"
          icon={Bot}
          label={t("topology.agent")}
          value={t("topology.agentReady")}
        />
      </div>

      <div className="topology-stats">
        {stats.map((stat) => (
          <article key={stat.label}>
            <strong>{stat.value}</strong>
            <span>{stat.label}</span>
          </article>
        ))}
      </div>
    </div>
  );
}

function TopologyNode({ className, icon: Icon, label, value, meta }) {
  return (
    <article className={`topology-node ${className}`}>
      <span className="topology-node-icon">
        <Icon size={18} />
      </span>
      <span>
        <small>{label}</small>
        <strong>{value}</strong>
        {meta && <em>{meta}</em>}
      </span>
    </article>
  );
}

function shortAddress(address) {
  if (!address || address.length <= 12) return address;
  return `${address.slice(0, 6)}...${address.slice(-4)}`;
}
