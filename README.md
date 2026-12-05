# Service Pulse

A morning operations dashboard for the SafeAI service-usage dataset. It shows request volume, request-weighted error rate, and recorded cost. The service table ranks services by failed request count. Filter by service or date, or search by service or region.

## Run locally

With Node.js 20 or later, run `npm start` and open http://localhost:3000. No dependencies to install. Run `npm test` for the two data-handling tests.

The browser calls `GET /api/usage`. Optional query parameters are `service`, `start`, `end`, and `q`. Dates use inclusive YYYY-MM-DD bounds. The endpoint returns cleaned rows, totals, per-service metrics, and any alert for the selection.

## Data decisions

- Kept the supplied dataset unchanged in `data/service-usage.json`. The API removes the exact Oct 12 payments duplicate and normalizes service names.
- On Oct 19, the mixed-case payments row has a different payload from the other payments row and there is no web-gateway row. Both records count under payments as reported. The data alone cannot verify a reassignment, so the payments totals for that day should be interpreted with care. The gateway trend requires both weeks to have all seven days.
- Two missing latency values and one negative cost are treated as unavailable for those metrics. The request and error counts still contribute. The cost card counts excluded records so the reported total can be read as partial.
- Error rate is total failures divided by total requests. Peak daily p95 is the maximum reported p95 among matching records. Daily percentile summaries do not provide enough information to calculate a true range-wide percentile.
- The alert selects the largest error-rate increase of at least 0.20 percentage points across the two full seven-day periods ending on the selected end date. In the default view, search rises from 0.84% to 2.70%.

## With more time

I’d add a daily error-rate chart with request counts for the selected service, so an operator could tell whether an alert reflects a single spike or a sustained increase.
