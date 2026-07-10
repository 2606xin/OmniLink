# Current Status

## Today

- [x] Scaffold Web frontend package.
- [x] Add mock device registry data.
- [x] Add TronLink-first wallet adapter with mock fallback.
- [x] Add device control actions through a mock P2P adapter.
- [x] Add Agent UI with mock function-calling output.
- [x] Add env-driven API mode with mock fallback.
- [x] Add frontend API contract document.
- [x] Add backend API implementation guide.
- [x] Add integration console with service health checks.
- [x] Add one-click demo flow runner.
- [x] Add Chinese/English language switcher with Chinese as default.
- [x] Align root scripts and env examples for local Web + AI API + P2P virtual-device integration.
- [x] Discover company-network MVP candidate: `MiDeskLampPro-E2C6` (`MJTD02YL`) via HomeKit mDNS at `192.168.20.85:80`.
- [x] Add real-device candidate models for HomeKit desk lamp and IR-controlled legacy AC.
- [x] Add browser-based big-screen receiver `screen-office-001` for the fastest real-device MVP path.
- [x] Add mock-chain device binding flow: display bind code -> wallet bind -> authorized display commands.
- [x] Add visible wallet-provider diagnostics for TronLink / OKX TRON detection, while preserving mock fallback.
- [x] Add TRX balance display after real TRON wallet connection.
- [x] Add a Nile network warning when TronLink is still connected to TRON mainnet or an unknown network.
- [x] Add a full-page ambient OmniLink Core product-story animation connecting wallet, identity, chain, AI, access, P2P, things, and state-stream nodes.
- [x] Split Web into `/` product intro + wallet connect and `/console` operational demo console.
- [x] Expand `/` into the A+B+C homepage: OmniLink Core hero, authorization flow story, and read-only console preview.
- [x] Add lightweight in-app navigation between `/` and `/console` so wallet state survives page transitions.
- [x] Add V0 x402-like paid display command loop: 402 quote -> mock wallet confirmation -> command retry -> big-screen payment proof.
- [x] Add ESP32 edge-device MVP path: WebSocket registration -> paid `pulse` quote -> mock payment confirmation -> physical LED command ack.
- [x] Add ESP32 firmware template for `esp32-paid-light-001`.
- [ ] Replace mock adapters with team-owned contract, P2P, and AI APIs when service URLs are ready.
- [ ] Flash the ESP32 firmware on the physical board and verify LED pulse from the Web console.
- [ ] Pair an owned HomeKit lamp or add a Home Assistant/BroadLink bridge before sending vendor-device physical commands.

## Integration Contracts Needed

| Area | Owner | Needed by Web |
| --- | --- | --- |
| Contract | good person | ABI path, Nile contract address, `checkAccess`, `grantAccess` call shape |
| Device/P2P | hill son | signaling server URL, `deviceId`, command JSON schema |
| AI Agent | Russssty | chat endpoint, function-call response format |

## API Contract

- `docs/api-contracts.md`
- `docs/backend-api-implementation.md`
- `packages/web/.env.example`

## Local Integration Path

- `npm run signaling` starts the WebSocket signaling server on `ws://localhost:8080`.
- `npm run device` starts the default virtual lock with `DEVICE_ID=omnilink-lock-001`.
- `npm run ai:serve:p2p` starts the AI HTTP API on `http://127.0.0.1:8787` and sends commands through real WebRTC P2P.
- The same local AI API accepts ESP32 devices at `ws://<api-host>:8787/device/ws?deviceId=esp32-paid-light-001`.
- Copy `packages/web/.env.example` to `packages/web/.env.local`; the example points registry, peer, and AI adapters at the local AI API, which currently implements all Web contract endpoints.

## Real Device Candidates

| Device | Discovery | Current role | Next requirement |
| --- | --- | --- | --- |
| Mi Desk Lamp Pro E2C6 | HomeKit `_hap._tcp`, `192.168.20.85:80`, model `MJTD02YL`, `sf=1` | Company MVP candidate | Confirm ownership/permission and provide HomeKit pairing code or bridge through Home Assistant |
| Office Demo Screen | Browser display receiver, `screen-office-001` | Fastest real MVP target | Open `http://<web-host>:5173/d` or click Display mode on the Web app |
| ESP32 Paid Light | Local WebSocket edge device, `esp32-paid-light-001` | Fastest physical-device MVP target | Flash `hardware/esp32/omnilink-paid-light/omnilink-paid-light.ino`, set Wi-Fi and API host, then run the paid `pulse` command |
| Living Room AC | Legacy IR remote | Home MVP target | Add BroadLink RM/ESP32 IR bridge before real control |
| Midea MSmartHome camera | Vendor app/cloud | Evidence camera only for now | Use only if RTSP/ONVIF or official integration is available |

## Web Mock Adapter Files

- `packages/web/src/lib/config.js`
- `packages/web/src/lib/health.js`
- `packages/web/src/lib/http.js`
- `packages/web/src/lib/i18n.js`
- `packages/web/src/lib/wallet.js`
- `packages/web/src/lib/registry.js`
- `packages/web/src/lib/peer.js`
- `packages/web/src/lib/aiClient.js`

## MVP Binding Flow

- Open `http://<web-host>:5173/d` on the big screen.
- The screen shows `screen-office-001` and bind code `481185`.
- In the Web control panel, select `Office Demo Screen`, connect wallet, then click `绑定设备`.
- The local API records a mock-chain binding and the screen shows owner + mock tx before display commands are accepted.
- Paid display commands now return an x402-like `402 payment_required` quote first; confirm the mock payment in the control panel, then OmniLink retries the command and the big screen displays payment proof.
- ESP32 paid physical demo: start the local API, flash the ESP32 firmware, select `ESP32 Paid Light`, grant access, click `付费脉冲`, confirm the quote, and the board LED pulses after the command retry.
- Next chain task: replace `mock-chain-binding` with the real DeviceRegistry bind/ownership transaction.
