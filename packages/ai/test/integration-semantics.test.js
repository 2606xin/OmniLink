import { test } from "node:test";
import assert from "node:assert/strict";
import { formatExecutedChatResponse } from "../src/api-contract.js";
import { checkChainAccess } from "../src/chain-runtime.js";
import { planLocalToolCalls } from "../src/local-planner.js";
import { createMockRuntime } from "../src/mock-runtime.js";

test("mock runtime denies unknown users, then persists grants", async () => {
  const runtime = createMockRuntime();
  const walletAddress = "TMock8JbQWj5rG9A4Demo";
  const deviceId = "omnilink-lock-001";

  assert.equal(await runtime.checkAccess(deviceId, walletAddress), false);

  const grant = await runtime.grantAccess({
    deviceId,
    userAddress: walletAddress,
    durationHours: 24,
  });

  assert.equal(grant.ok, true);
  assert.match(grant.txId, /^mock-tx-/);
  assert.equal(await runtime.checkAccess(deviceId, walletAddress), true);
});

test("chain access rejects invalid addresses without calling the contract", async () => {
  let contractCalled = false;
  const contract = {
    checkAccess() {
      contractCalled = true;
      return { call: async () => true };
    },
  };

  const allowed = await checkChainAccess(contract, "omnilink-lock-001", "not-a-tron-address");

  assert.equal(allowed, false);
  assert.equal(contractCalled, false);
});

test("executed chat response exposes results but no repeatable toolCall", () => {
  const response = formatExecutedChatResponse({
    sessionId: "session-1",
    result: {
      reply: "Unlocked.",
      toolCalls: [{ name: "control_device", args: { deviceId: "omnilink-lock-001", action: "unlock" } }],
      toolResults: [{
        name: "control_device",
        args: { deviceId: "omnilink-lock-001", action: "unlock" },
        result: { ok: true, state: { locked: false } },
      }],
      source: "local-planner",
      model: "local-planner",
    },
  });

  assert.equal(response.ok, true);
  assert.equal(response.execution, "completed");
  assert.equal("toolCall" in response, false);
  assert.equal(response.toolResults.length, 1);
});

test("local planner recognizes the Chinese default unlock instruction", async () => {
  const toolCalls = await planLocalToolCalls("帮我打开实验室门锁", {
    devices: [{ id: "omnilink-lock-001", name: "Lab Door Lock", type: "Smart Lock" }],
  });

  assert.deepEqual(toolCalls, [{
    name: "control_device",
    args: { deviceId: "omnilink-lock-001", action: "unlock" },
  }]);
});
