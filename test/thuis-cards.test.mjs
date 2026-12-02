import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { JSDOM } from 'jsdom';

const src = readFileSync(new URL('../dist/thuis-cards.js', import.meta.url), 'utf8');
const dom = new JSDOM('<!doctype html><body></body>', { runScripts: 'outside-only', pretendToBeVisual: true });
const { window } = dom;
window.eval(src);

const st = (entity_id, state, attributes = {}) => ({ entity_id, state, attributes });
const makeHass = (list, calls = [], fail = false) => ({
  states: Object.fromEntries(list.map((s) => [s.entity_id, s])),
  config: { unit_system: { temperature: '°C' } },
  callService: async (domain, service, data) => {
    calls.push({ domain, service, data });
    if (fail) throw new Error('boom');
  },
});
const mount = (tag, config, hass) => {
  const el = window.document.createElement(tag);
  window.document.body.appendChild(el);
  el.setConfig(config);
  el.hass = hass;
  return el;
};
const q = (el, sel) => el.shadowRoot.querySelector(sel);
const qa = (el, sel) => [...el.shadowRoot.querySelectorAll(sel)];
const click = (el, sel) => {
  const n = q(el, sel);
  assert.ok(n, `missing ${sel}`);
  n.click();
};
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

test('all four cards are registered', () => {
  for (const t of ['thuis-climate-card', 'thuis-map-card', 'thuis-media-card', 'thuis-car-card']) {
    assert.ok(window.customElements.get(t), t);
    assert.ok(window.customCards.some((c) => c.type === t), `customCards ${t}`);
  }
});

test('setConfig rejects invalid configuration', () => {
  const mk = (tag) => window.document.createElement(tag);
  assert.throws(() => mk('thuis-climate-card').setConfig({}), /rooms/);
  assert.throws(() => mk('thuis-map-card').setConfig({ trackers: [{ entity: 'device_tracker.a' }] }), /name/);
  assert.throws(() => mk('thuis-media-card').setConfig({ devices: [{ name: 'TV', power: { mode: 'toggle' } }] }), /state_entity/);
  assert.throws(() => mk('thuis-car-card').setConfig({}), /configure/);
});

const climateCfg = {
  debounce_ms: 10,
  rooms: [
    { entity: 'climate.living_room', name: 'Living room', priority: true },
    { entity: 'climate.bathroom', name: 'Bathroom' },
    { entity: 'climate.ghost', name: 'Ghost' },
  ],
};
const climateStates = () => [
  st('climate.living_room', 'heat', { temperature: 20, current_temperature: 19, min_temp: 10, max_temp: 21, target_temp_step: 0.5 }),
  st('climate.bathroom', 'heat', { temperature: 22, current_temperature: 21 }),
  st('climate.ghost', 'unavailable'),
];

test('climate: steps by HA step, debounces to one service call, clamps to max', async () => {
  const calls = [];
  const el = mount('thuis-climate-card', climateCfg, makeHass(climateStates(), calls));
  const up = '[data-act="step"][data-e="climate.living_room"][data-d="1"]';
  click(el, up);
  click(el, up);
  click(el, up); // 21 is max; third press must not exceed it
  await wait(60);
  assert.equal(calls.length, 1);
  assert.deepEqual(JSON.parse(JSON.stringify(calls[0])), { domain: 'climate', service: 'set_temperature', data: { entity_id: 'climate.living_room', temperature: 21 } });
});

test('climate: non-priority rooms live under All rooms and missing entities render', () => {
  const el = mount('thuis-climate-card', climateCfg, makeHass(climateStates()));
  assert.equal(q(el, '[data-act="step"][data-e="climate.bathroom"]'), null);
  assert.match(q(el, '[data-act="all"]').textContent, /All rooms \(2 more\)/);
  click(el, '[data-act="all"]');
  assert.ok(q(el, '[data-act="step"][data-e="climate.bathroom"]'));
  assert.match(el.shadowRoot.textContent, /Ghost/);
  const missing = mount('thuis-climate-card', climateCfg, makeHass([]));
  assert.ok(missing.shadowRoot.innerHTML.length > 0);
});

