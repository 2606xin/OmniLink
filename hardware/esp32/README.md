# OmniLink ESP32 MVP

This folder contains the fastest physical-device demo path for OmniLink.

## Device

- Device ID: `esp32-paid-light-001`
- Web device type: `ESP32 Device`
- Gateway URL: `ws://<api-host>:8787/device/ws?deviceId=esp32-paid-light-001`
- Primary paid capability: `pulse`
- Free diagnostics: `status`, `turn_on`, `turn_off`

## Flash

1. Open `omnilink-paid-light/omnilink-paid-light.ino` in Arduino IDE.
2. Install ESP32 board support.
3. Install `arduinoWebSockets` by Markus Sattler.
4. Set `WIFI_SSID`, `WIFI_PASSWORD`, and `API_HOST`.
5. Flash the board and open Serial Monitor at `115200`.

## Demo

1. Run the local API:

```bash
npm run ai:serve
```

2. Run the Web app:

```bash
npm run web
```

3. Open `http://localhost:5173/console`.
4. Select `ESP32 Paid Light`.
5. Click `付费脉冲`.
6. Confirm the x402-like mock payment.
7. The ESP32 LED pulses and the command result is logged in the console.

## Notes

- Keep the computer and ESP32 on the same LAN for the local demo.
- `API_HOST` must be the computer LAN IP, not `127.0.0.1`.
- Many ESP32 dev boards use onboard LED pin `2`; change `LED_PIN` if your board uses another pin.
- This MVP intentionally uses WebSocket rather than WebRTC on the microcontroller. The Web app still sends commands through the same `POST /commands` adapter.
