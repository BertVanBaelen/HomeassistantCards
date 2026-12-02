/*!
 * Thuis cards — Home Assistant dashboard cards (warm editorial style).
 * Defines: custom:thuis-climate-card, custom:thuis-map-card,
 *          custom:thuis-media-card, custom:thuis-car-card
 * Plain JavaScript, no dependencies, no build step. Load as a dashboard
 * resource of type "JavaScript module".
 */
(() => {
  'use strict';

  const VERSION = '0.1.0';

  /* ------------------------------------------------------------------ utils */
  const esc = (v) =>
    String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const num = (v) => {
    if (v === null || v === undefined || v === '') return null;
    const n = typeof v === 'number' ? v : parseFloat(v);
    return Number.isFinite(n) ? n : null;
  };
  const isObj = (v) => v && typeof v === 'object' && !Array.isArray(v);
  const domainOf = (id) => String(id || '').split('.')[0];
  const cap = (s) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : s);
  const unavailable = (st) => !st || st.state === 'unavailable' || st.state === 'unknown';
  const stripDec = (n) => Number(n.toFixed(3));

  const fmtNum = (hass, n, max = 1) => {
    try {
      return new Intl.NumberFormat(hass?.locale?.language || undefined, { maximumFractionDigits: max }).format(n);
    } catch (e) {
      return String(n);
    }
  };

  const ICONS = {
    power: 'M12 3v9 M6.4 6.6a8 8 0 1 0 11.2 0',
    up: 'M6 15l6-6 6 6', down: 'M6 9l6 6 6-6', left: 'M15 6l-6 6 6 6', right: 'M9 6l6 6-6 6',
    back: 'M9 14 4 9l5-5 M4 9h11a5 5 0 0 1 0 10h-4',
    home: 'M3 11l9-8 9 8 M5 10v10h14V10',
    volup: 'M11 5 6 9H3v6h3l5 4z M15.5 8.5a5 5 0 0 1 0 7 M18.5 6a9 9 0 0 1 0 12',
    voldown: 'M11 5 6 9H3v6h3l5 4z M15.5 9a4 4 0 0 1 0 6',
    mute: 'M11 5 6 9H3v6h3l5 4z M16 9l5 6 M21 9l-5 6',
    rewind: 'M11 6 3 12l8 6z M20 6l-8 6 8 6z', forward: 'M13 6l8 6-8 6z M4 6l8 6-8 6z',
    playpause: 'M4 5l8 7-8 7z M15 5h3v14h-3z M20 5h1v14h-1z',
    prev: 'M19 5 9 12l10 7z M5 5v14', next: 'M5 5l10 7-10 7z M19 5v14',
    plus: 'M12 5v14 M5 12h14', minus: 'M5 12h14', chev: 'm6 9 6 6 6-6',
    tv: 'M2 4h20v13H2z M8 21h8 M12 17v4',
    stereo: 'M5 3h14v18H5z M12 6h.01 M16 14a4 4 0 1 1-8 0 4 4 0 0 1 8 0z',
    bar: 'M2 9h20v7H2z M5 12.5h.01 M8 12.5h.01 M18 12.5h.01',
    input: 'M4 12h12 M12 7l5 5-5 5 M20 4v16',
    lock: 'M5 11h14v10H5z M8 11V7a4 4 0 0 1 8 0v4', unlock: 'M5 11h14v10H5z M8 11V7a4 4 0 0 1 7-2.6',
    alert: 'M12 3 2 21h20z M12 10v5 M12 18h.01', bolt: 'M13 2 4 14h7l-1 8 9-12h-7z',
    music: 'M9 18V5l12-2v13 M9 18a3 3 0 1 1-6 0 3 3 0 0 1 6 0 M21 16a3 3 0 1 1-6 0 3 3 0 0 1 6 0',
  };
  const ic = (n, cls = 'ic') => `<svg class="${cls}" viewBox="0 0 24 24" aria-hidden="true"><path d="${ICONS[n] || ''}"/></svg>`;

  /* Normalise a configured action into a Home Assistant service call. */
  function normalizeAction(a) {
    if (!a) throw new Error('No action configured');
    if (typeof a === 'string') {
      const d = domainOf(a);
      const map = {
        script: ['script', 'turn_on'], scene: ['scene', 'turn_on'], button: ['button', 'press'],
        input_button: ['input_button', 'press'], automation: ['automation', 'trigger'],
        switch: ['homeassistant', 'toggle'], input_boolean: ['homeassistant', 'toggle'], light: ['homeassistant', 'toggle'],
      };
      if (!map[d]) throw new Error(`Cannot run "${a}" — use an action object`);
      return { domain: map[d][0], service: map[d][1], data: { entity_id: a } };
    }
    if (!isObj(a)) throw new Error('Invalid action');
    const svc = a.perform_action || a.service || (typeof a.action === 'string' && a.action.includes('.') ? a.action : null);
    if (!svc || !svc.includes('.')) throw new Error('Action needs "perform_action: domain.service"');
    const [domain, service] = svc.split('.');
    const data = { ...(a.data || a.service_data || {}) };
    if (isObj(a.target)) Object.assign(data, a.target);
    return { domain, service, data };
  }
  const runAction = (hass, a) => {
    const n = normalizeAction(a);
    return hass.callService(n.domain, n.service, n.data);
  };

  /* ------------------------------------------------------------------ style */
  const CSS = `
:host{display:block}
*{box-sizing:border-box}
.card{--bg:var(--thuis-bg,#f7f4ec);--paper:var(--thuis-paper,#fcfaf5);--ink:var(--thuis-ink,#252c26);--muted:var(--thuis-muted,#62695f);
 --line:var(--thuis-line,#cbcabe);--accent:var(--thuis-accent,#94462f);--wash:var(--thuis-wash,#efdfcb);--deep:var(--thuis-deep,#334b39);
 --on:var(--thuis-on,#fff9eb);--sky:var(--thuis-sky,#f1e8d2);--serif:Georgia,"Times New Roman",serif;--mono:Consolas,"Courier New",monospace;
 position:relative;background:var(--paper);color:var(--ink);border:1px solid var(--line);border-radius:14px;overflow:hidden;
 font:14px/1.45 "Segoe UI",Arial,sans-serif;container-type:inline-size}
button,select,input{font:inherit;color:inherit}
button{cursor:pointer;border:0;background:none;padding:0;text-align:inherit}
button:disabled{opacity:.42;cursor:default}
button:focus-visible,select:focus-visible,input:focus-visible{outline:2px solid #008dc9;outline-offset:2px}
h2,p{margin:0}
.ic{width:18px;height:18px;flex:none;stroke:currentColor;fill:none;stroke-width:1.6;stroke-linecap:round;stroke-linejoin:round}
.sr{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%)}
.head{display:flex;align-items:baseline;justify-content:space-between;gap:10px;padding:16px 18px 8px}
.title{font:normal 24px/1.15 var(--serif);letter-spacing:-.03em}
.sub,.quiet{font-size:11px;color:var(--muted)}
.eyebrow{font:650 10px var(--mono);letter-spacing:.12em;text-transform:uppercase;color:var(--accent)}
.status{font:11px/1.4 var(--mono);color:var(--muted);padding:6px 18px 10px;min-height:28px;overflow-wrap:anywhere}
.status.flash{color:var(--accent)}.status.error{color:#b3261e}
.icon-btn{display:inline-grid;place-items:center;min-width:38px;height:38px;border:1px solid var(--line);border-radius:8px;background:var(--paper)}
.icon-btn:hover:not(:disabled),.chip:hover,.btn:hover:not(:disabled),.pill button:hover:not(:disabled),.step button:hover:not(:disabled),.app:hover,.round:hover{background:var(--wash);color:var(--accent)}
.btn{min-height:34px;padding:4px 12px;border:1px solid var(--line);border-radius:8px;background:var(--paper);font-size:12px;font-weight:600;display:inline-flex;align-items:center;gap:6px}
.btn.primary{background:var(--deep);border-color:var(--deep);color:var(--on)}
.step{display:inline-flex;align-items:center;border:1px solid var(--line);border-radius:8px;overflow:hidden;background:var(--paper)}
.step button{width:38px;height:36px;display:grid;place-items:center}
.step output{min-width:56px;text-align:center;font:13px var(--mono)}
.chip{min-height:34px;padding:4px 12px;border:1px solid var(--line);border-radius:18px;font-size:12px;background:var(--paper);display:inline-flex;align-items:center;gap:5px}
.chip[aria-pressed=true]{background:var(--deep);color:var(--on);border-color:var(--deep)}
.chips{display:flex;flex-wrap:wrap;gap:6px}
.more-btn{display:flex;align-items:center;justify-content:space-between;width:100%;padding:10px 18px;border-top:1px solid var(--line);font-size:12px;font-weight:600;min-height:40px}
.more-btn .ic{transition:transform .15s}.more-btn[aria-expanded=true] .ic{transform:rotate(180deg)}
.empty{color:var(--muted);font-size:12px;padding:10px 18px}
.warn{color:var(--accent)}
.roof{display:block;width:calc(100% - 36px);margin:2px 18px 0;height:auto}
.rooms{display:grid;grid-template-columns:repeat(auto-fit,minmax(104px,1fr));margin:0 18px 10px;border:1.5px solid var(--ink);border-top:0;border-radius:0 0 8px 8px;overflow:hidden;background:var(--bg)}
.tile{padding:9px 10px;border-right:1px solid var(--line);border-top:1px solid var(--line);display:grid;gap:1px;min-height:58px;text-align:left}
.tile .t-name{font-size:11px;color:var(--muted)}
.tile .t-temp{font:normal 22px/1.1 var(--serif)}
.tile.heating{background:var(--wash)}.tile.sel{box-shadow:inset 0 -3px 0 var(--accent)}
.row{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:6px 12px;align-items:center;padding:10px 18px;border-top:1px solid var(--line)}
.row.sel{background:color-mix(in srgb,var(--wash) 35%,var(--paper))}
.row .r-name{font-weight:600}
.row .r-state{font-size:11px;color:var(--muted)}.row .r-state.heat{color:var(--accent)}
.r-cur{font:normal 20px var(--serif);margin-right:8px}
.r-ctl{display:flex;align-items:center;gap:8px;justify-content:flex-end}
.link{font-size:11px;color:var(--muted);text-decoration:underline;min-height:28px}
.map{margin:0 18px 8px;border:1px solid var(--line);border-radius:10px;background:var(--bg);overflow:hidden}
.map svg{display:block;width:100%;height:auto}
.map text{font:600 11px "Segoe UI",Arial,sans-serif;fill:var(--ink);paint-order:stroke;stroke:var(--bg);stroke-width:3px;stroke-linejoin:round}
.map .ring{fill:none;stroke:var(--line);stroke-dasharray:3 4}.map .ringlbl{font:10px var(--mono);fill:var(--muted);stroke:none}
.people{padding:0 18px 12px;display:grid;gap:2px}
.person{display:flex;align-items:center;gap:10px;min-height:36px;border-top:1px solid var(--line)}
.person:first-child{border-top:0}
.dot{width:10px;height:10px;border-radius:50%;background:var(--muted);flex:none}.dot.home{background:var(--deep)}.dot.away{background:var(--accent)}
.person .p-state{margin-left:auto;font-size:12px;color:var(--muted)}
.devices{padding:0 18px}
.device{display:flex;align-items:center;gap:11px;width:100%;min-height:54px;border-bottom:1px solid var(--line);padding:6px 0}
.device:last-child{border-bottom:0}
.dev-main{display:flex;align-items:center;gap:11px;flex:1;min-width:0}
.dev-ic{width:34px;height:34px;border-radius:50%;display:grid;place-items:center;background:var(--sky);color:var(--muted);flex:none}
.device.is-on .dev-ic{background:var(--deep);color:var(--on)}
.dev-txt{min-width:0}.dev-txt strong{display:block;font-weight:600}
.dev-txt small{display:block;font-size:11px;color:var(--muted);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.device.is-pending small,.sent-ok{color:var(--accent)}
.switch{margin-left:auto;width:36px;height:21px;border-radius:20px;border:1px solid var(--muted);position:relative;flex:none}
.switch:after{content:"";position:absolute;top:3px;left:3px;width:13px;height:13px;border-radius:50%;background:var(--muted)}
.switch.on{background:var(--deep);border-color:var(--deep)}.switch.on:after{left:18px;background:var(--on)}
.switch.pending{border-style:dashed;background:var(--wash)}
.inline-controls{display:flex;gap:4px;margin-left:auto;flex-wrap:wrap;justify-content:flex-end}
.panel{border-top:1px solid var(--line);background:color-mix(in srgb,var(--wash) 24%,var(--paper));padding:14px 18px 8px;margin-top:6px}
.seg{display:flex;gap:2px;border:1px solid var(--line);border-radius:20px;padding:2px;width:fit-content;margin-bottom:12px;background:var(--paper)}
.seg button{padding:4px 13px;border-radius:16px;font-size:12px;min-height:30px}
.seg button[aria-selected=true]{background:var(--deep);color:var(--on)}
.remote{display:grid;grid-template-columns:1fr auto 1fr;align-items:end;gap:6px;margin:6px 0 14px}
.side{justify-self:center;display:grid;justify-items:center;gap:4px;font-size:10px;color:var(--muted)}
.round{width:46px;height:46px;border:1px solid var(--line);border-radius:50%;display:grid;place-items:center;background:var(--paper);color:var(--ink)}
.pad{width:180px;height:180px;border-radius:50%;border:1px solid var(--line);background:var(--paper);display:grid;grid-template:repeat(3,1fr)/repeat(3,1fr);box-shadow:inset 0 0 0 7px color-mix(in srgb,var(--wash) 55%,transparent)}
.pad button{display:grid;place-items:center;border-radius:50%;margin:4px}
.pad button:not(.ok):hover:not(:disabled){color:var(--accent);background:var(--wash)}
.pad .up{grid-area:1/2}.pad .left{grid-area:2/1}.pad .right{grid-area:2/3}.pad .down{grid-area:3/2}
.pad .ok{grid-area:2/2;width:66px;height:66px;margin:0;place-self:center;background:var(--deep);color:var(--on);font:600 14px var(--mono);box-shadow:0 0 0 5px var(--paper),0 0 0 6px var(--line)}
.ctl-row{display:flex;justify-content:space-between;align-items:flex-start;gap:10px 12px;flex-wrap:wrap}
.ctl{display:grid;justify-items:center;gap:4px}.ctl.wide{flex:1 1 100%;justify-items:stretch}.ctl-label{font-size:10px;color:var(--muted)}
.pill{display:inline-flex;align-items:center;border:1px solid var(--line);border-radius:22px;background:var(--paper);overflow:hidden}
.pill button{width:44px;height:40px;display:grid;place-items:center}.pill button+button{border-left:1px solid var(--line)}
.apps{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:6px;margin-top:14px}
.app{min-height:42px;border:1px solid var(--line);border-radius:9px;background:var(--paper);font-size:12px;font-weight:600;display:flex;align-items:center;justify-content:center;padding:4px 6px;text-align:center;line-height:1.15}
.sent{font:11px/1.4 var(--mono);color:var(--muted);margin:12px 0 4px;min-height:16px;overflow-wrap:anywhere}.sent.flash{color:var(--accent)}.sent.error{color:#b3261e}
.np{display:flex;gap:12px;align-items:center;margin:2px 0 14px}
.np-art{width:54px;height:54px;border-radius:9px;background:var(--sky);display:grid;place-items:center;color:var(--deep);border:1px solid var(--line);flex:none}
.np-txt{min-width:0;display:grid;gap:2px}.np-txt strong{font:normal 20px/1.15 var(--serif);font-weight:normal}
.slider{display:flex;align-items:center;gap:8px}.slider input{flex:1;min-width:0;accent-color:var(--deep);height:28px}.slider output{font:12px var(--mono);min-width:44px;text-align:right}
.field-label{display:block;font:650 10px var(--mono);letter-spacing:.1em;text-transform:uppercase;color:var(--muted);margin:14px 0 7px}
.more{display:grid;gap:9px;margin:6px 0 6px}
.mrow{display:flex;align-items:center;justify-content:space-between;gap:10px;font-size:12px}
.mrow select,.crow select{border:1px solid var(--line);border-radius:8px;background:var(--paper);padding:6px 8px;font-size:12px;min-height:34px}
.hero{display:grid;grid-template-columns:auto 1fr;gap:4px 16px;align-items:end;padding:0 18px 8px}
.soc{font:normal 44px/1 var(--serif);letter-spacing:-.04em}.soc small{font-size:20px}
.bar{grid-column:1/-1;height:7px;border-radius:5px;background:var(--sky);border:1px solid var(--line);overflow:hidden}
.bar i{display:block;height:100%;background:var(--deep)}
.facts{display:flex;flex-wrap:wrap;gap:6px 14px;padding:4px 18px 10px;font-size:12px;color:var(--muted)}
.facts b{color:var(--ink);font-weight:600}
.alerts{display:flex;flex-wrap:wrap;gap:6px;padding:0 18px 10px}
.alert{display:inline-flex;align-items:center;gap:5px;border:1px solid var(--accent);color:var(--accent);border-radius:16px;padding:2px 10px;font-size:12px;background:var(--wash)}
.crow{display:flex;align-items:center;justify-content:space-between;gap:10px;padding:8px 18px;border-top:1px solid var(--line);min-height:50px}
.crow .c-name{min-width:0}.crow .c-val{font-size:11px;color:var(--muted)}
.confirm{position:absolute;inset:0;background:color-mix(in srgb,var(--ink) 45%,transparent);display:grid;place-items:center;padding:16px;z-index:5}
.confirm .box{background:var(--paper);border:1px solid var(--line);border-radius:12px;padding:16px;max-width:320px;display:grid;gap:10px}
.confirm .btns{display:flex;gap:8px;justify-content:flex-end}
@container (max-width:350px){.pad{width:156px;height:156px}.pad .ok{width:58px;height:58px}.apps{grid-template-columns:repeat(2,minmax(0,1fr))}.head,.devices,.panel,.row,.crow{padding-inline:14px}}
@media (prefers-reduced-motion:reduce){*{transition:none!important}}
`;

  /* ------------------------------------------------------------- base class */
  class ThuisCard extends HTMLElement {
    constructor() {
      super();
      this.attachShadow({ mode: 'open' });
      this._hass = null;
      this._cfg = null;
      this._refs = null;
      this._timers = new Set();
      this._msg = null;
      this._deferred = false;
      this.shadowRoot.addEventListener('click', (e) => {
        const t = e.target.closest ? e.target.closest('[data-act]') : null;
        if (t && !t.disabled) this.onAct(t.dataset.act, t.dataset, t, e);
      });
      this.shadowRoot.addEventListener('change', (e) => {
        const t = e.target.closest ? e.target.closest('[data-chg]') : null;
        if (!t) return;
        if (t.blur) t.blur();
        this._deferred = false;
        this.onChange(t.dataset.chg, t.dataset, t);
      });
      this.shadowRoot.addEventListener('focusout', () => {
        if (this._deferred) setTimeout(() => this.update(), 0);
      });
    }

    setConfig(config) {
      if (!isObj(config)) throw new Error('Invalid configuration');
      this._cfg = this.normalize(config);
      this._refs = null;
      if (this._hass) this.hass = this._hass;
    }

    set hass(h) {
      this._hass = h;
      if (!this._cfg) return;
      const refs = this.entityIds().map((id) => h?.states?.[id]);
      const changed = !this._refs || refs.length !== this._refs.length || refs.some((s, i) => s !== this._refs[i]);
      if (!changed) return;
      this._refs = refs;
      this.onStates();
      this.update();
    }
    get hass() { return this._hass; }

    connectedCallback() { if (this._cfg && this._hass) this.update(); }
    disconnectedCallback() { this._timers.forEach((t) => clearTimeout(t)); this._timers.clear(); }

    getCardSize() { return 4; }
    getGridOptions() { return { columns: 12, min_columns: 6 }; }

    after(ms, fn) {
      const t = setTimeout(() => { this._timers.delete(t); fn(); }, ms);
      this._timers.add(t);
      return t;
    }
    onStates() {}
    onChange() {}
    onAct() {}

    update() {
      if (!this._cfg || !this._hass) return;
      const active = this.shadowRoot.activeElement;
      if (active && /^(SELECT|INPUT)$/.test(active.tagName)) {
        this._deferred = true;
        return;
      }
      this._deferred = false;
      const key = active && active.dataset && active.dataset.act ? this.keyOf(active) : null;
      this.shadowRoot.innerHTML = `<style>${CSS}</style><div class="card">${this.body()}</div>`;
      if (key) {
        const el = [...this.shadowRoot.querySelectorAll('[data-act]')].find((n) => this.keyOf(n) === key);
        if (el) el.focus();
      }
    }
    keyOf(el) { return Object.entries(el.dataset).sort().map(([k, v]) => `${k}=${v}`).join('&'); }

    flash(text, kind = 'flash', ms = 4000) {
      const m = (this._msg = { text, kind });
      this.update();
      this.after(ms, () => { if (this._msg === m) { this._msg = null; this.update(); } });
    }
    async attempt(label, fn, okText) {
      try {
        await fn();
        this.flash(okText || `Sent ${label}`);
        return true;
      } catch (e) {
        this.flash(`Couldn't send ${label}: ${(e && (e.message || e.code)) || e}`, 'error', 7000);
        return false;
      }
    }
    statusLine() {
      const m = this._msg;
      return `<div class="status ${m ? m.kind : ''}" role="status" aria-live="polite">${m ? esc(m.text) : ''}</div>`;
    }
    moreInfo(entityId) {
      this.dispatchEvent(new CustomEvent('hass-more-info', { bubbles: true, composed: true, detail: { entityId } }));
    }
    st(id) { return id ? this._hass?.states?.[id] : undefined; }
  }

  const entityOf = (v) => (typeof v === 'string' ? v : isObj(v) ? v.entity || v.entity_id : undefined);

  /* ============================================================ climate card */
  class ThuisClimateCard extends ThuisCard {
    static getStubConfig() {
      return {
        type: 'custom:thuis-climate-card',
        rooms: [
          { entity: 'climate.living_room', name: 'Living room', priority: true },
          { entity: 'climate.bedroom', name: 'Bedroom', priority: true },
          { entity: 'climate.bathroom', name: 'Bathroom' },
        ],
      };
    }
    normalize(c) {
      if (!Array.isArray(c.rooms) || !c.rooms.length) throw new Error('thuis-climate-card: "rooms" must list at least one climate entity');
      const pri = Array.isArray(c.priority_rooms) ? c.priority_rooms : null;
      const rooms = c.rooms.map((r) => {
        const o = typeof r === 'string' ? { entity: r } : { ...r };
        if (!o.entity || domainOf(o.entity) !== 'climate') throw new Error('thuis-climate-card: every room needs a climate.* "entity"');
        o.priority = pri ? pri.includes(o.entity) : !!o.priority;
        return o;
      });
      if (!rooms.some((r) => r.priority)) rooms.forEach((r) => (r.priority = true));
      const order = (e) => (pri && pri.indexOf(e) >= 0 ? pri.indexOf(e) : 1e9);
      rooms.sort((a, b) => (b.priority - a.priority) || (pri ? order(a.entity) - order(b.entity) : 0));
      this._pend = {};
      this._allOpen = false;
      this._sel = rooms[0].entity;
      return { title: c.title ?? 'Climate', rooms, debounce: num(c.debounce_ms) ?? 700 };
    }
    entityIds() {
      return this._cfg.rooms.flatMap((r) => [r.entity, r.temperature, r.humidity, r.heating, r.window].filter(Boolean));
    }
    limits(st) {
      const a = st.attributes || {};
      const f = /F/.test(this._hass?.config?.unit_system?.temperature || '');
      return {
        min: num(a.min_temp) ?? (f ? 45 : 7),
        max: num(a.max_temp) ?? (f ? 95 : 35),
        step: num(a.target_temp_step) || num(a.temperature_step) || (f ? 1 : 0.5),
      };
    }
    info(r) {
      const st = this.st(r.entity);
      const o = { r, st, name: r.name || st?.attributes?.friendly_name || r.entity };
      if (!st) return { ...o, state: 'missing' };
      const a = st.attributes || {};
      const t = this.st(r.temperature);
      o.cur = !unavailable(t) ? num(t.state) : num(a.current_temperature);
      const h = this.st(r.humidity);
      o.hum = !unavailable(h) ? num(h.state) : num(a.current_humidity);
      o.target = num(a.temperature);
      o.lim = this.limits(st);
      o.off = st.state === 'unavailable';
      const hs = this.st(r.heating);
      o.heating = a.hvac_action === 'heating' ||
        (!!hs && (['on', 'heating', 'true'].includes(String(hs.state).toLowerCase()) || (num(hs.state) ?? 0) > 0));
      const w = this.st(r.window);
      o.window = !!w && w.state === 'on';
      o.pend = this._pend[r.entity];
      return o;
    }
    stateText(o) {
      if (o.state === 'missing') return 'Entity not found';
      if (o.off) return 'Unavailable';
      if (o.window) return 'Window open';
      if (o.heating) return 'Heating';
      if (o.st.state === 'off') return 'Off';
      return 'Idle';
    }
    onStates() {
      Object.entries(this._pend).forEach(([id, p]) => {
        const t = num(this.st(id)?.attributes?.temperature);
        if (p.sent && t !== null && Math.abs(t - p.value) < 1e-6) delete this._pend[id];
      });
    }
    row(o) {
      const sel = o.r.entity === this._sel ? ' sel' : '';
      if (o.state === 'missing') {
        return `<div class="row${sel}"><div><div class="r-name">${esc(o.name)}</div><div class="r-state">${esc(this.stateText(o))}</div></div></div>`;
      }
      const shown = o.pend ? o.pend.value : o.target;
      const can = !o.off && shown !== null;
      const id = esc(o.r.entity);
      return `<div class="row${sel}">
        <div><div class="r-name">${esc(o.name)}</div>
          <div class="r-state ${o.heating ? 'heat' : ''}">${esc(this.stateText(o))}${o.hum !== null ? ` · ${esc(fmtNum(this._hass, o.hum, 0))}%` : ''}${o.pend ? ' · setting…' : ''}</div>
          <button class="link" data-act="more" data-e="${id}">Details</button></div>
        <div class="r-ctl">
          <span class="r-cur" title="Current">${o.cur !== null ? esc(fmtNum(this._hass, o.cur)) + '°' : '–'}</span>
          <div class="step" role="group" aria-label="Setpoint ${esc(o.name)}">
            <button data-act="step" data-e="${id}" data-d="-1" aria-label="Lower ${esc(o.name)} setpoint" ${can ? '' : 'disabled'}>${ic('minus')}</button>
            <output>${shown !== null ? esc(fmtNum(this._hass, shown)) + '°' : '–'}</output>
            <button data-act="step" data-e="${id}" data-d="1" aria-label="Raise ${esc(o.name)} setpoint" ${can ? '' : 'disabled'}>${ic('plus')}</button>
          </div></div></div>`;
    }
    body() {
      const infos = this._cfg.rooms.map((r) => this.info(r));
      const heatN = infos.filter((o) => o.heating).length;
      const pri = infos.filter((o) => o.r.priority);
      const rest = infos.filter((o) => !o.r.priority);
      const tiles = infos.map((o) => `<button class="tile${o.heating ? ' heating' : ''}${o.r.entity === this._sel ? ' sel' : ''}" data-act="select" data-e="${esc(o.r.entity)}" aria-pressed="${o.r.entity === this._sel}">
          <span class="t-name">${esc(o.name)}</span><span class="t-temp">${o.cur != null ? esc(fmtNum(this._hass, o.cur)) + '°' : '–'}</span></button>`).join('');
      return `<div class="head"><div><h2 class="title">${esc(this._cfg.title)}</h2><div class="sub">${heatN ? `Heating in ${heatN} room${heatN > 1 ? 's' : ''}` : 'Not heating'}</div></div></div>
        <svg class="roof" viewBox="0 0 300 40" aria-hidden="true"><polygon points="6,38 150,4 294,38" fill="var(--wash)" stroke="var(--ink)" stroke-width="1.5" stroke-linejoin="round"/><rect x="214" y="8" width="14" height="18" fill="var(--paper)" stroke="var(--ink)" stroke-width="1.5"/></svg>
        <div class="rooms">${tiles}</div>
        ${pri.map((o) => this.row(o)).join('')}
        ${rest.length ? `<button class="more-btn" data-act="all" aria-expanded="${this._allOpen}">All rooms (${rest.length} more)${ic('chev')}</button>${this._allOpen ? rest.map((o) => this.row(o)).join('') : ''}` : ''}
        ${this.statusLine()}`;
    }
    onAct(act, d) {
      if (act === 'select') {
        this._sel = d.e;
        const r = this._cfg.rooms.find((x) => x.entity === d.e);
        if (r && !r.priority) this._allOpen = true;
        this.update();
      } else if (act === 'all') {
        this._allOpen = !this._allOpen;
        this.update();
      } else if (act === 'more') this.moreInfo(d.e);
      else if (act === 'step') this.step(d.e, Number(d.d));
    }
    step(id, dir) {
      const o = this.info(this._cfg.rooms.find((r) => r.entity === id));
      if (!o.st || o.off) return;
      const base = this._pend[id]?.value ?? o.target ?? o.cur;
      if (base === null) return;
      const { min, max, step } = o.lim;
      const v = stripDec(Math.min(max, Math.max(min, Math.round((base + dir * step) / step) * step)));
      const prev = this._pend[id];
      if (prev?.timer) clearTimeout(prev.timer);
      const p = (this._pend[id] = { value: v, sent: false });
      p.timer = this.after(this._cfg.debounce, async () => {
        p.sent = true;
        const ok = await this.attempt(`${o.name} ${v}°`, () => this._hass.callService('climate', 'set_temperature', { entity_id: id, temperature: v }), `Set ${o.name} to ${v}°`);
        if (!ok) {
          if (this._pend[id] === p) delete this._pend[id];
          this.update();
        } else {
          this.after(10000, () => { if (this._pend[id] === p) { delete this._pend[id]; this.update(); } });
        }
      });
      this.update();
    }
  }

  /* ============================================================== map card */
  class ThuisMapCard extends ThuisCard {
    static getStubConfig() {
      return {
        type: 'custom:thuis-map-card', title: "Who's home", home_zone: 'zone.home',
        trackers: [
          { entity: 'device_tracker.phone_a', name: 'Person A', person: 'person.person_a', battery: 'sensor.phone_a_battery_level' },
          { entity: 'device_tracker.phone_b', name: 'Person B' },
        ],
      };
    }
    normalize(c) {
      if (!Array.isArray(c.trackers) || !c.trackers.length) throw new Error('thuis-map-card: "trackers" must list at least one tracker');
      const trackers = c.trackers.map((t) => {
        if (!isObj(t) || !t.entity || !t.name) throw new Error('thuis-map-card: each tracker needs "entity" and "name"');
        return { ...t };
      });
      return { title: c.title ?? 'Who’s home', home_zone: c.home_zone || 'zone.home', trackers, show_map: c.show_map !== false, low_battery: num(c.low_battery) ?? 20 };
    }
    entityIds() {
      return [this._cfg.home_zone, ...this._cfg.trackers.flatMap((t) => [t.entity, t.person, t.battery].filter(Boolean))];
    }
    home() {
      const z = this.st(this._cfg.home_zone)?.attributes || {};
      const c = this._hass?.config || {};
      const lat = num(z.latitude) ?? num(c.latitude);
      const lon = num(z.longitude) ?? num(c.longitude);
      return lat === null || lon === null ? null : { lat, lon, radius: num(z.radius) ?? 100 };
    }
    label(t) {
      const p = this.st(t.person);
      const s = !unavailable(p) ? p : this.st(t.entity);
      if (!s) return { text: 'Not found', cls: '' };
      if (unavailable(s)) return { text: 'Unavailable', cls: '' };
      if (s.state === 'home') return { text: 'Home', cls: 'home' };
      if (s.state === 'not_home') return { text: 'Away', cls: 'away' };
      return { text: cap(String(s.state).replace(/_/g, ' ')), cls: 'away' };
    }
    mapSvg() {
      const home = this.home();
      if (!home) return '';
      const k = Math.cos((home.lat * Math.PI) / 180);
      const pts = this._cfg.trackers.map((t) => {
        const a = this.st(t.entity)?.attributes || {};
        const lat = num(a.latitude), lon = num(a.longitude);
        if (lat === null || lon === null) return { t, none: true };
        return { t, x: (lon - home.lon) * k * 111320, y: (lat - home.lat) * 110574 };
      });
      const maxD = Math.max(0, ...pts.filter((p) => !p.none).map((p) => Math.hypot(p.x, p.y)));
      const nice = [100, 250, 500, 1000, 2500, 5000, 10000, 25000, 50000, 100000, 250000, 500000, 1e6, 2.5e6, 5e6, 1e7];
      const ring = nice.find((n) => n >= Math.max(maxD * 1.1, home.radius * 2)) || nice[nice.length - 1];
      const R = 80, cx = 160, cy = 96, s = R / ring;
      const dist = (m) => (m >= 1000 ? `${stripDec(m / 1000)} km` : `${m} m`);
      const marks = pts.filter((p) => !p.none).map((p) => {
        const x = Math.min(310, Math.max(10, cx + p.x * s)), y = Math.min(186, Math.max(10, cy - p.y * s));
        const left = x > 215;
        const l = this.label(p.t);
        return `<g><circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="6" fill="${l.cls === 'home' ? 'var(--deep)' : 'var(--accent)'}" stroke="var(--paper)" stroke-width="2"/>
          <text x="${(x + (left ? -11 : 11)).toFixed(1)}" y="${(y + 4).toFixed(1)}" text-anchor="${left ? 'end' : 'start'}">${esc(p.t.name)}</text></g>`;
      }).join('');
      const hr = Math.max(5, Math.min(R, home.radius * s));
      return `<div class="map"><svg viewBox="0 0 320 192" role="img" aria-label="Map of ${esc(this._cfg.title)}">
        <circle class="ring" cx="${cx}" cy="${cy}" r="${R}"/><circle class="ring" cx="${cx}" cy="${cy}" r="${R / 2}"/>
        <text class="ringlbl" x="${cx + R - 2}" y="${cy - 3}" text-anchor="end">${esc(dist(ring))}</text>
        <circle cx="${cx}" cy="${cy}" r="${hr.toFixed(1)}" fill="var(--wash)" stroke="var(--ink)" stroke-width="1" opacity=".7"/>
        <path d="M${cx - 6} ${cy + 1}l6-6 6 6v6h-12z" fill="var(--ink)"/>${marks}</svg></div>`;
    }
    body() {
      const rows = this._cfg.trackers.map((t) => {
        const l = this.label(t);
        const b = num(this.st(t.battery)?.state);
        const low = b !== null && b <= this._cfg.low_battery;
        return `<div class="person"><span class="dot ${l.cls}"></span><strong>${esc(t.name)}</strong>
          ${low ? `<span class="warn" title="Low battery">${ic('alert')}<span class="sr">Low battery</span></span>` : ''}
          <span class="p-state">${esc(l.text)}</span></div>`;
      }).join('');
      return `<div class="head"><h2 class="title">${esc(this._cfg.title)}</h2></div>
        ${this._cfg.show_map ? this.mapSvg() : ''}<div class="people">${rows}</div>`;
    }
  }

  /* ============================================================= media card */
  const REMOTE_PRESETS = {
    philips_tv: {
      up: 'CursorUp', down: 'CursorDown', left: 'CursorLeft', right: 'CursorRight', ok: 'Confirm', back: 'Back', home: 'Home',
      vol_up: 'VolumeUp', vol_down: 'VolumeDown', mute: 'Mute', rewind: 'Rewind', play_pause: 'PlayPause', forward: 'FastForward',
    },
    android_tv_remote: {
      up: 'DPAD_UP', down: 'DPAD_DOWN', left: 'DPAD_LEFT', right: 'DPAD_RIGHT', ok: 'DPAD_CENTER', back: 'BACK', home: 'HOME',
      vol_up: 'VOLUME_UP', vol_down: 'VOLUME_DOWN', mute: 'VOLUME_MUTE', rewind: 'MEDIA_REWIND', play_pause: 'MEDIA_PLAY_PAUSE', forward: 'MEDIA_FAST_FORWARD',
    },
  };
  const APP_DEFAULT_IDS = { android_tv_remote: { netflix: 'com.netflix.ninja', youtube: 'com.google.android.youtube.tv' } };
  const KEY_LABEL = {
    up: 'Up', down: 'Down', left: 'Left', right: 'Right', ok: 'OK', back: 'Back', home: 'Home', vol_up: 'Volume up', vol_down: 'Volume down',
    mute: 'Mute', rewind: 'Rewind', play_pause: 'Play/Pause', forward: 'Forward',
  };
  const NO_TRANSPORT = ['optical', 'coaxial', 'line', 'aux', 'analog', 'hdmi', 'tv'];

  class ThuisMediaCard extends ThuisCard {
    static getStubConfig() {
      return {
        type: 'custom:thuis-media-card', title: 'Living room',
        devices: [
          { name: 'Television', power: { mode: 'toggle', state_entity: 'media_player.living_room_tv' },
            media_player: 'media_player.living_room_tv', remote: { entity: 'remote.living_room_tv', preset: 'android_tv_remote' }, volume: { mode: 'remote' },
            apps: ['Netflix', 'YouTube'] },
        ],
      };
    }
    normalize(c) {
      if (!Array.isArray(c.devices) || !c.devices.length) throw new Error('thuis-media-card: "devices" must list at least one device');
      const devices = c.devices.map((d, i) => {
        if (!isObj(d)) throw new Error(`thuis-media-card: device ${i + 1} is invalid`);
        const power = { ...(d.power || {}) };
        power.mode = power.mode || 'toggle';
        if (!['toggle', 'button'].includes(power.mode)) throw new Error(`thuis-media-card: device "${d.name}" power.mode must be toggle or button`);
        if (power.mode === 'toggle' && !power.state_entity) throw new Error(`thuis-media-card: device "${d.name}" needs power.state_entity (or use power.mode: button)`);
        const remote = d.remote ? { ...d.remote } : null;
        if (remote && remote.preset && !REMOTE_PRESETS[remote.preset]) throw new Error(`thuis-media-card: unknown remote preset "${remote.preset}"`);
        const vol = { ...(d.volume || {}) };
        vol.mode = vol.mode || (remote ? 'remote' : d.media_player ? 'native' : 'none');
        if (!['native', 'remote', 'actions', 'none'].includes(vol.mode)) throw new Error(`thuis-media-card: invalid volume.mode "${vol.mode}"`);
        return {
          idx: i, name: d.name || `Device ${i + 1}`, type: d.type || (remote ? 'tv' : power.mode === 'button' ? 'soundbar' : 'stereo'),
          power, media_player: d.media_player, remote, volume: vol, apps: Array.isArray(d.apps) ? d.apps : [], extras: d.extras || {},
          buttons: Array.isArray(d.buttons) ? d.buttons : [], hideSources: (d.no_transport_sources || NO_TRANSPORT).map((s) => String(s).toLowerCase()),
        };
      });
      this._pend = {};
      this._since = {};
      this._prevOn = {};
      this._sent = {};
      this._tab = null;
      this._extrasOpen = false;
      this._sentRemote = '';
      this._rKind = '';
      return { title: c.title ?? 'Media', devices };
    }
    entityIds() {
      return this._cfg.devices.flatMap((d) => [d.power.state_entity, d.media_player, d.remote?.entity, ...Object.values(d.extras).map(entityOf)]).filter(Boolean);
    }
    isOn(d) {
      if (d.power.mode !== 'toggle') return null;
      const s = this.st(d.power.state_entity);
      if (!s) return false;
      return !['off', 'unavailable', 'unknown', 'standby', 'none', ''].includes(String(s.state).toLowerCase());
    }
    onStates() {
      this._cfg.devices.forEach((d) => {
        const on = this.isOn(d);
        if (on === null) return;
        if (on && this._prevOn[d.idx] === false) this._since[d.idx] = Date.now();
        this._prevOn[d.idx] = on;
        const p = this._pend[d.idx];
        if (p && (p.target === on || Date.now() - p.ts > 45000)) delete this._pend[d.idx];
      });
    }
    active() {
      return this._cfg.devices
        .filter((d) => this.isOn(d) === true)
        .sort((a, b) => (this._since[b.idx] || 0) - (this._since[a.idx] || 0) || a.idx - b.idx);
    }
    deviceRow(d) {
      const icon = ic(d.type === 'tv' ? 'tv' : d.type === 'soundbar' ? 'bar' : 'stereo');
      if (d.power.mode === 'button') {
        const sent = this._sent[d.idx];
        const ctl = [`<button class="icon-btn" data-act="power" data-d="${d.idx}" aria-label="${esc(d.name)} power">${ic('power')}</button>`];
        if (d.volume.mode === 'actions') {
          if (d.volume.down) ctl.push(`<button class="icon-btn" data-act="vol" data-d="${d.idx}" data-dir="down" aria-label="${esc(d.name)} volume down">${ic('voldown')}</button>`);
          if (d.volume.up) ctl.push(`<button class="icon-btn" data-act="vol" data-d="${d.idx}" data-dir="up" aria-label="${esc(d.name)} volume up">${ic('volup')}</button>`);
          if (d.volume.mute) ctl.push(`<button class="icon-btn" data-act="vol" data-d="${d.idx}" data-dir="mute" aria-label="${esc(d.name)} mute">${ic('mute')}</button>`);
        }
        d.buttons.forEach((b, j) => ctl.push(`<button class="icon-btn" style="padding:0 10px;gap:4px" data-act="devbtn" data-d="${d.idx}" data-b="${j}">${ic('input')}${esc(b.name)}</button>`));
        return `<div class="device"><div class="dev-main"><span class="dev-ic">${icon}</span><div class="dev-txt"><strong>${esc(d.name)}</strong>
          <small class="${sent ? 'sent-ok' : ''}">${sent ? esc(sent) : 'IR · no state'}</small></div></div><div class="inline-controls">${ctl.join('')}</div></div>`;
      }
      const on = this.isOn(d);
      const pend = this._pend[d.idx];
      const st = this.st(d.power.state_entity);
      const sub = !st ? 'Entity not found' : st.state === 'unavailable' ? 'Unavailable' : pend ? (pend.target ? 'Turning on…' : 'Turning off…') : on ? (d.type === 'stereo' && this.st(d.media_player)?.attributes?.source) || 'On' : 'Off';
      return `<div class="device ${on ? 'is-on' : ''} ${pend ? 'is-pending' : ''}"><button class="dev-main" data-act="power" data-d="${d.idx}" role="switch" aria-checked="${on}" aria-label="${esc(d.name)} power">
        <span class="dev-ic">${icon}</span><span class="dev-txt"><strong>${esc(d.name)}</strong><small>${esc(sub)}</small></span><span class="switch ${on ? 'on' : ''} ${pend ? 'pending' : ''}"></span></button></div>`;
    }
    // Resolve a remote key to { command } or { action }; null when unavailable.
    keySpec(d, key) {
      const r = d.remote;
      if (!r) return null;
      if (Array.isArray(r.buttons) && r.buttons.length && !['vol_up', 'vol_down', 'mute'].includes(key)) {
        const group = ['up', 'down', 'left', 'right'].includes(key) ? 'dpad' : key;
        if (!r.buttons.includes(group) && !r.buttons.includes(key)) return null;
      }
      if (Array.isArray(r.hide) && r.hide.includes(key)) return null;
      if (r.actions?.[key]) return { action: r.actions[key] };
      const cmd = r.commands?.[key] || (r.preset ? REMOTE_PRESETS[r.preset][key] : null);
      return cmd && r.entity ? { command: cmd } : null;
    }
    rbtn(d, key, iconName, cls = '', text = '') {
      if (!this.keySpec(d, key)) return '';
      return `<button class="${cls}" data-act="rkey" data-d="${d.idx}" data-k="${key}" aria-label="${KEY_LABEL[key]}">${iconName ? ic(iconName) : ''}${text}</button>`;
    }
    volumeBlock(d) {
      const v = d.volume;
      if (v.mode === 'none') return '';
      if (v.mode === 'native') {
        const s = this.st(d.media_player);
        const lvl = num(s?.attributes?.volume_level);
        if (!s || lvl === null) return '';
        const muted = !!s.attributes.is_volume_muted;
        return `<div class="ctl wide"><span class="ctl-label">Volume</span><div class="slider">
          <button class="icon-btn" data-act="mutenative" data-d="${d.idx}" aria-pressed="${muted}" aria-label="Mute">${ic(muted ? 'mute' : 'volup')}</button>
          <input type="range" min="0" max="100" step="1" value="${Math.round(lvl * 100)}" data-chg="volslider" data-d="${d.idx}" aria-label="Volume"><output>${Math.round(lvl * 100)}%</output></div></div>`;
      }
      const actKey = { vol_up: 'up', vol_down: 'down', mute: 'mute' };
      const has = (k) => (v.mode === 'remote' ? !!this.keySpec(d, k) : !!v[actKey[k]]);
      if (!has('vol_up') && !has('vol_down') && !has('mute')) return '';
      const b = (k, iconName, label) => (has(k) ? `<button data-act="vol" data-d="${d.idx}" data-dir="${k}" aria-label="${label}">${ic(iconName)}</button>` : '');
      return `<div class="ctl"><div class="pill">${b('vol_down', 'voldown', 'Volume down')}${b('mute', 'mute', 'Mute')}${b('vol_up', 'volup', 'Volume up')}</div><span class="ctl-label">Volume</span></div>`;
    }
    appList(d) {
      const preset = d.remote?.preset;
      return d.apps.map((a, j) => {
        const o = typeof a === 'string' ? { name: a } : { ...a };
        const id = o.id || o.activity || APP_DEFAULT_IDS[preset]?.[String(o.name).toLowerCase()];
        const ok = !!(o.action || (id && (d.remote?.entity || d.media_player)));
        return { o, j, ok, id };
      }).filter((x) => x.ok);
    }
    remotePanel(d) {
      const k = (key, i, cls, t) => this.rbtn(d, key, i, cls, t);
      const side = (key, i, label) => {
        const b = k(key, i, 'round');
        return b ? `<div class="side">${b}<span>${label}</span></div>` : '<div></div>';
      };
      const pad = ['up', 'left', 'ok', 'right', 'down'].map((x) => k(x, x === 'ok' ? '' : x, x, x === 'ok' ? 'OK' : '')).join('');
      const play = ['rewind', 'play_pause', 'forward'].map((x) => k(x, x === 'play_pause' ? 'playpause' : x, '')).join('');
      const apps = this.appList(d).map((a) => `<button class="app" data-act="app" data-d="${d.idx}" data-a="${a.j}">${esc(a.o.name)}</button>`).join('');
      return `<div class="remote">${side('back', 'back', 'Back')}<div class="pad">${pad}</div>${side('home', 'home', 'Home')}</div>
        <div class="ctl-row">${this.volumeBlock(d)}${play ? `<div class="ctl"><div class="pill">${play}</div><span class="ctl-label">Playback</span></div>` : ''}</div>
        ${apps ? `<div class="apps">${apps}</div>` : ''}
        <div class="sent ${this._rKind}" role="status" aria-live="polite">${esc(this._sentRemote)}</div>`;
    }
    musicPanel(d) {
      const s = this.st(d.media_player);
      const a = s?.attributes || {};
      const feats = num(a.supported_features) || 0;
      const src = String(a.source || '').toLowerCase();
      const transportOk = s && !d.hideSources.includes(src);
      const pp = (feats & 1) || (feats & 16384);
      const tb = (t, i, label) => `<button data-act="tr" data-d="${d.idx}" data-t="${t}" aria-label="${label}">${ic(i)}</button>`;
      const t = transportOk ? [(feats & 16) ? tb('media_previous_track', 'prev', 'Previous') : '', pp ? tb('media_play_pause', 'playpause', 'Play or pause') : '', (feats & 32) ? tb('media_next_track', 'next', 'Next') : ''].join('') : '';
      const sources = Array.isArray(a.source_list) ? a.source_list : [];
      const ex = d.extras;
      const extra = [];
      ['speaker_a', 'speaker_b'].forEach((k) => {
        const e = entityOf(ex[k]);
        if (!e) return;
        const es = this.st(e);
        extra.push(`<div class="mrow"><span>${esc(ex[k].name || cap(k.replace('_', ' ')))}</span><button class="chip" data-act="extra-toggle" data-d="${d.idx}" data-x="${k}" aria-pressed="${es?.state === 'on'}" ${unavailable(es) ? 'disabled' : ''}>${es?.state === 'on' ? 'On' : 'Off'}</button></div>`);
      });
      ['bass', 'treble'].forEach((k) => {
        const e = entityOf(ex[k]);
        if (!e) return;
        const v = num(this.st(e)?.state);
        const sb = (dir, i) => `<button data-act="extra-step" data-d="${d.idx}" data-x="${k}" data-dir="${dir}" aria-label="${cap(k)} ${dir < 0 ? 'down' : 'up'}" ${v === null ? 'disabled' : ''}>${ic(i)}</button>`;
        extra.push(`<div class="mrow"><span>${cap(k)}</span><div class="step">${sb(-1, 'minus')}<output>${v === null ? '–' : esc(fmtNum(this._hass, v)) + ' dB'}</output>${sb(1, 'plus')}</div></div>`);
      });
      const sl = entityOf(ex.sleep_timer);
      if (sl) {
        const ss = this.st(sl);
        const opts = Array.isArray(ss?.attributes?.options) ? ss.attributes.options : [];
        extra.push(`<div class="mrow"><span>Sleep timer</span><select data-chg="sleep" data-d="${d.idx}" aria-label="Sleep timer" ${opts.length ? '' : 'disabled'}>${opts.map((o) => `<option ${o === ss.state ? 'selected' : ''}>${esc(o)}</option>`).join('')}</select></div>`);
      }
      return `<div class="np"><div class="np-art">${ic('music')}</div><div class="np-txt"><span class="eyebrow">${esc(a.source || d.name)}</span>
          <strong>${esc(a.media_title || (s ? 'Nothing playing' : 'Entity not found'))}</strong><span class="quiet">${esc(a.media_artist || '')}</span></div></div>
        ${t ? `<div class="ctl"><div class="pill">${t}</div></div>` : ''}
        <div class="ctl-row" style="margin-top:12px">${this.volumeBlock(d)}</div>
        ${sources.length ? `<span class="field-label">Source</span><div class="chips">${sources.map((x) => `<button class="chip" data-act="source" data-d="${d.idx}" data-s="${esc(x)}" aria-pressed="${x === a.source}">${esc(x)}</button>`).join('')}</div>` : ''}
        ${extra.length ? `<button class="more-btn" style="padding-inline:0" data-act="extras" aria-expanded="${this._extrasOpen}">Speakers, tone &amp; sleep${ic('chev')}</button>${this._extrasOpen ? `<div class="more">${extra.join('')}</div>` : ''}` : ''}`;
    }
    body() {
      const act = this.active();
      let panel;
      if (!act.length) {
        panel = '<div class="empty">Switch a device on to see its controls.</div>';
      } else {
        const cur = act.find((d) => d.idx === this._tab) || act[0];
        const tabs = act.length > 1
          ? `<div class="seg" role="tablist">${act.map((d) => `<button role="tab" data-act="tab" data-d="${d.idx}" aria-selected="${d.idx === cur.idx}">${esc(d.name)}</button>`).join('')}</div>` : '';
        panel = `<div class="panel">${tabs}${cur.remote || cur.type === 'tv' ? this.remotePanel(cur) : this.musicPanel(cur)}</div>`;
      }
      return `<div class="head"><h2 class="title">${esc(this._cfg.title)}</h2></div>
        <div class="devices">${this._cfg.devices.map((d) => this.deviceRow(d)).join('')}</div>${panel}${this.statusLine()}`;
    }
    dev(d) { return this._cfg.devices[Number(d.d)]; }
    async onAct(act, d) {
      const dev = d.d !== undefined ? this.dev(d) : null;
      const h = this._hass;
      if (act === 'tab') { this._tab = dev.idx; this.update(); return; }
      if (act === 'extras') { this._extrasOpen = !this._extrasOpen; this.update(); return; }
      if (act === 'power') return this.power(dev);
      if (act === 'devbtn') {
        const b = dev.buttons[Number(d.b)];
        return this.stateless(dev, b.name, () => runAction(h, b.action));
      }
      if (act === 'rkey') return this.remoteKey(dev, d.k);
      if (act === 'vol') return this.volume(dev, d.dir);
      if (act === 'app') return this.launch(dev, this.appList(dev).find((x) => x.j === Number(d.a)));
      if (act === 'mutenative') {
        const muted = !!this.st(dev.media_player)?.attributes?.is_volume_muted;
        return this.attempt('mute', () => h.callService('media_player', 'volume_mute', { entity_id: dev.media_player, is_volume_muted: !muted }));
      }
      if (act === 'tr') return this.attempt(d.t.replace('media_', '').replace(/_/g, ' '), () => h.callService('media_player', d.t, { entity_id: dev.media_player }));
      if (act === 'source') return this.attempt(`source ${d.s}`, () => h.callService('media_player', 'select_source', { entity_id: dev.media_player, source: d.s }));
      if (act === 'extra-toggle') {
        const e = entityOf(dev.extras[d.x]);
        return this.attempt(d.x.replace('_', ' '), () => h.callService('homeassistant', 'toggle', { entity_id: e }));
      }
      if (act === 'extra-step') {
        const e = entityOf(dev.extras[d.x]);
        const s = this.st(e);
        const a = s?.attributes || {};
        const v = Math.min(num(a.max) ?? 1e9, Math.max(num(a.min) ?? -1e9, stripDec(num(s?.state) + Number(d.dir) * (num(a.step) || 1))));
        return this.attempt(`${d.x} ${v}`, () => h.callService('number', 'set_value', { entity_id: e, value: v }));
      }
    }
    onChange(kind, d, el) {
      const dev = this.dev(d);
      if (kind === 'volslider') {
        this.attempt('volume', () => this._hass.callService('media_player', 'volume_set', { entity_id: dev.media_player, volume_level: Number(el.value) / 100 }));
      } else if (kind === 'sleep') {
        this.attempt('sleep timer', () => this._hass.callService('select', 'select_option', { entity_id: entityOf(dev.extras.sleep_timer), option: el.value }));
      }
    }
    async stateless(dev, label, fn) {
      const ok = await this.attempt(label, fn);
      this._sent[dev.idx] = ok ? `Sent ${label}` : 'Failed';
      this.update();
      this.after(2500, () => { delete this._sent[dev.idx]; this.update(); });
    }
    async power(dev) {
      const h = this._hass;
      const p = dev.power;
      if (p.mode === 'button') return this.stateless(dev, 'Power', () => runAction(h, p.action));
      const on = this.isOn(dev);
      this._pend[dev.idx] = { target: !on, ts: Date.now() };
      this.after(45000, () => { if (this._pend[dev.idx] && Date.now() - this._pend[dev.idx].ts >= 45000) { delete this._pend[dev.idx]; this.update(); } });
      this.update();
      const se = p.state_entity;
      let a = p[on ? 'off_action' : 'on_action'] || p.action;
      if (!a) {
        a = domainOf(se) === 'media_player'
          ? { perform_action: `media_player.turn_${on ? 'off' : 'on'}`, data: { entity_id: se } }
          : { perform_action: 'homeassistant.toggle', data: { entity_id: se } };
      }
      const ok = await this.attempt(`${dev.name} power`, () => runAction(h, a), `Waiting for ${dev.name} to report ${on ? 'off' : 'on'}…`);
      if (!ok) { delete this._pend[dev.idx]; this.update(); }
    }
    async remoteKey(dev, key) {
      const spec = this.keySpec(dev, key);
      if (!spec) return;
      const label = KEY_LABEL[key];
      let err = null;
      try {
        if (spec.action) await runAction(this._hass, spec.action);
        else await this._hass.callService('remote', 'send_command', { entity_id: dev.remote.entity, command: [spec.command] });
      } catch (e) { err = e; }
      this.remoteMsg(err ? `Couldn't send ${label}: ${err.message || err}` : `Sent ${label}`, err ? 'error' : 'flash');
    }
    remoteMsg(text, kind) {
      this._sentRemote = text;
      this._rKind = kind;
      this.update();
      this.after(2500, () => { this._sentRemote = ''; this._rKind = ''; this.update(); });
    }
    volume(dev, dir) {
      const v = dev.volume;
      if (v.mode === 'remote') return this.remoteKey(dev, dir);
      const key = { vol_up: 'up', vol_down: 'down', mute: 'mute' }[dir] || dir;
      const label = { up: 'Volume up', down: 'Volume down', mute: 'Mute' }[key];
      return this.attempt(label, () => runAction(this._hass, v[key]));
    }
    async launch(dev, app) {
      if (!app) return;
      const { o, id } = app;
      try {
        if (o.action) await runAction(this._hass, o.action);
        else if (dev.remote?.preset === 'android_tv_remote') await this._hass.callService('remote', 'turn_on', { entity_id: dev.remote.entity, activity: id });
        else await this._hass.callService('media_player', 'play_media', { entity_id: dev.media_player, media_content_type: 'app', media_content_id: id });
        this.remoteMsg(`Sent ${o.name}`, 'flash');
      } catch (e) { this.remoteMsg(`Couldn't open ${o.name}: ${e.message || e}`, 'error'); }
    }
  }

  /* =============================================================== car card */
  const OPEN_CLASSES = { door: 'open', window: 'open', opening: 'open', garage_door: 'open', lock: 'unlocked', problem: 'problem', safety: 'unsafe' };

  class ThuisCarCard extends ThuisCard {
    static getStubConfig() {
      return {
        type: 'custom:thuis-car-card', title: 'My EV',
        summary: { battery: 'sensor.my_ev_battery', range: 'sensor.my_ev_range', charging: 'sensor.my_ev_charging_status', lock: 'lock.my_ev', updated: 'sensor.my_ev_last_update' },
        charging: [{ entity: 'number.my_ev_target_soc', name: 'Charge limit' }],
        actions: [{ name: 'Refresh data', entity: 'button.my_ev_refresh' }],
      };
    }
    normalize(c) {
      const summary = { ...(c.summary || {}) };
      Object.entries(summary).forEach(([k, v]) => { if (v && typeof v !== 'string') throw new Error(`thuis-car-card: summary.${k} must be an entity id`); });
      const groups = {};
      ['climate', 'charging', 'vehicle', 'actions'].forEach((g) => {
        const l = c[g] ?? [];
        if (!Array.isArray(l)) throw new Error(`thuis-car-card: "${g}" must be a list`);
        groups[g] = l.map((x) => {
          const o = typeof x === 'string' ? { entity: x } : { ...x };
          if (!o.entity && !(g === 'actions' && o.action)) throw new Error(`thuis-car-card: every item in "${g}" needs an "entity"`);
          return o;
        });
      });
      if (!Object.values(summary).some(Boolean) && !Object.values(groups).some((g) => g.length)) throw new Error('thuis-car-card: configure "summary" or at least one group');
      this._open = {};
      this._draft = {};
      this._confirm = null;
      return { title: c.title ?? 'Car', summary, groups, stale: num(c.stale_after_hours) ?? 6 };
    }
    entityIds() {
      return [...Object.values(this._cfg.summary), ...Object.values(this._cfg.groups).flat().map((x) => x.entity)].filter(Boolean);
    }
    fmt(st, item) {
      if (!st) return 'Not found';
      if (st.state === 'unavailable') return 'Unavailable';
      if (st.state === 'unknown') return 'Unknown';
      try {
        if (typeof this._hass.formatEntityState === 'function') {
          const v = this._hass.formatEntityState(st);
          if (v) return v;
        }
      } catch (e) { /* fall back below */ }
      const a = st.attributes || {};
      const dom = domainOf(st.entity_id || item?.entity);
      const n = num(st.state);
      if (a.device_class === 'timestamp') {
        const d = new Date(st.state);
        if (!isNaN(d)) return d.toLocaleString(this._hass?.locale?.language);
      }
      if (dom === 'binary_sensor') {
        const on = st.state === 'on';
        if (OPEN_CLASSES[a.device_class] === 'open') return on ? 'Open' : 'Closed';
        if (a.device_class === 'lock') return on ? 'Unlocked' : 'Locked';
        if (a.device_class === 'plug') return on ? 'Plugged in' : 'Unplugged';
        return on ? 'On' : 'Off';
      }
      if (n !== null) return `${fmtNum(this._hass, n, 1)}${a.unit_of_measurement ? ' ' + a.unit_of_measurement : ''}`;
      return cap(String(st.state).replace(/_/g, ' '));
    }
    name(item) { return item.name || this.st(item.entity)?.attributes?.friendly_name || item.entity; }
    ago(st) {
      const d = st && !unavailable(st) ? new Date(st.state) : null;
      if (!d || isNaN(d)) return null;
      const m = Math.max(0, Math.round((Date.now() - d.getTime()) / 60000));
      return { minutes: m, text: m < 1 ? 'just now' : m < 60 ? `${m} min ago` : m < 2880 ? `${Math.round(m / 60)} h ago` : `${Math.round(m / 1440)} d ago` };
    }
    alerts() {
      const out = [];
      const s = this._cfg.summary;
      if (this.st(s.lock)?.state === 'unlocked') out.push('Unlocked');
      this._cfg.groups.vehicle.forEach((it) => {
        const st = this.st(it.entity);
        if (!st || domainOf(it.entity) !== 'binary_sensor' || st.state !== 'on') return;
        const verb = it.alert_text || OPEN_CLASSES[st.attributes?.device_class];
        if (verb) out.push(`${this.name(it)} ${verb}`);
      });
      const us = this.st(s.updated);
      if (us && us.state === 'unavailable') out.push('Vehicle data unavailable');
      const u = this.ago(us);
      if (u && u.minutes > this._cfg.stale * 60) out.push(`Data may be stale (${u.text})`);
      return out;
    }
    hero() {
      const s = this._cfg.summary;
      const bn = num(this.st(s.battery)?.state);
      const range = this.st(s.range);
      const facts = [];
      const add = (key, fn) => { const st = this.st(s[key]); if (st) facts.push(fn(st)); };
      add('charging', (c) => `<span>${ic('bolt')} <b>${esc(this.fmt(c))}</b></span>`);
      add('plugged', (p) => `<span>Plug <b>${esc(this.fmt(p))}</b></span>`);
      add('lock', (l) => `<span>${ic(l.state === 'locked' ? 'lock' : 'unlock')} <b>${esc(this.fmt(l))}</b></span>`);
      add('inside_temperature', (t) => `<span>Inside <b>${esc(this.fmt(t))}</b></span>`);
      add('outside_temperature', (t) => `<span>Outside <b>${esc(this.fmt(t))}</b></span>`);
      const u = this.ago(this.st(s.updated));
      if (u) facts.push(`<span>Updated <b>${esc(u.text)}</b></span>`);
      return `${s.battery || s.range ? `<div class="hero"><div class="soc">${bn !== null ? esc(fmtNum(this._hass, bn, 0)) + '<small>%</small>' : '–'}</div>
          <div><span class="eyebrow">Range</span><div>${esc(range ? this.fmt(range) : '–')}</div></div>
          ${bn !== null ? `<div class="bar" role="img" aria-label="Battery ${Math.round(bn)}%"><i style="width:${Math.max(0, Math.min(100, bn))}%"></i></div>` : ''}</div>` : ''}
        <div class="facts">${facts.join('')}</div>`;
    }
    row(g, i, it) {
      const st = this.st(it.entity);
      const dom = domainOf(it.entity);
      const key = `${g}.${i}`;
      const nm = esc(this.name(it));
      const val = (text = this.fmt(st, it)) => `<div class="c-name"><div>${nm}</div>${text ? `<div class="c-val">${esc(text)}</div>` : ''}</div>`;
      const dis = !st || unavailable(st) ? 'disabled' : '';
      const at = `data-g="${g}" data-i="${i}"`;
      if (g === 'actions' || ['button', 'script', 'scene'].includes(dom)) {
        // button/scene entities legitimately report "unknown" until first used
        const off = it.entity && !it.action && (!st || st.state === 'unavailable') ? 'disabled' : '';
        return `<div class="crow">${val(g === 'actions' ? '' : undefined)}<button class="btn" data-act="ask-run" ${at} ${off}>${esc(it.label || 'Run')}</button></div>`;
      }
      if (dom === 'lock') {
        const locked = st?.state === 'locked';
        return `<div class="crow">${val()}<button class="btn" data-act="ask-lock" ${at} ${dis}>${ic(locked ? 'unlock' : 'lock')}${locked ? 'Unlock' : 'Lock'}</button></div>`;
      }
      if (dom === 'switch' || dom === 'input_boolean') {
        const on = st?.state === 'on';
        return `<div class="crow">${val()}<button class="chip" data-act="ask-toggle" ${at} aria-pressed="${on}" ${dis}>${on ? 'On' : 'Off'}</button></div>`;
      }
      if (dom === 'number' || dom === 'climate') {
        const a = st?.attributes || {};
        const clim = dom === 'climate';
        const f = /F/.test(this._hass?.config?.unit_system?.temperature || '');
        const cur = clim ? num(a.temperature) : num(st?.state);
        const min = num(a.min) ?? num(a.min_temp) ?? (clim ? (f ? 45 : 7) : 0);
        const max = num(a.max) ?? num(a.max_temp) ?? (clim ? (f ? 95 : 35) : 100);
        const step = num(a.step) ?? num(a.target_temp_step) ?? (clim ? (f ? 1 : 0.5) : 1);
        if (this._draft[key] !== undefined && cur !== null && Math.abs(this._draft[key] - cur) < 1e-6) delete this._draft[key];
        const shown = this._draft[key] ?? cur;
        const unit = a.unit_of_measurement || (clim ? '°' : '');
        const bad = dis || shown === null;
        const sb = (dir, i) => `<button data-act="draft" ${at} data-dir="${dir}" data-min="${min}" data-max="${max}" data-step="${step}" aria-label="${dir < 0 ? 'Decrease' : 'Increase'} ${nm}" ${bad ? 'disabled' : ''}>${ic(i)}</button>`;
        return `<div class="crow">${val(clim ? `${cap(st?.state || 'Not found')}${cur !== null ? ' · target ' + fmtNum(this._hass, cur) + unit : ''}` : '')}
          <div class="r-ctl"><div class="step">${sb(-1, 'minus')}<output>${shown === null ? '–' : esc(fmtNum(this._hass, shown)) + (unit ? ' ' + esc(unit) : '')}</output>${sb(1, 'plus')}</div>
          ${this._draft[key] !== undefined ? `<button class="btn primary" data-act="ask-set" ${at}>Set</button>` : ''}</div></div>`;
      }
      if (dom === 'select') {
        const opts = Array.isArray(st?.attributes?.options) ? st.attributes.options : [];
        return `<div class="crow">${val('')}<select data-chg="select" ${at} aria-label="${nm}" ${dis}>${opts.map((o) => `<option ${o === st.state ? 'selected' : ''}>${esc(o)}</option>`).join('')}</select></div>`;
      }
      return `<div class="crow">${val()}</div>`;
    }
    body() {
      const G = this._cfg.groups;
      const titles = { climate: 'Climate & comfort', charging: 'Charging', vehicle: 'Vehicle', actions: 'Actions' };
      const al = this.alerts();
      const groups = Object.keys(titles).filter((g) => G[g].length).map((g) => `<button class="more-btn" data-act="grp" data-g="${g}" aria-expanded="${!!this._open[g]}">${titles[g]}${ic('chev')}</button>
        ${this._open[g] ? G[g].map((it, i) => this.row(g, i, it)).join('') : ''}`).join('');
      return `<div class="head"><h2 class="title">${esc(this._cfg.title)}</h2></div>${this.hero()}
        ${al.length ? `<div class="alerts">${al.map((a) => `<span class="alert">${ic('alert')}${esc(a)}</span>`).join('')}</div>` : ''}
        ${groups}${this.statusLine()}${this.confirmBox()}`;
    }
    confirmBox() {
      const c = this._confirm;
      if (!c) return '';
      return `<div class="confirm" role="alertdialog" aria-modal="true" aria-label="Confirm"><div class="box"><strong>${esc(c.title)}</strong><span class="quiet">${esc(c.detail || 'This sends a command to the vehicle.')}</span>
        <div class="btns"><button class="btn" data-act="cancel" id="cancel">Cancel</button><button class="btn primary" data-act="confirm">Confirm</button></div></div></div>`;
    }
    ask(title, detail, run) {
      this._confirm = { title, detail, run };
      this.update();
      const b = this.shadowRoot.querySelector('#cancel');
      if (b) b.focus();
    }
    item(d) { return this._cfg.groups[d.g][Number(d.i)]; }
    onAct(act, d) {
      const h = this._hass;
      if (act === 'grp') { this._open[d.g] = !this._open[d.g]; this.update(); return; }
      if (act === 'cancel') { this._confirm = null; this.update(); return; }
      if (act === 'confirm') {
        const c = this._confirm;
        this._confirm = null;
        this.update();
        this.attempt(c.title, c.run, `Command sent: ${c.title}. Vehicle state not confirmed yet.`);
        return;
      }
      const it = d.g ? this.item(d) : null;
      if (act === 'draft') {
        const key = `${d.g}.${d.i}`;
        const st = this.st(it.entity);
        const base = this._draft[key] ?? num(domainOf(it.entity) === 'number' ? st?.state : st?.attributes?.temperature);
        if (base === null) return;
        const step = Number(d.step) || 1;
        this._draft[key] = stripDec(Math.min(Number(d.max), Math.max(Number(d.min), Math.round((base + Number(d.dir) * step) / step) * step)));
        this.update();
      } else if (act === 'ask-set') {
        const v = this._draft[`${d.g}.${d.i}`];
        const isNum = domainOf(it.entity) === 'number';
        this.ask(`Set ${this.name(it)} to ${v}`, null, () => (isNum
          ? h.callService('number', 'set_value', { entity_id: it.entity, value: v })
          : h.callService('climate', 'set_temperature', { entity_id: it.entity, temperature: v })));
      } else if (act === 'ask-toggle') {
        const on = this.st(it.entity)?.state === 'on';
        this.ask(`Turn ${this.name(it)} ${on ? 'off' : 'on'}`, null, () => h.callService('homeassistant', on ? 'turn_off' : 'turn_on', { entity_id: it.entity }));
      } else if (act === 'ask-lock') {
        const locked = this.st(it.entity)?.state === 'locked';
        this.ask(`${locked ? 'Unlock' : 'Lock'} ${this.name(it)}`, locked ? 'This unlocks the vehicle remotely.' : null, () => h.callService('lock', locked ? 'unlock' : 'lock', { entity_id: it.entity }));
      } else if (act === 'ask-run') {
        this.ask(`${it.label || 'Run'}: ${this.name(it)}`, it.confirm, () => runAction(h, it.action || it.entity));
      }
    }
    onChange(kind, d, el) {
      const it = this.item(d);
      const v = el.value;
      this.ask(`Set ${this.name(it)} to ${v}`, null, () => this._hass.callService('select', 'select_option', { entity_id: it.entity, option: v }));
    }
  }

  /* ------------------------------------------------------------ registration */
  const CARDS = [
    ['thuis-climate-card', ThuisClimateCard, 'Thuis climate', 'Priority rooms with real setpoints, plus all rooms.'],
    ['thuis-map-card', ThuisMapCard, 'Thuis map', 'Explicitly configured people/trackers with display names.'],
    ['thuis-media-card', ThuisMediaCard, 'Thuis media', 'TV remote, stereo and soundbar in one card.'],
    ['thuis-car-card', ThuisCarCard, 'Thuis car', 'Configurable EV readings with confirmed actions.'],
  ];
  window.customCards = window.customCards || [];
  CARDS.forEach(([tag, cls, name, description]) => {
    if (!customElements.get(tag)) customElements.define(tag, cls);
    if (!window.customCards.some((c) => c.type === tag)) window.customCards.push({ type: tag, name, description, preview: false });
  });
  console.info(`%c THUIS-CARDS %c ${VERSION}`, 'color:#fff9eb;background:#334b39;font-weight:700', 'color:#94462f');
})();
