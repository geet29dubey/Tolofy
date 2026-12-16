const mockRpc = jest.fn();
jest.mock('@/api/supabase', () => ({ getSupabase: () => ({ rpc: mockRpc }) }));

import { adminApi } from '../api';

describe('adminApi', () => {
  beforeEach(() => mockRpc.mockReset());

  it('maps the coverage report and keeps problem codes', async () => {
    mockRpc.mockResolvedValue({
      data: {
        pincode: '302001', problems: ['none_verified'],
        zones: [{ id: 'z', name: 'Jaipur Central', city: 'Jaipur', active: true, active_slots: 3 }],
        slots: [{ slot_id: 's', date: '2026-12-17', window_start: '10:00', window_end: '12:00', capacity: 4, taken: 1, eligible: 0 }],
        collectors: [{ org_id: 'o', name: 'Ravi', business: 'Ravi Kabadi', accepts: true, verified: false, id_pending: true, serves: true, business_pincode: '302001' }],
      },
      error: null,
    });
    const c = await adminApi.coverage('302001');
    expect(mockRpc).toHaveBeenCalledWith('admin_coverage', { p_pincode: '302001' });
    expect(c.problems).toEqual(['none_verified']);
    expect(c.zones[0]?.activeSlots).toBe(3);
    expect(c.slots[0]).toMatchObject({ windowStart: '10:00', eligible: 0 });
    expect(c.collectors[0]).toMatchObject({ idPending: true, verified: false, businessPincode: '302001' });
  });

  it('passes server refusals through with their code', async () => {
    mockRpc.mockResolvedValue({ data: null, error: { message: 'staff only', code: '42501' } });
    await expect(adminApi.staff()).rejects.toMatchObject({ message: 'staff only', code: '42501' });
  });

  it('sends slot times with ISO weekdays', async () => {
    mockRpc.mockResolvedValue({ data: 6, error: null });
    await expect(adminApi.addSlots('z', { weekdays: [1, 2, 3, 4, 5, 6], start: '10:00', end: '12:00', capacity: 4 })).resolves.toBe(6);
    expect(mockRpc).toHaveBeenCalledWith('admin_add_slots', { p_zone: 'z', p_payload: { weekdays: [1, 2, 3, 4, 5, 6], start: '10:00', end: '12:00', capacity: 4 } });
  });
});
