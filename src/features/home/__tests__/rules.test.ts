import { BLOCKED_ITEMS, collectorActions, HOUSEHOLD_ALLOWED_GRADES, householdActions, pickupCan, pickupTotalPaise } from '../rules';

describe('home rules', () => {
  it('allows only ordinary dry recyclables', () => {
    expect(HOUSEHOLD_ALLOWED_GRADES).toEqual(expect.arrayContaining(['gatta', 'akhbaar', 'pet_clear', 'iron', 'glass_mixed']));
    for (const b of ['e_waste', 'batteries', 'hazardous', 'biomedical']) expect(HOUSEHOLD_ALLOWED_GRADES).not.toContain(b);
    expect(BLOCKED_ITEMS.map((b) => b.key)).toEqual(['batteries', 'e_waste', 'hazardous', 'medical']);
  });

  it('totals the reference pickup: 20.5 × ₹9 + 10 × ₹14 − ₹5 = ₹319.50', () => {
    expect(pickupTotalPaise([
      { actualKg: 20.5, ratePaise: 900, deductionPaise: 0 },
      { actualKg: 10, ratePaise: 1400, deductionPaise: 500 },
    ])).toBe(31950);
    expect(pickupTotalPaise([{ actualKg: 1, ratePaise: 100, deductionPaise: 500 }])).toBe(0); // never negative
  });

  it('mirrors the server state machine', () => {
    expect(pickupCan('requested', 'accepted')).toBe(true);
    expect(pickupCan('requested', 'weighed')).toBe(false);
    expect(pickupCan('closed', 'cancelled')).toBe(false);
    expect(pickupCan('weighed', 'disputed')).toBe(true);
  });

  it('offers each side only the actions its state allows', () => {
    expect(householdActions('requested', false)).toEqual(['cancel']);
    expect(householdActions('weighed', false)).toEqual(['accept_weights', 'decline_weights', 'dispute']);
    expect(householdActions('customer_accepted', false)).toEqual(['dispute']);
    expect(householdActions('customer_accepted', true)).toEqual(['confirm_payment', 'dispute']);
    expect(householdActions('closed', true)).toEqual([]);
    expect(collectorActions('scheduled', false, false)).toEqual(['verify_code', 'missed', 'cancel']);
    expect(collectorActions('scheduled', true, false)).toEqual(['submit_weights', 'missed']);
    expect(collectorActions('customer_accepted', true, true)).toEqual([]);
  });
});
