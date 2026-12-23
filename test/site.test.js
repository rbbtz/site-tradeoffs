const test = require('node:test');
const assert = require('node:assert/strict');
const S = require('../src/site.js');
const brief = (weights = {}, more = {}) => ({
  weights: { rain: 1, habitat: 1, carbon: 1, cost: 1, ...weights },
  budget: 1.5e6,
  rules: { buffer: true, keepWoods: true },
  locks: [],
  ...more,
});
test('runoff matches the USDA TR-55 worked relationship', () => {
  assert.ok(Math.abs(S.runoff(100) - 75) < 1e-9);
  const s = 25400 / 80 - 254;
  assert.ok(Math.abs(S.runoff(80) - (75 - 0.2 * s) ** 2 / (75 + 0.8 * s)) < 1e-9);
  assert.equal(S.runoff(30, 20), 0);
});
test('one large habitat counts for more than the same area in pieces', () => {
  const a = Array(S.N).fill('lawn'),
    b = a.slice();
  for (let i = 0; i < 10; i++) {
    a[i] = 'woods';
    b[i * 2] = 'woods';
  }
  assert.ok(Math.abs(S.connected(a) - 10 * S.connected(b)) < 1e-9);
});
test('a plan keeps every promise in the brief', () => {
  const lock = { i: S.at(15, 5), cover: 'meadow' },
    p = S.search(brief({}, { locks: [lock] }), 1, 3000);
  assert.equal(p.cover.filter((c) => c === 'home').length, S.HOMES);
  assert.equal(p.cover[lock.i], 'meadow');
  p.cover.forEach((c, i) => {
    if (c === 'home') {
      assert.ok(S.site.toWater[i] > 2);
      assert.ok(S.site.slope[i] <= 15);
    }
    if (S.site.cover[i] === 'woods') assert.equal(c, 'woods');
    if (S.site.fixed[i]) assert.equal(c, S.site.cover[i]);
  });
  assert.ok(p.outcome.cost <= 1.5e6 * 1.02);
});
test('priorities change the plan in the direction asked', () => {
  const h = S.search(brief({ habitat: 3, cost: 0 }), 2, 4000),
    c = S.search(brief({ cost: 3, habitat: 0, carbon: 0, rain: 0 }), 2, 4000);
  assert.ok(h.outcome.habitat > c.outcome.habitat * 1.5);
  assert.ok(c.outcome.cost < h.outcome.cost);
});
test('the search beats 300 random plantings around the same homes', () => {
  const b = brief(),
    p = S.search(b, 3, 6000);
  let best = -Infinity;
  for (let r = 0; r < 300; r++) {
    const c = p.cover.map((x, i) =>
      S.site.fixed[i] || x === 'home' || S.site.cover[i] === 'woods' ? x : S.PLANTED[(i * 7 + r * 13) % 4],
    );
    best = Math.max(best, S.value(S.evaluate(c), b));
  }
  assert.ok(p.value > best);
});
test('the same brief gives the same plan', () =>
  assert.deepEqual(S.search(brief(), 5, 1500).cover, S.search(brief(), 5, 1500).cover));
test('the held share at the test storm matches the score, and falls as storms grow', () => {
  const c = S.site.cover;
  assert.ok(Math.abs(S.held(c, S.STORM) * S.STORM - S.evaluate(c).rain) < 1e-9);
  assert.ok(S.held(c, 30) > S.held(c, 75) && S.held(c, 75) > S.held(c, 140));
});
test('the schedule adds up to the site and to the price', () => {
  const p = S.search(
      {
        weights: { rain: 2, habitat: 2, carbon: 2, cost: 1 },
        budget: 1400000,
        rules: { buffer: true, keepWoods: true },
        locks: [],
      },
      1,
      2000,
    ),
    s = S.schedule(p.cover);
  assert.ok(Math.abs(s.reduce((n, r) => n + r.hectares, 0) - 24) < 1e-6);
  assert.ok(Math.abs(s.reduce((n, r) => n + r.cost, 0) - p.outcome.cost) < 5);
});
test('carbon grows every year and new woods lag old ones', () => {
  const old = S.site.cover,
    fresh = old.slice();
  const i = old.indexOf('lawn');
  fresh[i] = 'woods';
  assert.ok(S.carbonBy(old, 10) > S.carbonBy(old, 5));
  assert.ok(S.carbonBy(fresh, 1) - S.carbonBy(old, 1) < (9 - 1) * S.HA);
  assert.ok(S.grown('woods', 40) > S.grown('woods', 5));
});
