const MOCK_WALLET = "TMock8JbQWj5rG9A4Demo";

export async function connectTronWallet() {
  const provider = findTronProvider();

  if (!provider) {
    return createMockWallet(hasEvmWallet() ? "wallet.evmUnsupported" : "wallet.providerMissing");
  }

  try {
    if (provider.request) {
      await provider.request({ method: "tron_requestAccounts" });
    }
  } catch (error) {
    return createMockWallet("wallet.providerRejected", error.message);
  }

  const address = await waitForAddress(provider);

  if (address) {
    const balance = await readTrxBalance(provider, address);
    const network = getNetworkLabel(provider);

    return {
      address,
      balance,
      network,
      networkStatus: getNetworkStatus(network),
      source: provider.source,
    };
  }

  return createMockWallet("wallet.providerLocked");
}

function findTronProvider() {
  if (window.tronLink || window.tronWeb) {
    return {
      label: "TronLink / Nile",
      request: typeof window.tronLink?.request === "function" ? window.tronLink.request.bind(window.tronLink) : null,
      source: "tronlink",
      tronWeb: window.tronWeb ?? window.tronLink?.tronWeb,
    };
  }

  if (window.okxwallet?.tronLink || window.okxwallet?.tronWeb) {
    return {
      label: "OKX Wallet / TRON",
      request:
        typeof window.okxwallet.tronLink?.request === "function"
          ? window.okxwallet.tronLink.request.bind(window.okxwallet.tronLink)
          : null,
      source: "okx-tron",
      tronWeb: window.okxwallet.tronWeb ?? window.okxwallet.tronLink?.tronWeb,
    };
  }

  return null;
}

async function waitForAddress(provider) {
  for (let attempt = 0; attempt < 10; attempt += 1) {
    const address = getAddress(provider.tronWeb) ?? getAddress(window.tronWeb) ?? getAddress(window.okxwallet?.tronWeb);

    if (address) {
      return address;
    }

    await new Promise((resolve) => setTimeout(resolve, 150));
  }

  return null;
}

function getAddress(tronWeb) {
  return tronWeb?.defaultAddress?.base58 ?? null;
}

function getNetworkLabel(provider) {
  return provider.tronWeb?.fullNode?.host ?? window.tronWeb?.fullNode?.host ?? provider.label;
}

function getNetworkStatus(network) {
  const label = network.toLowerCase();

  if (label.includes("nile")) {
    return "nile";
  }

  if (label.includes("api.trongrid.io") || label.includes("mainnet")) {
    return "mainnet";
  }

  return "unknown";
}

function hasEvmWallet() {
  return Boolean(window.ethereum || window.okxwallet?.ethereum);
}

async function readTrxBalance(provider, address) {
  const tronWeb = provider.tronWeb ?? window.tronWeb ?? window.okxwallet?.tronWeb;

  if (typeof tronWeb?.trx?.getBalance !== "function") {
    return { status: "unavailable" };
  }

  try {
    const sun = await tronWeb.trx.getBalance(address);

    return {
      status: isPositiveSun(sun) ? "funded" : "zero",
      sun: String(sun),
      trx: formatSunAsTrx(sun),
    };
  } catch (error) {
    return {
      error: error.message,
      status: "unavailable",
    };
  }
}

function isPositiveSun(sun) {
  try {
    return BigInt(String(sun)) > 0n;
  } catch {
    return false;
  }
}

function formatSunAsTrx(sun) {
  try {
    const value = BigInt(String(sun));
    const whole = value / 1_000_000n;
    const fraction = value % 1_000_000n;
    const fractionText = fraction.toString().padStart(6, "0").replace(/0+$/, "");

    return fractionText ? `${whole}.${fractionText}` : whole.toString();
  } catch {
    return null;
  }
}

function createMockWallet(fallbackKey, fallbackReason) {
  return {
    address: MOCK_WALLET,
    fallbackKey,
    fallbackReason,
    network: "Mock wallet",
    source: "mock",
  };
}
