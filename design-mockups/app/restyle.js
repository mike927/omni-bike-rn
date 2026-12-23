/* App-wide restyle mockups (Summary A/B, Home A/B) in the Training B · Liquid Glass language.
 * Each page calls Restyle.mount('<screen>', '<variant>'). URL options:
 *   ?state=setup   Home with no saved bike and no rides
 *   ?hr=none       Summary of a ride without heart rate
 *   ?metric=hr     Summary B with Heart rate picked (power, hr, cadence, speed)
 * Icons are sourced as-is: Lucide (ISC) and Simple Icons (CC0). Never hand-drawn. */
(function () {
  const q = new URLSearchParams(location.search);
  const noHr = q.get('hr') === 'none';
  const setup = q.get('state') === 'setup';

  const ICON = {
    back: '<svg class="lucide lucide-chevron-left" xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m15 18-6-6 6-6"/></svg>',
    chev: '<svg class="lucide lucide-chevron-right" xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m9 18 6-6-6-6"/></svg>',
    check:
      '<svg class="lucide lucide-circle-check-big" xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21.801 10A10 10 0 1 1 17 3.335"/><path d="m9 11 3 3L22 4"/></svg>',
    power:
      '<svg class="lucide lucide-zap" xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 14a1 1 0 0 1-.78-1.63l9.9-10.2a.5.5 0 0 1 .86.46l-1.92 6.02A1 1 0 0 0 13 10h7a1 1 0 0 1 .78 1.63l-9.9 10.2a.5.5 0 0 1-.86-.46l1.92-6.02A1 1 0 0 0 11 14z"/></svg>',
    hr: '<svg class="lucide lucide-heart" xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M2 9.5a5.5 5.5 0 0 1 9.591-3.676.56.56 0 0 0 .818 0A5.49 5.49 0 0 1 22 9.5c0 2.29-1.5 4-3 5.5l-5.492 5.313a2 2 0 0 1-3 .019L5 15c-1.5-1.5-3-3.2-3-5.5"/></svg>',
    cadence:
      '<svg class="lucide lucide-rotate-cw" xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12a9 9 0 1 1-9-9c2.52 0 4.93 1 6.74 2.74L21 8"/><path d="M21 3v5h-5"/></svg>',
    speed:
      '<svg class="lucide lucide-gauge" xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m12 14 4-4"/><path d="M3.34 19a10 10 0 1 1 17.32 0"/></svg>',
    bike: '<svg class="lucide lucide-bike" xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="18.5" cy="17.5" r="3.5"/><circle cx="5.5" cy="17.5" r="3.5"/><circle cx="15" cy="5" r="1"/><path d="M12 17.5V14l-3-3 4-3 2 3h2"/></svg>',
    watch:
      '<svg class="lucide lucide-watch" xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="6"/><polyline points="12 10 12 12 13 13"/><path d="m16.13 7.66-.81-4.05a2 2 0 0 0-2-1.61h-2.68a2 2 0 0 0-2 1.61l-.78 4.05"/><path d="m7.88 16.36.8 4a2 2 0 0 0 2 1.61h2.72a2 2 0 0 0 2-1.61l.81-4.05"/></svg>',
    plus: '<svg class="lucide lucide-plus" xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14"/><path d="M12 5v14"/></svg>',
    upload:
      '<svg class="lucide lucide-upload" xmlns="http://www.w3.org/2000/svg" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v12"/><path d="m17 8-5-5-5 5"/><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/></svg>',
    apple:
      '<svg class="lucide lucide-apple" xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20.94c1.5 0 2.75 1.06 4 1.06 3 0 6-8 6-12.22A4.91 4.91 0 0 0 17 5c-2.22 0-4 1.44-5 2-1-.56-2.78-2-5-2a4.9 4.9 0 0 0-5 4.78C2 14 5 22 8 22c1.25 0 2.5-1.06 4-1.06Z"/><path d="M10 2c1 .5 2 2 2 5"/></svg>',
    strava:
      '<svg class="si-strava" role="img" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg" width="22" height="22" fill="currentColor"><path d="M15.387 17.944l-2.089-4.116h-3.065L15.387 24l5.15-10.172h-3.066m-7.008-5.599l2.836 5.598h4.172L10.463 0l-7 13.828h4.169"/></svg>',
    house:
      '<svg class="lucide lucide-house" xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M15 21v-8a1 1 0 0 0-1-1h-4a1 1 0 0 0-1 1v8"/><path d="M3 10a2 2 0 0 1 .709-1.528l7-6a2 2 0 0 1 2.582 0l7 6A2 2 0 0 1 21 10v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/></svg>',
    history:
      '<svg class="lucide lucide-history" xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/><path d="M12 7v5l4 2"/></svg>',
    settings:
      '<svg class="lucide lucide-settings" xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9.671 4.136a2.34 2.34 0 0 1 4.659 0 2.34 2.34 0 0 0 3.319 1.915 2.34 2.34 0 0 1 2.33 4.033 2.34 2.34 0 0 0 0 3.831 2.34 2.34 0 0 1-2.33 4.033 2.34 2.34 0 0 0-3.319 1.915 2.34 2.34 0 0 1-4.659 0 2.34 2.34 0 0 0-3.32-1.915 2.34 2.34 0 0 1-2.33-4.033 2.34 2.34 0 0 0 0-3.831A2.34 2.34 0 0 1 6.35 6.051a2.34 2.34 0 0 0 3.319-1.915"/><circle cx="12" cy="12" r="3"/></svg>',
  };

  // ---------- one 42-minute ride, in 30 s buckets (deterministic) ----------
  const BUCKETS = 84;
  const MINUTES = 42;
  let seed = 7;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647 - 0.5;
  };
  const power = [];
  for (let i = 0; i < BUCKETS; i += 1) {
    let base;
    if (i < 12) {
      base = 110 + i * 7;
    } else if (i < 72) {
      base = (i - 12) % 14 < 7 ? 262 : 168;
    } else {
      base = 160 - (i - 72) * 4;
    }
    power.push(Math.round(base + rand() * 26));
  }
  const hr = power.map((p, i) => {
    const lag = power.slice(Math.max(0, i - 3), i + 1).reduce((a, v) => a + v, 0) / Math.min(i + 1, 4);
    return Math.round(96 + (lag - 100) * 0.42 + rand() * 5);
  });
  const cadence = power.map((p) => Math.round(72 + (p - 100) * 0.15 + rand() * 6));
  const speed = power.map((p) => +(19 + (p - 100) * 0.055 + rand() * 1.2).toFixed(1));

  const mean = (xs) => xs.reduce((a, v) => a + v, 0) / xs.length;
  const METRIC = {
    power: { label: 'Power', avgLabel: 'Avg power', unit: 'W', series: power, step: 80, floor: 160, digits: 0 },
    hr: {
      label: 'Heart rate',
      avgLabel: 'Avg heart rate',
      unit: 'bpm',
      series: hr,
      floating: true,
      digits: 0,
      empty: 'Riding without heart rate',
    },
    cadence: {
      label: 'Cadence',
      avgLabel: 'Avg cadence',
      unit: 'rpm',
      series: cadence,
      step: 30,
      floor: 120,
      digits: 0,
    },
    speed: { label: 'Speed', avgLabel: 'Avg speed', unit: 'km/h', series: speed, step: 10, floor: 40, digits: 1 },
  };
  const ORDER = ['power', 'hr', 'cadence', 'speed'];
  const missing = (key) => key === 'hr' && noHr;
  const avg = (key) => (missing(key) ? '--' : mean(METRIC[key].series).toFixed(METRIC[key].digits));
  const max = (key) => (missing(key) ? '--' : Math.max(...METRIC[key].series).toFixed(METRIC[key].digits));
  const RIDE = {
    date: 'Thu, Dec 17',
    distance: ((mean(speed) * MINUTES) / 60).toFixed(1),
    time: '42:00',
    timeShort: '42m',
    energy: String(Math.round((mean(power) * MINUTES * 60) / 1000 / 0.24 / 4.184)),
  };

  // ---------- chart: LiveMetricChart over the whole ride ----------
  function scale(key) {
    const m = METRIC[key];
    const xs = m.series;
    if (m.floating) {
      const min = Math.floor((Math.min(...xs) - 10) / 10) * 10;
      const top = Math.ceil((Math.max(...xs) + 10) / 10) * 10;
      return { min, max: Math.max(top, min + 40) };
    }
    return { min: 0, max: Math.max(m.floor, Math.ceil(Math.max(...xs) / m.step) * m.step) };
  }

  function chart(key, { h = 132, avgLine = true, axis = true, timeAxis = true, compact = false } = {}) {
    const m = METRIC[key];
    if (missing(key)) {
      return `<div class="empty-note" style="height:${h}px">${m.empty}</div>`;
    }
    const W = 300;
    const inset = 4;
    const { min, max: hi } = scale(key);
    const y = (v) => h - inset - ((v - min) / (hi - min)) * (h - 2 * inset);
    const step = (W - 2 * inset) / (m.series.length - 1);
    const pts = m.series.map((v, i) => [inset + i * step, y(v)]);
    const line = pts.map(([px, py], i) => `${i ? 'L' : 'M'}${px.toFixed(1)} ${py.toFixed(1)}`).join(' ');
    const area = `${line} L${pts.at(-1)[0]} ${h - inset} H${pts[0][0]} Z`;
    const grid = (compact ? [h - inset] : [inset, h / 2, h - inset])
      .map((gy) => `<line x1="0" y1="${gy}" x2="${W}" y2="${gy}" stroke="#38425b" stroke-width="1"/>`)
      .join('');
    const a = y(mean(m.series));
    const id = `g-${key}-${Math.random().toString(36).slice(2, 7)}`;
    const svg = `<svg viewBox="0 0 ${W} ${h}" style="height:${h}px" preserveAspectRatio="none">${grid}
      <defs><linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#bcc7ff" stop-opacity=".28"/><stop offset="100%" stop-color="#bcc7ff" stop-opacity="0"/></linearGradient></defs>
      <path d="${area}" fill="url(#${id})"/>
      <path d="${line}" fill="none" stroke="#bcc7ff" stroke-width="${compact ? 1.6 : 2}" stroke-linejoin="round" vector-effect="non-scaling-stroke"/>
      ${avgLine ? `<line x1="0" y1="${a.toFixed(1)}" x2="${W}" y2="${a.toFixed(1)}" stroke="#bcc7ff" stroke-opacity=".55" stroke-width="1" stroke-dasharray="4 4" vector-effect="non-scaling-stroke"/>` : ''}
    </svg>`;
    if (!axis) {
      return `<div class="plot" aria-hidden="true">${svg}</div>`;
    }
    const tick = (v) => (Number.isInteger(v) ? v : v.toFixed(1));
    return `
      <div class="chart" aria-hidden="true">
        <div class="axis" style="height:${h}px"><span class="cap">${tick(hi)}</span><span class="cap">${tick((hi + min) / 2)}</span><span class="cap">${tick(min)}</span></div>
        <div class="plot">${svg}
          ${timeAxis ? '<div class="time-axis"><span class="cap">Start</span><span class="cap">21 min</span><span class="cap">42 min</span></div>' : ''}
        </div>
      </div>`;
  }

  // ---------- shared pieces ----------
  const statusbar = `
    <div class="statusbar">
      <span>9:41</span>
      <span class="glyphs">
        <svg class="lucide lucide-signal" xmlns="http://www.w3.org/2000/svg" width="15" height="13" viewBox="0 0 24 24" fill="none" stroke="#eef1f6" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M2 20h.01"/><path d="M7 20v-4"/><path d="M12 20v-8"/><path d="M17 20V8"/><path d="M22 4v16"/></svg>
        <svg class="lucide lucide-wifi" xmlns="http://www.w3.org/2000/svg" width="16" height="13" viewBox="0 0 24 24" fill="none" stroke="#eef1f6" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20h.01"/><path d="M2 8.82a15 15 0 0 1 20 0"/><path d="M5 12.859a10 10 0 0 1 14 0"/><path d="M8.5 16.429a5 5 0 0 1 7 0"/></svg>
        <svg class="lucide lucide-battery-full" xmlns="http://www.w3.org/2000/svg" width="24" height="13" viewBox="0 0 24 24" fill="none" stroke="#eef1f6" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M10 10v4"/><path d="M14 10v4"/><path d="M22 14v-4"/><path d="M6 10v4"/><rect x="2" y="6" width="16" height="12" rx="2"/></svg>
      </span>
    </div>`;
  const edges = (top = 120) =>
    `<div class="lg-edge top" style="height:${top}px"></div><div class="lg-edge bottom"></div>`;
  const homeBar = '<div class="home-indicator" style="z-index:4"></div>';
  const head = (title) =>
    `<div class="lg-head reveal d1"><button type="button" class="glass glass-round" aria-label="Back">${ICON.back}</button><div class="t">${title}</div><div></div></div>`;
  const tabbar = (active) => `
    <nav class="lg-tabbar glass reveal d6" aria-label="Tabs">
      ${[
        ['house', 'Home'],
        ['history', 'History'],
        ['settings', 'Settings'],
      ]
        .map(([ic, name]) => `<div class="tab${name === active ? ' on' : ''}">${ICON[ic]}${name}</div>`)
        .join('')}
    </nav>`;
  const sec = (title, action) =>
    `<div class="sec"><h2>${title}</h2>${action ? '<span class="act">' + action + ICON.chev + '</span>' : ''}</div>`;
  const cell = (label, value, unit, extra = '') =>
    `<div class="cell"><span class="lbl">${label}</span><span class="val"><span class="num">${value}</span>${unit ? '<span class="unit">' + unit + '</span>' : ''}</span>${extra}</div>`;
  const maxLine = (key, unit = true) =>
    `<span class="max">Max <b>${max(key)}${missing(key) || !unit ? '' : ' ' + METRIC[key].unit}</b></span>`;
  const spill = (tone, text) => `<span class="spill ${tone}"><i></i>${text}</span>`;
  const row = ({ icon, name, desc, right = '', off = false, sel = false, tap = false }) => `
    <div class="r${tap ? ' tap' : ''}">
      <span class="ic${off ? ' off' : ''}">${ICON[icon]}</span>
      <div class="m"><div class="n${off ? ' off' : ''}${sel ? ' sel' : ''}">${name}</div><div class="d">${desc}</div></div>
      ${right}
    </div>`;

  const shareRows = () => `
    ${sec('Share this ride')}
    <div class="panel rows reveal d5">
      ${row({ icon: 'strava', name: 'Strava', desc: 'Not uploaded yet', right: `<button type="button" class="obtn">${ICON.upload}Upload</button>` })}
      ${row({ icon: 'apple', name: 'Apple Health', desc: 'Saved as a workout', right: spill('good', 'Saved') })}
    </div>
    <div class="foot-cap">Recorded on Wahoo KICKR Bike${noHr ? '' : ' · Polar H10'}</div>`;

  const summaryActions = `
    <div class="lg-actions reveal d6">
      <button type="button" class="glass gbtn danger">Discard</button>
      <button type="button" class="glass gbtn primary wide">Done</button>
    </div>`;

  // ---------- Summary A · Recap ----------
  function summaryA() {
    return `
      ${statusbar}
      <div class="lg-scroll" style="padding:116px 20px 120px">
        <div class="lg-hero reveal d2">
          <div class="lbl-row"><span class="lg-lbl lbl-ic">${ICON.check}Ride complete</span><span class="cap">${RIDE.date}</span></div>
          <div class="lg-val"><span class="lg-num md">${RIDE.distance}</span><span class="lg-unit">km</span></div>
        </div>
        <div class="panel readings reveal d2">
          ${cell('Time', RIDE.time, '')}
          ${cell('Energy', RIDE.energy, 'kcal')}
        </div>
        <div class="lg-hero reveal d3" style="margin-top:6px">
          <div class="lbl-row" style="margin-bottom:8px"><span class="lg-lbl lbl-ic">${ICON.power}Power through the ride</span><span class="avg-tag">- - avg ${avg('power')} W</span></div>
          ${chart('power')}
        </div>
        ${sec('Your effort')}
        <div class="panel grid reveal d4">
          ${ORDER.map((k) => cell(METRIC[k].avgLabel, avg(k), missing(k) ? '' : METRIC[k].unit, maxLine(k))).join('')}
        </div>
        ${shareRows()}
      </div>
      ${edges()}
      ${head('Summary')}
      ${summaryActions}
      ${homeBar}`;
  }

  // ---------- Summary B · Replay (the Training picker, over the whole ride) ----------
  function summaryB(picked) {
    const m = METRIC[picked];
    const others = ORDER.filter((k) => k !== picked);
    return `
      ${statusbar}
      <div class="lg-scroll" style="padding:178px 20px 120px">
        <div class="lbl-row reveal d2" style="padding:0 4px"><span class="lg-lbl lbl-ic">${ICON.check}Ride complete</span><span class="cap">${RIDE.date}</span></div>
        <div class="panel readings three reveal d2">
          ${cell('Distance', RIDE.distance, 'km')}
          ${cell('Time', RIDE.time, '')}
          ${cell('Energy', RIDE.energy, 'kcal')}
        </div>
        <div class="lg-hero reveal d3" style="margin-top:4px">
          <div class="lg-hero-top"><span class="lg-lbl">${m.avgLabel}</span><span class="cap">Whole ride</span></div>
          <div class="lg-val" style="margin-bottom:2px"><span class="lg-num md">${avg(picked)}</span><span class="lg-unit">${missing(picked) ? '' : m.unit}</span></div>
          ${missing(picked) ? '<div style="height:8px"></div>' : `<div class="sub" style="margin:0 0 10px">Max ${max(picked)} ${m.unit}</div>`}
          ${chart(picked)}
        </div>
        <div class="panel readings three reveal d4">
          ${others.map((k) => cell(METRIC[k].avgLabel, avg(k), missing(k) ? '' : METRIC[k].unit, maxLine(k, false))).join('')}
        </div>
        ${shareRows()}
      </div>
      <div class="lg-edge top" style="height:186px"></div><div class="lg-edge bottom"></div>
      ${head('Summary')}
      <div class="lg-picker glass reveal d1" style="top:112px" role="tablist" aria-label="Metric">
        <span class="lens"></span>
        ${ORDER.map((k) => `<button type="button" role="tab" class="seg${k === picked ? ' on' : ''}" data-pick="${k}" aria-selected="${k === picked}">${METRIC[k].label}</button>`).join('')}
      </div>
      ${summaryActions}
      ${homeBar}`;
  }

  // ---------- Home ----------
  const homeHead = () => `
    <div class="lg-page-head reveal d1">
      <div class="k"><b>Omni Bike</b> · Sat, Dec 19</div>
      <h1>${setup ? 'Let’s get set up' : 'Ready to ride?'}</h1>
      <p>${setup ? 'Pair your Smart Bike to start your first ride.' : 'Your gear is linked and ready.'}</p>
    </div>`;

  const gearRows = () => `
    <div class="panel rows reveal d3">
      ${
        setup
          ? row({ icon: 'bike', name: 'No bike yet', desc: 'Smart Bike', off: true, right: spill('off', 'Not set up') })
          : row({ icon: 'bike', name: 'Wahoo KICKR Bike', desc: 'Smart Bike', right: spill('good', 'Ready') })
      }
      ${
        setup
          ? row({ icon: 'hr', name: 'No sensor yet', desc: 'Heart rate', off: true, right: spill('off', 'Not set up') })
          : row({
              icon: 'hr',
              name: 'Polar H10',
              desc: 'Heart rate · Selected',
              sel: true,
              right: spill('good', 'Ready'),
            })
      }
      ${row({ icon: 'watch', name: 'Apple Watch', desc: setup ? 'Heart rate · Selected' : 'Heart rate · Not selected', sel: setup, off: !setup, right: spill('off', setup ? 'Unavailable' : 'Watch available') })}
    </div>`;

  const noRides = `<div class="panel empty-panel reveal d4"><div class="n">No rides yet</div><div class="d">Finish a ride and its recap shows up here.</div></div>`;

  function homeA() {
    const hero = setup
      ? `<div class="lg-hero reveal d2" style="margin-top:8px">
           <span class="lg-lbl">Get started</span>
           <div class="sub" style="margin:4px 0 14px">Connect an FTMS trainer to ride.</div>
           <button type="button" class="glass gbtn inline">${ICON.plus}Set up Smart Bike</button>
         </div>`
      : `<div class="lg-hero reveal d2" style="margin-top:8px">
           <span class="lg-lbl">Ready when you are</span>
           <div class="sub" style="margin:4px 0 14px">Wahoo KICKR Bike · Polar H10</div>
           <button type="button" class="glass gbtn primary inline">${ICON.bike}Start Ride</button>
         </div>`;
    const latest = setup
      ? noRides
      : `<div class="panel reveal d4" style="cursor:pointer">
           <div class="lbl-row" style="padding:12px 14px 4px"><span style="font-size:15px;font-weight:700">${RIDE.date}</span><span style="color:var(--ink-3t)">${ICON.chev}</span></div>
           <div style="padding:0 14px 8px">${chart('power', { h: 44, avgLine: false, axis: false, compact: true })}</div>
           <div class="readings three" style="border-top:1px solid var(--hairline)">
             ${cell('Time', RIDE.timeShort, '')}${cell('Distance', RIDE.distance, 'km')}${cell('Energy', RIDE.energy, 'kcal')}
           </div>
         </div>`;
    return `
      ${statusbar}
      <div class="lg-scroll" style="padding:62px 20px 118px">
        ${homeHead()}
        ${hero}
        ${sec('Your gear', 'Manage')}
        ${gearRows()}
        ${sec('Latest ride', 'History')}
        ${latest}
      </div>
      ${edges(60)}
      ${tabbar('Home')}
      ${homeBar}`;
  }

  // Home B · This week: the week is the headline number; Start floats with the controls.
  const WEEK = [
    ['M', 12.1],
    ['T', 0],
    ['W', 23.7],
    ['T', +RIDE.distance],
    ['F', 0],
    ['S', 0, 'today'],
    ['S', null],
  ];
  const rideLine = `${RIDE.distance} km · ${RIDE.timeShort} · ${RIDE.energy} kcal`;
  const chevSpan = `<span class="chev">${ICON.chev}</span>`;
  function homeB() {
    const peak = Math.max(...WEEK.map(([, v]) => v || 0));
    const bars = WEEK.map(([d, v, flag]) => {
      const km = setup ? 0 : v;
      const cls = km === null ? 'future' : km === 0 ? 'none' : '';
      const height = km ? Math.round((km / peak) * 70) : 4;
      return `<div class="b${flag ? ' today' : ''}"><span class="bar ${cls}" style="height:${height}px"></span><span class="d">${d}</span></div>`;
    }).join('');
    const chips = setup
      ? `<div class="panel device-chip"><span class="ib">${ICON.bike}</span><div style="min-width:0"><div class="n">No bike yet</div><div class="dotline off"><i></i>Not set up</div></div></div>
         <div class="panel device-chip"><span class="ib">${ICON.watch}</span><div style="min-width:0"><div class="n">Apple Watch</div><div class="dotline off"><i></i>Unavailable</div></div></div>`
      : `<div class="panel device-chip"><span class="ib">${ICON.bike}</span><div style="min-width:0"><div class="n">Wahoo KICKR Bike</div><div class="dotline good"><i></i>Ready</div></div></div>
         <div class="panel device-chip"><span class="ib">${ICON.hr}</span><div style="min-width:0"><div class="n">Polar H10</div><div class="dotline good"><i></i>Ready</div></div></div>`;
    const latest = setup
      ? noRides
      : `<div class="panel rows reveal d4">${row({ icon: 'power', name: RIDE.date, desc: rideLine, tap: true, right: chevSpan })}</div>`;
    return `
      ${statusbar}
      <div class="lg-scroll" style="padding:62px 20px 196px">
        ${homeHead()}
        <div class="lg-hero reveal d2" style="margin-top:8px">
          <div class="lg-hero-top"><span class="lg-lbl">This week</span><span class="cap">Dec 14 - 20</span></div>
          <div class="lg-val" style="margin-bottom:2px"><span class="lg-num md">${setup ? '0' : WEEK.reduce((a, [, v]) => a + (v || 0), 0).toFixed(1)}</span><span class="lg-unit">km</span></div>
          <div class="sub" style="margin:0 0 14px">${setup ? 'Your rides add up here.' : '3 rides · 2h 06m'}</div>
          <div class="week" aria-hidden="true">${bars}</div>
        </div>
        ${sec('Your gear', 'Manage')}
        <div class="chips2 reveal d3">${chips}</div>
        ${sec('Latest ride', 'History')}
        ${latest}
      </div>
      ${edges(60)}
      <div class="lg-actions over-tabs reveal d5">
        ${
          setup
            ? `<button type="button" class="glass gbtn">${ICON.plus}Set up Smart Bike</button>`
            : `<button type="button" class="glass gbtn primary">${ICON.bike}Start Ride</button>`
        }
      </div>
      ${tabbar('Home')}
      ${homeBar}`;
  }

  function mount(screen, variant) {
    const root = document.querySelector('[data-screen]');
    let picked = ORDER.includes(q.get('metric')) ? q.get('metric') : 'power';
    const render = () => {
      if (screen === 'summary') {
        root.innerHTML = variant === 'A' ? summaryA() : summaryB(picked);
      } else {
        root.innerHTML = variant === 'A' ? homeA() : homeB();
      }
      const lens = root.querySelector('.lens');
      if (lens) {
        lens.style.transform = `translateX(calc(${ORDER.indexOf(picked)} * 100%))`;
      }
    };
    render();
    root.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-pick]');
      if (!btn) {
        return;
      }
      picked = btn.dataset.pick;
      render();
      root.classList.add('settled');
    });
    setTimeout(() => root.classList.add('settled'), 1000);
  }

  window.Restyle = { mount };
})();
