import { placeFromDevice, placeFromOsm } from '../currentPlace';

describe('place mapping', () => {
  it('maps an Android/iOS geocoder result', () => {
    expect(placeFromDevice({ postalCode: '110092', district: 'Shahdara', subregion: 'East Delhi', city: 'New Delhi', street: 'Gali 4', streetNumber: '12', name: '12' }))
      .toEqual({ pincode: '110092', locality: 'Shahdara', city: 'New Delhi', line: '12, Gali 4, Shahdara' });
  });
  it('drops an invalid pincode instead of guessing', () => {
    expect(placeFromDevice({ postalCode: '1100', district: null, subregion: 'East Delhi', city: null, street: null, streetNumber: null, name: null }))
      .toEqual({ pincode: null, locality: 'East Delhi', city: 'East Delhi', line: null });
  });
  it('maps an OpenStreetMap result (web)', () => {
    expect(placeFromOsm({ postcode: '411 001', road: 'MG Road', suburb: 'Camp', city: 'Pune', house_number: '7' }))
      .toEqual({ pincode: '411001', locality: 'Camp', city: 'Pune', line: '7, MG Road, Camp' });
  });
});
