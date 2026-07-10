# DESIGN.md

## Product Tone

OmniLink is a hackathon-grade IoT authorization console. It should feel like a live operations desk for devices, wallets, AI tools, and chain permissions, not a marketing landing page.

Current visual direction: Google/Material clarity on top of a black crypto-tech surface. The UI should feel engineered, precise, luminous, and trustworthy: black graphite canvas, disciplined dark surfaces, Google-like functional color accents, and visible permission state. Avoid the over-generated look of heavy glow, rainbow gradients, and poster-like effects.

Competitor references:
- Home Assistant: at-a-glance dashboards with cards for device status and direct control.
- SmartThings: natural-language automation that hides complex routine setup behind clear actions.
- Google/Material: simple hierarchy, high contrast, restrained motion, clear state color, and purposeful rounded surfaces.

## Colors

- Canvas: `#05070a`.
- Canvas 2: `#0a0f16`.
- Surface: `#10151f`.
- Raised surface: `#151c28`.
- Ink: `#f8fbff`.
- Muted ink: `#9aa7b7`.
- Border: `#263244`.
- Border strong: `#3a4a62`.
- Google blue: `#4285f4`.
- Google green: `#34a853`.
- Google yellow: `#fbbc04`.
- Google red: `#ea4335`.
- Crypto cyan: `#00d4ff`.
- Graphite: `#0f1720`.

Use subtle animated mesh/grid lines and small accent glows only to support structure. Avoid purple, beige, orange-brown, decorative blobs, rainbow gradients, and one-hue dark-blue palettes.

## Typography

- System sans stack only.
- Page title: 40-48px desktop, 30-34px mobile, line-height about 1.05.
- Section title: 20-24px, weight 800.
- Body: 14-16px, line-height 1.45-1.65.
- Technical metadata: 12-13px, weight 700-800, allow wrapping.
- Letter spacing stays `0`.

## Spacing

- Page max width: about 1280px.
- Desktop grid gap: 16-20px.
- Card padding: 18-24px.
- Dense control rows: 10-14px.
- Mobile outer margin: 12-16px.

## Radius

- Cards and buttons: 8px.
- Pills: 999px.
- Avoid nested decorative cards. Nested boxes are allowed only for repeated rows, metadata, logs, or command groups.

## Shadows

- Use dark elevation and thin luminous borders: `0 24px 80px rgba(0, 0, 0, 0.38)`.
- Interactive rows should rely on border, tint, and focus state before shadow.

## Components

- Top bar: brand, runtime/network badges, language, display link, glassy dark surface.
- Ambient background: a full-page `OmniLink Core` / intelligent Link subject sits behind the console and connects abstract capability nodes. The home variant may use a lightweight CSS 2.5D rotating core, subtle node pulse, and rotating batches of abstract nodes to imply a large device/capability network. It is a product-story animation, not a real-device map, and must never block the control surface.
- Home page: `/` is a product-introduction page with the full ambient animation as the main visual, wallet connection, and a clear route to the console. It uses an A+B+C structure: full-screen OmniLink Core hero, a five-step authorization-to-control flow, and a read-only console preview CTA. It should stay sparse enough for the animation to be visible.
- Console page: `/console` contains the operational demo surfaces for wallet, registry, access, device commands, Agent tools, and logs.
- Console visual discipline: treat `/console` as an operations product, not a crypto poster. Use opaque graphite surfaces, one-pixel borders, little or no elevation, compact rectangular status labels, and 18-28px headings. Keep the ambient graph below 20% visual prominence and keep topology nodes static in the console.
- Hero: compact product state summary with a lightweight 2.5D authorization topology, black crypto grid backdrop, not a marketing hero.
- Hero topology: Wallet, Registry / Chain, Device, and AI Agent nodes connected by subtle SVG packet lines. It explains the demo loop without becoming a heavy 3D scene.
- Device list: card-like selectable rows with icon, status, and access badge.
- Control panel: selected device identity, ownership, access, binding, paid capability quote, and commands in one scannable surface.
- Payment quote: show 402/x402-like payment requirements inline between binding status and command buttons. It should be explicit, compact, and confirmable with a primary action; do not hide price, payer, payee, quote id, or command action behind hover-only UI.
- Wallet and payment actions: expose state as compact three-step flows. Wallet connection shows request -> wallet approval -> connected; paid commands show wallet approval -> asset delivery -> device execution. Mock responses keep a short visual beat so the demo remains legible without pretending the payment is on-chain.
- ESP32 device: present the physical MVP as a normal controllable device row, not as a setup wizard. Its primary paid capability is a visible `pulse` action; free diagnostics such as `status`, `turn_on`, and `turn_off` remain direct controls for hardware verification.
- Demo console: service health and one-click flow should remain visible without stealing the whole page.
- Agent panel: terminal-like console treatment for AI response and tool payloads.
- Event log: timeline-like, newest first, compact and readable.

## Mobile Rules

- Collapse to one column below 900px.
- Buttons and command grids become single column below 540px.
- Text must wrap before shrinking. No horizontal overflow.
- Top bar can wrap; primary controls remain reachable without scrolling sideways.

## Motion

- Keep motion minimal: hover lift/tint, active border, and reduced-motion safe transitions.
- Background motion may use slow data-grid drift, a soft scanline, the ambient OmniLink Core graph, subtle topology packet flow, CSS-only 2.5D core rotation, node pulse, and slow node-batch replacement. It must be non-interactive and disabled under `prefers-reduced-motion`.
- Ambient graph sequence: the first seven seconds show the complete capability catalog, then switch to randomized ten-node samples every five seconds to communicate network scale without permanent clutter.
- Avoid animated blobs, bokeh, particle storms, and hero-poster effects.
- Marketing-scale motion belongs on `/`; `/console` keeps only low-contrast connection lines and functional state changes.

## Accessibility

- Maintain visible focus states for buttons, links, and inputs.
- Preserve color contrast for status pills and dark console text.
- Disabled controls must remain readable and communicate inactivity with opacity plus cursor.

## Prohibited

- Generic full-screen marketing hero that hides the product loop.
- Decorative orb/bokeh backgrounds.
- Purple-heavy, beige-heavy, orange-brown, or generic dark-blue visual themes.
- Inert controls in the core wallet -> device -> access -> command -> agent demo loop.
- Hiding important authorization or binding state behind hover-only UI.
- Repeating glass cards, glow halos, oversized slogans, uppercase labels, or pill controls when a compact row or rectangular status label is sufficient.

## Verification Checklist

- Build succeeds.
- Desktop and mobile layouts have no clipping or horizontal overflow.
- Wallet, device, access, command, AI, and log surfaces are visible and understandable.
- Mock fallback path remains intact.
- Display mode link remains reachable from the top bar.