test('climate: service failure is reported', async () => {
  const el = mount('thuis-climate-card', climateCfg, makeHass(climateStates(), [], true));
  click(el, '[data-act="step"][data-e="climate.living_room"][data-d="-1"]');
  await wait(60);
  assert.match(q(el, '.status').textContent, /boom/);
});

test('map: shows configured names and never leaks coordinates', () => {
  const hass = makeHass([
    st('zone.home', 'zoning', { latitude: 12.3456, longitude: 65.4321, radius: 100 }),
    st('device_tracker.phone_a', 'home', { latitude: 12.3457, longitude: 65.4322, gps_accuracy: 5 }),
    st('device_tracker.phone_b', 'not_home', { latitude: 12.4, longitude: 65.5 }),
  ]);
  const el = mount('thuis-map-card', {
    trackers: [
      { entity: 'device_tracker.phone_a', name: 'Person A' },
      { entity: 'device_tracker.phone_b', name: 'Person B' },
      { entity: 'device_tracker.missing', name: 'Person C' },
    ],
  }, hass);
  const text = el.shadowRoot.textContent;
  assert.match(text, /Person A/);
  assert.match(text, /Person B/);
  assert.match(text, /Person C/);
  assert.doesNotMatch(el.shadowRoot.innerHTML, /12\.34|65\.43|12\.4|65\.5/);
});

const mediaCfg = {
  devices: [
    {
      name: 'TV', power: { mode: 'toggle', state_entity: 'media_player.tv' }, media_player: 'media_player.tv',
      remote: { entity: 'remote.tv', preset: 'android_tv_remote' }, volume: { mode: 'remote' },
      apps: ['Netflix', 'YouTube', { name: 'Streamz', id: 'replace-with-app-id' }, { name: 'No method' }],
    },
    {
      name: 'Stereo', power: { mode: 'toggle', state_entity: 'media_player.stereo' }, media_player: 'media_player.stereo',
      volume: { mode: 'actions', up: { action: 'script.stereo_up' }, down: { action: 'script.stereo_down' } },
    },
    {
      name: 'Soundbar', power: { mode: 'button', action: 'script.bar_power' }, volume: { mode: 'actions', up: 'script.bar_up', down: 'script.bar_down' },
      buttons: [{ name: 'Input', action: 'script.bar_input' }],
    },
  ],
};
const mediaStates = (tv = 'on', stereo = 'off') => [
  st('media_player.tv', tv, {}),
  st('media_player.stereo', stereo, { source: 'Spotify', volume_level: 0.5 }),
  st('remote.tv', 'on'),
];

test('media: TV remote keys call remote.send_command', async () => {
  const calls = [];
  const el = mount('thuis-media-card', mediaCfg, makeHass(mediaStates(), calls));
  click(el, '[data-act="rkey"][data-k="ok"]');
  await wait(5);
  assert.equal(calls[0].domain, 'remote');
  assert.equal(calls[0].service, 'send_command');
  assert.equal(calls[0].data.entity_id, 'remote.tv');
  click(el, '[data-act="rkey"][data-k="up"]');
  await wait(5);
  assert.equal(calls.length, 2);
  assert.notDeepEqual(calls[0].data.command, calls[1].data.command);
});

test('media: apps with no launch method are hidden; known apps render', () => {
  const el = mount('thuis-media-card', mediaCfg, makeHass(mediaStates()));
  const apps = qa(el, '[data-act="app"]').map((b) => b.textContent);
  assert.deepEqual(apps, ['Netflix', 'YouTube', 'Streamz']);
});

