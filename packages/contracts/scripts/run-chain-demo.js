/**
 * Run a real Nile testnet DeviceRegistry flow:
 * registerDevice -> bindOwner -> grantAccess -> checkAccess.
 *
 * Required root .env:
 *   TRON_PRIVATE_KEY
 *   TRON_FULL_NODE
 *   DEVICE_REGISTRY_ADDRESS
 *
 * Optional:
 *   OMNILINK_VISITOR_ADDRESS
 *   OMNILINK_DEMO_DEVICE_ID
 *   OMNILINK_DEMO_PUBKEY
 *   OMNILINK_DEMO_CONNINFO
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import dotenv from "dotenv";
import { TronWeb } from "tronweb";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, "..");
const repoRoot = path.resolve(root, "../..");

dotenv.config({ path: path.join(repoRoot, ".env") });

const ZERO_TRON = "T9yD14Nj9j7xAB4dbGeiX9h8unkKHxuWwb";
const DEVICE_ID = process.env.OMNILINK_DEMO_DEVICE_ID || "omnilink-demo-device-001";
const DEVICE_PUBKEY = process.env.OMNILINK_DEMO_PUBKEY || "demo-device-pubkey";
const DEVICE_CONNINFO = process.env.OMNILINK_DEMO_CONNINFO || "signaling:omnilink-demo-device-001";
const VISITOR_ADDRESS = process.env.OMNILINK_VISITOR_ADDRESS;

if (!process.env.TRON_PRIVATE_KEY) fail("TRON_PRIVATE_KEY missing in root .env");
if (!process.env.DEVICE_REGISTRY_ADDRESS) fail("DEVICE_REGISTRY_ADDRESS missing in root .env");
if (!VISITOR_ADDRESS) fail("OMNILINK_VISITOR_ADDRESS missing in root .env");

const tronWeb = new TronWeb({
  fullHost: process.env.TRON_FULL_NODE || "https://nile.trongrid.io",
  privateKey: process.env.TRON_PRIVATE_KEY,
});

const ownerAddress = tronWeb.defaultAddress.base58;
const artifact = JSON.parse(fs.readFileSync(path.join(root, "build", "DeviceRegistry.json"), "utf8"));
const contract = tronWeb.contract(artifact.abi, process.env.DEVICE_REGISTRY_ADDRESS);

console.log("=== OmniLink Nile Chain Demo ===");
console.log("contract:", process.env.DEVICE_REGISTRY_ADDRESS);
console.log("owner:   ", ownerAddress);
console.log("visitor: ", VISITOR_ADDRESS);
console.log("device:  ", DEVICE_ID);

const balanceSun = await tronWeb.trx.getBalance(ownerAddress);
console.log("balance: ", `${balanceSun / 1_000_000} TRX`);
if (balanceSun <= 0) {
  fail(`owner wallet has no Nile TRX. Fund ${ownerAddress} at https://nileex.io/join/getJoinPage`);
}

const before = await readDevice(DEVICE_ID);

if (!before.registered) {
  const tx = await sendAndWait(contract.registerDevice(DEVICE_ID, DEVICE_PUBKEY, DEVICE_CONNINFO));
  logTx("registerDevice", tx);
} else {
  console.log("registerDevice: skipped, already registered");
}

const afterRegister = await readDevice(DEVICE_ID);
if (isZeroOwner(afterRegister.owner)) {
  const tx = await sendAndWait(contract.bindOwner(DEVICE_ID));
  logTx("bindOwner", tx);
} else if (sameAddress(afterRegister.owner, ownerAddress)) {
  console.log("bindOwner: skipped, already owned by current wallet");
} else {
  fail(`device already owned by ${afterRegister.owner}; use a new OMNILINK_DEMO_DEVICE_ID`);
}

const expiry = Math.floor(Date.now() / 1000) + 15 * 60;
const grantTx = await sendAndWait(contract.grantAccess(DEVICE_ID, VISITOR_ADDRESS, expiry));
logTx("grantAccess", grantTx);

const ownerAllowed = await contract.checkAccess(DEVICE_ID, ownerAddress).call();
const visitorAllowed = await contract.checkAccess(DEVICE_ID, VISITOR_ADDRESS).call();
const finalDevice = await readDevice(DEVICE_ID);

console.log("checkAccess owner:  ", Boolean(ownerAllowed));
console.log("checkAccess visitor:", Boolean(visitorAllowed));
console.log("expiresAt visitor:  ", new Date(expiry * 1000).toISOString());
console.log("device owner:       ", normalizeAddress(finalDevice.owner));
console.log("device connInfo:    ", finalDevice.connInfo);
console.log("tronscan contract:  ", `https://nile.tronscan.org/#/contract/${process.env.DEVICE_REGISTRY_ADDRESS}`);

async function readDevice(deviceId) {
  const raw = await contract.getDevice(deviceId).call();
  if (Array.isArray(raw)) {
    return {
      id: raw[0] || "",
      pubkey: raw[1] || "",
      owner: raw[2] || "",
      connInfo: raw[3] || "",
      registered: Boolean(raw[4]),
    };
  }
  return {
    id: raw.id || "",
    pubkey: raw.pubkey || "",
    owner: raw.owner || "",
    connInfo: raw.connInfo || "",
    registered: Boolean(raw.registered),
  };
}

function logTx(label, tx) {
  console.log(`${label}: ${tx}`);
  console.log(`  https://nile.tronscan.org/#/transaction/${tx}`);
}

async function sendAndWait(method) {
  const tx = normalizeTxId(await method.send({ feeLimit: 100_000_000 }));
  if (!tx) fail("transaction submitted but txId was not returned by TronWeb");

  const deadline = Date.now() + 45_000;
  while (Date.now() < deadline) {
    const info = await tronWeb.trx.getTransactionInfo(tx);
    if (info && Object.keys(info).length > 0) {
      if (info.receipt?.result && info.receipt.result !== "SUCCESS") {
        fail(`transaction ${tx} failed with ${info.receipt.result}`);
      }
      return tx;
    }
    await new Promise((resolve) => setTimeout(resolve, 3000));
  }
  console.warn(`WARN: transaction ${tx} not confirmed within timeout; continuing with txId.`);
  return tx;
}

function normalizeTxId(value) {
  if (typeof value === "string") return value;
  return value?.txid || value?.txID || value?.transaction?.txID || value?.transaction?.txid || "";
}

function isZeroOwner(address) {
  return !address || address === ZERO_TRON || /^0x?0+$/i.test(address) || /^41(?:00){20}$/i.test(address);
}

function sameAddress(a, b) {
  return normalizeAddress(a).toLowerCase() === normalizeAddress(b).toLowerCase();
}

function normalizeAddress(address) {
  if (!address) return "";
  if (/^41[0-9a-f]{40}$/i.test(address)) {
    return tronWeb.address.fromHex(address);
  }
  return String(address);
}

function fail(message) {
  console.error("ERROR:", message);
  process.exit(1);
}
