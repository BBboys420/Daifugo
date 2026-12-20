export class RateLimit {
  private readonly hits = new Map<string, { until: number; count: number }>();

  constructor(
    private readonly windowMs: number,
    private readonly max: number,
    private readonly cap = 5000,
  ) {}

  allow(key: string, now = Date.now()): boolean {
    const record = this.hits.get(key);
    if (record && record.until > now) return ++record.count <= this.max;
    if (!record && this.hits.size >= this.cap) return false;
    this.hits.set(key, { count: 1, until: now + this.windowMs });
    return true;
  }

  sweep(now = Date.now()): void {
    for (const [key, value] of this.hits) if (value.until <= now) this.hits.delete(key);
  }
}
