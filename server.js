import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { cleanUsage, summarize } from './usage.js';

const { rows, quality } = cleanUsage(JSON.parse(await readFile(new URL('./data/service-usage.json', import.meta.url))));
const services = [...new Set(rows.map(row => row.service))].sort();
const dates = rows.map(row => row.date).sort();
const bounds = { start: dates[0], end: dates.at(-1) };
const assets = new Map(await Promise.all([
  ['/', 'index.html', 'text/html'],
  ['/app.js', 'app.js', 'text/javascript'],
  ['/style.css', 'style.css', 'text/css'],
].map(async ([route, file, type]) => [route, {
  type: type + '; charset=utf-8',
  body: await readFile(new URL('./public/' + file, import.meta.url)),
}])));

function validDate(date) {
  const parsed = new Date(date);
  return /^\d{4}-\d{2}-\d{2}$/.test(date) && Number.isFinite(+parsed)
    && parsed.toISOString().slice(0, 10) === date;
}

function send(response, status, type, body) {
  response.writeHead(status, { 'Content-Type': type, 'X-Content-Type-Options': 'nosniff' });
  response.end(body);
}

createServer((request, response) => {
  const url = new URL(request.url, 'http://localhost');
  const json = (status, body) => send(response, status, 'application/json', JSON.stringify(body));
  if (request.method !== 'GET') return json(405, { error: 'Use GET for this endpoint.' });
  if (url.pathname === '/api/usage') {
    const { searchParams } = url;
    const start = searchParams.get('start') ?? bounds.start;
    const end = searchParams.get('end') ?? bounds.end;
    const service = searchParams.get('service') ?? '';
    const search = (searchParams.get('q') ?? '').trim().toLowerCase();
    if (!validDate(start) || !validDate(end) || start > end || start < bounds.start || end > bounds.end) {
      return json(400, { error: 'Choose an ordered date range within the dataset.' });
    }
    if (service && !services.includes(service)) return json(400, { error: 'Unknown service.' });
    const filtered = rows.filter(row => row.date >= start && row.date <= end
      && (!service || row.service === service)
      && (row.service.includes(search) || row.region.includes(search)));
    return json(200, {
      bounds, availableServices: services, quality, range: { start, end }, rows: filtered,
      ...summarize(filtered, end),
    });
  }
  const asset = assets.get(url.pathname);
  if (asset) return send(response, 200, asset.type, asset.body);
  return json(404, { error: 'Page not found.' });
}).listen(Number(process.env.PORT ?? 3000), () => {
  console.log('Service Pulse is running on port ' + (process.env.PORT ?? 3000));
});
