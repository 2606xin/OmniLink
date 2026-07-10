# OmniLink Web API Contracts

This document is the current frontend integration contract for OmniLink. The Web app can run in mock mode with no services, or API mode when one or more environment URLs are configured.

## Runtime Configuration

Create `packages/web/.env.local` from `packages/web/.env.example`.

```bash
VITE_OMNILINK_REGISTRY_API=http://127.0.0.1:8787
VITE_OMNILINK_PEER_API=http://127.0.0.1:8787
VITE_OMNILINK_AI_API=http://127.0.0.1:8787
```

All URLs are optional. Empty values keep that adapter in mock mode.

For local repo integration, `packages/ai/src/server.js` can act as a single combined API on port `8787`; it exposes the registry, access, command, chat, and health endpoints used below. Team-owned split services can still use separate ports such as `7001`, `7002`, and `7003` as long as they implement the same contract.

## Service Health

Every configured backend service should expose `GET /health` so the Web integration console can show `connected` or `failed`.

Response:

```json
{
  "ok": true,
  "service": "registry-api"
}
```

## Shared Device Shape

```json
{
  "id": "lock-lab-001",
  "name": "Lab Door Lock",
  "type": "Smart Lock",
  "owner": "TP5x...91aC",
  "status": "online",
  "access": "granted",
  "expiresAt": "2026-06-04 23:59",
  "connection": "p2p-ready",
  "lastEvent": "Locked by device heartbeat"
}
```

Required enum values:

- `status`: `online` or `offline`
- `access`: `granted`, `pending`, or `expired`

## Registry / Contract Adapter

Base URL: `VITE_OMNILINK_REGISTRY_API`

Owner: good person

### GET `/devices`

Response can be either an array or an object with `devices`.

```json
{
  "devices": [
    {
      "id": "lock-lab-001",
      "name": "Lab Door Lock",
      "type": "Smart Lock",
      "owner": "TP5x...91aC",
      "status": "online",
      "access": "granted",
      "expiresAt": "2026-06-04 23:59",
      "connection": "p2p-ready",
      "lastEvent": "Registered on Nile"
    }
  ]
}
```

### POST `/access/check`

Request:

```json
{
  "walletAddress": "TMock8JbQWj5rG9A4Demo",
  "deviceId": "lock-lab-001"
}
```

Response:

```json
{
  "allowed": true,
  "expiresAt": "2026-06-04 23:59"
}
```

### POST `/devices/bind`

Purpose: bind a discoverable or browser-based device to a wallet before commands are accepted. The current local API returns a mock-chain binding transaction; the production contract API should replace `source` and `txId` with the real on-chain result.

Request:

```json
{
  "walletAddress": "TMock8JbQWj5rG9A4Demo",
  "deviceId": "screen-office-001",
  "bindCode": "481185"
}
```

Response:

```json
{
  "ok": true,
  "deviceId": "screen-office-001",
  "owner": "TMock8JbQWj5rG9A4Demo",
  "bindCode": "481185",
  "txId": "mock-bind-19f...",
  "source": "mock-chain-binding"
}
```

### POST `/access/grant`

Request:

```json
{
  "walletAddress": "TMock8JbQWj5rG9A4Demo",
  "deviceId": "lock-lab-001",
  "durationHours": 24
}
```

Response:

```json
{
  "ok": true,
  "txId": "0xabc123"
}
```

## Device / P2P Adapter

Base URL: `VITE_OMNILINK_PEER_API`

Owner: hill son

### POST `/commands`

Supported `action` values for the demo:

- `unlock`
- `lock`
- `turn_on`
- `turn_off`
- `pulse`
- `status`
- `show_message`
- `show_qr`
- `set_theme`
- `clear`
- `show_device_status`

Request:

```json
{
  "deviceId": "lock-lab-001",
  "action": "unlock"
}
```

Response:

```json
{
  "ok": true,
  "requestId": "req-001",
  "deviceId": "lock-lab-001",
  "action": "unlock",
  "transport": "webrtc-p2p",
  "receivedAt": "14:20:00"
}
```

For paid display capabilities and paid ESP32 physical capabilities, the API may return HTTP `402` before execution. This is an OmniLink V0 x402-like flow; it does not require real token transfer yet.

402 response:

