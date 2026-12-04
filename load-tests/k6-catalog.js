import http from 'k6/http';
import { check, sleep } from 'k6';

export const options = {
  stages: [
    { duration: '15s', target: 25 },
    { duration: '30s', target: 60 },
    { duration: '15s', target: 0 },
  ],
  thresholds: {
    http_req_failed: ['rate<0.01'],
    http_req_duration: ['p(95)<250'],
  },
};

const BASE_URL = __ENV.API_URL || 'http://localhost:4000';

export default function () {
  const catalogRes = http.get(`${BASE_URL}/api/v1/products?limit=12`);
  check(catalogRes, { 'catalog 200': (r) => r.status === 200 });

  const detailRes = http.get(`${BASE_URL}/api/v1/products/volterra-alabaster-vessel`);
  check(detailRes, { 'detail 200': (r) => r.status === 200 });

  sleep(0.2);
}
