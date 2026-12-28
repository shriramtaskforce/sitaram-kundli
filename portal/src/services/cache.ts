/**
 * Small in-memory cache for adult chart results. Keys are HMACs, values never touch disk,
 * entries live ten minutes, and requests for minors are never cached.
 */
export class TtlCache<T> {
  private readonly map = new Map<string, { value: T; until: number }>();
  constructor(private readonly max = 500, private readonly ttlMs = 10 * 60_000) {}
  get(key: string, now = Date.now()): T | undefined {
    const hit = this.map.get(key);
    if (!hit) return undefined;
    this.map.delete(key);
    if (hit.until <= now) return undefined;
    this.map.set(key, hit);
    return hit.value;
  }
  set(key: string, value: T, now = Date.now()): void {
    this.map.delete(key);
    this.map.set(key, { value, until: now + this.ttlMs });
    while (this.map.size > this.max) this.map.delete(this.map.keys().next().value as string);
  }
  clear(): void { this.map.clear(); }
  get size(): number { return this.map.size; }
}
