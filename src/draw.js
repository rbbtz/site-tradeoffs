/* Two drawings of the same plan: flat, for editing, and raised, for understanding. Both use the same land types and symbols. */
(() => {
  const S = window.Site,
    { W, H, N } = S;
  const INK = {
    lawn: ['#dfe8c8', '#c5d1a8'],
    meadow: ['#ecd078', '#cfae4c'],
    shrub: ['#a9bf78', '#87a055'],
    woods: ['#6f9a72', '#4e7a55'],
    home: ['#f2eee6', '#d8d1c4'],
    road: ['#8b9096', '#6d7278'],
    water: ['#7fb6d6', '#5b97ba'],
  };
  const noise = (i, k) => {
    const s = Math.sin(i * 127.1 + k * 311.7) * 43758.5453;
    return s - Math.floor(s);
  };
  const low = Math.min(...S.site.height),
    LIFT = 7.2;

  // turn is 0 to 3 quarter turns. Returns screen position for a point on the land.
  function view(canvas, turn, zoom = 1) {
    const flip = turn % 2,
      across = flip ? H : W,
      deep = flip ? W : H,
      u =
        Math.min(canvas.width / ((across + deep) * 0.88), canvas.height / ((across + deep) * 0.47 + 6)) *
        zoom,
      ax = 0.866 * u,
      ay = 0.46 * u,
      ox = canvas.width / 2 - ((across - deep) * ax) / 2,
      oy = canvas.height / 2 - ((across + deep) * ay) / 2 + 2.2 * u;
    const spin = (x, y) =>
      turn === 0 ? [x, y] : turn === 1 ? [H - y, x] : turn === 2 ? [W - x, H - y] : [y, W - x];
    const back = (a, b) =>
      turn === 0 ? [a, b] : turn === 1 ? [b, H - a] : turn === 2 ? [W - a, H - b] : [W - b, a];
    return {
      u,
      at(x, y, z) {
        const [a, b] = spin(x, y);
        return [ox + (a - b) * ax, oy + (a + b) * ay - ((z - low) * u) / LIFT];
      },
      pick(px, py) {
        let best = null;
        for (let i = 0; i < N; i++) {
          const [x, y] = S.xy(i),
            [sx, sy] = this.at(x + 0.5, y + 0.5, S.site.height[i]),
            d = Math.hypot((px - sx) / 1.6, py - sy);
          if (!best || d < best.d) best = { i, d };
        }
        return best && best.d < u ? best.i : null;
      },
      back,
      spin,
      across,
      deep,
    };
  }
  const corner = (() => {
    const out = [];
    for (let y = 0; y <= H; y++)
      for (let x = 0; x <= W; x++) {
        const near = [];
        for (const [a, b] of [
          [x - 1, y - 1],
          [x, y - 1],
          [x - 1, y],
          [x, y],
        ])
          if (a >= 0 && b >= 0 && a < W && b < H) near.push(S.site.height[S.at(a, b)]);
        out.push(near.reduce((m, v) => m + v, 0) / near.length);
      }
    return (x, y) => out[y * (W + 1) + x];
  })();

  function raised(canvas, cover, o) {
    const g = canvas.getContext('2d'),
      v = view(canvas, o.turn),
      u = v.u;
    g.clearRect(0, 0, canvas.width, canvas.height);
    g.lineJoin = 'round';
    const poly = (pts, fill, stroke) => {
      g.beginPath();
      pts.forEach((p, k) => (k ? g.lineTo(...p) : g.moveTo(...p)));
      g.closePath();
      if (fill) {
        g.fillStyle = fill;
        g.fill();
      }
      if (stroke) {
        g.strokeStyle = stroke;
        g.stroke();
      }
    };
    // The cut faces of the block, like a model sitting on a table.
    const floor = low - 5,
      edge = (list, fill) => {
        const top = list.map(([x, y]) => v.at(x, y, corner(x, y))),
          base = list.map(([x, y]) => v.at(x, y, floor)).reverse();
        poly([...top, ...base], fill);
      };
    const cells = [...Array(N).keys()].sort((a, b) => {
      const [ax, ay] = v.spin(...S.xy(a).map((q) => q + 0.5)),
        [bx, by] = v.spin(...S.xy(b).map((q) => q + 0.5));
      return ax + ay - bx - by;
    });
    const old = o.compare,
      tall = [];
    g.lineWidth = 0.7;
    cells.forEach((i) => {
      const [x, y] = S.xy(i),
        k = cover[i],
        q = [
          [x, y],
          [x + 1, y],
          [x + 1, y + 1],
          [x, y + 1],
        ].map(([a, b]) => v.at(a, b, corner(a, b) - (k === 'water' ? 0.8 : 0))),
        east = corner(x + 1, y) + corner(x + 1, y + 1) - corner(x, y) - corner(x, y + 1),
        shade = Math.max(-0.16, Math.min(0.16, east * 0.07 * (o.turn < 2 ? 1 : -1)));
      const dim = old && old[i] === k;
      poly(q, dim ? '#eef0ef' : INK[k][0]);
      poly(
        q,
        shade > 0 ? `rgba(255,255,255,${shade})` : `rgba(20,36,46,${-shade})`,
        dim ? '#dfe3e2' : INK[k][0],
      );
      if (!dim) tall.push(i);
    });
    // Contours every 2 m.
    g.strokeStyle = 'rgba(24,42,52,.2)';
    g.lineWidth = 1;
    for (let l = Math.ceil(low / 2) * 2; l < 50; l += 2)
      for (let y = 0; y < H; y++)
        for (let x = 0; x < W; x++) {
          const q = [
              [x, y],
              [x + 1, y],
              [x + 1, y + 1],
              [x, y + 1],
            ],
            p = [];
          for (let e = 0; e < 4; e++) {
            const a = q[e],
              b = q[(e + 1) % 4],
              c = corner(...a) - l,
              d = corner(...b) - l;
            if (c < 0 !== d < 0) {
              const t = c / (c - d);
              p.push(v.at(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, l));
            }
          }
          if (p.length >= 2) {
            g.beginPath();
            g.moveTo(...p[0]);
            g.lineTo(...p[1]);
            g.stroke();
          }
        }
    const ring = (n, f) => Array.from({ length: n + 1 }, (_, k) => f(k)),
      sides = {
        s: ring(W, (k) => [k, H]),
        n: ring(W, (k) => [k, 0]),
        e: ring(H, (k) => [W, k]),
        w: ring(H, (k) => [0, k]),
      },
      front = [
        ['s', 'e'],
        ['e', 'n'],
        ['n', 'w'],
        ['w', 's'],
      ][o.turn];
    edge(sides[front[0]], '#b7aa98');
    edge(sides[front[1]], '#a09381');
    // Plants and houses, back to front.
    tall.forEach((i) => {
      const [x, y] = S.xy(i),
        k = cover[i],
        z = S.site.height[i],
        size = cover[i] === S.site.cover[i] && k === 'woods' ? 1 : S.grown(k, o.year);
      if (k === 'woods')
        for (let t = 0; t < 3; t++) {
          const [a, b] = v.at(x + 0.2 + noise(i, t) * 0.6, y + 0.2 + noise(i, t + 9) * 0.6, z),
            r = u * (0.3 + 0.14 * noise(i, t + 5)) * (0.3 + 0.7 * size),
            up = u * 0.95 * size;
          g.strokeStyle = '#5b4a3a';
          g.lineWidth = Math.max(1, u * 0.07);
          g.beginPath();
          g.moveTo(a, b);
          g.lineTo(a, b - up);
          g.stroke();
          g.fillStyle = ['#3f7450', '#4f8659', '#376647'][t];
          g.beginPath();
          g.ellipse(a, b - up - r * 0.35, r, r * 1.12, 0, 0, 7);
          g.fill();
          g.fillStyle = 'rgba(255,255,255,.16)';
          g.beginPath();
          g.ellipse(a - r * 0.28, b - up - r * 0.65, r * 0.5, r * 0.55, 0, 0, 7);
          g.fill();
        }
      if (k === 'shrub')
        for (let t = 0; t < 4; t++) {
          const [a, b] = v.at(x + 0.15 + noise(i, t) * 0.7, y + 0.15 + noise(i, t + 9) * 0.7, z),
            r = u * 0.19 * (0.4 + 0.6 * size);
          g.fillStyle = t % 2 ? '#7f9a4c' : '#6d8a41';
          g.beginPath();
          g.arc(a, b - r * 0.7, r, 0, 7);
          g.fill();
        }
      if (k === 'meadow') {
        g.lineWidth = 1.3;
        for (let t = 0; t < 4; t++) {
          const [a, b] = v.at(x + 0.1 + noise(i, t) * 0.8, y + 0.1 + noise(i, t + 9) * 0.8, z);
          g.strokeStyle = t % 2 ? '#b8923a' : '#a5822f';
          g.beginPath();
          g.moveTo(a, b);
          g.lineTo(a + u * 0.05, b - u * 0.26 * size);
          g.stroke();
        }
      }
      if (k === 'home') {
        const f = 0.2,
          e = 0.8,
          tall_ = 3.6,
          m = 5.8,
          P = (a, b, c) => v.at(x + a, y + b, z + c);
        g.lineWidth = 0.8;
        const front_ =
          o.turn === 0
            ? [
                [f, e],
                [e, e],
                [e, f],
              ]
            : o.turn === 1
              ? [
                  [e, e],
                  [e, f],
                  [f, f],
                ]
              : o.turn === 2
                ? [
                    [e, f],
                    [f, f],
                    [f, e],
                  ]
                : [
                    [f, f],
                    [f, e],
                    [e, e],
                  ];
        const [A, B, C] = front_;
        poly([P(...A, 0), P(...B, 0), P(...B, tall_), P(...A, tall_)], '#fbf8f2', '#8a8378');
        poly([P(...B, 0), P(...C, 0), P(...C, tall_), P(...B, tall_)], '#ddd6c9', '#8a8378');
        const D = [A[0] + C[0] - B[0], A[1] + C[1] - B[1]],
          r1 = [(A[0] + D[0]) / 2, (A[1] + D[1]) / 2],
          r2 = [(B[0] + C[0]) / 2, (B[1] + C[1]) / 2];
        poly([P(...B, tall_), P(...C, tall_), P(...r2, m)], '#ddd6c9', '#8a8378');
        poly([P(...D, tall_), P(...C, tall_), P(...r2, m), P(...r1, m)], '#a8452f', '#7c3222');
        poly([P(...A, tall_), P(...B, tall_), P(...r2, m), P(...r1, m)], '#c9593d', '#7c3222');
      }
    });
    g.lineWidth = 3;
    o.locks.forEach((l) => {
      const [x, y] = S.xy(l.i);
      poly(
        [
          [x, y],
          [x + 1, y],
          [x + 1, y + 1],
          [x, y + 1],
        ].map(([a, b]) => v.at(a, b, corner(a, b))),
        null,
        '#12303e',
      );
    });
    return v;
  }
  function flat(canvas, cover, o = {}) {
    const g = canvas.getContext('2d'),
      c = canvas.width / W;
    g.clearRect(0, 0, canvas.width, canvas.height);
    for (let i = 0; i < N; i++) {
      const [x, y] = S.xy(i),
        k = cover[i],
        X = x * c,
        Y = y * c,
        dim = o.compare && o.compare[i] === k;
      g.fillStyle = dim ? '#eef0ef' : INK[k][0];
      g.fillRect(X, Y, c + 0.5, c + 0.5);
      if (!o.detail || dim) continue;
      if (k === 'woods')
        for (let t = 0; t < 3; t++) {
          const a = X + noise(i, t) * c,
            b = Y + noise(i, t + 9) * c,
            r = c * 0.33;
          g.fillStyle = 'rgba(63,116,80,.75)';
          g.beginPath();
          g.arc(a, b, r, 0, 7);
          g.fill();
          g.strokeStyle = '#2c5a3c';
          g.lineWidth = 1;
          g.stroke();
          g.fillStyle = '#2c5a3c';
          g.fillRect(a - 1, b - 1, 2, 2);
        }
      if (k === 'shrub')
        for (let t = 0; t < 4; t++) {
          g.strokeStyle = '#5f7a35';
          g.lineWidth = 1.2;
          g.beginPath();
          g.arc(X + noise(i, t) * c, Y + noise(i, t + 9) * c, c * 0.12, 0, 7);
          g.stroke();
        }
      if (k === 'meadow') {
        g.strokeStyle = '#b08d38';
        g.lineWidth = 1.2;
        for (let t = 0; t < 3; t++) {
          const a = X + noise(i, t) * c,
            b = Y + (0.3 + noise(i, t + 9) * 0.7) * c;
          g.beginPath();
          g.moveTo(a - 3, b - 6);
          g.lineTo(a, b);
          g.lineTo(a + 3, b - 6);
          g.stroke();
        }
      }
      if (k === 'home') {
        g.fillStyle = '#c9593d';
        g.fillRect(X + c * 0.2, Y + c * 0.24, c * 0.6, c * 0.52);
        g.strokeStyle = '#7c3222';
        g.lineWidth = 1.2;
        g.strokeRect(X + c * 0.2, Y + c * 0.24, c * 0.6, c * 0.52);
        g.beginPath();
        g.moveTo(X + c * 0.2, Y + c * 0.5);
        g.lineTo(X + c * 0.8, Y + c * 0.5);
        g.stroke();
      }
    }
    if (o.detail) {
      g.lineWidth = 3;
      g.strokeStyle = '#12303e';
      (o.locks || []).forEach((l) => {
        const [x, y] = S.xy(l.i);
        g.strokeRect(x * c + 2, y * c + 2, c - 4, c - 4);
      });
    }
  }
  window.Draw = { raised, flat, INK, view };
})();
