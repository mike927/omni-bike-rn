/* Training · featured-metric explorations (variants A-D).
 *
 * One live-ride simulation shared by every variant, so the only thing that
 * differs between them is how the rider picks the featured metric.
 *
 * URL params (used by the overview page to show each variant in two states):
 *   ?hero=power|hr|cadence|speed   metric featured on load (default power)
 *   ?hr=none                        no heart-rate signal
 *   ?static=1                       freeze the simulation (no 1 s ticks)
 */
(function () {
  // Icons sourced as-is from Lucide (MIT), copied from the repo's existing mockups.
  const ICON = {
    swap: '<svg class="lucide lucide-arrow-left-right" xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M8 3 4 7l4 4"/><path d="M4 7h16"/><path d="m16 21 4-4-4-4"/><path d="M20 17H4"/></svg>',
    check:
      '<svg class="lucide lucide-check" xmlns="http://www.w3.org/2000/svg" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6 9 17l-5-5"/></svg>',
    chevL:
      '<svg class="lucide lucide-chevron-left" xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m15 18-6-6 6-6"/></svg>',
    chevR:
      '<svg class="lucide lucide-chevron-right" xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m9 18 6-6-6-6"/></svg>',
    heart:
      '<svg class="lucide lucide-heart" xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M2 9.5a5.5 5.5 0 0 1 9.591-3.676.56.56 0 0 0 .818 0A5.49 5.49 0 0 1 22 9.5c0 2.29-1.5 4-3 5.5l-5.492 5.313a2 2 0 0 1-3 .019L5 15c-1.5-1.5-3-3.2-3-5.5"/></svg>',
    bike: '<svg class="lucide lucide-bike" xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="18.5" cy="17.5" r="3.5"/><circle cx="5.5" cy="17.5" r="3.5"/><circle cx="15" cy="5" r="1"/><path d="M12 17.5V14l-3-3 4-3 2 3h2"/></svg>',
  };

  // Hero-eligible metrics are instantaneous, so a 60 s trend means something.
  // Distance and Energy only ever climb: they stay small readings.
  const METRICS = {
    power: { label: 'Power', unit: 'W', base: 248, jitter: 26, pull: 0.18, step: 80, lo: 0, dec: 0, hero: true },
    hr: {
      label: 'Heart rate',
      unit: 'bpm',
      base: 152,
      jitter: 2.2,
      pull: 0.06,
      step: 10,
      lo: 'auto',
      dec: 0,
      hero: true,
    },
    cadence: { label: 'Cadence', unit: 'rpm', base: 92, jitter: 3.5, pull: 0.2, step: 30, lo: 0, dec: 0, hero: true },
    speed: { label: 'Speed', unit: 'km/h', base: 31.4, jitter: 0.9, pull: 0.15, step: 10, lo: 0, dec: 1, hero: true },
    distance: { label: 'Distance', unit: 'km', dec: 1 },
    energy: { label: 'Energy', unit: 'kcal', dec: 0 },
  };
  const HERO_ORDER = ['power', 'hr', 'cadence', 'speed'];
  const LAST_60 = '<span class="cap">Last 60 sec</span>';
  const WINDOW = 60;

  const params = new URLSearchParams(location.search);
  const noHr = params.get('hr') === 'none';
  const frozen = params.get('static') === '1';

  // ---------- simulation ----------
  let seed = 7;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296 - 0.5;
  };
  const live = { elapsed: 24 * 60 + 18, distance: 12.6, energy: 318 };
  const series = {};
  for (const key of HERO_ORDER) {
    const m = METRICS[key];
    let v = m.base;
    series[key] = [];
    for (let i = 0; i < WINDOW; i++) {
      v += (m.base - v) * m.pull + rand() * 2 * m.jitter;
      series[key].push(v);
    }
    series[key][WINDOW - 1] = m.base;
  }
  if (noHr) {
    series.hr = series.hr.map(() => null);
  }

  function tick() {
    live.elapsed += 1;
    for (const key of HERO_ORDER) {
      if (key === 'hr' && noHr) {
        continue;
      }
      const m = METRICS[key];
      const prev = series[key][WINDOW - 1];
      series[key] = [...series[key].slice(1), prev + (m.base - prev) * m.pull + rand() * 2 * m.jitter];
    }
    live.distance += current('speed') / 3600;
    live.energy += current('power') / 1000;
  }

  function current(key) {
    if (key in live) {
      return live[key];
    }
    return series[key][WINDOW - 1];
  }

  function fmt(key) {
    const v = current(key);
    if (v === null || v === undefined) {
      return '--';
    }
    return v.toFixed(METRICS[key].dec);
  }

  function fmtElapsed(s) {
    return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
  }

  // ---------- chart (LivePowerChart, generalised to any instantaneous metric) ----------
  function scaleFor(key) {
    const m = METRICS[key];
    const values = series[key].filter((v) => v !== null);
    // Heart rate lives in a narrow band, so its axis floats instead of starting at 0.
    const lo =
      m.lo === 'auto'
        ? Math.max(0, Math.floor((values.length ? Math.min(...values) : 100) / m.step) * m.step - m.step)
        : m.lo;
    const top = Math.ceil(Math.max(lo + 2 * m.step, ...values) / m.step) * m.step;
    return { lo, hi: Math.max(top, lo + 2 * m.step) };
  }

  function chartSvg(key, H = 128) {
    const W = 300,
      inset = 4;
    const { lo, hi } = scaleFor(key);
    const step = (W - 2 * inset) / (WINDOW - 1);
    const pts = series[key]
      .map((v, i) => (v === null ? null : [inset + i * step, H - inset - ((v - lo) / (hi - lo)) * (H - 2 * inset)]))
      .filter(Boolean);
    const grid = [inset, H / 2, H - inset]
      .map((y) => `<line x1="0" y1="${y}" x2="${W}" y2="${y}" stroke="#38425b" stroke-width="1"/>`)
      .join('');
    if (pts.length < 2) {
      return grid;
    }
    const line = pts.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`).join(' ');
    const last = pts[pts.length - 1];
    const area = `${line} L${last[0]} ${H - inset} H${pts[0][0]} Z`;
    return `${grid}
      <defs><linearGradient id="g-${key}" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#bcc7ff" stop-opacity=".28"/><stop offset="100%" stop-color="#bcc7ff" stop-opacity="0"/></linearGradient></defs>
      <path d="${area}" fill="url(#g-${key})"/>
      <path d="${line}" fill="none" stroke="#bcc7ff" stroke-width="2" stroke-linejoin="round" vector-effect="non-scaling-stroke"/>
      <circle cx="${last[0]}" cy="${last[1]}" r="3" fill="#bcc7ff"/>`;
  }

  function axisHtml(key) {
    const { lo, hi } = scaleFor(key);
    return `<span class="cap">${hi}</span><span class="cap">${(lo + hi) / 2}</span><span class="cap">${lo}</span>`;
  }

  function chartBlock(key, h = 128) {
    if (key === 'hr' && noHr) {
      return `<div class="empty-note" style="height:${h}px">No heart rate signal</div>`;
    }
    return `
      <div class="chart" aria-hidden="true">
        <div class="axis" style="height:${h}px" data-axis="${key}">${axisHtml(key)}</div>
        <div class="plot">
          <svg viewBox="0 0 300 ${h}" style="height:${h}px" preserveAspectRatio="none" data-chart="${key}" data-h="${h}">${chartSvg(key, h)}</svg>
          <div class="time-axis"><span class="cap">−60 s</span><span class="cap">Now</span></div>
        </div>
      </div>`;
  }

  function heroHead(key, right) {
    const m = METRICS[key];
    return `
      <div class="hero-head">
        <div>
          <div class="hero-lbl">${m.label}</div>
          <div class="hero-val"><span class="hero-num" data-num="${key}">${fmt(key)}</span><span class="hero-unit">${m.unit}</span></div>
        </div>
        ${right}
      </div>`;
  }

  // ---------- small readings ----------
  function cell(key, { tappable = false, featured = false, swapIcon = false, flash = false } = {}) {
    const m = key === 'elapsed' ? { label: 'Elapsed', unit: '' } : METRICS[key];
    const value = key === 'elapsed' ? fmtElapsed(live.elapsed) : fmt(key);
    const tag = tappable ? 'button' : 'div';
    const cls = ['cell', tappable && 'tap', featured && 'featured', flash && 'flash'].filter(Boolean).join(' ');
    const attrs = tappable
      ? ` type="button" data-feature="${key}" aria-label="Feature ${m.label}"${featured ? ' aria-pressed="true"' : ''}`
      : '';
    const badge = featured
      ? `<span class="tick">${ICON.check}</span>`
      : swapIcon
        ? `<span class="swap-ic">${ICON.swap}</span>`
        : '';
    return `<${tag} class="${cls}"${attrs}>
        ${badge}
        <span class="lbl">${m.label}</span>
        <span class="val"><span class="num" data-num="${key}">${value}</span>${m.unit ? `<span class="unit">${m.unit}</span>` : ''}</span>
      </${tag}>`;
  }

  function devicesHtml() {
    return `
      <div class="devices">
        <div class="panel device-chip"><span class="ib">${ICON.bike}</span><div style="min-width:0"><div class="e">Smart Bike</div><div class="n">Wahoo KICKR Bike</div></div></div>
        <div class="panel device-chip"><span class="ib">${ICON.heart}</span><div style="min-width:0"><div class="e">Heart Rate</div><div class="n">${noHr ? 'No signal' : 'Polar H10'}</div></div></div>
      </div>`;
  }

  // ---------- swap model (A, B, C): the featured metric trades places ----------
  function makeSlots() {
    const slots = { hero: 'power', reading: 'hr', grid: ['speed', 'cadence', 'distance', 'energy'] };
    let flashed = null;
    return {
      slots,
      get flashed() {
        return flashed;
      },
      feature(key, { animate = true } = {}) {
        if (key === slots.hero || !METRICS[key]?.hero) {
          return false;
        }
        const old = slots.hero;
        if (slots.reading === key) {
          slots.reading = old;
        } else {
          slots.grid[slots.grid.indexOf(key)] = old;
        }
        slots.hero = key;
        flashed = animate ? old : null;
        return true;
      },
    };
  }

  // ---------- Liquid Glass picker: tap a metric, or press and hold to lift the lens and scrub ----------
  // Like the iOS 26 tab bar (e.g. WhatsApp): holding lifts and magnifies the lens, it follows the
  // finger across the metrics, and on release it settles on the nearest one with a spring.
  function wireGlassPicker(picker, state) {
    const segs = [...picker.querySelectorAll('.seg')];
    const inset = 5;
    const count = HERO_ORDER.length;
    const segW = () => (picker.clientWidth - 2 * inset) / count;
    const left = () => picker.getBoundingClientRect().left + picker.clientLeft + inset;
    const indexAt = (clientX) => Math.max(0, Math.min(count - 1, Math.floor((clientX - left()) / segW())));
    const setX = (x) => picker.style.setProperty('--x', `${x}px`);
    const markUnder = (i) => {
      for (const [j, seg] of segs.entries()) {
        seg.classList.toggle('under', j === i);
      }
    };
    picker.placeLens = (i) => setX(i * segW());

    let drag = null;
    let holdTimer;

    function follow(clientX) {
      setX(Math.max(0, Math.min((count - 1) * segW(), clientX - left() - segW() / 2)));
      drag.i = indexAt(clientX);
      markUnder(drag.i);
    }
    function lift(clientX) {
      if (!drag) {
        return;
      }
      drag.held = true;
      picker.classList.add('held');
      follow(clientX);
    }
    function settle(key) {
      picker.classList.remove('held');
      markUnder(-1);
      if (state.feature(key)) {
        picker.classList.add('stretch'); // the lens stretches while it travels, like a drop
        setTimeout(() => picker.classList.remove('stretch'), 240);
        state.render();
      } else {
        picker.placeLens(HERO_ORDER.indexOf(state.slots.hero));
      }
    }

    picker.addEventListener('pointerdown', (e) => {
      if (e.button !== 0) {
        return;
      }
      try {
        picker.setPointerCapture(e.pointerId); // keep the scrub alive when the finger leaves the bar
      } catch {
        /* synthetic events have no capturable pointer */
      }
      drag = { id: e.pointerId, startX: e.clientX, held: false, i: indexAt(e.clientX) };
      holdTimer = setTimeout(() => lift(e.clientX), 180); // press and hold lifts the lens
    });
    picker.addEventListener('pointermove', (e) => {
      if (drag?.id !== e.pointerId) {
        return;
      } // only the finger that started the gesture
      if (!drag.held && Math.abs(e.clientX - drag.startX) > 6) {
        clearTimeout(holdTimer);
        lift(e.clientX); // dragging straight away lifts it too
      }
      if (drag.held) {
        follow(e.clientX);
      }
    });
    picker.addEventListener('pointerup', (e) => {
      if (drag?.id !== e.pointerId) {
        return;
      }
      clearTimeout(holdTimer);
      const i = drag.held ? drag.i : indexAt(e.clientX);
      drag = null;
      settle(HERO_ORDER[i]);
    });
    picker.addEventListener('pointercancel', () => {
      clearTimeout(holdTimer);
      drag = null;
      settle(state.slots.hero);
    });
    // Keyboard and VoiceOver activate the buttons directly (click with no pointer).
    for (const seg of segs) {
      seg.addEventListener('click', (e) => {
        if (e.detail === 0) {
          settle(seg.dataset.feature);
        }
      });
    }
  }

  // ---------- variants ----------
  const VARIANTS = {
    // A · Tap to swap: every instantaneous reading is a button; a tap trades it with the hero.
    A(root, state) {
      const { slots } = state;
      const opts = (k) => ({ tappable: METRICS[k]?.hero, swapIcon: METRICS[k]?.hero, flash: state.flashed === k });
      root.innerHTML = `
        <div class="panel readings reveal d1">${cell('elapsed')}${cell(slots.reading, opts(slots.reading))}</div>
        <div class="hero reveal d2 fade">
          ${heroHead(slots.hero, `<div class="hero-hint">Last 60 sec<br><b>Tap a reading to swap</b></div>`)}
          ${chartBlock(slots.hero)}
        </div>
        <div class="panel grid reveal d3">${slots.grid.map((k) => cell(k, opts(k))).join('')}</div>
        <div class="reveal d4">${devicesHtml()}</div>`;
      for (const el of root.querySelectorAll('[data-feature]')) {
        el.addEventListener('click', () => state.feature(el.dataset.feature) && state.render());
      }
    },

    // B · Metric chips: an explicit segmented selector on the hero card.
    B(root, state) {
      const { slots } = state;
      const chips = HERO_ORDER.map(
        (k) =>
          `<button type="button" class="chip${k === slots.hero ? ' on' : ''}" data-feature="${k}" aria-pressed="${k === slots.hero}">${METRICS[k].label}</button>`,
      ).join('');
      const opts = (k) => ({ flash: state.flashed === k });
      root.innerHTML = `
        <div class="panel readings reveal d1">${cell('elapsed')}${cell(slots.reading, opts(slots.reading))}</div>
        <div class="hero reveal d2">
          <div class="chips" role="group" aria-label="Featured metric">${chips}</div>
          <div class="fade">
            ${heroHead(slots.hero, `<span class="cap">Last 60 sec</span>`)}
            ${chartBlock(slots.hero)}
          </div>
        </div>
        <div class="panel grid reveal d3">${slots.grid.map((k) => cell(k, opts(k))).join('')}</div>
        <div class="reveal d4">${devicesHtml()}</div>`;
      for (const el of root.querySelectorAll('[data-feature]')) {
        el.addEventListener('click', () => state.feature(el.dataset.feature) && state.render());
      }
    },

    // B · Liquid Glass: the metric picker and ride controls float as a glass layer over the
    // scrolling content (Apple: glass for the navigation layer only, never for content).
    BG(root, state) {
      const { slots } = state;
      const picker = document.querySelector('[data-glass-picker]');
      if (!picker.dataset.built) {
        picker.dataset.built = '1';
        picker.innerHTML =
          '<span class="lens" aria-hidden="true"></span>' +
          HERO_ORDER.map(
            (k) => `<button type="button" class="seg" data-feature="${k}">${METRICS[k].label}</button>`,
          ).join('');
        wireGlassPicker(picker, state);
      }
      picker.placeLens(HERO_ORDER.indexOf(slots.hero));
      for (const el of picker.querySelectorAll('[data-feature]')) {
        const on = el.dataset.feature === slots.hero;
        el.classList.toggle('on', on);
        el.setAttribute('aria-pressed', String(on));
      }

      const m = METRICS[slots.hero];
      const opts = (k) => ({ flash: state.flashed === k });
      root.innerHTML = `
        <div class="lg-readings reveal d1">${cell('elapsed')}${cell(slots.reading, opts(slots.reading))}</div>
        <section class="lg-hero reveal d2">
          <div class="fade">
            <div class="lg-hero-top"><span class="lg-lbl">${m.label}</span><span class="cap">Last 60 sec</span></div>
            <div class="lg-val"><span class="lg-num" data-num="${slots.hero}">${fmt(slots.hero)}</span><span class="lg-unit">${m.unit}</span></div>
            ${chartBlock(slots.hero, 168)}
          </div>
        </section>
        <div class="panel grid lg-grid reveal d3">${slots.grid.map((k) => cell(k, opts(k))).join('')}</div>
        <div class="reveal d4">${devicesHtml()}</div>`;
    },

    // C · Paged hero: swipe the hero (or tap a dot / arrow); readings swap behind it.
    C(root, state) {
      const { slots } = state;
      const pages = HERO_ORDER.map(
        (k) => `<div class="page" data-page="${k}">${heroHead(k, LAST_60)}${chartBlock(k)}</div>`,
      ).join('');
      root.innerHTML = `
        <div class="panel readings reveal d1" data-part="readings"></div>
        <div class="hero reveal d2">
          <div class="pager" data-pager>${pages}</div>
          <div class="pager-nav">
            <button type="button" class="arrow" data-step="-1" aria-label="Previous metric">${ICON.chevL}</button>
            <div class="dots" data-part="dots"></div>
            <button type="button" class="arrow" data-step="1" aria-label="Next metric">${ICON.chevR}</button>
          </div>
        </div>
        <div class="panel grid reveal d3" data-part="grid"></div>
        <div class="reveal d4">${devicesHtml()}</div>`;

      const pager = root.querySelector('[data-pager]');
      const paint = () => {
        const opts = (k) => ({ flash: state.flashed === k });
        root.querySelector('[data-part="readings"]').innerHTML =
          cell('elapsed') + cell(slots.reading, opts(slots.reading));
        root.querySelector('[data-part="grid"]').innerHTML = slots.grid.map((k) => cell(k, opts(k))).join('');
        root.querySelector('[data-part="dots"]').innerHTML = HERO_ORDER.map(
          (k) =>
            `<button type="button" class="dot-btn${k === slots.hero ? ' on' : ''}" data-go="${k}" aria-label="${METRICS[k].label}"><i></i>${k === slots.hero ? METRICS[k].label : ''}</button>`,
        ).join('');
        for (const el of root.querySelectorAll('[data-go]')) {
          el.addEventListener('click', () => go(el.dataset.go));
        }
      };
      // A tap (dot or arrow) features the metric at once; the pager only follows.
      let followUntil = 0; // ignore the pager's own scroll events while it follows a tap
      const go = (key, smooth = true) => {
        followUntil = Date.now() + 800;
        if (state.feature(key)) {
          paint();
        }
        pager.scrollTo({ left: HERO_ORDER.indexOf(key) * pager.clientWidth, behavior: smooth ? 'smooth' : 'auto' });
      };
      let settle;
      pager.addEventListener('scroll', () => {
        clearTimeout(settle);
        settle = setTimeout(() => {
          if (Date.now() < followUntil) {
            return;
          }
          const key = HERO_ORDER[Math.round(pager.scrollLeft / pager.clientWidth)];
          if (state.feature(key)) {
            paint();
          }
        }, 90);
      });
      for (const el of root.querySelectorAll('[data-step]')) {
        el.addEventListener('click', () => {
          const i = (HERO_ORDER.indexOf(slots.hero) + Number(el.dataset.step) + HERO_ORDER.length) % HERO_ORDER.length;
          go(HERO_ORDER[i]);
        });
      }
      state.render = paint; // later re-renders only repaint the readings and dots
      paint();
      requestAnimationFrame(() => go(slots.hero, false));
    },

    // D · Magnifier: every metric keeps a fixed tile; the hero magnifies the selected one.
    D(root, state) {
      const key = state.slots.hero;
      const order = ['power', 'hr', 'cadence', 'speed', 'distance', 'energy'];
      root.innerHTML = `
        <div class="panel elapsed-strip reveal d1">
          <div class="cell" style="padding:0"><span class="lbl">Elapsed</span><span class="val"><span class="num" data-num="elapsed">${fmtElapsed(live.elapsed)}</span></span></div>
        </div>
        <div class="hero reveal d2 fade">
          ${heroHead(key, `<div class="hero-hint">Last 60 sec<br><b>Tap a tile to feature it</b></div>`)}
          ${chartBlock(key)}
        </div>
        <div class="panel grid three reveal d3">${order
          .map((k) => cell(k, { tappable: METRICS[k].hero, featured: k === key }))
          .join('')}</div>
        <div class="reveal d4">${devicesHtml()}</div>`;
      for (const el of root.querySelectorAll('[data-feature]')) {
        el.addEventListener('click', () => {
          if (el.dataset.feature === state.slots.hero) {
            return;
          }
          state.slots.hero = el.dataset.feature; // nothing else moves
          state.render();
        });
      }
    },
  };

  // ---------- live updates (text + charts only, never rebuild the layout) ----------
  function refresh(root) {
    for (const el of root.querySelectorAll('[data-num]')) {
      const key = el.dataset.num;
      el.textContent = key === 'elapsed' ? fmtElapsed(live.elapsed) : fmt(key);
    }
    for (const el of root.querySelectorAll('[data-chart]')) {
      el.innerHTML = chartSvg(el.dataset.chart, Number(el.dataset.h) || 128);
    }
    for (const el of root.querySelectorAll('[data-axis]')) {
      el.innerHTML = axisHtml(el.dataset.axis);
    }
  }

  window.TrainingHero = {
    mount(variant) {
      const root = document.querySelector('[data-ride]');
      const state = makeSlots();
      const initial = params.get('hero');
      if (initial && METRICS[initial]?.hero) {
        if (variant === 'D') {
          state.slots.hero = initial;
        } else {
          state.feature(initial, { animate: false });
        }
      }
      state.render = () => VARIANTS[variant](root, state);
      state.render();
      if (!frozen) {
        setInterval(() => {
          tick();
          refresh(root);
        }, 1000);
      }
    },
  };
})();
