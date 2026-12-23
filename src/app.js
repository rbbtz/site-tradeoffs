(function () {
  const S = window.Site, $ = (id) => document.getElementById(id), { W, H, N, COVER } = S;
  const GOALS = [['rain', 'Hold rain on site'], ['habitat', 'Connect habitat'], ['carbon', 'Take up carbon'], ['cost', 'Save money']], LEVELS = ['Ignore', 'A little', 'Matters', 'A lot', 'Most of all'];
  const fresh = () => ({ weights: { rain: 2, habitat: 2, carbon: 2, cost: 1 }, budget: 1400000, rules: { buffer: true, keepWoods: true }, locks: [] });
  let brief = fresh(), plans = [], chosen = 0, tried = [], curve = [], job = 0;
  const el = (tag, text, cls) => { const n = document.createElement(tag); if (text !== undefined) n.textContent = text; if (cls) n.className = cls; return n; };
  const money = (c) => `$${(c / 1e6).toFixed(2)} million`, pct = (r) => `${Math.round((r / S.STORM) * 100)}%`;
  const noise = (i, k) => { const s = Math.sin(i * 127.1 + k * 311.7) * 43758.5453; return s - Math.floor(s); };

  function draw(canvas, cover, detail) {
    const g = canvas.getContext('2d'), c = canvas.width / W; g.clearRect(0, 0, canvas.width, canvas.height);
    for (let i = 0; i < N; i++) { const [x, y] = S.xy(i); g.fillStyle = COVER[cover[i]].color; g.fillRect(x * c, y * c, c + 0.5, c + 0.5); }
    if (!detail) return;
    for (let i = 0; i < N; i++) {
      const [x, y] = S.xy(i), k = cover[i], X = x * c, Y = y * c;
      if (k === 'woods') for (let t = 0; t < 4; t++) { g.fillStyle = ['#2f6540', '#4b8a59', '#386f49'][t % 3]; g.beginPath(); g.arc(X + noise(i, t) * c, Y + noise(i, t + 9) * c, c * (0.2 + 0.12 * noise(i, t + 5)), 0, 7); g.fill(); }
      if (k === 'shrub') for (let t = 0; t < 4; t++) { g.fillStyle = '#76964b'; g.beginPath(); g.arc(X + noise(i, t) * c, Y + noise(i, t + 9) * c, c * 0.11, 0, 7); g.fill(); }
      if (k === 'meadow') { g.strokeStyle = '#c9a63f'; g.lineWidth = 1.6; for (let t = 0; t < 4; t++) { const a = X + noise(i, t) * c, b = Y + (0.3 + noise(i, t + 9) * 0.7) * c; g.beginPath(); g.moveTo(a, b); g.lineTo(a + 2, b - c * 0.22); g.stroke(); } }
      if (k === 'home') { g.fillStyle = '#f3e3d8'; g.fillRect(X, Y, c, c); g.fillStyle = '#c4563a'; g.fillRect(X + c * 0.2, Y + c * 0.24, c * 0.6, c * 0.52); g.fillStyle = '#9d3f28'; g.fillRect(X + c * 0.2, Y + c * 0.24, c * 0.6, c * 0.24); }
    }
    g.strokeStyle = 'rgba(29,36,32,.2)'; g.lineWidth = 1.2; // height lines every 2 m
    for (let y = 0; y < H - 1; y++) for (let x = 0; x < W - 1; x++) for (let l = 10; l < 50; l += 2) {
      const q = [[x, y], [x + 1, y], [x + 1, y + 1], [x, y + 1]], p = [];
      for (let e = 0; e < 4; e++) { const [a, b] = [q[e], q[(e + 1) % 4]], u = S.site.height[S.at(...a)] - l, v = S.site.height[S.at(...b)] - l; if ((u < 0) !== (v < 0)) { const t = u / (u - v); p.push([(a[0] + (b[0] - a[0]) * t + 0.5) * c, (a[1] + (b[1] - a[1]) * t + 0.5) * c]); } }
      if (p.length >= 2) { g.beginPath(); g.moveTo(...p[0]); g.lineTo(...p[1]); g.stroke(); }
    }
    g.lineWidth = 3; g.strokeStyle = '#1d2420'; brief.locks.forEach((l) => { const [x, y] = S.xy(l.i); g.strokeRect(x * c + 2, y * c + 2, c - 4, c - 4); });
  }

  function controls() {
    $('goals').replaceChildren(...GOALS.map(([k, name]) => { const l = el('label', name, 'slide'), b = el('b', LEVELS[brief.weights[k]]), i = el('input'); Object.assign(i, { type: 'range', min: 0, max: 4, step: 1, value: brief.weights[k] }); i.setAttribute('aria-label', name); i.oninput = () => { brief.weights[k] = Number(i.value); b.textContent = LEVELS[i.value]; stale(); }; l.append(b, i); return l; }));
    $('budget').value = brief.budget; $('budgettext').textContent = money(brief.budget); $('keepWoods').checked = brief.rules.keepWoods; $('buffer').checked = brief.rules.buffer;
  }
  const stale = () => { $('status').textContent = 'Your brief changed. Find plans again to update the map.'; };

  function run() {
    const mine = ++job, only = (k) => ({ ...brief, weights: { rain: 0, habitat: 0, carbon: 0, cost: 0.6, [k]: 4 } });
    const asks = [['Your brief', brief], ['Holds the most rain', only('rain')], ['Best for wildlife', only('habitat')], ['Lowest cost', { ...brief, weights: { rain: 0, habitat: 0, carbon: 0, cost: 1 } }]];
    const out = [], cloud = []; $('run').disabled = true; $('status').textContent = 'Trying about 16,000 changes for each plan';
    (function step(k) {
      if (mine !== job) return;
      if (k < asks.length) {
        const [name, b] = asks[k]; let p = null;
        for (const seed of k === 0 ? [1, 2, 3] : [1]) { const q = S.search(b, seed, k === 0 ? 12000 : 16000, (o) => cloud.push([o.cost, o.habitat])); if (q && (!p || q.value > p.value)) p = q; }
        if (!p) { $('run').disabled = false; $('status').textContent = 'There is not enough buildable land for 48 homes. Undo some fixed spots or relax a limit.'; return; }
        out.push({ name, ...p }); $('status').textContent = `Found ${k + 1} of ${asks.length}`; setTimeout(() => step(k + 1), 15); return;
      }
      // The most habitat the search can find at each step of spending.
      curve = []; for (let b = 950000; b < brief.budget; b += 75000) { const q = S.search({ ...only('habitat'), budget: b }, 1, 7000); if (q && q.outcome.cost <= b * 1.01) curve.push([q.outcome.cost, q.outcome.habitat]); }
      curve.push([out[2].outcome.cost, out[2].outcome.habitat]); curve = [[out[3].outcome.cost, out[3].outcome.habitat], ...curve].sort((a, b) => a[0] - b[0]);
      plans = out; tried = cloud; chosen = 0; $('run').disabled = false;
      const over = plans[0].outcome.cost > brief.budget * 1.02; $('status').textContent = over ? `No plan fits ${money(brief.budget)}. This is the closest.` : ''; show();
    })(0);
  }

  function show() {
    const p = plans[chosen], o = p.outcome, base = S.evaluate(S.site.cover);
    draw($('plan'), p.cover, true); $('plan').setAttribute('aria-label', `${p.name}: 48 homes, ${pct(o.rain)} of storm rain held, ${o.habitat.toFixed(1)} hectares of connected habitat, ${money(o.cost)}`);
    const times = o.habitat / base.habitat;
    $('headline').textContent = `${chosen ? `${p.name}: ` : ''}48 homes and ${times >= 2 ? `${Math.round(times)} times the connected habitat` : 'no gain in connected habitat'}, for ${money(o.cost)}`;
    $('options').replaceChildren(...plans.map((q, i) => { const b = el('button'), c = el('canvas'); b.type = 'button'; b.setAttribute('aria-pressed', String(i === chosen)); c.width = 600; c.height = 400; draw(c, q.cover); b.append(c, el('b', q.name), el('span', `Holds ${pct(q.outcome.rain)} of the storm`), el('span', `${q.outcome.habitat.toFixed(1)} ha connected habitat`), el('span', `${Math.round(q.outcome.carbon)} t of CO2 a year`), el('span', money(q.outcome.cost))); b.onclick = () => { chosen = i; show(); $('options').children[i].focus(); }; return b; }));
    const best = { rain: Math.max(...plans.map((q) => q.outcome.rain)), habitat: Math.max(...plans.map((q) => q.outcome.habitat)), carbon: Math.max(...plans.map((q) => q.outcome.carbon)), cost: Math.min(...plans.map((q) => q.outcome.cost)) };
    const lines = [['Storm rain held', ((best.rain - o.rain) / S.STORM) * 100, (v) => `${v.toFixed(1)} points less`, 0.05], ['Connected habitat', best.habitat - o.habitat, (v) => `${v.toFixed(1)} ha less`, 0.05], ['Carbon', best.carbon - o.carbon, (v) => `${Math.round(v)} t a year less`, 0.5], ['Cost', o.cost - best.cost, (v) => `${money(v)} more`, 5000]];
    $('give').replaceChildren(...lines.map(([n, v, f, min]) => { const d = el('div', n); d.append(el('b', v < min ? 'Best of the four' : f(v))); return d; }));
    const r = S.robust(plans[0], plans.slice(1), brief);
    $('trust').textContent = `If the prices and growth rates are off by about 30%, the plan for your brief still comes out ahead of the other three in ${Math.round(r.share * 100)}% of ${300} tries. Its cost lands between ${money(r.low)} and ${money(r.high)} in most of them.${r.share < 0.7 ? ' That is close enough to look hard at the runner-up before choosing.' : ''}`;
    scatter();
  }
  function scatter() {
    const c = $('cloud'), g = c.getContext('2d'), pts = plans.map((p) => [p.outcome.cost, p.outcome.habitat]), all = tried.concat(pts).filter((p) => p[0] < brief.budget * 1.25);
    const x0 = Math.min(...all.map((p) => p[0])) * 0.97, x1 = Math.max(...all.map((p) => p[0])) * 1.02, y1 = Math.max(...all.map((p) => p[1])) * 1.12, L = 90, B = 70, X = (v) => L + ((v - x0) / (x1 - x0)) * (c.width - L - 30), Y = (v) => c.height - B - (v / y1) * (c.height - B - 30);
    g.clearRect(0, 0, c.width, c.height); g.font = '600 22px Manrope, sans-serif'; g.fillStyle = '#5b655f'; g.strokeStyle = '#d5dbd6'; g.textAlign = 'right';
    const s = y1 > 4 ? 2 : 1; for (let v = 0; v < y1; v += s) { g.beginPath(); g.moveTo(L, Y(v)); g.lineTo(c.width - 20, Y(v)); g.stroke(); g.fillText(`${v} ha`, L - 12, Y(v) + 7); }
    g.textAlign = 'center'; for (let v = Math.ceil(x0 / 2e5) * 2e5; v < x1; v += 2e5) g.fillText(`$${(v / 1e6).toFixed(1)}M`, X(v), c.height - 28);
    g.fillStyle = 'rgba(31,90,58,.22)'; all.forEach(([a, b]) => { g.beginPath(); g.arc(X(a), Y(b), 5, 0, 7); g.fill(); });
    g.strokeStyle = '#1f5a3a'; g.lineWidth = 5; g.beginPath(); curve.forEach(([a, b], i) => (i ? g.lineTo(X(a), Y(b)) : g.moveTo(X(a), Y(b)))); g.stroke();
    plans.forEach((p, i) => { const [a, b] = pts[i], x = X(a), y = Y(b); g.beginPath(); g.arc(x, y, i === chosen ? 15 : 10, 0, 7); g.fillStyle = i === chosen ? '#d4570f' : '#1d2420'; g.fill(); g.strokeStyle = '#fff'; g.lineWidth = 3; g.stroke(); g.lineWidth = 1; });
    const o = pts[chosen]; g.font = '800 24px Manrope, sans-serif'; g.fillStyle = '#1d2420'; const right = X(o[0]) > c.width * 0.6; g.textAlign = right ? 'right' : 'left'; g.fillText(plans[chosen].name, X(o[0]) + (right ? -24 : 24), Y(o[1]) + (right ? 46 : 8));
    c.setAttribute('aria-label', plans.map((p) => `${p.name}: ${money(p.outcome.cost)}, ${p.outcome.habitat.toFixed(1)} hectares connected`).join('. '));
  }
  $('legend').append(...Object.values(COVER).map((c) => { const li = el('li'), i = el('i'); i.style.background = c.color; li.append(i, c.name); return li; }), el('li', 'Thin lines mark 2 m of height'));
  $('budget').oninput = (e) => { brief.budget = Number(e.target.value); $('budgettext').textContent = money(brief.budget); stale(); };
  for (const k of ['keepWoods', 'buffer']) $(k).onchange = (e) => { brief.rules[k] = e.target.checked; stale(); };
  $('brush').onchange = (e) => $('plan').classList.toggle('brush', Boolean(e.target.value));
  $('plan').onclick = (e) => { const kind = $('brush').value; if (!kind || !plans.length) return; const r = e.target.getBoundingClientRect(), i = S.at(Math.floor(((e.clientX - r.left) / r.width) * W), Math.floor(((e.clientY - r.top) / r.height) * H)); if (S.site.fixed[i]) { $('status').textContent = 'The road and the stream are already fixed.'; return; } brief.locks = brief.locks.filter((l) => l.i !== i); if (kind !== 'open') { if (brief.rules.keepWoods && S.site.cover[i] === 'woods' && kind !== 'woods') { $('status').textContent = 'That spot has existing trees, and you asked to keep them.'; return; } brief.locks.push({ i, cover: kind }); } draw($('plan'), plans[chosen].cover, true); stale(); };
  $('run').onclick = run; $('reset').onclick = () => { brief = fresh(); $('brush').value = ''; $('plan').classList.remove('brush'); controls(); run(); };
  controls(); draw($('plan'), S.site.cover, true); setTimeout(run, 30);
})();
