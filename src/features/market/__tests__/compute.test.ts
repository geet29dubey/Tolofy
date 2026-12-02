import { countdown, invitationNet, istDateAhead, pincodeProximity, rankOffers, rankRequirements } from '../compute';
import type { MarketRequirement, MatchedOffer } from '../types';

describe('countdown', () => {
  const now = new Date('2026-12-02T06:00:00Z');
  it('counts days and hours', () => expect(countdown('2026-12-05T10:30:00Z', now)).toEqual({ expired: false, days: 3, hours: 4, urgent: false }));
  it('is urgent under a day', () => expect(countdown('2026-12-02T20:00:00Z', now)).toMatchObject({ days: 0, hours: 14, urgent: true }));
  it('expires', () => expect(countdown('2026-12-02T05:59:00Z', now).expired).toBe(true));
});

describe('invitationNet', () => {
  it('subtracts freight share and expected deductions', () => {
    // 400 kg × ₹10 = ₹4,000; freight ₹0.50/kg = ₹200; 2% deduction = ₹80 → ₹3,720 = ₹9.30/kg
    expect(invitationNet(400, 1000, 50, 2)).toEqual({ kg: 400, grossPaise: 400000, freightPaise: 20000, deductionPaise: 8000, netPaise: 372000, netPerKgPaise: 930 });
  });
  it('handles decimals and zero', () => {
    expect(invitationNet(38.5, 1200, 0, 0).netPaise).toBe(46200);
    expect(invitationNet(0, 1200, 0, 0).netPerKgPaise).toBe(0);
  });
});

describe('ranking', () => {
  const req = (id: string, rate: number | null, proximity: number, paymentDays: number, verifiedTrades = 0): MarketRequirement => ({
    id, buyerName: id, buyerArea: '', gradeCode: 'gatta', minLotKg: 1, maxLotKg: 2, targetKg: 1, indicativeRatePaise: rate, acceptanceTerms: '',
    maxMoisturePct: null, freightTerms: 'buyer_pays', paymentDays, deliveryArea: '', expiresAt: '2026-12-09T00:00:00Z', proximity, verifiedTrades, myOfferId: null, sample: false,
  });
  it('ranks requirements by rate, then proximity, then payment days, then record', () => {
    const out = rankRequirements([req('slow', 1050, 3, 30), req('fast', 1050, 3, 7), req('near', 1000, 6, 7), req('none', null, 6, 0), req('best', 1100, 2, 30)]);
    expect(out.map((r) => r.id)).toEqual(['best', 'fast', 'slow', 'near', 'none']);
  });
  const off = (id: string, rate: number | null, proximity: number, verifiedTrades: number): MatchedOffer => ({
    id, sellerName: id, area: '', gradeCode: 'gatta', qtyKg: 1000, netRatePaise: rate, collectionDate: '2026-12-03', proximity, verifiedTrades, meetsMinLot: true, sample: false,
  });
  it('ranks offers by lowest rate, then proximity, then record', () => {
    expect(rankOffers([off('a', 1000, 2, 9), off('b', 950, 2, 0), off('c', 1000, 4, 0), off('d', null, 6, 50)]).map((o) => o.id)).toEqual(['b', 'c', 'a', 'd']);
  });
});

it('pincodeProximity and istDateAhead', () => {
  expect(pincodeProximity('110092', '110020')).toBe(4);
  expect(pincodeProximity('110092', '400070')).toBe(0);
  expect(istDateAhead(0, new Date('2026-12-02T20:00:00Z'))).toBe('2026-12-03');
});
