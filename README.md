# Thuis cards for Home Assistant

Four custom dashboard cards in one file, no build step and no dependencies:

| Card | Purpose |
| --- | --- |
| `custom:thuis-climate-card` | Priority rooms with real setpoints (honours the thermostat's min/max/step), plus a collapsible "All rooms" list |
| `custom:thuis-map-card` | Explicitly configured people/trackers, shown with your display names only |
| `custom:thuis-media-card` | TV remote (D-pad/OK, Home/Back, volume + mute, transport, app shortcuts), stereo, and a stateless IR soundbar |
| `custom:thuis-car-card` | Configurable EV readings; every command asks for confirmation |

## Quick manual install (no build)

1. Copy `dist/thuis-cards.js` to `/config/www/thuis-cards/thuis-cards.js` on your Home Assistant host
   (create the folder; `www` appears as `/local/` in the browser).
2. In Home Assistant: **Settings → Dashboards → ⋮ → Resources → Add resource**
   (enable *Advanced mode* in your profile if you don't see Resources).
   - URL: `/local/thuis-cards/thuis-cards.js?v=0.1.0`
   - Resource type: **JavaScript module**
3. Hard-refresh the browser (Ctrl+F5). After updating the file, bump `?v=` and refresh again.
4. Create a dashboard, open **Raw configuration editor**, and paste `examples/dashboard.yaml`.
   Replace the placeholder entity ids with your own.

## Card options (YAML only; there is no visual editor yet)

**Climate** – `rooms[]` (`entity`, `name`, `priority`, optional `temperature`, `humidity`, `heating`, `window`),
optional `priority_rooms` (ordered list of entity ids), `debounce_ms` (default 700).
If no room is marked priority, all rooms are priority.

**Map** – `trackers[]` (`entity`, `name` required; `person`, `battery` optional), `home_zone` (default `zone.home`),
`low_battery` (default 20). The map is a **schematic** (rings around home, markers labelled with your names);
it draws no map tiles and never prints coordinates.

**Media** – `devices[]`:
- `power`: `mode: toggle` with `state_entity`, or `mode: button` with `action` (stateless: shows "Sent", never on/off).
- `remote`: `entity` and `preset` (`android_tv_remote` or `philips_tv`); override with `commands`, `actions`, `hide`, `buttons`.
  Preset command names are best-effort defaults and should be verified against your integration.
- `volume.mode`: `native` (slider + mute), `remote`, `actions` (`up`, `down`, `mute`; no level is shown), `none`.
- `apps`: names or `{name, id | activity | action}`. Only Netflix and YouTube have Android TV defaults; for others
  (e.g. VRT MAX, Streamz) supply your own `id`. Apps without a launch method are hidden.
- `buttons`: extra `{name, action}` buttons (e.g. soundbar Input).
- `extras`: optional `speaker_a`, `speaker_b`, `bass`, `treble`, `sleep_timer` entities for the stereo.
- When several devices are on, tabs appear (most recently switched on first); otherwise the card follows the active device.

**Car** – `summary` (`battery`, `range`, `charging`, `plugged`, `lock`, `inside_temperature`, `outside_temperature`, `updated`),
groups `climate`, `charging`, `vehicle`, `actions` (items: `entity`, `name`, optional `action`, `confirm`),
`stale_after_hours` (default 6). Every state-changing command is confirmed first, and the card reports
"Command sent… state not confirmed yet" rather than assuming success.

Actions may be an entity id (`script.x`, `scene.x`, `button.x`) or `{ perform_action: domain.service, data, target }`.

## Tests

```
npm install
npm test
```

Tests load the real `dist/thuis-cards.js` in jsdom with a fake `hass`; no Home Assistant or hardware is needed.
