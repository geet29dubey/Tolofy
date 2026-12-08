import type { TFunction } from 'i18next';
import { dayText, windowText } from '../slotFormat';

const t = ((k: string) => k) as unknown as TFunction;

describe('slot text', () => {
  it('shows the window in IST', () => {
    expect(windowText('2026-12-14T04:30:00Z', '2026-12-14T06:30:00Z')).toBe('10:00–12:00');
    expect(windowText(null, null)).toBe('');
  });
  it('names today and tomorrow by the IST calendar', () => {
    const now = new Date('2026-12-14T19:00:00Z'); // 00:30 IST on the 15th
    expect(dayText(t, '2026-12-15T04:30:00Z', 'en', now)).toBe('household.today');
    expect(dayText(t, '2026-12-16T04:30:00Z', 'en', now)).toBe('household.tomorrow');
    expect(dayText(t, '2026-12-20T04:30:00Z', 'en', now)).toMatch(/20/);
  });
});
