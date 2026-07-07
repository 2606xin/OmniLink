# OmniLink Web API Contracts

The Web app uses one preferred API base URL:

```bash
VITE_OMNILINK_API=http://127.0.0.1:8787
```

The legacy `VITE_OMNILINK_REGISTRY_API`, `VITE_OMNILINK_PEER_API`, and
`VITE_OMNILINK_AI_API` variables remain temporary fallbacks. Empty URLs keep
the matching adapter in mock mode.

## Shared Service

The AI API owns the frontend integration surface:

- `GET /health`
- `GET /devices`
- `POST /access/check`
- `POST /access/grant`
- `POST /commands`
- `POST /chat`

All responses are JSON. Errors return a non-2xx status and:

```json
{
  "error": "Short human-readable error",
  "code": "OPTIONAL_MACHINE_CODE"
}
```

### `GET /health`

```json
{
  "ok": true,
  "service": "omnilink-ai",
  "executor": "p2p",
  "chain": "mock"
}
```

### `GET /devices`

```json
{
  "devices": [
    {
      "id": "omnilink-lock-001",
      "name": "Lab Door Lock",
      "type": "lock",
      "status": "online",
      "access": "pending",
      "state": { "locked": true },
      "source": "api"
    }
  ]
}
```

### `POST /access/check`

Request:

```json
{
  "walletAddress": "TMock8JbQWj5rG9A4Demo",
  "deviceId": "omnilink-lock-001"
}
```

Response:

```json
{
  "allowed": false,
  "expiresAt": null,
  "source": "mock"
}
```

An empty or invalid TRON address must be denied in chain mode. Mock grants are
allowed only when the API is explicitly running without a chain contract.

### `POST /access/grant`

```json
{
  "walletAddress": "TMock8JbQWj5rG9A4Demo",
  "deviceId": "omnilink-lock-001",
  "durationHours": 24
}
```

```json
{
  "ok": true,
  "txId": "mock-tx-...",
  "expiresAt": "2026-06-10T12:00:00.000Z",
  "source": "mock"
}
```

### `POST /commands`

Direct-control buttons use this endpoint.

```json
{
  "deviceId": "omnilink-lock-001",
  "action": "unlock"
}
```

```json
{
  "ok": true,
  "requestId": "req-...",
  "deviceId": "omnilink-lock-001",
  "action": "unlock",
  "state": { "locked": false },
  "transport": "p2p-persistent",
  "source": "api"
}
```

### `POST /chat`

`/chat` always means that the server has already executed all accepted tools.
The frontend must render the results and must not call `/commands` again.

```json
{
  "message": "打开实验室门锁",
  "devices": [
    {
      "id": "omnilink-lock-001",
      "name": "Lab Door Lock",
      "type": "lock",
      "status": "online",
      "access": "granted"
    }
  ]
}
```

```json
{
  "ok": true,
  "execution": "completed",
  "sessionId": "demo-session",
  "reply": "实验室门锁已打开。",
  "toolCalls": [
    {
      "name": "control_device",
      "arguments": {
        "deviceId": "omnilink-lock-001",
        "action": "unlock"
      }
    }
  ],
  "toolResults": [
    {
      "name": "control_device",
      "ok": true,
      "deviceId": "omnilink-lock-001",
      "requestId": "req-...",
      "state": { "locked": false },
      "transport": "p2p-persistent"
    }
  ],
  "source": "local",
  "model": "local-planner"
}
```

The response intentionally has no singular `toolCall` field.

## Frontend Fallback

Mock fallback remains available for the hackathon demo. A configured chain
runtime is strict: invalid wallets, failed chain initialization, or missing
TronLink must be shown as errors rather than reported as successful grants.
