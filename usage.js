export function cleanUsage(input) {
  const seen = new Set();
  const quality = { duplicates: 0, normalizedNames: 0, unavailableLatency: 0, unavailableCost: 0 };
  const rows = [];
  for (const raw of input) {
    const service = raw.service.trim().toLowerCase();
    const row = { ...raw, service };
    const key = JSON.stringify([
      row.date, row.service, row.region, row.requests, row.errors, row.p95_ms, row.cost_usd,
    ]);
    if (seen.has(key)) {
      quality.duplicates++;
      continue;
    }
    seen.add(key);
    if (service !== raw.service) quality.normalizedNames++;
    if (!Number.isFinite(row.p95_ms) || row.p95_ms < 0) {
      row.p95_ms = null;
      quality.unavailableLatency++;
    }
    if (!Number.isFinite(row.cost_usd) || row.cost_usd < 0) {
      row.cost_usd = null;
      quality.unavailableCost++;
    }
    rows.push(row);
  }
  return { rows, quality };
}

function totals(rows) {
  let requests = 0;
  let errors = 0;
  let cents = 0;
  let priced = 0;
  for (const row of rows) {
    requests += row.requests;
    errors += row.errors;
    if (row.cost_usd !== null) {
      cents += Math.round(row.cost_usd * 100);
      priced++;
    }
  }
  return { requests, errors, rate: requests ? errors / requests : null,
    cost: priced ? cents / 100 : null, missingCost: rows.length - priced };
}

export function summarize(rows, end) {
  const daysBefore = days => new Date(Date.parse(end) - days * 86400000).toISOString().slice(0, 10);
  const recentStart = daysBefore(6);
  const priorStart = daysBefore(13);
  const services = [...new Set(rows.map(row => row.service))].map(service => {
    const matching = rows.filter(row => row.service === service);
    const recent = matching.filter(row => row.date >= recentStart && row.date <= end);
    const prior = matching.filter(row => row.date >= priorStart && row.date < recentStart);
    const recentRate = totals(recent).rate;
    const priorRate = totals(prior).rate;
    const comparable = [recent, prior].every(window => new Set(window.map(row => row.date)).size === 7);
    const delta = comparable && recentRate !== null && priorRate !== null ? recentRate - priorRate : null;
    const dailyP95 = matching.map(row => row.p95_ms).filter(value => value !== null);
    return { service, ...totals(matching), recentRate, priorRate, delta,
      peakDailyP95: dailyP95.length ? Math.max(...dailyP95) : null };
  }).sort((a, b) => b.errors - a.errors || a.service.localeCompare(b.service));
  const alert = services.filter(service => service.delta >= 0.002)
    .sort((a, b) => b.delta - a.delta)[0] ?? null;
  return { totals: totals(rows), services, alert };
}
