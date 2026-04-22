
export const PERIOD_DURATION_MS = 30_000;

export function getCurrentPeriod(): number {
  const now = Date.now();
  const epoch = new Date("2020-01-01T00:00:00Z").getTime();
  return Math.floor((now - epoch) / PERIOD_DURATION_MS) + 1;
}

export function getSecondsUntilNext(): number {
  const now = Date.now();
  const epoch = new Date("2020-01-01T00:00:00Z").getTime();
  const elapsed = (now - epoch) % PERIOD_DURATION_MS;
  return Math.ceil((PERIOD_DURATION_MS - elapsed) / 1000);
}

export function getMillisUntilNext(): number {
  const now = Date.now();
  const epoch = new Date("2020-01-01T00:00:00Z").getTime();
  const elapsed = (now - epoch) % PERIOD_DURATION_MS;
  return PERIOD_DURATION_MS - elapsed;
}
