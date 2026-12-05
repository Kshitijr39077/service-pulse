const form = document.querySelector('#filters');
const { service, start, end, q } = form.elements;
const get = id => document.getElementById(id);
const number = new Intl.NumberFormat('en-US');
const money = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });
const date = new Intl.DateTimeFormat('en-US', { dateStyle: 'medium', timeZone: 'UTC' });
const percent = value => value === null ? '—' : (value * 100).toFixed(2) + '%';
const cost = value => value === null ? '—' : money.format(value);
function points(value) {
  if (value === null) return '—';
  const rounded = Number((value * 100).toFixed(2));
  return (rounded > 0 ? '+' : '') + rounded.toFixed(2) + ' pp';
}
let bounds;
let activeRequest;

function render(data) {
  if (!bounds) {
    bounds = data.bounds;
    for (const input of [start, end]) {
      input.min = bounds.start;
      input.max = bounds.end;
    }
    start.value = bounds.start;
    end.value = bounds.end;
    for (const name of data.availableServices) service.add(new Option(name, name));
  }
  get('period').textContent = [data.range.start, data.range.end].map(day => date.format(new Date(day))).join(' – ');
  const { totals, alert, quality } = data;
  get('requests').textContent = number.format(totals.requests);
  get('rate').textContent = percent(totals.rate);
  get('errors').textContent = number.format(totals.errors) + ' failed requests';
  get('cost').textContent = cost(totals.cost);
  get('cost-note').textContent = totals.missingCost
    ? totals.missingCost + (totals.missingCost === 1 ? ' record' : ' records') + ' with unavailable cost'
    : 'Sum of reported USD costs';
  get('alert').hidden = !alert;
  if (alert) {
    const title = document.createElement('strong');
    title.textContent = 'Investigate ' + alert.service;
    const description = document.createElement('p');
    description.textContent = 'Error rate rose from ' + percent(alert.priorRate) + ' to '
      + percent(alert.recentRate) + ' (' + points(alert.delta) + ') over the latest week.';
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'secondary';
    button.textContent = 'View service';
    button.addEventListener('click', () => {
      service.value = alert.service;
      form.requestSubmit();
    });
    get('alert').replaceChildren(title, description, button);
  }
  get('services').replaceChildren(...data.services.map(row => {
    const tr = document.createElement('tr');
    const name = document.createElement('th');
    name.scope = 'row';
    name.textContent = row.service;
    tr.append(name);
    const values = [number.format(row.requests), number.format(row.errors), percent(row.rate),
      points(row.delta), row.peakDailyP95 === null ? '—' : number.format(row.peakDailyP95) + ' ms', cost(row.cost)];
    for (const value of values) tr.insertCell().textContent = value;
    if (row.delta >= 0.002) tr.cells[4].classList.add('rising');
    return tr;
  }));
  get('quality').textContent = 'Across the source dataset, removed ' + quality.duplicates
    + ' duplicate record, normalized ' + quality.normalizedNames + ' service name, and excluded '
    + quality.unavailableLatency + ' missing latency values and ' + quality.unavailableCost
    + ' negative cost from their respective metrics. On Oct 19, two distinct rows report payments-api '
    + 'and no row reports web-gateway. Both payments rows are included under their reported service.';
  get('status').textContent = data.rows.length ? '' : 'No records match these filters.';
  get('results').hidden = !data.rows.length;
}

async function load(params = new URLSearchParams()) {
  activeRequest?.abort();
  const request = new AbortController();
  activeRequest = request;
  get('results').hidden = true;
  get('period').textContent = '';
  get('status').textContent = 'Loading service data…';
  try {
    const response = await fetch('/api/usage?' + params, { signal: request.signal });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error);
    if (!request.signal.aborted) render(data);
  } catch (error) {
    if (!request.signal.aborted) get('status').textContent = error.message || 'Could not load service data.';
  }
}

form.addEventListener('submit', event => {
  event.preventDefault();
  load(new URLSearchParams(new FormData(form)));
});
service.addEventListener('change', () => form.requestSubmit());
get('reset').addEventListener('click', () => {
  if (!bounds) return load();
  service.value = '';
  q.value = '';
  start.value = bounds.start;
  end.value = bounds.end;
  load();
});
load();
