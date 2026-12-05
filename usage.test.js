import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { cleanUsage, summarize } from './usage.js';

const source = JSON.parse(readFileSync(new URL('./data/service-usage.json', import.meta.url)));

test('deduplicates exact records and retains valid measures on incomplete rows', () => {
  const { rows, quality } = cleanUsage(source);
  assert.equal(rows.length, 240);
  assert.equal(new Set(rows.map(row => row.service)).size, 8);
  assert.deepEqual(quality, {
    duplicates: 1, normalizedNames: 1, unavailableLatency: 2, unavailableCost: 1,
  });
  assert.equal(rows.filter(row => row.date === '2026-10-19' && row.service === 'payments-api').length, 2);
  const search = rows.find(row => row.date === '2026-10-09' && row.service === 'search');
  assert.equal(search.cost_usd, null);
  assert.equal(search.errors, 1695);
  const media = rows.find(row => row.date === '2026-10-05' && row.service === 'media-resize');
  assert.equal(media.p95_ms, null);
  assert.equal(media.cost_usd, 76.88);
});

test('weights rates by requests and requires two complete weeks for a trend', () => {
  const { rows } = cleanUsage(source);
  const summary = summarize(rows, '2026-10-30');
  assert.equal(summary.totals.rate, 168255 / 44817354);
  assert.equal(summary.totals.cost, 16860.28);
  assert.equal(summary.alert.service, 'search');
  assert.ok(summary.alert.delta > 0.018 && summary.alert.delta < 0.019);
  assert.equal(summary.services.find(row => row.service === 'web-gateway').delta, null);
  const oneWeek = rows.filter(row => row.date >= '2026-10-24');
  assert.equal(summarize(oneWeek, '2026-10-30').alert, null);
});
