/** What GET /health returns. Used by both api and web. */
export interface HealthResponse {
  status: 'ok' | 'degraded';
  db: 'up' | 'down';
  uptimeSec: number;
  version: string;
}
