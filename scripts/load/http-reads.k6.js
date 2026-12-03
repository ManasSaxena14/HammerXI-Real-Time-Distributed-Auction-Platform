/* global __ENV */
// k6 load test for the read paths a busy room hammers: the live snapshot, the auction detail and
// the player list. Started by scripts/load/k6.mjs, which creates the auction and passes a token.
import { check } from 'k6';
import http from 'k6/http';

const BASE = __ENV.TARGET;
const AUCTION = __ENV.AUCTION_PATH;
const headers = { authorization: `Bearer ${__ENV.TOKEN}` };

export const options = {
  scenarios: {
    readers: {
      executor: 'ramping-arrival-rate',
      startRate: 50,
      timeUnit: '1s',
      preAllocatedVUs: 50,
      maxVUs: 400,
      stages: [
        { target: Number(__ENV.RATE ?? 500), duration: '15s' },
        { target: Number(__ENV.RATE ?? 500), duration: '30s' },
        { target: 0, duration: '5s' },
      ],
    },
  },
  // The objectives the run is judged against
  thresholds: {
    http_req_failed: ['rate<0.01'],
    'http_req_duration{name:snapshot}': ['p(95)<50', 'p(99)<100'],
    'http_req_duration{name:detail}': ['p(95)<100'],
    'http_req_duration{name:players}': ['p(95)<150'],
  },
};

export default function () {
  const pick = Math.random();
  const [path, name] =
    pick < 0.6
      ? [`${AUCTION}/live`, 'snapshot']
      : pick < 0.85
        ? [AUCTION, 'detail']
        : [`${AUCTION}/players?limit=50`, 'players'];
  const response = http.get(`${BASE}${path}`, { headers, tags: { name } });
  check(response, { 'status is 200': (r) => r.status === 200 });
}
