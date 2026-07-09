import { Activity, Bot, Fingerprint, KeyRound, Link2, Network, RadioTower, ShieldCheck, Wallet } from "lucide-react";

const ambientNodes = [
  { key: "wallet", icon: Wallet, labelKey: "ambient.wallet" },
  { key: "identity", icon: Fingerprint, labelKey: "ambient.identity" },
  { key: "chain", icon: ShieldCheck, labelKey: "ambient.chain" },
  { key: "agent", icon: Bot, labelKey: "ambient.agent" },
  { key: "access", icon: KeyRound, labelKey: "ambient.access" },
  { key: "p2p", icon: RadioTower, labelKey: "ambient.p2p" },
  { key: "things", icon: Network, labelKey: "ambient.things" },
  { key: "data", icon: Activity, labelKey: "ambient.data" },
];

const ambientPaths = [
  "M800 500 C664 324 460 236 260 212",
  "M800 500 C920 320 1130 242 1340 212",
  "M800 500 C798 340 794 210 800 116",
  "M800 500 C590 430 350 448 152 532",
  "M800 500 C1014 420 1258 430 1448 520",
  "M800 500 C696 676 542 796 376 876",
  "M800 500 C918 682 1080 804 1226 876",
  "M800 500 C858 650 858 788 802 926",
  "M800 500 C514 576 322 680 180 814",
  "M800 500 C1080 574 1284 682 1420 814",
];

export function AmbientLinkGraph({ t, variant = "console" }) {
  return (
    <div className={`ambient-link-graph ${variant}-ambient`} aria-hidden="true">
      <div className="ambient-link-stage">
        <svg className="ambient-link-lines" viewBox="0 0 1600 1000">
          <defs>
            <linearGradient id="ambientLinkLine" x1="0" x2="1" y1="0" y2="1">
              <stop offset="0%" stopColor="#4285f4" stopOpacity="0.16" />
              <stop offset="48%" stopColor="#00d4ff" stopOpacity="0.58" />
              <stop offset="100%" stopColor="#34a853" stopOpacity="0.24" />
            </linearGradient>
            <radialGradient id="ambientCoreGlow">
              <stop offset="0%" stopColor="#00d4ff" stopOpacity="0.6" />
              <stop offset="58%" stopColor="#4285f4" stopOpacity="0.18" />
              <stop offset="100%" stopColor="#05070a" stopOpacity="0" />
            </radialGradient>
          </defs>

          <circle className="ambient-core-halo" cx="800" cy="500" r="248" />
          <circle className="ambient-core-halo outer" cx="800" cy="500" r="372" />
          <circle className="ambient-core-halo wide" cx="800" cy="500" r="488" />
          <circle cx="800" cy="500" r="390" fill="url(#ambientCoreGlow)" opacity="0.5" />

          {ambientPaths.map((path, index) => (
            <g key={path}>
              <path className="ambient-link-path base" d={path} />
              <path
                className="ambient-link-path packet"
                d={path}
                style={{ "--packet-delay": `${index * -0.95}s` }}
              />
            </g>
          ))}
        </svg>

        <div className="ambient-core">
          <span className="ambient-core-mark">
            <Link2 size={25} />
          </span>
          <strong>{t("ambient.core")}</strong>
          <small>{t("ambient.coreDetail")}</small>
        </div>

        <div className="ambient-story">
          <span>{t("ambient.storyIdentity")}</span>
          <span>{t("ambient.storyAccess")}</span>
          <span>{t("ambient.storyControl")}</span>
          <span>{t("ambient.storyAutomation")}</span>
        </div>

        {ambientNodes.map(({ key, icon: Icon, labelKey }, index) => (
          <span className={`ambient-node ${key}`} key={key} style={{ "--node-delay": `${index * -0.72}s` }}>
            <Icon size={15} />
            <span>{t(labelKey)}</span>
          </span>
        ))}
      </div>
    </div>
  );
}
