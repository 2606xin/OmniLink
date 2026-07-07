# OmniLink Backend API Implementation Guide

The frontend integrates with one local service:

| Service | URL | Frontend variable |
| --- | --- | --- |
| OmniLink AI/API gateway | `http://127.0.0.1:8787` | `VITE_OMNILINK_API` |

The gateway exposes registry, authorization, P2P command, and AI endpoints.
See `docs/api-contracts.md` for exact request and response shapes.

## Local Setup

Create `packages/web/.env.local`:

```bash
VITE_OMNILINK_API=http://127.0.0.1:8787
```

Start the demo services:

```bash
npm run signaling
npm run device
npm run ai:serve
npm run web
```

The device and AI processes use:

```bash
SIGNALING_URL=ws://127.0.0.1:8080
AI_PORT=8787
AI_EXECUTOR=p2p
```

## Required Behavior

- Enable CORS for the local Vite origin.
- Return JSON and structured errors.
- Report the selected executor and authorization runtime from `GET /health`.
- Keep direct controls on `POST /commands`.
- Treat `POST /chat` as an executed-agent endpoint.
- Return `toolCalls` for traceability and `toolResults` for display.
- Never return a repeatable singular `toolCall`.
- Deny invalid wallet addresses in chain mode.
- Use mock authorization only when no chain address is configured.

## Integration Verification

Run:

```bash
npm test -w @omnilink/ai
npm test -w @omnilink/contracts
npm test -w @omnilink/device
npm run build:web
npm run test:integration
```

The integration test starts signaling, a virtual lock, the AI API, Vite, and
Playwright. It verifies deny-before-grant, grant, direct P2P unlock, one-time
AI execution, real state rendering, and Chinese/English UI modes.
