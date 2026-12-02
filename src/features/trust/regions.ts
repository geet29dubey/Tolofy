/**
 * Postal regions by the first two pincode digits (India Post circles, simplified).
 * Aggregate market rates are only ever shown at this coarse level.
 * i18n-review: Hindi region names.
 */
const REGIONS: [number, number, string, string][] = [
  [11, 11, 'Delhi', 'दिल्ली'],
  [12, 13, 'Haryana', 'हरियाणा'],
  [14, 16, 'Punjab & Chandigarh', 'पंजाब और चंडीगढ़'],
  [17, 17, 'Himachal Pradesh', 'हिमाचल प्रदेश'],
  [18, 19, 'Jammu & Kashmir, Ladakh', 'जम्मू-कश्मीर, लद्दाख'],
  [20, 28, 'Uttar Pradesh & Uttarakhand', 'उत्तर प्रदेश और उत्तराखंड'],
  [30, 34, 'Rajasthan', 'राजस्थान'],
  [36, 39, 'Gujarat', 'गुजरात'],
  [40, 44, 'Maharashtra & Goa', 'महाराष्ट्र और गोवा'],
  [45, 48, 'Madhya Pradesh', 'मध्य प्रदेश'],
  [49, 49, 'Chhattisgarh', 'छत्तीसगढ़'],
  [50, 53, 'Telangana & Andhra Pradesh', 'तेलंगाना और आंध्र प्रदेश'],
  [56, 59, 'Karnataka', 'कर्नाटक'],
  [60, 64, 'Tamil Nadu & Puducherry', 'तमिलनाडु और पुडुचेरी'],
  [67, 69, 'Kerala', 'केरल'],
  [70, 74, 'West Bengal & Sikkim', 'पश्चिम बंगाल और सिक्किम'],
  [75, 77, 'Odisha', 'ओडिशा'],
  [78, 78, 'Assam', 'असम'],
  [79, 79, 'North East', 'पूर्वोत्तर'],
  [80, 85, 'Bihar & Jharkhand', 'बिहार और झारखंड'],
];

export function regionName(prefix: string, lang: 'hi' | 'en'): string {
  const n = Number(prefix.slice(0, 2));
  const r = REGIONS.find(([a, b]) => n >= a && n <= b);
  return r ? (lang === 'hi' ? r[3] : r[2]) : `${prefix}xxxx`;
}
