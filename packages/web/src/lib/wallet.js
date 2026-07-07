import { apiConfig, buildUrl } from "./config";
import { requestJson } from "./http";

export async function connectTronWallet() {
  const tronWeb = window.tronWeb;

  if (window.tronLink?.request) {
    await window.tronLink.request({ method: "tron_requestAccounts" });
  }

  if (tronWeb?.defaultAddress?.base58) {
    return {
      address: tronWeb.defaultAddress.base58,
      network: tronWeb.fullNode?.host ?? "TronLink",
      source: "tronlink",
    };
  }

  if (apiConfig.unifiedBaseUrl) {
    try {
      const health = await requestJson(buildUrl(apiConfig.unifiedBaseUrl, "/health"));
      if (health.chain && health.chain !== "mock") {
        throw new Error("TronLink is required while the API is running in chain mode.");
      }
    } catch (error) {
      if (error.message.includes("TronLink is required")) {
        throw error;
      }
    }
  }

  return {
    address: "TMock8JbQWj5rG9A4Demo",
    network: "Mock wallet",
    source: "mock",
  };
}
