/* Onboarding flow prototypes: one state machine, three flows (A / B / C).
   The option comes from <body data-option="A|B|C">. Platform (iOS / Android)
   only filters capabilities: Apple Watch and Apple Health exist on iOS only.
   Icons: Lucide (lucide-static, as-is) and the app's own BikeGlyph paths. */
(() => {
  'use strict';

  const OPTION = document.body.dataset.option;

  // ---------- icons (sourced as-is) ----------
  const LUCIDE = {
    signal: '<path d="M2 20h.01"/><path d="M7 20v-4"/><path d="M12 20v-8"/><path d="M17 20V8"/><path d="M22 4v16"/>',
    wifi: '<path d="M12 20h.01"/><path d="M2 8.82a15 15 0 0 1 20 0"/><path d="M5 12.859a10 10 0 0 1 14 0"/><path d="M8.5 16.429a5 5 0 0 1 7 0"/>',
    'battery-full':
      '<path d="M10 10v4"/><path d="M14 10v4"/><path d="M22 14v-4"/><path d="M6 10v4"/><rect x="2" y="6" width="16" height="12" rx="2"/>',
    'heart-pulse':
      '<path d="M2 9.5a5.5 5.5 0 0 1 9.591-3.676.56.56 0 0 0 .818 0A5.49 5.49 0 0 1 22 9.5c0 2.29-1.5 4-3 5.5l-5.492 5.313a2 2 0 0 1-3 .019L5 15c-1.5-1.5-3-3.2-3-5.5"/><path d="M3.22 13H9.5l.5-1 2 4.5 2-7 1.5 3.5h5.27"/>',
    heart:
      '<path d="M2 9.5a5.5 5.5 0 0 1 9.591-3.676.56.56 0 0 0 .818 0A5.49 5.49 0 0 1 22 9.5c0 2.29-1.5 4-3 5.5l-5.492 5.313a2 2 0 0 1-3 .019L5 15c-1.5-1.5-3-3.2-3-5.5"/>',
    watch:
      '<path d="M12 10v2.2l1.6 1"/><path d="m16.13 7.66-.81-4.05a2 2 0 0 0-2-1.61h-2.68a2 2 0 0 0-2 1.61l-.78 4.05"/><path d="m7.88 16.36.8 4a2 2 0 0 0 2 1.61h2.72a2 2 0 0 0 2-1.61l.81-4.05"/><circle cx="12" cy="12" r="6"/>',
    user: '<path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/>',
    bluetooth: '<path d="m7 7 10 10-5 5V2l5 5L7 17"/>',
    check: '<path d="M20 6 9 17l-5-5"/>',
    'chevron-left': '<path d="m15 18-6-6 6-6"/>',
    'chevron-right': '<path d="m9 18 6-6-6-6"/>',
    'circle-check': '<circle cx="12" cy="12" r="10"/><path d="m16 9-5.5 5.5L8 12"/>',
    play: '<path d="M5 5a2 2 0 0 1 3.008-1.728l11.997 6.998a2 2 0 0 1 .003 3.458l-12 7A2 2 0 0 1 5 19z"/>',
    activity:
      '<path d="M22 12h-2.48a2 2 0 0 0-1.93 1.46l-2.35 8.36a.25.25 0 0 1-.48 0L9.24 2.18a.25.25 0 0 0-.48 0l-2.35 8.36A2 2 0 0 1 4.49 12H2"/>',
    flame: '<path d="M12 3q1 4 4 6.5t3 5.5a1 1 0 0 1-14 0 5 5 0 0 1 1-3 1 1 0 0 0 5 0c0-2-1.5-3-1.5-5q0-2 2.5-4"/>',
    house:
      '<path d="M15 21v-8a1 1 0 0 0-1-1h-4a1 1 0 0 0-1 1v8"/><path d="M3 10a2 2 0 0 1 .709-1.528l7-6a2 2 0 0 1 2.582 0l7 6A2 2 0 0 1 21 10v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>',
    history: '<path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/><path d="M12 7v5l4 2"/>',
    settings:
      '<path d="M9.671 4.136a2.34 2.34 0 0 1 4.659 0 2.34 2.34 0 0 0 3.319 1.915 2.34 2.34 0 0 1 2.33 4.033 2.34 2.34 0 0 0 0 3.831 2.34 2.34 0 0 1-2.33 4.033 2.34 2.34 0 0 0-3.319 1.915 2.34 2.34 0 0 1-4.659 0 2.34 2.34 0 0 0-3.32-1.915 2.34 2.34 0 0 1-2.33-4.033 2.34 2.34 0 0 0 0-3.831A2.34 2.34 0 0 1 6.35 6.051a2.34 2.34 0 0 0 3.319-1.915"/><circle cx="12" cy="12" r="3"/>',
  };
  function icon(name, size = 22, stroke = 2) {
    return `<svg class="lucide lucide-${name}" xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${stroke}" stroke-linecap="round" stroke-linejoin="round">${LUCIDE[name]}</svg>`;
  }
  // The app's stationary bike glyph (src/features/gear/components/BikeGlyph.tsx).
  function bike(size = 22) {
    const p = (d) =>
      `<path stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" d="${d}"/>`;
    return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none">${p('M11.4 13.2c-0.2794 -0.3726 -0.6418 -0.675 -1.0584 -0.8833C9.92507 12.1084 9.46574 12 9 12H6c-1.39239 0 -2.72774 0.5531 -3.71231 1.5377C1.30312 14.5223 0.75 15.8576 0.75 17.25c0 1.3924 0.55312 2.7277 1.53769 3.7123C3.27226 21.9469 4.60761 22.5 6 22.5h15c0.5967 0 1.169 -0.2371 1.591 -0.659 0.4219 -0.422 0.659 -0.9943 0.659 -1.591s-0.2371 -1.169 -0.659 -1.591C22.169 18.2371 21.5967 18 21 18h-4.5c-0.4657 0 -0.9251 -0.1084 -1.3416 -0.3167 -0.4166 -0.2083 -0.779 -0.5107 -1.0584 -0.8833l-2.7 -3.6Z')}${p('m6.75 16.5 2.25 3')}${p('m13.433 15.911 1.922 -6.964c0.1134 -0.41566 0.3604 -0.78248 0.7028 -1.04396 0.3424 -0.26148 0.7613 -0.4031 1.1922 -0.40304h3c0.7956 0 1.5587 -0.31607 2.1213 -0.87868 0.5626 -0.56261 0.8787 -1.32567 0.8787 -2.12132s-0.3161 -1.55871 -0.8787 -2.12132C21.8087 1.81607 21.0456 1.5 20.25 1.5h-6')}${p('M2.25 7.5h6')}${p('m4.5 7.5 3 4.5')}</svg>`;
  }
  const glyph = (name, size) => (name === 'bike' ? bike(size) : icon(name, size));

  // ---------- state ----------
  const S = {};
  function reset(platform) {
    Object.assign(S, {
      platform: platform || S.platform || 'ios',
      bike: null, // saved Smart Bike name
      strap: null, // saved Bluetooth HR name
      hrPrimary: null, // 'watch' | 'bluetooth' | null
      profile: { sex: null, born: null, weight: null, height: null, saved: false },
      health: false,
      blePerm: false,
      stack: [{ name: 'welcome' }],
      stepIdx: 0,
      setupHidden: false,
      overlay: null,
      animate: true,
    });
    // Watch candidacy is platform-based: a watch-capable iPhone defaults to the Watch.
    if (hasWatch()) {
      S.hrPrimary = 'watch';
    }
    render();
  }
  const hasWatch = () => S.platform === 'ios';
  const hasHealth = () => S.platform === 'ios';
  const top = () => S.stack[S.stack.length - 1];
  const push = (name, params = {}) => {
    S.stack.push({ name, ...params });
    S.animate = true;
    render();
  };
  const replaceAll = (name, params = {}) => {
    S.stack = [{ name, ...params }];
    S.animate = true;
    render();
  };
  function back(result) {
    if (S.stack.length > 1) {
      S.stack.pop();
    }
    S.animate = true;
    if (result === 'saved' && OPTION === 'B' && top().name === 'step') {
      S.stepIdx += 1;
    }
    render();
  }

  // ---------- setup items (one generic list, filtered by capability) ----------
  function items() {
    const p = S.profile;
    const list = [
      {
        id: 'bike',
        group: 'ride',
        ...(S.bike
          ? { icon: 'bike', name: S.bike, kind: 'Smart Bike', pill: ['good', 'Ready'], done: true }
          : {
              icon: 'bike',
              name: 'Smart Bike',
              kind: 'Live power, speed and cadence',
              pill: ['inactive', 'Not set up'],
              done: false,
            }),
        open: () => push('pair', { target: 'bike' }),
      },
      {
        id: 'hr',
        group: 'ride',
        ...(S.hrPrimary === 'watch'
          ? {
              icon: 'watch',
              name: 'Apple Watch',
              kind: 'Heart rate · Selected',
              pill: ['good', 'Watch available'],
              done: true,
            }
          : S.hrPrimary === 'bluetooth'
            ? { icon: 'heart-pulse', name: S.strap, kind: 'Heart rate · Selected', pill: ['good', 'Ready'], done: true }
            : {
                icon: 'heart-pulse',
                name: 'Heart rate',
                kind: 'Bluetooth sensor',
                pill: ['inactive', 'Not set up'],
                done: false,
              }),
        open: () => (hasWatch() ? push('hr') : push('pair', { target: 'hr' })),
      },
      {
        id: 'profile',
        group: 'track',
        icon: 'user',
        name: 'Body profile',
        ...(p.saved
          ? { kind: 'Heart-rate calorie estimation enabled', pill: ['good', 'Best'], done: true }
          : { kind: 'Add sex, birth date & weight for HR calories', pill: ['inactive', 'Set up'], done: false }),
        open: () => push('profile'),
      },
    ];
    if (hasHealth()) {
      list.push({
        id: 'health',
        group: 'track',
        icon: 'heart',
        name: 'Apple Health',
        kind: S.health ? 'Rides are saved as workouts' : 'Save rides as workouts',
        pill: S.health ? ['good', 'Connected'] : ['inactive', 'Not connected'],
        done: S.health,
        open: () => openHealthSheet(),
      });
    }
    return list;
  }
  const item = (id) => items().find((i) => i.id === id);

  // ---------- building blocks ----------
  let actId = 0;
  const actions = new Map();
  function act(fn) {
    const id = `a${actId++}`;
    actions.set(id, fn);
    return `data-act="${id}"`;
  }

  const reveal = (n) => (S.animate ? ` reveal d${n}` : '');
  const pill = ([tone, label]) => `<span class="opill ${tone}"><i></i>${label}</span>`;
  const btn = (label, fn, cls = 'primary', ic = '') => `<div class="gbtn ${cls}" ${act(fn)}>${ic}${label}</div>`;
  const backBtn = (fn = () => back()) =>
    `<div class="glass-back" ${act(fn)} aria-label="Go back">${icon('chevron-left', 22)}</div>`;
  function header(title, { onBack = true, right = '', center = '' } = {}) {
    return `<div class="ob-head"><div>${onBack ? backBtn(typeof onBack === 'function' ? onBack : undefined) : ''}</div>
      ${center ? `<div class="center-slot">${center}</div>` : `<div class="title">${title}</div>`}
      <div class="right">${right}</div></div>`;
  }
  function gearRow(it, { tap = true, chevron = false, cls = '' } = {}) {
    const tile = `<div class="icon-tile${cls.includes('muted') ? ' muted' : ''}">${glyph(it.icon, 22)}</div>`;
    return `<div class="gear-row ${tap ? 'tap' : ''} ${cls}" ${tap ? act(it.open) : ''}>
      ${tile}<div class="meta"><div class="name">${it.name}</div><div class="kind">${it.kind}</div></div>
      ${pill(it.pill)}${chevron ? chevronHtml() : ''}</div>`;
  }
  function chevronHtml() {
    return `<div class="chev">${icon('chevron-right', 18)}</div>`;
  }
  const doneCount = () => items().filter((i) => i.done).length;

  // ---------- screens ----------
  const SCREENS = {
    welcome() {
      const optionC = OPTION === 'C';
      return {
        content: `<div class="ob-content center">
          <div class="hero-panel welcome-hero${reveal(1)}">
            <div style="display:flex;align-items:center;gap:12px">
              <div class="icon-tile lg">${bike(30)}</div>
              <div><div class="ob-kicker accent" style="margin:0">Omni Bike</div>
              <div style="color:var(--ink-2);font-size:13px;margin-top:2px">Indoor cycling companion</div></div>
            </div>
            <div class="mini-metrics">
              <div class="mini-metric"><div class="k">Power</div><div class="v">186<small>W</small></div></div>
              <div class="mini-metric"><div class="k">Cadence</div><div class="v">88<small>rpm</small></div></div>
              <div class="mini-metric hr"><div class="k">HR</div><div class="v">142<small>bpm</small></div></div>
            </div>
          </div>
          <div class="${reveal(2)}" style="margin-top:28px">
            <div class="ob-title">Ride indoors.<br/>See every watt.</div>
            <div class="ob-sub">Live power, cadence and heart rate from your smart bike, with every ride saved to History.</div>
          </div>
        </div>`,
        actions: optionC
          ? btn('Pair Smart Bike', () => push('pair', { target: 'bike', thenHome: true })) +
            btn('Explore first', () => replaceAll('home'), 'ghost')
          : btn('Get started', () => (OPTION === 'A' ? push('checklist') : push('step'))) +
            `<div class="ob-note">About a minute. Everything can be changed later in Settings.</div>`,
      };
    },

    // ----- A: one checklist -----
    checklist() {
      const list = items();
      const group = (g) =>
        list
          .filter((i) => i.group === g)
          .map((i) => gearRow(i, { cls: i.done ? 'done' : '' }))
          .join('');
      return {
        head: header('', { onBack: true }),
        content: `<div class="ob-content">
          <div class="${reveal(1)}">
            <div class="ob-kicker accent">${doneCount()} of ${list.length} ready</div>
            <div class="ob-title">Set up your ride</div>
            <div class="ob-sub">Connect what you have. Only the Smart Bike is needed to ride.</div>
          </div>
          <div class="ob-section${reveal(2)}">Ride</div>
          <div class="rows${reveal(3)}">${group('ride')}</div>
          <div class="ob-section${reveal(4)}">Calories &amp; history</div>
          <div class="rows${reveal(5)}">${group('track')}</div>
        </div>`,
        actions:
          btn('Continue', () => replaceAll('home')) +
          `<div class="ob-note">You can change all of this later in Settings.</div>`,
      };
    },

    // ----- B: one step at a time -----
    step() {
      const steps = items();
      if (S.stepIdx >= steps.length) {
        return SCREENS.done();
      }
      const it = steps[S.stepIdx];
      const next = () => {
        S.stepIdx += 1;
        S.animate = true;
        render();
      };
      const prev = () => {
        if (S.stepIdx === 0) {
          back();
        } else {
          S.stepIdx -= 1;
          S.animate = true;
          render();
        }
      };
      const stepClass = (i) => (i === S.stepIdx ? 'on' : i < S.stepIdx ? 'done' : '');
      const bar =
        '<div class="steps">' + steps.map((_, i) => `<span class="${stepClass(i)}"></span>`).join('') + '</div>';
      const STEP = {
        bike: {
          hero: `<div style="display:flex;align-items:center;justify-content:space-between">
              <div class="icon-tile lg">${bike(30)}</div>${pill(it.pill)}</div>
            <div class="mini-metrics"><div class="mini-metric"><div class="k">Power</div><div class="v">186<small>W</small></div></div>
            <div class="mini-metric"><div class="k">Cadence</div><div class="v">88<small>rpm</small></div></div>
            <div class="mini-metric"><div class="k">Speed</div><div class="v">31<small>km/h</small></div></div></div>`,
          title: 'Pair your Smart Bike',
          sub: 'Stream power, speed, cadence and distance from any FTMS smart bike or trainer.',
          primary: it.done ? ['Continue', next] : ['Search for Smart Bike', () => push('pair', { target: 'bike' })],
          secondary: it.done ? null : ['Not now', next],
        },
        hr: hasWatch()
          ? {
              hero: `<div style="display:flex;align-items:center;justify-content:space-between">
                <div class="icon-tile lg">${icon(S.hrPrimary === 'bluetooth' ? 'heart-pulse' : 'watch', 28)}</div>${pill(it.pill)}</div>
              <div class="big-num mint">142<small>bpm</small></div>
              <div style="color:var(--ink-3);font-size:13px">${it.name} · live during a ride</div>`,
              title: 'Heart rate from your Apple Watch',
              sub: 'Start a ride and the Watch records your heart rate. Prefer a chest strap or another sensor? Use Bluetooth instead.',
              primary:
                S.hrPrimary === 'bluetooth'
                  ? ['Continue', next]
                  : [
                      'Use Apple Watch',
                      () => {
                        S.hrPrimary = 'watch';
                        next();
                      },
                    ],
              secondary: ['Use a Bluetooth sensor', () => push('pair', { target: 'hr' }), 'secondary'],
            }
          : {
              hero: `<div style="display:flex;align-items:center;justify-content:space-between">
                <div class="icon-tile lg mint">${icon('heart-pulse', 28)}</div>${pill(it.pill)}</div>
              <div class="big-num mint">142<small>bpm</small></div>`,
              title: 'Train to your heart rate',
              sub: 'Pair a Bluetooth heart-rate monitor, or a watch in broadcast mode.',
              primary: it.done ? ['Continue', next] : ['Search for sensor', () => push('pair', { target: 'hr' })],
              secondary: it.done ? null : ['Not now', next],
            },
        profile: {
          hero: `<div style="display:flex;align-items:center;justify-content:space-between">
              <div class="icon-tile lg">${icon('flame', 28)}</div>${pill(it.pill)}</div>
            <div class="big-num">512<small>kcal</small></div>
            <div style="color:var(--ink-3);font-size:13px">Estimated from heart rate, sex, age and weight</div>`,
          title: 'Calories that fit you',
          sub: 'Add sex, birth date and weight so calories follow your heart rate instead of a generic estimate.',
          primary: it.done ? ['Continue', next] : ['Add body profile', () => push('profile')],
          secondary: it.done ? null : ['Not now', next],
        },
        health: {
          hero: `<div style="display:flex;align-items:center;justify-content:space-between">
              <div class="icon-tile lg">${icon('heart', 28)}</div>${pill(it.pill)}</div>
            <div class="gear-row" style="background:rgba(11,14,19,.45)"><div class="icon-tile">${icon('activity', 20)}</div>
              <div class="meta"><div class="name">Indoor Cycle</div><div class="kind">42:18 · 18.4 km · 512 kcal</div></div></div>`,
          title: 'Save rides to Apple Health',
          sub: 'Each finished ride is saved as an indoor cycling workout, with heart rate and energy.',
          primary: it.done ? ['Continue', next] : ['Connect Apple Health', () => openHealthSheet()],
          secondary: it.done ? null : ['Not now', next],
        },
      }[it.id];
      return {
        head: header('', {
          onBack: prev,
          center: bar,
          right: `<span style="color:var(--ink-3);font-size:13px;font-weight:700">${S.stepIdx + 1}/${steps.length}</span>`,
        }),
        content: `<div class="ob-content center">
          <div class="hero-panel welcome-hero${reveal(1)}">${STEP.hero}</div>
          <div class="${reveal(2)}" style="margin-top:28px"><div class="ob-title">${STEP.title}</div><div class="ob-sub">${STEP.sub}</div></div>
        </div>`,
        actions:
          btn(STEP.primary[0], STEP.primary[1]) +
          (STEP.secondary
            ? btn(STEP.secondary[0], STEP.secondary[1], STEP.secondary[2] || 'ghost')
            : '<div style="height:56px"></div>'),
      };
    },
    done() {
      const list = items();
      return {
        head: header('', {
          onBack: () => {
            S.stepIdx = list.length - 1;
            S.animate = true;
            render();
          },
        }),
        content: `<div class="ob-content">
          <div class="${reveal(1)}" style="margin-top:12px">
            <div class="icon-tile lg mint" style="margin-bottom:18px">${icon('circle-check', 30)}</div>
            <div class="ob-title">${list[0].done ? "You're ready to ride" : 'Almost there'}</div>
            <div class="ob-sub">${list[0].done ? 'Saved gear reconnects on its own, so your next ride starts from Home.' : 'Pair a Smart Bike when it is nearby. Everything else is optional.'}</div>
          </div>
          <div class="rows${reveal(2)}" style="margin-top:24px">${list.map((i) => gearRow(i)).join('')}</div>
        </div>`,
        actions: btn('Go to Home', () => replaceAll('home')),
      };
    },

    // ----- shared: Bluetooth pairing (GearSetupScreen) -----
    pair(params) {
      const bikeTarget = params.target === 'bike';
      const st = params.st || (params.st = { phase: 'idle', picked: null });
      if (st.phase === 'idle') {
        beginPairing(st);
      }
      const devices = bikeTarget
        ? [
            ['KICKR CORE 5A1F', 'FTMS · −48 dBm'],
            ['Zwift Hub 31C2', 'FTMS · −67 dBm'],
          ]
        : [
            ['Polar H10 8C2D1E', 'Heart rate · −52 dBm'],
            ['HRM-Pro:482913', 'Heart rate · −71 dBm'],
          ];
      let list = '';
      if (st.phase === 'denied') {
        list = `<div class="callout"><b>Bluetooth permission needed</b>Allow nearby devices to search for your ${bikeTarget ? 'Smart Bike' : 'sensor'}.</div>
          <div style="margin-top:12px">${btn('Allow Bluetooth', () => openBlePermission(st), 'secondary')}</div>`;
      } else if (st.phase !== 'idle' && st.phase !== 'asking') {
        const statusLine =
          st.phase === 'scanning' ? 'Scanning for nearby devices…' : st.phase === 'list' ? 'Tap a device to pair' : '';
        list = `<div class="scan-status"><span class="s">${statusLine || '&nbsp;'}</span>${st.phase === 'scanning' ? pill(['working', 'Scanning...']) : ''}</div>`;
        if (st.phase !== 'scanning') {
          list += `<div class="rows">${devices
            .map(([name, meta]) => {
              const picked = st.picked === name;
              const p = picked ? (st.phase === 'ready' ? ['good', 'Ready'] : ['working', 'Connecting...']) : null;
              const row = {
                icon: bikeTarget ? 'bike' : 'heart-pulse',
                name,
                kind: meta,
                pill: p || ['inactive', ''],
                open: () => pick(st, name, params),
              };
              return `<div class="gear-row ${st.phase === 'list' ? 'tap' : ''} ${picked ? 'selected' : ''}" ${st.phase === 'list' ? act(row.open) : ''}>
              <div class="icon-tile">${glyph(row.icon, 22)}</div><div class="meta"><div class="name">${name}</div><div class="kind">${meta}</div></div>
              ${p ? pill(p) : chevronHtml()}</div>`;
            })
            .join('')}</div>`;
        }
      }
      return {
        head: header(bikeTarget ? 'Select Smart Bike' : 'Select Bluetooth HR Source'),
        content: `<div class="ob-content"><div class="ob-sub${reveal(1)}" style="margin-top:4px">${
          bikeTarget
            ? 'Tap your FTMS bike to pair. It connects and verifies a live signal, then saves automatically.'
            : 'Tap a Bluetooth HR monitor or a watch in broadcast mode. It connects and verifies a live signal, then saves automatically.'
        }</div>${list}</div>`,
      };
    },

    // ----- shared: HR source (iOS: Watch or Bluetooth) -----
    hr() {
      const watchRow = {
        icon: 'watch',
        name: 'Apple Watch',
        kind: S.hrPrimary === 'watch' ? 'Heart rate · Selected' : 'Heart rate · Not selected',
        pill: ['good', 'Watch available'],
        open: () => {
          S.hrPrimary = 'watch';
          render();
        },
      };
      const strapRow = S.strap && {
        icon: 'heart-pulse',
        name: S.strap,
        kind: S.hrPrimary === 'bluetooth' ? 'Heart rate · Selected' : 'Heart rate · Not selected',
        pill: ['good', 'Ready'],
        open: () => {
          S.hrPrimary = 'bluetooth';
          render();
        },
      };
      return {
        head: header('Heart rate'),
        content: `<div class="ob-content">
          <div class="ob-sub${reveal(1)}" style="margin-top:4px">Pick where heart rate comes from during a ride. Tap a source to select it.</div>
          <div class="rows${reveal(2)}" style="margin-top:20px">
            ${gearRow(watchRow, { chevron: false, cls: S.hrPrimary === 'watch' ? 'selected' : 'muted' })}
            ${strapRow ? gearRow(strapRow, { chevron: false, cls: S.hrPrimary === 'bluetooth' ? 'selected' : 'muted' }) : ''}
          </div>
          ${strapRow ? '' : `<div class="${reveal(3)}" style="margin-top:12px">${btn('Add Bluetooth HR', () => push('pair', { target: 'hr' }), 'secondary', icon('bluetooth', 17))}</div>`}
        </div>`,
        actions: btn('Done', () => back('saved')),
      };
    },

    // ----- shared: body profile -----
    profile() {
      const p = S.profile;
      const canSave = p.sex && p.born && p.weight;
      const fill = (k, v) => () => {
        p[k] = v;
        S.animate = false;
        render();
      };
      const field = (label, key, value, example) => `<div class="field-row" ${act(fill(key, example))}>
        <span class="k">${label}</span><span class="v ${value ? '' : 'empty'}">${value || 'Add'}</span></div>`;
      return {
        head: header('Body profile'),
        content: `<div class="ob-content">
          <div class="ob-sub${reveal(1)}" style="margin-top:4px">Used to estimate calories from heart rate. Stays on this phone.</div>
          ${
            hasHealth()
              ? `<div class="${reveal(2)}" style="margin-top:18px">${btn(
                  'Fill from Apple Health',
                  () => {
                    Object.assign(p, {
                      sex: 'Male',
                      born: '12 Mar 1990',
                      weight: '74 kg',
                      height: '181 cm',
                      synced: true,
                    });
                    S.animate = false;
                    render();
                  },
                  'secondary',
                  icon('heart', 17),
                )}<div class="feedback">${p.synced ? 'Filled 4 fields from Apple Health' : ''}</div></div>`
              : ''
          }
          <div class="panel${reveal(3)}" style="margin-top:${hasHealth() ? 4 : 20}px">
            <div class="field-row"><span class="k">Sex</span><div class="sex-seg">
              <span class="${p.sex === 'Female' ? 'on' : ''}" ${act(fill('sex', 'Female'))}>Female</span>
              <span class="${p.sex === 'Male' ? 'on' : ''}" ${act(fill('sex', 'Male'))}>Male</span></div></div>
            ${field('Birth date', 'born', p.born, '12 Mar 1990')}
            ${field('Weight', 'weight', p.weight, '74 kg')}
            ${field('Height', 'height', p.height, '181 cm')}
          </div>
          <div class="ob-note${reveal(4)}" style="margin-top:12px">Tap a field to fill an example value.</div>
        </div>`,
        actions: btn(
          'Save',
          () => {
            p.saved = true;
            back('saved');
          },
          `primary ${canSave ? '' : 'disabled'}`,
        ),
      };
    },

    // ----- shared: Home (destination) -----
    home() {
      const list = items();
      const b = item('bike');
      const remaining = list.filter((i) => !i.done);
      const showSetup = OPTION === 'C' && !S.setupHidden && remaining.length > 0;
      const deviceCards = [
        {
          icon: 'bike',
          name: S.bike || 'Smart Bike',
          kind: 'Smart Bike',
          pill: S.bike ? ['good', 'Ready'] : ['inactive', 'Not set up'],
          muted: !S.bike,
        },
        hasWatch() && {
          icon: 'watch',
          name: 'Apple Watch',
          kind: S.hrPrimary === 'watch' ? 'Heart rate · Selected' : 'Heart rate · Not selected',
          pill: ['good', 'Watch available'],
          sel: S.hrPrimary === 'watch',
          muted: S.hrPrimary !== 'watch',
        },
        {
          icon: 'heart-pulse',
          name: S.strap || 'Bluetooth HR',
          kind: S.strap
            ? S.hrPrimary === 'bluetooth'
              ? 'Heart rate · Selected'
              : 'Heart rate · Not selected'
            : 'Heart rate',
          pill: S.strap ? ['good', 'Ready'] : ['inactive', 'Not set up'],
          sel: S.hrPrimary === 'bluetooth',
          muted: S.hrPrimary !== 'bluetooth',
        },
      ].filter(Boolean);
      return {
        content: `<div class="ob-content with-tabbar">
          <div class="${reveal(1)}" style="margin-top:6px"><div class="ob-kicker">Sun, Dec 13</div><div class="ob-title">Home</div></div>
          <div class="hero-panel${reveal(2)}" style="padding:20px;margin-top:18px">
            <div class="ob-kicker accent" style="margin-bottom:6px">${S.bike ? 'Ready to ride' : 'No Smart Bike yet'}</div>
            <div style="font-size:22px;font-weight:800;letter-spacing:-.4px">${S.bike ? S.bike : 'Set up your Smart Bike'}</div>
            <div class="ob-sub" style="margin:4px 0 16px">${S.bike ? 'Connected and streaming. Start whenever you are.' : 'Pair a smart bike or trainer to start riding.'}</div>
            ${S.bike ? btn('Start Ride', () => {}, 'primary', icon('play', 17)) : btn('Set Up Smart Bike', b.open, 'primary', bike(18))}
          </div>
          ${
            showSetup
              ? `<div class="panel setup-card${reveal(3)}">
            <div class="top"><b>Finish setup</b><span>${list.length - remaining.length} of ${list.length}</span></div>
            <div class="bar"><i style="width:${((list.length - remaining.length) / list.length) * 100}%"></i></div>
            ${remaining
              .filter((i) => i.id !== 'bike')
              .map((i) => gearRow(i))
              .join('')}
            <div style="text-align:center;margin-top:6px"><span class="text-link" style="font-size:13px;color:var(--ink-3)" ${act(
              () => {
                S.setupHidden = true;
                render();
              },
            )}>Hide</span></div>
          </div>`
              : ''
          }
          <div class="ob-section${reveal(4)}">Your gear</div>
          <div class="rows${reveal(5)}">${deviceCards
            .map(
              (d) => `<div class="gear-row ${d.sel ? 'selected' : d.muted ? 'muted' : ''}">
            <div class="icon-tile ${d.muted && !d.sel ? 'muted' : ''}">${glyph(d.icon, 22)}</div>
            <div class="meta"><div class="name">${d.name}</div><div class="kind">${d.kind}</div></div>${pill(d.pill)}</div>`,
            )
            .join('')}</div>
        </div>`,
        tabbar: true,
      };
    },
  };

  // ---------- simulated side effects ----------
  function beginPairing(st) {
    if (S.blePerm) {
      startScan(st);
      return;
    }
    st.phase = 'asking';
    setTimeout(() => openBlePermission(st), 350);
  }
  function startScan(st) {
    st.phase = 'scanning';
    setTimeout(() => {
      if (st.phase === 'scanning') {
        st.phase = 'list';
        S.animate = false;
        render();
      }
    }, 1300);
  }
  function pick(st, name, params) {
    st.picked = name;
    st.phase = 'connecting';
    S.animate = false;
    render();
    setTimeout(() => {
      st.phase = 'ready';
      render();
    }, 1500);
    setTimeout(() => {
      if (params.target === 'bike') {
        S.bike = name;
      } else {
        S.strap = name;
        S.hrPrimary = 'bluetooth';
      }
      if (params.thenHome) {
        replaceAll('home');
        return;
      }
      back('saved');
    }, 2300);
  }
  function openBlePermission(st) {
    const allow = () => {
      S.blePerm = true;
      S.overlay = null;
      startScan(st);
      S.animate = false;
      render();
    };
    const deny = () => {
      S.overlay = null;
      st.phase = 'denied';
      S.animate = false;
      render();
    };
    S.overlay = () =>
      S.platform === 'ios'
        ? `<div class="scrim"><div class="ios-alert"><div class="body"><h4>“Omni Bike” Would Like to Use Bluetooth</h4>
          <p>Omni Bike connects to your smart bike and heart-rate sensor over Bluetooth.</p></div>
          <div class="btns"><span ${act(deny)}>Don’t Allow</span><span ${act(allow)}>Allow</span></div></div></div>`
        : `<div class="scrim"><div class="md-dialog"><div class="ic">${icon('bluetooth', 26)}</div>
          <h4>Allow <b>Omni Bike</b> to find, connect to, and determine the relative position of nearby devices?</h4>
          <div class="btns"><span ${act(allow)}>Allow</span><span ${act(deny)}>Don’t allow</span></div></div></div>`;
    S.animate = false;
    render();
  }
  function openHealthSheet() {
    const rows = (names) =>
      names
        .map((n) => `<div class="item"><span>${n}</span><span class="tog ${S.hsAll ? 'on' : ''}"></span></div>`)
        .join('');
    const draw = () => {
      S.overlay = () => `<div class="scrim bottom"><div class="health-sheet">
        <div class="bar"><span ${act(close)}>Don’t Allow</span><b>Health Access</b><span class="${S.hsAll ? '' : 'dim'}" ${act(allow)}>Allow</span></div>
        <div class="hicon">${icon('heart', 30)}</div>
        <p>“Omni Bike” would like to access and update your Health data.</p>
        <div class="all" ${act(() => {
          S.hsAll = true;
          draw();
        })}>Turn On All</div>
        <h5>Allow “Omni Bike” to write data:</h5><div class="list">${rows(['Workouts', 'Heart Rate', 'Active Energy'])}</div>
        <h5>Allow “Omni Bike” to read data:</h5><div class="list">${rows(['Heart Rate', 'Weight', 'Height'])}</div>
      </div></div>`;
      S.animate = false;
      render();
    };
    const close = () => {
      S.overlay = null;
      S.hsAll = false;
      render();
    };
    const allow = () => {
      S.health = true;
      S.overlay = null;
      S.hsAll = false;
      if (OPTION === 'B' && top().name === 'step') {
        S.stepIdx += 1;
      }
      S.animate = true;
      render();
    };
    draw();
  }

  // ---------- render ----------
  const screenEl = document.querySelector('.screen');
  const STATUS = `<div class="statusbar"><span>9:41</span><span class="glyphs" style="color:#eef1f6">${icon('signal', 15)}${icon('wifi', 16)}${icon('battery-full', 24)}</span></div>`;
  function render() {
    actions.clear();
    const t = top();
    const view = SCREENS[t.name](t);
    screenEl.className = `screen ${S.platform}`;
    screenEl.innerHTML =
      STATUS +
      (view.head || '') +
      view.content +
      (view.actions ? `<div class="ob-actions">${view.actions}</div>` : '') +
      (view.tabbar
        ? `<div class="ob-tabbar glass"><div class="t on">${icon('house', 20)}Home</div><div class="t">${icon('history', 20)}History</div><div class="t">${icon('settings', 20)}Settings</div></div>`
        : '') +
      '<div class="home-indicator"></div>' +
      (S.overlay ? S.overlay() : '');
    S.animate = false;
    renderMap();
  }
  screenEl.addEventListener('click', (e) => {
    const el = e.target.closest('[data-act]');
    if (!el) {
      return;
    }
    const fn = actions.get(el.dataset.act);
    if (fn) {
      fn();
    }
  });

  // ---------- control panel ----------
  const LABEL = { bike: 'Smart Bike', hr: 'Heart rate', profile: 'Body profile', health: 'Apple Health' };
  const FLOW = {
    A: () => [
      'Welcome',
      'Set up your ride (checklist)',
      ...items().map((i) => `  ${LABEL[i.id]}: opens its screen, returns to the list`),
      'Home',
    ],
    B: () => ['Welcome', ...items().map((i) => `Step: ${LABEL[i.id]}`), 'Summary', 'Home'],
    C: () => [
      'Welcome: Pair Smart Bike / Explore first',
      'Home + "Finish setup" card',
      ...items()
        .filter((i) => i.id !== 'bike')
        .map((i) => `  ${LABEL[i.id]} from the card`),
    ],
  };
  function renderMap() {
    const map = document.getElementById('flow-map');
    if (!map) {
      return;
    }
    const lines = FLOW[OPTION]();
    const skipped =
      S.platform === 'android'
        ? '<div><span class="n"></span><span class="off">Apple Watch, Apple Health (iOS only)</span></div>'
        : '';
    let n = 0;
    map.innerHTML =
      lines
        .map((l) => `<div><span class="n">${l.startsWith('  ') ? '·' : ++n}</span><span>${l.trim()}</span></div>`)
        .join('') + skipped;
    for (const b of document.querySelectorAll('[data-platform]')) {
      b.classList.toggle('on', b.dataset.platform === S.platform);
    }
  }
  for (const b of document.querySelectorAll('[data-platform]')) {
    b.addEventListener('click', () => reset(b.dataset.platform));
  }
  document.getElementById('restart')?.addEventListener('click', () => reset());

  // Fit the device + panel into small windows (e.g. a side pane).
  const stage = document.querySelector('.stage');
  function fit() {
    const z = Math.min(1, (window.innerHeight - 24) / 870, (window.innerWidth - 24) / 760);
    stage.style.zoom = String(z);
  }
  window.addEventListener('resize', fit);
  fit();

  reset('ios');
})();
