import { randomUUID } from 'node:crypto';
import { setIdGenerator } from '@/db/ids';
import { devMarketApi } from '../devApi';

jest.mock('@react-native-async-storage/async-storage', () => ({ getItem: async () => null, setItem: async () => undefined }));
setIdGenerator(randomUUID);

describe('devMarketApi follows the market rules', () => {
  const api = () => devMarketApi({ pincode: '110092', gradeCodes: ['gatta', 'akhbaar'], canBuy: true });

  it('returns fresh objects so changes are seen by the cache', async () => {
    const a = api();
    const before = await a.requirements();
    const target = before.find((r) => r.gradeCode === 'gatta')!;
    await a.makeOffer({ requirementId: target.id, gradeCode: 'gatta', qtyKg: 500, netRatePaise: 1000, collectionDate: '2026-12-03' }, randomUUID());
    expect(target.myOfferId).toBeNull(); // old copy untouched
    expect((await a.requirements()).find((r) => r.id === target.id)?.myOfferId).toBeTruthy();
  });

  it('accepts, withdraws and caps commitments at the invited amount', async () => {
    const a = api();
    const [inv] = await a.invitations();
    await expect(a.respond(inv!.id, 'accept', inv!.invitedKg + 1)).rejects.toThrow();
    await a.respond(inv!.id, 'accept', 400);
    expect((await a.invitations())[0]).toMatchObject({ state: 'accepted', committedKg: 400, poolCommittedKg: inv!.poolCommittedKg + 400 });
    await a.respond(inv!.id, 'withdraw');
    expect((await a.invitations())[0]).toMatchObject({ state: 'withdrawn', committedKg: null, poolCommittedKg: inv!.poolCommittedKg });
  });

  it('posts requirements with a 7-day expiry and ranks their offers', async () => {
    const a = api();
    const id = await a.postRequirement({ gradeCode: 'gatta', minLotKg: 1000, maxLotKg: 10000, targetKg: 10000, indicativeRatePaise: 1050,
      acceptanceTerms: 'dry', maxMoisturePct: null, freightTerms: 'buyer_pays', paymentDays: 15, deliveryPincode: '110020', deliveryArea: 'Okhla' }, randomUUID());
    const [mine] = await a.myRequirements();
    const days = (new Date(mine!.expiresAt).getTime() - Date.now()) / 86_400_000;
    expect(days).toBeGreaterThan(6.9);
    expect((await a.matchOffers(id, false)).every((o) => o.meetsMinLot)).toBe(true);
    const all = await a.matchOffers(id, true);
    expect(all.map((o) => o.netRatePaise)).toEqual([950, 1000]);
  });
});