```json
{
  "ok": false,
  "error": "payment required before executing this device capability",
  "code": "payment_required",
  "payment": {
    "protocol": "omnilink-x402-v0",
    "quoteId": "quote-...",
    "amount": "0.01",
    "currency": "USDT",
    "network": "tron-nile",
    "payTo": "device-owner-wallet",
    "walletAddress": "TX...",
    "deviceId": "screen-office-001",
    "action": "show_message",
    "memo": "Pay to execute show_message on screen-office-001",
    "expiresAt": "2026-07-09T12:00:00.000Z"
  }
}
```

Retry `POST /commands` with `paymentSessionId` after confirming the quote through `POST /payments/confirm`.

### POST `/payments/confirm`

Purpose: confirm the V0 x402-like quote and receive a payment session that can unlock one matching device command. The current local API creates a mock payment proof; a production facilitator can replace `source` and `txId`.

Request:

```json
{
  "quoteId": "quote-...",
  "walletAddress": "TX...",
  "signature": "mock-confirm:TX...:quote-..."
}
```

Response:

```json
{
  "ok": true,
  "paymentSessionId": "pay-...",
  "txId": "mock-pay-19f...",
  "source": "mock-x402-payment",
  "paymentProof": {
    "protocol": "omnilink-x402-v0",
    "quoteId": "quote-...",
    "amount": "0.01",
    "currency": "USDT",
    "network": "tron-nile",
    "payer": "TX...",
    "payTo": "device-owner-wallet",
    "txId": "mock-pay-19f...",
    "deviceId": "screen-office-001",
    "action": "show_message"
  }
}
```

### Display Receiver

The local AI API can also act as a simple screen bridge for a browser-based display device.

Open this page on the big screen:

```text
http://<web-host>:5173/display.html?deviceId=screen-office-001
```

Short local route:

```text
http://<web-host>:5173/d
```

The page connects to:

```text
GET /display/events?deviceId=screen-office-001
```

Before binding, the page shows its bind code and `POST /commands` rejects display actions with `device_not_bound`. Bind it through `POST /devices/bind`, then send display actions.

Supported display actions through `POST /commands`:

- `show_message`
- `show_qr`
- `set_theme`
- `clear`
- `show_device_status`

All display actions except `clear` currently require the V0 x402-like payment confirmation before execution. The big screen renders the resulting `paymentProof` after the command succeeds.

Example command:

```json
{
  "deviceId": "screen-office-001",
  "action": "show_message",
  "message": "OmniLink authorization verified. Welcome to the demo."
}
```

### ESP32 Edge Device Gateway

The local AI API also accepts physical ESP32 MVP devices over WebSocket:

```text
ws://<api-host>:8787/device/ws?deviceId=esp32-paid-light-001&deviceType=ESP32%20Device&name=ESP32%20Paid%20Light
```

The ESP32 should send a hello payload after connection:

```json
{
  "type": "hello",
  "deviceId": "esp32-paid-light-001",
  "name": "ESP32 Paid Light",
  "deviceType": "ESP32 Device",
  "capabilities": ["pulse", "turn_on", "turn_off", "status"],
  "state": {
    "on": false,
    "pin": 2,
    "rssi": -52
  }
}
```

The server sends commands to the board:

```json
{
  "type": "command",
  "requestId": "req-...",
  "deviceId": "esp32-paid-light-001",
  "command": {
    "action": "pulse",
    "paymentProof": {
      "protocol": "omnilink-x402-v0",
      "txId": "mock-pay-..."
    }
  }
}
```

The board must reply with:

```json
{
  "type": "result",
  "requestId": "req-...",
  "deviceId": "esp32-paid-light-001",
  "action": "pulse",
  "ok": true,
  "state": {
    "on": false,
    "pin": 2,
    "rssi": -52
  }
}
```

The `pulse` capability currently requires the V0 x402-like payment confirmation. `status`, `turn_on`, and `turn_off` are free diagnostic/control actions for the hackathon demo.

## AI Agent Adapter

Base URL: `VITE_OMNILINK_AI_API`

Owner: Russssty

### POST `/chat`

Request:

```json
{
  "message": "帮我打开实验室门锁",
  "devices": []
}
```

Response:

```json
{
  "reply": "I will unlock the lab door.",
  "toolCall": {
    "name": "sendDeviceCommand",
    "arguments": {
      "deviceId": "lock-lab-001",
      "action": "unlock"
    }
  }
}
```

`toolCall` is optional. If present and `name` is `sendDeviceCommand`, the frontend passes `arguments` to the P2P adapter.

## Frontend Fallback Rule

If an API URL is empty, the matching adapter uses mock data. If an API URL is configured but the request fails, the frontend logs the failure in the console, uses mock fallback behavior, and keeps the demo path alive.
