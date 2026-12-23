/* An invented 24-hectare site, the measures that score a plan, and the search that proposes plans. No page code. */
((root) => {
  const W = 30,
    H = 20,
    CELL = 20,
    N = W * H,
    HA = (CELL * CELL) / 10000;
  /*
   * cn      runoff curve number for soil group C, from USDA TR-55 (real values)
   * cost    dollars per hectare to build and establish (illustrative)
   * carbon  tonnes of CO2 taken up per hectare per year while growing (illustrative)
   */
  const COVER = {
    lawn: { name: 'Lawn', color: '#c9dc9c', cn: 74, cost: 30000, carbon: 1, habitat: false },
    meadow: { name: 'Meadow', color: '#e3c565', cn: 71, cost: 22000, carbon: 2.5, habitat: true },
    shrub: { name: 'Shrubland', color: '#8fae62', cn: 65, cost: 48000, carbon: 5, habitat: true },
    woods: { name: 'Woods', color: '#3f7a4d', cn: 70, cost: 62000, carbon: 9, habitat: true },
    home: { name: 'Homes', color: '#c4563a', cn: 98, cost: 0, carbon: 0, habitat: false },
    road: { name: 'Road', color: '#70757d', cn: 98, cost: 0, carbon: 0, habitat: false },
    water: { name: 'Stream', color: '#4a90b8', cn: 100, cost: 0, carbon: 0, habitat: false },
  };
  const PLANTED = ['lawn', 'meadow', 'shrub', 'woods'],
    HOMES = 48,
    STORM = 75; // millimeters of rain in the test storm
  const at = (x, y) => y * W + x,
    xy = (i) => [i % W, Math.floor(i / W)];
  function random(seed) {
    let a = seed >>> 0;
    return () => {
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  const near = (i) => {
    const [x, y] = xy(i),
      out = [];
    if (x) out.push(i - 1);
    if (x < W - 1) out.push(i + 1);
    if (y) out.push(i - W);
    if (y < H - 1) out.push(i + W);
    return out;
  };
  const NEAR = Array.from({ length: N }, (_, i) => near(i));

  const site = (() => {
    const height = Array.from({ length: N }, (_, i) => {
      const [x, y] = xy(i);
      return (
        34 -
        x * 0.62 +
        7 * Math.exp(-((x - 7) ** 2 + (y - 5) ** 2) / 22) +
        5 * Math.exp(-((x - 12) ** 2 + (y - 15) ** 2) / 26) +
        1.1 * Math.sin(y * 0.6)
      );
    });
    const slope = height.map(
      (h, i) => (Math.max(...NEAR[i].map((j) => Math.abs(height[j] - h))) / CELL) * 100,
    );
    const cover = Array(N).fill('lawn');
    const streamX = (y) => Math.round(22 + 2.2 * Math.sin(y / 3.1));
    for (let y = 0; y < H; y++) {
      const a = streamX(y),
        b = streamX(Math.min(H - 1, y + 1));
      for (let x = Math.min(a, b); x <= Math.max(a, b); x++) cover[at(x, y)] = 'water';
    }
    for (let x = 0; x < W; x++) cover[at(x, 10)] = 'road';
    for (let i = 0; i < N; i++) {
      const [x, y] = xy(i);
      if (cover[i] === 'lawn' && ((x < 5 && y > 12) || (x > 25 && y < 6) || (x - 9) ** 2 + (y - 3) ** 2 < 7))
        cover[i] = 'woods';
    }
    const toWater = distance(cover, 'water'),
      toRoad = distance(cover, 'road');
    return { height, slope, cover, toWater, toRoad, fixed: cover.map((c) => c === 'road' || c === 'water') };
  })();
  function distance(cover, kind) {
    const d = cover.map((c) => (c === kind ? 0 : Infinity)),
      q = d.flatMap((v, i) => (v ? [] : [i]));
    for (let k = 0; k < q.length; k++)
      for (const j of NEAR[q[k]])
        if (d[j] > d[q[k]] + 1) {
          d[j] = d[q[k]] + 1;
          q.push(j);
        }
    return d;
  }

  // TR-55 runoff depth for one storm.
  function runoff(cn, rain = STORM) {
    const s = 25400 / cn - 254;
    return rain <= 0.2 * s ? 0 : (rain - 0.2 * s) ** 2 / (rain + 0.8 * s);
  }
  // Effective mesh size (Jaeger, 2000): the area an animal can reach without leaving habitat, averaged over the site.
  function connected(cover) {
    const seen = new Uint8Array(N),
      stack = [];
    let sum = 0;
    for (let i = 0; i < N; i++) {
      if (seen[i] || !COVER[cover[i]].habitat) continue;
      let n = 0;
      stack.push(i);
      seen[i] = 1;
      while (stack.length) {
        const k = stack.pop();
        n++;
        for (const j of NEAR[k])
          if (!seen[j] && COVER[cover[j]].habitat) {
            seen[j] = 1;
            stack.push(j);
          }
      }
      sum += n * n;
    }
    return (sum / N) * HA;
  }
  const canBuild = (i, rules) =>
    !site.fixed[i] &&
    site.slope[i] <= 15 &&
    (!rules.buffer || site.toWater[i] > 2) &&
    !(rules.keepWoods && site.cover[i] === 'woods');
  function evaluate(cover, factor = {}) {
    let water = 0,
      carbon = 0,
      cost = 0;
    for (let i = 0; i < N; i++) {
      const c = COVER[cover[i]];
      water += runoff(c.cn);
      carbon += c.carbon * HA;
      if (cover[i] === 'home')
        cost += 9000 + 5200 * site.toRoad[i] + 900 * site.slope[i]; // access and grading, illustrative
      else if (cover[i] !== site.cover[i]) cost += c.cost * HA * (factor[cover[i]] || 1);
    }
    return {
      rain: STORM - water / N,
      habitat: connected(cover),
      carbon: carbon * (factor.carbon || 1),
      cost,
    };
  }

  const SCALE = { rain: [43, 48], habitat: [0, 5], carbon: [40, 130] };
  const share = (k, v) => Math.max(0, Math.min(1.2, (v - SCALE[k][0]) / (SCALE[k][1] - SCALE[k][0])));
  function value(o, brief) {
    const w = brief.weights,
      total = w.rain + w.habitat + w.carbon + w.cost || 1;
    const good =
      (w.rain * share('rain', o.rain) +
        w.habitat * share('habitat', o.habitat) +
        w.carbon * share('carbon', o.carbon) +
        w.cost * (1 - o.cost / 2.4e6)) /
      total;
    return good - Math.max(0, (o.cost - brief.budget) / brief.budget) * 6;
  }
  function start(brief, next) {
    const cover = site.cover.slice();
    (brief.locks || []).forEach((l) => {
      cover[l.i] = l.cover;
    });
    const locked = new Set((brief.locks || []).map((l) => l.i));
    const spots = [...Array(N).keys()]
      .filter((i) => canBuild(i, brief.rules) && !locked.has(i))
      .sort((a, b) => site.toRoad[a] - site.toRoad[b] || next() - 0.5);
    const need = HOMES - cover.filter((c) => c === 'home').length;
    if (spots.length < need) return null;
    spots.slice(0, Math.max(0, need)).forEach((i) => {
      cover[i] = 'home';
    });
    return { cover, locked };
  }
  // Simulated annealing: try a small change, keep it if it helps, and sometimes keep a worse one early on.
  function search(brief, seed, steps = 9000, note) {
    const next = random(seed),
      s = start(brief, next);
    if (!s) return null;
    const { cover, locked } = s,
      free = [...Array(N).keys()].filter(
        (i) => !site.fixed[i] && !locked.has(i) && !(brief.rules.keepWoods && site.cover[i] === 'woods'),
      );
    let now = evaluate(cover),
      v = value(now, brief),
      best = { cover: cover.slice(), outcome: now, value: v };
    for (let k = 0; k < steps; k++) {
      const heat = 0.03 * (1 - k / steps) ** 2 + 1e-5,
        before = [],
        i = free[Math.floor(next() * free.length)];
      const set = (j, c) => {
        before.push([j, cover[j]]);
        cover[j] = c;
      };
      if (cover[i] === 'home') {
        const j = free[Math.floor(next() * free.length)];
        if (cover[j] === 'home' || !canBuild(j, brief.rules)) continue;
        const c = cover[j];
        set(j, 'home');
        set(i, c);
      } else {
        const c =
          next() < 0.5
            ? cover[NEAR[i][Math.floor(next() * NEAR[i].length)]]
            : PLANTED[Math.floor(next() * 4)];
        if (!PLANTED.includes(c)) continue;
        const patch = next() < 0.4 ? [i, ...NEAR[i]] : [i];
        for (const j of patch)
          if (
            cover[j] !== 'home' &&
            !site.fixed[j] &&
            !locked.has(j) &&
            !(brief.rules.keepWoods && site.cover[j] === 'woods')
          )
            set(j, c);
      }
      const o = evaluate(cover),
        u = value(o, brief);
      if (note && k % 60 === 0) note(o);
      if (u >= v || next() < Math.exp((u - v) / heat)) {
        now = o;
        v = u;
        if (u > best.value) best = { cover: cover.slice(), outcome: o, value: u };
      } else
        before.reverse().forEach(([j, c]) => {
          cover[j] = c;
        });
    }
    return best;
  }
  // How often plan A still beats plan B on the brief when the illustrative prices and growth rates are wrong by about 30%.
  function robust(a, others, brief, runs = 300) {
    const next = random(77),
      draw = () =>
        Math.exp(
          (Math.log(1.3) / 1.2816) * Math.sqrt(-2 * Math.log(1 - next())) * Math.cos(2 * Math.PI * next()),
        );
    let wins = 0;
    const costs = [];
    for (let r = 0; r < runs; r++) {
      const f = { lawn: draw(), meadow: draw(), shrub: draw(), woods: draw(), carbon: draw() },
        o = evaluate(a.cover, f),
        mine = value(o, brief);
      costs.push(o.cost);
      if (others.every((b) => value(evaluate(b.cover, f), brief) <= mine)) wins++;
    }
    costs.sort((x, y) => x - y);
    return { share: wins / runs, low: costs[Math.floor(runs * 0.1)], high: costs[Math.floor(runs * 0.9)] };
  }
  // The share of any storm that a plan holds, for storms larger or smaller than the one the search used.
  const held = (cover, rain) => 1 - cover.reduce((n, c) => n + runoff(COVER[c].cn, rain), 0) / (N * rain);
  // Trees and shrubs fill in over time. 0 is planting day and 1 is full size. Illustrative curves.
  const GROWN = { lawn: 1, meadow: 2, shrub: 8, woods: 30 };
  const grown = (kind, year) =>
    GROWN[kind] ? Math.min(1, 0.18 + 0.82 * (1 - Math.exp((-2.2 * year) / GROWN[kind]))) : 1;
  // Carbon taken up by a year, with new planting ramping up as it grows. Existing woods count at the full rate.
  function carbonBy(cover, year) {
    let sum = 0;
    for (let y = 1; y <= year; y++)
      for (let i = 0; i < N; i++)
        sum += COVER[cover[i]].carbon * HA * (cover[i] === site.cover[i] ? 1 : grown(cover[i], y));
    return sum;
  }
  const changes = (a, b) =>
    a.reduce((out, c, i) => {
      if (c !== b[i]) out.push(i);
      return out;
    }, []);
  // Spreadsheet of a plan: area and price by land type.
  function schedule(cover) {
    return Object.entries(COVER).map(([k, c]) => {
      const cells = cover.filter((x) => x === k).length,
        fresh = cover.filter((x, i) => x === k && site.cover[i] !== k).length;
      return {
        kind: c.name,
        hectares: Math.round(cells * HA * 100) / 100,
        added: Math.round(fresh * HA * 100) / 100,
        cost:
          k === 'home'
            ? Math.round(
                cover.reduce(
                  (n, x, i) => n + (x === 'home' ? 9000 + 5200 * site.toRoad[i] + 900 * site.slope[i] : 0),
                  0,
                ),
              )
            : Math.round(fresh * HA * c.cost),
      };
    });
  }
  // Finds the four plans, then the most habitat for each level of spending. `pause` lets a page breathe between steps.
  async function explore(brief, tell = () => {}, pause = async () => {}) {
    const only = (k) => ({ ...brief, weights: { rain: 0, habitat: 0, carbon: 0, cost: 0.6, [k]: 4 } });
    const asks = [
      ['Your brief', brief],
      ['Holds the most rain', only('rain')],
      ['Best for wildlife', only('habitat')],
      ['Lowest cost', { ...brief, weights: { rain: 0, habitat: 0, carbon: 0, cost: 1 } }],
    ];
    const plans = [],
      cloud = [];
    for (const [k, [name, ask]] of asks.entries()) {
      let best = null;
      for (const seed of k === 0 ? [1, 2, 3] : [1]) {
        const found = search(ask, seed, k === 0 ? 12000 : 16000, (o) => {
          cloud.push([o.cost, o.habitat]);
        });
        if (found && (!best || found.value > best.value)) best = found;
      }
      if (!best) return null;
      plans.push({ name, ...best });
      tell(k + 1, asks.length);
      await pause();
    }
    const curve = [];
    for (let budget = 950000; budget < brief.budget; budget += 75000) {
      const q = search({ ...only('habitat'), budget }, 1, 7000);
      if (q && q.outcome.cost <= budget * 1.01) curve.push([q.outcome.cost, q.outcome.habitat]);
      await pause();
    }
    const point = (p) => [p.outcome.cost, p.outcome.habitat];
    const ordered = [point(plans[3]), ...curve, point(plans[2])].sort((a, b) => a[0] - b[0]);
    return { plans, cloud, curve: ordered, trust: robust(plans[0], plans.slice(1), brief) };
  }
  const api = {
    explore,
    held,
    grown,
    carbonBy,
    changes,
    schedule,
    W,
    H,
    N,
    HA,
    HOMES,
    STORM,
    COVER,
    PLANTED,
    site,
    NEAR,
    at,
    xy,
    runoff,
    connected,
    canBuild,
    evaluate,
    value,
    share,
    search,
    robust,
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.Site = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
