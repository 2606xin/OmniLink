# Current Status

## Integration Demo

- [x] Unified frontend API base at `http://127.0.0.1:8787`.
- [x] Legacy three-URL environment variables retained as fallbacks.
- [x] `/chat` defined as server-executed with structured `toolResults`.
- [x] Removed frontend tool re-execution and duplicate Demo Flow commands.
- [x] Shared mock authorization state defaults to deny, then persists grants.
- [x] Chain mode rejects empty or invalid TRON addresses.
- [x] Missing TronLink is surfaced when the backend reports chain mode.
- [x] Root signaling command and cross-platform virtual-device scripts fixed.
- [x] Frontend displays device state, transaction ID, request ID, source, and transport.
- [x] Device package includes a real child-process P2P test.
- [x] Full frontend-to-virtual-lock Playwright test added.

## Runtime Contract

- API contract: `docs/api-contracts.md`
- Backend guide: `docs/backend-api-implementation.md`
- Frontend env template: `packages/web/.env.example`
- Integration command: `npm run test:integration`

## Demo Modes

- Stable local demo: mock authorization plus real WebRTC P2P.
- Nile scenario: contract address `TBZFyNyCBrKq5R6TXhF9rQCLgd2APQcvNx`.
- Frontend default language: Chinese, switchable to English.

## Remaining Team Work

- Validate the Nile contract flow with TronLink and a funded test wallet.
- Assess dependency audit findings separately; do not use `npm audit fix --force`.
- Merge this integration branch into `develop` after team review.
