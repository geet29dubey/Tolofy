import { parseVoiceEntry } from '../parse';

const pick = (s: string) => {
  const d = parseVoiceEntry(s);
  return { dir: d.direction, name: d.counterpartyName, grade: d.gradeCode, kg: d.weightTenths, rate: d.ratePaise, pay: d.paymentMode, missing: d.missing };
};

describe('parseVoiceEntry', () => {
  it('handles the reference sentence', () => {
    expect(pick('Ramesh se 38 kilo gatta 9 rupaye')).toEqual({ dir: 'buy', name: 'Ramesh', grade: 'gatta', kg: 380, rate: 900, pay: null, missing: [] });
  });

  it('handles Devanagari with number words and saadhe', () => {
    expect(pick('रमेश से साढ़े अड़तीस किलो गत्ता नौ रुपये')).toMatchObject({ dir: 'buy', name: 'रमेश', grade: 'gatta', kg: 385, rate: 900 });
  });

  it('handles Devanagari digits', () => {
    expect(pick('सुनीता से ३८.५ किलो अखबार १४ रुपये')).toMatchObject({ dir: 'buy', name: 'सुनीता', grade: 'akhbaar', kg: 385, rate: 1400 });
  });

  it('reads "ko" as a sale, quintals, rate per kilo, and credit', () => {
    expect(pick('Verma ko do quintal akhbaar 16 rupaye kilo udhaar')).toEqual({
      dir: 'sell', name: 'Verma', grade: 'akhbaar', kg: 2000, rate: 1600, pay: 'credit', missing: [],
    });
  });

  it('takes two-word names and decimal rates', () => {
    expect(pick('Ram Kumar se 12.5 kg loha 27.50 rupees cash')).toMatchObject({ name: 'Ram Kumar', grade: 'iron', kg: 125, rate: 2750, pay: 'cash' });
  });

  it('handles ₹ before the number and bhav words', () => {
    expect(pick('Ali se 40 kilo raddi ₹11')).toMatchObject({ grade: 'mixed_paper', kg: 400, rate: 1100 });
    expect(pick('Ali se gatta 40 kilo bhav 9')).toMatchObject({ kg: 400, rate: 900 });
  });

  it('takes bare numbers in weight-then-rate order', () => {
    expect(pick('Shyam se tamba 3 520')).toMatchObject({ grade: 'copper', kg: 30, rate: 52000 });
  });

  it('captures weight deductions', () => {
    const d = parseVoiceEntry('Ramesh se 50 kilo gatta 9 rupaye 2 kilo kaat');
    expect(d.weightTenths).toBe(500);
    expect(d.deductions).toEqual([{ kind: 'weight', reason: 'moisture', value: 20 }]);
  });

  it('understands dedh, dhai and sau', () => {
    expect(pick('Mohan se dedh quintal loha 26 rupaye')).toMatchObject({ kg: 1500 });
    expect(pick('Mohan se dhai sau kilo gatta 9 rupaye')).toMatchObject({ kg: 2500 });
  });

  it('falls back to verbs for direction and reports what is missing', () => {
    expect(pick('40 kilo gatta kharida')).toMatchObject({ dir: 'buy', name: null, missing: ['counterparty', 'rate'] });
    expect(pick('plastic 20 kilo')).toMatchObject({ grade: null, missing: ['direction', 'counterparty', 'grade', 'rate'] });
  });

  it('never invents values from an empty or noisy transcript', () => {
    expect(pick('')).toMatchObject({ dir: null, name: null, grade: null, kg: null, rate: null });
    expect(pick('haan ji theek hai')).toMatchObject({ kg: null, rate: null, grade: null });
  });
});
