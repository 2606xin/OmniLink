import { useEffect, useState } from "react";
import {
  Activity,
  Bot,
  Cpu,
  Fingerprint,
  Gauge,
  KeyRound,
  Lightbulb,
  Link2,
  Monitor,
  Network,
  RadioTower,
  ShieldCheck,
  Wallet,
  Webcam,
  Zap,
} from "lucide-react";

const ambientNodeCatalog = [
  { id: "wallet", icon: Wallet, labelKey: "ambient.wallet" },
  { id: "identity", icon: Fingerprint, labelKey: "ambient.identity" },
  { id: "chain", icon: ShieldCheck, labelKey: "ambient.chain" },
  { id: "agent", icon: Bot, labelKey: "ambient.agent" },
  { id: "access", icon: KeyRound, labelKey: "ambient.access" },
  { id: "p2p", icon: RadioTower, labelKey: "ambient.p2p" },
  { id: "things", icon: Network, labelKey: "ambient.things" },
  { id: "data", icon: Activity, labelKey: "ambient.data" },
  { id: "smart-display", icon: Monitor, labelKey: "ambient.smartDisplay" },
  { id: "smart-light", icon: Lightbulb, labelKey: "ambient.smartLight" },
  { id: "edge-device", icon: Cpu, labelKey: "ambient.edgeDevice" },
  { id: "camera", icon: Webcam, labelKey: "ambient.camera" },
  { id: "energy-meter", icon: Gauge, labelKey: "ambient.energyMeter" },
  { id: "local-bridge", icon: RadioTower, labelKey: "ambient.localBridge" },
  { id: "device-mesh", icon: Network, labelKey: "ambient.deviceMesh" },
  { id: "telemetry", icon: Activity, labelKey: "ambient.telemetry" },
  { id: "payer", icon: Wallet, labelKey: "ambient.payer" },
  { id: "registry-proof", icon: ShieldCheck, labelKey: "ambient.registryProof" },
  { id: "x402-quote", icon: Zap, labelKey: "ambient.x402Quote" },
  { id: "agent-tools", icon: Bot, labelKey: "ambient.agentTools" },
  { id: "session-key", icon: KeyRound, labelKey: "ambient.sessionKey" },
  { id: "command-ack", icon: RadioTower, labelKey: "ambient.commandAck" },
  { id: "owner-share", icon: Network, labelKey: "ambient.ownerShare" },
  { id: "proof-stream", icon: Activity, labelKey: "ambient.proofStream" },
];

const ambientNodeSlots = [
  [12, 16], [26, 10], [42, 14], [58, 9], [74, 15], [88, 22],
  [8, 38], [23, 32], [39, 29], [61, 30], [78, 35], [92, 43],
  [9, 60], [23, 67], [40, 72], [60, 69], [78, 65], [91, 57],
  [14, 82], [29, 89], [45, 84], [61, 89], [76, 82], [88, 76],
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
  const [networkState, setNetworkState] = useState(() => ({
    generation: 0,
    nodes: layoutNodes(ambientNodeCatalog, 0),
  }));

  useEffect(() => {
    const prefersReducedMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches;
    if (prefersReducedMotion) return undefined;

    let interval;
    const firstRotation = window.setTimeout(() => {
      setNetworkState((current) => createRandomNetworkState(current.generation + 1));
      interval = window.setInterval(() => {
        setNetworkState((current) => createRandomNetworkState(current.generation + 1));
      }, 5000);
    }, 7200);

    return () => {
      window.clearTimeout(firstRotation);
      if (interval) window.clearInterval(interval);
    };
  }, []);

  const isCompleteNetwork = networkState.generation === 0;

  return (
    <div className={`ambient-link-graph ${variant}-ambient`} aria-hidden="true">
      <div className={`ambient-link-stage ${isCompleteNetwork ? "network-intro" : "network-random"}`}>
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
          <div className="ambient-core-orbit" />
          <div className="ambient-core-shell">
            <span className="ambient-core-mark">
              <Link2 size={25} />
            </span>
            <strong>{t("ambient.core")}</strong>
            <small>{t("ambient.coreDetail")}</small>
          </div>
        </div>

        <div className="ambient-story">
          <span>{t("ambient.storyIdentity")}</span>
          <span>{t("ambient.storyAccess")}</span>
          <span>{t("ambient.storyControl")}</span>
          <span>{t("ambient.storyAutomation")}</span>
        </div>

        {networkState.nodes.map(({ id, icon: Icon, labelKey, x, y }, index) => (
          <span
            className="ambient-node"
            key={`${networkState.generation}-${id}`}
            style={{ left: `${x}%`, top: `${y}%`, "--node-delay": `${index * -0.22}s` }}
          >
            <Icon size={15} />
            <span>{t(labelKey)}</span>
          </span>
        ))}
      </div>
    </div>
  );
}

function layoutNodes(nodes, offset) {
  return nodes.map((node, index) => {
    const [x, y] = ambientNodeSlots[(index + offset) % ambientNodeSlots.length];
    return { ...node, x, y };
  });
}

function createRandomNetworkState(generation) {
  const shuffledNodes = [...ambientNodeCatalog];
  for (let index = shuffledNodes.length - 1; index > 0; index -= 1) {
    const swapIndex = Math.floor(Math.random() * (index + 1));
    [shuffledNodes[index], shuffledNodes[swapIndex]] = [shuffledNodes[swapIndex], shuffledNodes[index]];
  }

  const slotOffset = Math.floor(Math.random() * ambientNodeSlots.length);
  return {
    generation,
    nodes: layoutNodes(shuffledNodes.slice(0, 10), slotOffset),
  };
}
