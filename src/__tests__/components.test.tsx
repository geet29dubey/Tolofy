import { fireEvent, render, screen } from '@testing-library/react-native';
import { useState } from 'react';
import i18n from '@/i18n';
import { AmountText, BilingualLabel, StatusChip } from '@/components/ui';
import { NumberPad, applyKey } from '@/components/ui/NumberPad';

beforeAll(async () => {
  await i18n.changeLanguage('en');
});

describe('StatusChip', () => {
  it('always shows a word, not just a colour', async () => {
    await render(<StatusChip status="pending" detail="load fills at 8.2 of 10 tonnes" />);
    expect(screen.getByText('Pending · load fills at 8.2 of 10 tonnes')).toBeTruthy();
  });
});

describe('AmountText', () => {
  it('formats rupees and labels samples', async () => {
    await render(<AmountText value={147000} sample />);
    expect(screen.getByLabelText('₹1,47,000 (sample)')).toBeTruthy();
  });
});

describe('BilingualLabel', () => {
  it('shows only the selected language', async () => {
    await i18n.changeLanguage('en');
    await render(<BilingualLabel i18nKey="tabs.hisaab" />);
    expect(screen.getByText('Hisaab')).toBeTruthy();
    expect(screen.queryByText('हिसाब')).toBeNull();
    await i18n.changeLanguage('hi');
    await render(<BilingualLabel i18nKey="tabs.hisaab" />);
    expect(screen.getByText('हिसाब')).toBeTruthy();
    expect(screen.queryByText('Hisaab')).toBeNull();
  });
});

describe('NumberPad', () => {
  it('limits decimals and handles delete', async () => {
    expect(applyKey('38', '.', 1, 9)).toBe('38.');
    expect(applyKey('38.5', '2', 1, 9)).toBe('38.5');
    expect(applyKey('38.5', '.', 1, 9)).toBe('38.5');
    expect(applyKey('0', '7', 1, 9)).toBe('7');
    expect(applyKey('38.5', 'del', 1, 9)).toBe('38.');
    expect(applyKey('', '.', 0, 9)).toBe('');
  });
  it('builds a value from taps', async () => {
    function Harness() {
      const [v, setV] = useState('');
      return (
        <>
          <NumberPad value={v} onChange={setV} />
          <AmountText value={Number(v || 0)} size="md" />
        </>
      );
    }
    await render(<Harness />);
    for (const k of ['3', '8', '.', '5']) await fireEvent.press(screen.getByTestId(`numpad-${k}`));
    expect(screen.getByText('₹38.50')).toBeTruthy();
  });
});
