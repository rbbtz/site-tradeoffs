# Site Trade-offs

**You want homes, wildlife, less flooding and a low price. What do you give up for each?**

[Open the live page](https://rbbtz.github.io/site-tradeoffs/)

[![Test](https://github.com/rbbtz/site-tradeoffs/actions/workflows/test.yml/badge.svg)](https://github.com/rbbtz/site-tradeoffs/actions/workflows/test.yml)

![A raised drawing of 24 hectares with woods, meadow, homes and a stream](docs/screenshot.png)

The site is invented. Prices and growth rates are rough placeholders. Use it to compare plans and not to budget one.

## The problem

Software can now generate thousands of plans for a piece of land. The person who has to choose is often not an engineer. A list of a thousand scores does not help them, and a single "best" plan hides the choice that was made for them.

This is a prototype of the part in between: the page where someone says what they want, sees what it costs and decides how far to trust the answer.

## Who it is for

**Primary user:** a landowner or project lead who has goals and a budget and does not write code.

**Job to be done:** let me say what matters and what cannot change, then show me a few real choices and what I lose with each.

## What it does

| Feature | Why it is there |
|---|---|
| Goals in words, from "Ignore" to "Most of all" | People can say what matters. Few can say 0.35 |
| Limits kept apart from goals | "Keep every tree" is a rule, and it should never be traded away quietly |
| Click the map to fix a spot | People know things about a place that the model does not |
| Four plans to compare | Enough to see a real difference and few enough to discuss |
| What more habitat costs | Shows where extra money stops buying much |
| What you give up | States the loss for the chosen plan against the best of the four |
| How far to trust it | Repeats the comparison with prices and growth rates shifted by about 30% |
| Raised view that turns | A slope and a line of trees are easier to judge from the side than from above |
| Year slider | Shows planting day beside year forty, when the trees have grown |
| Storm slider | Tests the plan on storms it was not designed for |
| Only what changes | Fades everything that stays the same |
| Kept plans | Shows what a change to the brief bought |
| Drawing and schedule to download | A meeting needs a picture and a price list |

With the opening settings, the chosen plan stays ahead in 56% of those repeats. The page says that is close, and that the runner-up deserves a hard look. A tool that hid this would be easier to believe and less useful.

## How it works

The land is a 30 by 20 grid covering 24 hectares. A search called simulated annealing starts with a plan, makes small changes and keeps the ones that help. It allows some bad changes early so it does not get stuck.

| Measure | Method | Basis |
|---|---|---|
| Rain held on site | Curve number method, 75 mm storm | Published by the USDA |
| Connected habitat | Effective mesh size | Jaeger, 2000 |
| Carbon | Yearly rate per land type | My placeholders |
| Cost | Price per land type and home | My placeholders |

## How the design works

The land is an axonometric drawing in flat color, the way Bauhaus architects showed rooms and buildings: green ground, pale land, flat coral roofs. Colors carry meaning, so the legend and the brush use the same ones. The raised view is drawn from the same grid the search uses, which means that every tree and house on screen is one the model counted.

The colors come from one set in _A Dictionary of Color Combinations_, which Sanzo Wada began in the 1930s. Every project of mine uses the same set.

## Limits

- Real sites need soil tests, a survey and local rules.
- The search finds good plans. It does not prove that they are the best ones.
- It is a grid, so it cannot draw a curved path or a building.
- Not tested with users yet. I would ask people to pick a plan and then explain the loss they accepted. If they cannot, the page has failed.

## Related

[Living Systems](https://github.com/rbbtz/living-systems) has nine smaller studies on land, material and growth. One of them, The Loophole, shows a plan that earns a perfect score and still fails.

## Run it

Open `index.html` in a browser. There is nothing to install.

```
git clone https://github.com/rbbtz/site-tradeoffs
cd site-tradeoffs
npm test
```

## Quality checks

GitHub Actions runs these on every change:

| Check | Tool |
|---|---|
| Code style and common mistakes | [Biome](https://biomejs.dev) |
| Calculations | Node's built-in test runner |
| Every page in a real browser, at desktop and phone size | [Playwright](https://playwright.dev) |
| Accessibility rules, WCAG 2.1 AA | [axe](https://github.com/dequelabs/axe-core) |

The plan search runs in a Web Worker, so the page never freezes while it works.

```
npm install
npm run lint
npm test
npm run e2e
```

## About

I'm [Rob Betz](https://github.com/rbbtz), a product manager in Brooklyn. I studied painting and art history before I moved into product work.

MIT license.