test('media: tabs appear only when more than one device is on, and soundbar is stateless', async () => {
  const calls = [];
  const one = mount('thuis-media-card', mediaCfg, makeHass(mediaStates('on', 'off'), calls));
  assert.equal(qa(one, '[data-act="tab"]').length, 0);
  const both = mount('thuis-media-card', mediaCfg, makeHass(mediaStates('on', 'playing'), calls));
  assert.equal(qa(both, '[data-act="tab"]').length, 2);
  click(both, '[data-act="tab"][data-d="1"]');
  assert.equal(q(both, '[data-act="tab"][aria-selected="true"]').textContent, 'Stereo');
  assert.equal(q(both, 'input[type="range"]'), null, 'no fake level slider for IR volume');

  const calls2 = [];
  const bar = mount('thuis-media-card', mediaCfg, makeHass(mediaStates(), calls2));
  click(bar, '[data-act="power"][data-d="2"]');
  await wait(5);
  assert.deepEqual(JSON.parse(JSON.stringify(calls2[0])), { domain: 'script', service: 'turn_on', data: { entity_id: 'script.bar_power' } });
  assert.match(bar.shadowRoot.textContent, /Sent/);
  assert.equal(q(bar, '[data-act="power"][data-d="2"]').getAttribute('aria-checked'), null);
  click(bar, '[data-act="devbtn"][data-d="2"]');
  await wait(5);
  assert.equal(calls2[1].data.entity_id, 'script.bar_input');
});

test('media: toggle power shows pending until state confirms', async () => {
  const calls = [];
  const hass = makeHass(mediaStates('off', 'off'), calls);
  const el = mount('thuis-media-card', mediaCfg, hass);
  click(el, '[data-act="power"][data-d="0"]');
  await wait(5);
  assert.equal(calls.length, 1);
  assert.match(el.shadowRoot.textContent, /Turning on/);
  el.hass = makeHass(mediaStates('on', 'off'), calls);
  assert.doesNotMatch(el.shadowRoot.textContent, /Turning on/);
});

test('media: missing entities do not throw', () => {
  const el = mount('thuis-media-card', mediaCfg, makeHass([]));
  assert.ok(el.shadowRoot.innerHTML.length > 0);
});

const carCfg = {
  summary: { battery: 'sensor.ev_battery', range: 'sensor.ev_range', lock: 'lock.ev', updated: 'sensor.ev_updated' },
  charging: [{ entity: 'switch.ev_charge', name: 'Charging' }],
  actions: [{ name: 'Refresh data', entity: 'button.ev_refresh' }],
};
const carStates = () => [
  st('sensor.ev_battery', '64', { unit_of_measurement: '%' }),
  st('sensor.ev_range', '210', { unit_of_measurement: 'km' }),
  st('lock.ev', 'unlocked'),
  st('sensor.ev_updated', new Date().toISOString(), { device_class: 'timestamp' }),
  st('switch.ev_charge', 'off'),
  st('button.ev_refresh', 'unknown'),
];

test('car: every action needs confirmation; cancel sends nothing', async () => {
  const calls = [];
  const el = mount('thuis-car-card', carCfg, makeHass(carStates(), calls));
  assert.match(el.shadowRoot.textContent, /64/);
  click(el, '[data-act="grp"][data-g="charging"]');
  click(el, '[data-act="ask-toggle"]');
  assert.equal(calls.length, 0);
  assert.ok(q(el, '[data-act="confirm"]'));
  click(el, '[data-act="cancel"]');
  assert.equal(calls.length, 0);
  click(el, '[data-act="ask-toggle"]');
  click(el, '[data-act="confirm"]');
  await wait(5);
  assert.deepEqual(JSON.parse(JSON.stringify(calls)), [{ domain: 'homeassistant', service: 'turn_on', data: { entity_id: 'switch.ev_charge' } }]);
  assert.match(el.shadowRoot.textContent, /not confirmed/i);
});

test('car: lock and button actions confirm; unlocked alert and missing entities', async () => {
  const calls = [];
  const el = mount('thuis-car-card', carCfg, makeHass(carStates(), calls));
  assert.match(el.shadowRoot.textContent, /unlocked/i);
  click(el, '[data-act="grp"][data-g="actions"]');
  click(el, '[data-act="ask-run"]');
  assert.equal(calls.length, 0);
  click(el, '[data-act="confirm"]');
  await wait(5);
  assert.equal(calls[0].domain, 'button');
  assert.equal(calls[0].service, 'press');
  const missing = mount('thuis-car-card', carCfg, makeHass([]));
  click(missing, '[data-act="grp"][data-g="charging"]');
  assert.match(q(missing, '.card').textContent, /Not found/);
});

test('shipped files contain no household-specific data', () => {
  assert.doesNotMatch(src, /\b-?\d{1,3}\.\d{4,}\b/);
});
