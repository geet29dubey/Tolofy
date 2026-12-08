import { BLOCKED_ITEMS, collectorActions, HOUSEHOLD_ALLOWED_GRADES, householdActions, PICKUP_STATES, pickupCan, pickupTotalPaise } from '../rules';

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
    expect(PICKUP_STATES).toEqual(['requested', 'assigned', 'confirmed', 'en_route', 'weighed', 'completed', 'no_show', 'cancelled', 'disputed']);
    expect(pickupCan('requested', 'assigned')).toBe(true);
    expect(pickupCan('assigned', 'requested')).toBe(true); // reassignment
    expect(pickupCan('confirmed', 'no_show')).toBe(true);
    expect(pickupCan('no_show', 'requested')).toBe(true);
    expect(pickupCan('requested', 'weighed')).toBe(false);
    expect(pickupCan('en_route', 'requested')).toBe(false); // once on the way, no silent swap
    expect(pickupCan('weighed', 'disputed')).toBe(true);
    for (const s of ['completed', 'cancelled'] as const) for (const to of PICKUP_STATES) expect(pickupCan(s, to)).toBe(false);
  });

  it('offers each side only the actions its state allows', () => {
    expect(householdActions('requested', false)).toEqual(['cancel']);
    expect(householdActions('confirmed', false)).toEqual(['cancel']);
    expect(householdActions('en_route', false)).toEqual([]);
    expect(householdActions('weighed', false)).toEqual(['dispute']);
    expect(householdActions('weighed', true)).toEqual(['confirm', 'dispute']);
    expect(householdActions('completed', true)).toEqual([]);
    expect(collectorActions('assigned', false, false, false)).toEqual(['accept', 'decline']);
    expect(collectorActions('confirmed', false, false, false)).toEqual(['start', 'cancel']);
    expect(collectorActions('confirmed', false, false, true)).toEqual(['start', 'household_absent', 'cancel']);
    expect(collectorActions('en_route', false, false, true)).toEqual(['verify_code', 'household_absent']);
    expect(collectorActions('en_route', true, false, true)).toEqual(['submit_weights', 'household_absent']);
    expect(collectorActions('weighed', true, false, true)).toEqual(['record_payment']);
    expect(collectorActions('weighed', true, true, true)).toEqual([]);
  });
});
