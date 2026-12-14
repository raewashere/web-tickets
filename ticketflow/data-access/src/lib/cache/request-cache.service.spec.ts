import { RequestCacheService } from './request-cache.service';

describe('RequestCacheService', () => {
  it('deduplicates concurrent in-flight calls for the same key', async () => {
    const service = new RequestCacheService();
    let calls = 0;

    const fetcher = async () => {
      calls += 1;
      await new Promise((r) => setTimeout(r, 20));
      return { ok: true, calls };
    };

    const [a, b, c] = await Promise.all([
      service.getOrFetch('settings:commission', fetcher, 5000),
      service.getOrFetch('settings:commission', fetcher, 5000),
      service.getOrFetch('settings:commission', fetcher, 5000),
    ]);

    expect(calls).toBe(1);
    expect(a).toEqual({ ok: true, calls: 1 });
    expect(b).toEqual(a);
    expect(c).toEqual(a);
  });

  it('serves cached value within TTL and refetches after invalidation', async () => {
    const service = new RequestCacheService();
    let calls = 0;

    const first = await service.getOrFetch('catalog:event_types', async () => ++calls, 60_000);
    const second = await service.getOrFetch('catalog:event_types', async () => ++calls, 60_000);
    expect(first).toBe(1);
    expect(second).toBe(1);

    service.invalidate('catalog');
    const third = await service.getOrFetch('catalog:event_types', async () => ++calls, 60_000);
    expect(third).toBe(2);
  });

  it('does not cache rejected promises', async () => {
    const service = new RequestCacheService();
    let calls = 0;

    await expect(
      service.getOrFetch(
        'fail-key',
        async () => {
          calls += 1;
          throw new Error('transient');
        },
        60_000,
      ),
    ).rejects.toThrow('transient');

    const recovered = await service.getOrFetch('fail-key', async () => ++calls, 60_000);
    expect(recovered).toBe(2);
  });
});
