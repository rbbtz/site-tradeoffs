(() => {
  const S = window.Site,
    D = window.Draw,
    $ = (id) => document.getElementById(id),
    { W, H, COVER } = S;
  const GOALS = [
      ['rain', 'Hold rain on site'],
      ['habitat', 'Connect habitat'],
      ['carbon', 'Take up carbon'],
      ['cost', 'Save money'],
    ],
    LEVELS = ['Ignore', 'A little', 'Matters', 'A lot', 'Most of all'];
  const fresh = () => ({
    weights: { rain: 2, habitat: 2, carbon: 2, cost: 1 },
    budget: 1400000,
    rules: { buffer: true, keepWoods: true },
    locks: [],
  });
  let brief = fresh(),
    plans = [],
    chosen = 0,
    tried = [],
    curve = [],
    job = 0,
    look = { raised: true, turn: 0, year: 25, rain: S.STORM, diff: false },
    brush = '',
    kept = [],
    history = [],
    eye = null;
  const el = (tag, text, cls) => {
    const n = document.createElement(tag);
    if (text !== undefined && text !== null) n.textContent = text;
    if (cls) n.className = cls;
    return n;
  };
  const money = (c) => `$${(c / 1e6).toFixed(2)} million`,
    pct = (r) => `${Math.round((r / S.STORM) * 100)}%`;
  const cover = () => (plans.length ? plans[chosen].cover : S.site.cover);

  function drawing() {
    const c = $('plan'),
      o = {
        turn: look.turn,
        year: look.year,
        locks: brief.locks,
        compare: look.diff ? S.site.cover : null,
        detail: true,
      };
    if (look.raised) {
      c.width = 2000;
      c.height = 1180;
      eye = D.raised(c, cover(), o);
    } else {
      c.width = 1800;
      c.height = 1200;
      eye = null;
      D.flat(c, cover(), o);
    }
    $('up').setAttribute('aria-pressed', String(look.raised));
    $('down').setAttribute('aria-pressed', String(!look.raised));
    $('turn').hidden = !look.raised;
    $('whole').setAttribute('aria-pressed', String(!look.diff));
    $('diff').setAttribute('aria-pressed', String(look.diff));
    $('yeartext').textContent = look.year
      ? `${look.year}: ${Math.round(S.carbonBy(cover(), look.year)).toLocaleString('en-US')} t of CO2 taken up so far`
      : '0: planting day';
    $('raintext').textContent = `of ${look.rain} mm: ${Math.round(S.held(cover(), look.rain) * 100)}% held`;
    $('undo').hidden = !history.length;
    $('locks').textContent = brief.locks.length
      ? `${brief.locks.length} ${brief.locks.length === 1 ? 'spot' : 'spots'} fixed`
      : 'Pick a land type, then click or drag.';
  }
  function controls() {
    $('goals').replaceChildren(
      ...GOALS.map(([k, name]) => {
        const l = el('label', name, 'slide'),
          b = el('b', LEVELS[brief.weights[k]]),
          i = el('input');
        Object.assign(i, { type: 'range', min: 0, max: 4, step: 1, value: brief.weights[k] });
        i.setAttribute('aria-label', name);
        i.oninput = () => {
          brief.weights[k] = Number(i.value);
          b.textContent = LEVELS[i.value];
          stale();
        };
        l.append(b, i);
        return l;
      }),
    );
    $('budget').value = brief.budget;
    $('budgettext').textContent = money(brief.budget);
    $('keepWoods').checked = brief.rules.keepWoods;
    $('buffer').checked = brief.rules.buffer;
    $('year').value = look.year;
    $('rain').value = look.rain;
    brushes();
  }
  function brushes() {
    $('brush').replaceChildren(
      ...[
        ['woods', 'Woods'],
        ['shrub', 'Shrubland'],
        ['meadow', 'Meadow'],
        ['lawn', 'Lawn'],
        ['open', 'Erase'],
      ].map(([k, n]) => {
        const b = el('button', n);
        b.type = 'button';
        b.setAttribute('aria-pressed', String(brush === k));
        if (COVER[k]) b.style.setProperty('--c', D.INK[k][0]);
        b.onclick = () => {
          brush = brush === k ? '' : k;
          brushes();
        };
        return b;
      }),
    );
    $('plan').classList.toggle('brush', Boolean(brush));
  }
  const stale = () => {
    $('status').textContent = 'Your brief changed. Find plans again to update the drawing.';
    $('run').classList.add('due');
  };

  // The search runs in a background worker so the page never freezes. Opened straight from a folder, browsers block workers, so it runs here in small steps.
  let worker = null,
    trust = null;
  function explore(ask) {
    if (worker) worker.terminate();
    const tell = (k, n) => {
        $('status').textContent = `Found ${k} of ${n}`;
      },
      here = () =>
        S.explore(
          ask,
          tell,
          () =>
            new Promise((go) => {
              setTimeout(go, 15);
            }),
        );
    try {
      worker = new Worker('src/worker.js');
    } catch {
      worker = null;
      return here();
    }
    return new Promise((done) => {
      worker.onmessage = ({ data }) => {
        if (data.k) tell(data.k, data.n);
        else done(data.result);
      };
      worker.onerror = () => {
        done(here());
      };
      worker.postMessage(ask);
    });
  }
  async function run() {
    const mine = ++job;
    $('run').disabled = true;
    $('run').classList.remove('due');
    $('status').textContent = 'Trying about 16,000 changes for each plan';
    const found = await explore(JSON.parse(JSON.stringify(brief)));
    if (mine !== job) return;
    $('run').disabled = false;
    if (!found) {
      $('status').textContent =
        'There is not enough buildable land for 48 homes. Undo some fixed spots or relax a limit.';
      return;
    }
    ({ plans, cloud: tried, curve, trust } = found);
    chosen = 0;
    const over = plans[0].outcome.cost > brief.budget * 1.02;
    $('status').textContent = over ? `No plan fits ${money(brief.budget)}. This is the closest.` : '';
    show();
    table();
  }

  function show() {
    const p = plans[chosen],
      o = p.outcome,
      base = S.evaluate(S.site.cover);
    drawing();
    $('plan').setAttribute(
      'aria-label',
      `${p.name}: 48 homes, ${pct(o.rain)} of storm rain held, ${o.habitat.toFixed(1)} hectares of connected habitat, ${money(o.cost)}`,
    );
    const times = o.habitat / base.habitat;
    $('headline').textContent =
      `${chosen ? `${p.name}: ` : ''}48 homes and ${times >= 2 ? `${Math.round(times)} times today's connected habitat` : 'no gain in connected habitat'}, for ${money(o.cost)}`;
    $('options').replaceChildren(
      ...plans.map((q, i) => {
        const b = el('button'),
          c = el('canvas');
        b.type = 'button';
        b.setAttribute('aria-pressed', String(i === chosen));
        c.width = 700;
        c.height = 420;
        D.raised(c, q.cover, { turn: 0, year: 25, locks: [], compare: null });
        b.append(
          c,
          el('b', q.name),
          el('span', `Holds ${pct(q.outcome.rain)} of the storm`),
          el('span', `${q.outcome.habitat.toFixed(1)} ha connected habitat`),
          el('span', `${Math.round(q.outcome.carbon)} t of CO2 a year when grown`),
          el('span', money(q.outcome.cost)),
        );
        b.onclick = () => {
          chosen = i;
          show();
          $('options').children[i].focus();
        };
        return b;
      }),
    );
    const best = {
      rain: Math.max(...plans.map((q) => q.outcome.rain)),
      habitat: Math.max(...plans.map((q) => q.outcome.habitat)),
      carbon: Math.max(...plans.map((q) => q.outcome.carbon)),
      cost: Math.min(...plans.map((q) => q.outcome.cost)),
    };
    const lines = [
      ['Storm rain held', ((best.rain - o.rain) / S.STORM) * 100, (v) => `${v.toFixed(1)} points less`, 0.05],
      ['Connected habitat', best.habitat - o.habitat, (v) => `${v.toFixed(1)} ha less`, 0.05],
      ['Carbon', best.carbon - o.carbon, (v) => `${Math.round(v)} t a year less`, 0.5],
      ['Cost', o.cost - best.cost, (v) => `${money(v)} more`, 5000],
    ];
    $('give').replaceChildren(
      ...lines.map(([n, v, f, min]) => {
        const d = el('div', n);
        d.append(el('b', v < min ? 'Best of the four' : f(v)));
        return d;
      }),
    );
    const r = trust;
    $('trust').textContent =
      `If the prices and growth rates are off by about 30%, the plan for your brief still comes out ahead of the other three in ${Math.round(r.share * 100)}% of ${300} tries. Its cost lands between ${money(r.low)} and ${money(r.high)} in most of them.${r.share < 0.7 ? ' That is close enough to look hard at the runner-up before choosing.' : ''}`;
    scatter();
  }
  function scatter() {
    const c = $('cloud'),
      g = c.getContext('2d'),
      pts = plans.map((p) => [p.outcome.cost, p.outcome.habitat]),
      all = tried.concat(pts).filter((p) => p[0] < brief.budget * 1.25);
    const x0 = Math.min(...all.map((p) => p[0])) * 0.97,
      x1 = Math.max(...all.map((p) => p[0])) * 1.02,
      y1 = Math.max(...all.map((p) => p[1])) * 1.12,
      L = 90,
      B = 70,
      X = (v) => L + ((v - x0) / (x1 - x0)) * (c.width - L - 30),
      Y = (v) => c.height - B - (v / y1) * (c.height - B - 30);
    g.clearRect(0, 0, c.width, c.height);
    g.font = '500 23px Jost, sans-serif';
    g.fillStyle = '#526871';
    g.strokeStyle = '#d3dcdd';
    g.textAlign = 'right';
    const s = y1 > 4 ? 2 : 1;
    for (let v = 0; v < y1; v += s) {
      g.beginPath();
      g.moveTo(L, Y(v));
      g.lineTo(c.width - 20, Y(v));
      g.stroke();
      g.fillText(`${v} ha`, L - 12, Y(v) + 7);
    }
    g.textAlign = 'center';
    for (let v = Math.ceil(x0 / 2e5) * 2e5; v < x1; v += 2e5)
      g.fillText(`$${(v / 1e6).toFixed(1)}M`, X(v), c.height - 28);
    g.fillStyle = 'rgba(47,110,130,.22)';
    all.forEach(([a, b]) => {
      g.beginPath();
      g.arc(X(a), Y(b), 5, 0, 7);
      g.fill();
    });
    g.strokeStyle = '#12303e';
    g.lineWidth = 5;
    g.beginPath();
    curve.forEach(([a, b], i) => (i ? g.lineTo(X(a), Y(b)) : g.moveTo(X(a), Y(b))));
    g.stroke();
    plans.forEach((_p, i) => {
      const [a, b] = pts[i],
        x = X(a),
        y = Y(b);
      g.beginPath();
      g.arc(x, y, i === chosen ? 15 : 10, 0, 7);
      g.fillStyle = i === chosen ? '#c9593d' : '#12303e';
      g.fill();
      g.strokeStyle = '#fff';
      g.lineWidth = 3;
      g.stroke();
      g.lineWidth = 1;
    });
    const o = pts[chosen];
    g.font = '700 25px Jost, sans-serif';
    g.fillStyle = '#12303e';
    const right = X(o[0]) > c.width * 0.6;
    g.textAlign = right ? 'right' : 'left';
    g.fillText(plans[chosen].name, X(o[0]) + (right ? -24 : 24), Y(o[1]) + (right ? 46 : 8));
    c.setAttribute(
      'aria-label',
      plans
        .map((p) => `${p.name}: ${money(p.outcome.cost)}, ${p.outcome.habitat.toFixed(1)} hectares connected`)
        .join('. '),
    );
  }
  function table() {
    if (!kept.length) {
      $('kept').replaceChildren();
      return;
    }
    const head = el('tr');
    [
      'Plan',
      'Your goals',
      'Rain held',
      'Habitat',
      'Carbon a year',
      'Cost',
      'Spots changed since',
      '',
    ].forEach((h) => head.append(el('th', h)));
    $('kept').replaceChildren(
      head,
      ...kept.map((k, i) => {
        const tr = el('tr');
        [
          k.name,
          GOALS.filter(([g]) => k.weights[g])
            .map(([g, n]) => `${n}: ${LEVELS[k.weights[g]].toLowerCase()}`)
            .join('. '),
          pct(k.outcome.rain),
          `${k.outcome.habitat.toFixed(1)} ha`,
          `${Math.round(k.outcome.carbon)} t`,
          money(k.outcome.cost),
          S.changes(k.cover, cover()).length,
        ].forEach((v) => tr.append(el('td', v)));
        const td = el('td'),
          b = el('button', 'Remove', 'quiet');
        b.type = 'button';
        b.setAttribute('aria-label', `Remove ${k.name}`);
        b.onclick = () => {
          kept.splice(i, 1);
          table();
        };
        td.append(b);
        tr.append(td);
        return tr;
      }),
    );
  }
  function save(name, href) {
    const a = el('a');
    a.href = href;
    a.download = name;
    document.body.append(a);
    a.click();
    a.remove();
  }

  $('legend').append(
    ...Object.entries(COVER).map(([k, c]) => {
      const li = el('li'),
        i = el('i');
      i.style.background = D.INK[k][0];
      li.append(i, c.name);
      return li;
    }),
  );
  $('budget').oninput = (e) => {
    brief.budget = Number(e.target.value);
    $('budgettext').textContent = money(brief.budget);
    stale();
  };
  for (const k of ['keepWoods', 'buffer'])
    $(k).onchange = (e) => {
      brief.rules[k] = e.target.checked;
      stale();
    };
  $('up').onclick = () => {
    look.raised = true;
    drawing();
  };
  $('down').onclick = () => {
    look.raised = false;
    drawing();
  };
  $('turn').onclick = () => {
    look.turn = (look.turn + 1) % 4;
    drawing();
  };
  $('whole').onclick = () => {
    look.diff = false;
    drawing();
  };
  $('diff').onclick = () => {
    look.diff = true;
    drawing();
  };
  $('year').oninput = (e) => {
    look.year = Number(e.target.value);
    drawing();
  };
  $('rain').oninput = (e) => {
    look.rain = Number(e.target.value);
    drawing();
  };
  function cellAt(e) {
    const c = $('plan'),
      r = c.getBoundingClientRect(),
      x = ((e.clientX - r.left) / r.width) * c.width,
      y = ((e.clientY - r.top) / r.height) * c.height;
    if (eye) return eye.pick(x, y);
    const a = Math.floor((x / c.width) * W),
      b = Math.floor((y / c.height) * H);
    return a >= 0 && b >= 0 && a < W && b < H ? S.at(a, b) : null;
  }
  let painting = false,
    last = null;
  function mark(e) {
    const i = cellAt(e);
    if (i === null || i === last || !brush) return;
    last = i;
    if (S.site.fixed[i]) {
      $('status').textContent = 'The road and the stream are already fixed.';
      return;
    }
    if (brief.rules.keepWoods && S.site.cover[i] === 'woods' && brush !== 'woods' && brush !== 'open') {
      $('status').textContent = 'That spot has existing trees, and you asked to keep them.';
      return;
    }
    brief.locks = brief.locks.filter((l) => l.i !== i);
    if (brush !== 'open') brief.locks.push({ i, cover: brush });
    stale();
    drawing();
  }
  $('plan').onpointerdown = (e) => {
    if (!brush || !plans.length) return;
    e.preventDefault();
    painting = true;
    last = null;
    history.push(brief.locks.slice());
    $('plan').setPointerCapture(e.pointerId);
    mark(e);
  };
  $('plan').onpointermove = (e) => {
    if (painting) mark(e);
  };
  $('plan').onpointerup = $('plan').onpointercancel = () => {
    painting = false;
  };
  $('undo').onclick = () => {
    if (history.length) {
      brief.locks = history.pop();
      stale();
      drawing();
    }
  };
  $('keep').onclick = () => {
    if (!plans.length) return;
    const p = plans[chosen];
    kept.push({
      name: `${kept.length + 1}. ${p.name}`,
      cover: p.cover,
      outcome: p.outcome,
      weights: { ...brief.weights },
    });
    table();
  };
  $('png').onclick = () => save('site-plan.png', $('plan').toDataURL('image/png'));
  $('csv').onclick = () => {
    const rows = [
      ['Land type', 'Hectares', 'New hectares', 'Cost'],
      ...S.schedule(cover()).map((r) => [r.kind, r.hectares, r.added, r.cost]),
    ];
    const u = URL.createObjectURL(
      new Blob([rows.map((r) => r.join(',')).join('\r\n')], { type: 'text/csv' }),
    );
    save('site-schedule.csv', u);
    setTimeout(() => URL.revokeObjectURL(u), 1000);
  };
  $('run').onclick = run;
  $('reset').onclick = () => {
    brief = fresh();
    brush = '';
    history = [];
    look = { raised: true, turn: 0, year: 25, rain: S.STORM, diff: false };
    controls();
    run();
  };
  controls();
  drawing();
  setTimeout(run, 30);
})();
