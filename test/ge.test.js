import { test } from 'node:test';
import assert from 'node:assert/strict';
import { geTax, hourMid, buildMarket, liquid, movers, marketIndex, topTrades, volatility, ideas } from '../lib/ge.js';

const NOW = 1_800_000_000;

test('geTax: 2%, rounded down, capped at 5M, free under 50 gp and for bonds', () => {
  assert.equal(geTax(49), 0);
  assert.equal(geTax(50), 1);
  assert.equal(geTax(1_234), 24);
  assert.equal(geTax(100_000_000), 2_000_000);
  assert.equal(geTax(1_000_000_000), 5_000_000);
  assert.equal(geTax(8_000_000, 13190), 0);
});

test('hourMid averages both sides or uses the one that traded', () => {
  assert.equal(hourMid({ avgHighPrice: 110, avgLowPrice: 90 }), 100);
  assert.equal(hourMid({ avgHighPrice: null, avgLowPrice: 90 }), 90);
  assert.equal(hourMid(null), null);
});

const hour = (p, v) => ({ avgHighPrice: p * 1.01, avgLowPrice: p * 0.99, highPriceVolume: v, lowPriceVolume: v });
const data = {
  mapping: [
    { id: 1, name: 'Whip', limit: 70, highalch: 72000 },
    { id: 2, name: 'Nature rune', limit: 18000, highalch: 108 },
    { id: 3, name: 'Rare thing', limit: 8, highalch: 1 },
    { id: 4, name: 'Never traded', limit: 1 },
    { id: 5, name: 'Dipper', limit: 100 },
  ],
  latest: {
    1: { high: 1_620_000, highTime: NOW - 60, low: 1_560_000, lowTime: NOW - 120 },
    2: { high: 200, highTime: NOW - 10, low: 196, lowTime: NOW - 20 },
    3: { high: 900_000_000, highTime: NOW - 600, low: 880_000_000, lowTime: NOW - 7200 },
    5: { high: 1_000_000, highTime: NOW - 60, low: 960_000, lowTime: NOW - 60 },
  },
  hourNow: { 1: hour(1_600_000, 50), 2: hour(200, 50_000), 3: hour(890_000_000, 1), 5: hour(980_000, 40) },
  hour24: { 1: hour(1_500_000, 40), 2: hour(210, 40_000), 3: hour(800_000_000, 1), 5: hour(900_000, 40) },
  hour7d: { 1: hour(1_600_000, 40), 2: hour(200, 40_000), 3: hour(890_000_000, 1), 5: hour(1_200_000, 40) },
};

test('buildMarket works out price, change, volume and margin after tax', () => {
  const m = buildMarket(data, { nowSec: NOW });
  assert.equal(m.length, 4); // never-traded item left out
  const whip = m.find((r) => r.id === 1);
  assert.equal(whip.price, 1_600_000);
  assert.equal(whip.volume, 100);
  assert.ok(Math.abs(whip.change24 - 1 / 15) < 1e-9);
  assert.equal(whip.margin, 1_620_000 - 32_400 - 1_560_000);
});

test('movers only rank liquid items, split into gainers and losers', () => {
  const m = buildMarket(data, { nowSec: NOW });
  assert.deepEqual(liquid(m).map((r) => r.id).sort(), [1, 2, 5]);
  const { up, down } = movers(m, 'change24');
  assert.deepEqual(up.map((r) => r.id), [5, 1]);
  assert.deepEqual(down.map((r) => r.id), [2]);
});

test('marketIndex weights change by gp traded', () => {
  const idx = marketIndex(buildMarket(data, { nowSec: NOW }), 'change24');
  assert.ok(idx.change > 0);
  assert.equal(idx.up + idx.down + idx.flat, idx.items);
});

test('topTrades only counts trades in the last hour', () => {
  const { highs, lows } = topTrades(buildMarket(data, { nowSec: NOW }), 3, { nowSec: NOW });
  assert.equal(highs[0].id, 3);
  assert.ok(!lows.some((r) => r.id === 3)); // its last sell was 2 hours ago
});

test('volatility is the daily-scaled spread of hourly returns', () => {
  const flat = Array.from({ length: 48 }, (_, i) => ({ timestamp: i * 3600, avgHighPrice: 100, avgLowPrice: 100 }));
  assert.equal(volatility(flat).daily, 0);
  const zig = flat.map((p, i) => ({ ...p, avgHighPrice: i % 2 ? 110 : 100, avgLowPrice: i % 2 ? 110 : 100 }));
  const v = volatility(zig);
  assert.ok(v.daily > 0.3 && v.low === 100 && v.high === 110);
  assert.equal(volatility(flat.slice(0, 5)), null);
});

test('ideas: flips need a fresh, real margin; dips are down on the week and turning up', () => {
  const m = buildMarket(data, { nowSec: NOW });
  const { flips, dips } = ideas(m, { nowSec: NOW });
  assert.deepEqual(flips.map((r) => r.id), [1, 5]); // nature runes' margin is lost to tax
  assert.ok(flips[0].profit > 0 && flips[0].qty <= 70);
  assert.deepEqual(dips.map((r) => r.id), [5]);
});
