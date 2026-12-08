import { Platform } from 'react-native';
import * as Location from 'expo-location';

/** What we fill into an address form. The person always reviews and can edit it. */
export interface Place {
  pincode: string | null;
  locality: string | null;
  city: string | null;
  /** A readable street line, e.g. "12, MG Road, Shahdara". */
  line: string | null;
  /** Where the person was, rounded to 3 decimals (about 100 m). Used only as a household's address pin. */
  pin?: { lat: number; lng: number } | null;
}

/** About 100 m: enough to group nearby pickups, never an exact location. */
export const roundPin = (lat: number, lng: number) => ({ lat: Math.round(lat * 1000) / 1000, lng: Math.round(lng * 1000) / 1000 });

export class PlaceError extends Error {
  constructor(public readonly code: 'denied' | 'off' | 'not_found' | 'failed') {
    super(code);
  }
}

const PIN = /^[1-9]\d{5}$/;
const clean = (v: string | null | undefined) => (v && v.trim() ? v.trim() : null);
const uniq = (xs: (string | null | undefined)[]) => xs.map(clean).filter((x, i, a): x is string => !!x && a.indexOf(x) === i);

/** Maps the phone's geocoder result (Android/iOS) to a Place. Exported for tests. */
export function placeFromDevice(a: Pick<Location.LocationGeocodedAddress, 'postalCode' | 'district' | 'subregion' | 'city' | 'street' | 'streetNumber' | 'name'>): Place {
  const pin = clean(a.postalCode)?.replace(/\s/g, '') ?? null;
  const locality = clean(a.district) ?? clean(a.subregion) ?? clean(a.city);
  const line = uniq([a.streetNumber, a.name, a.street, a.district]).join(', ');
  return { pincode: pin && PIN.test(pin) ? pin : null, locality, city: clean(a.city) ?? clean(a.subregion), line: line || null };
}

/** Maps an OpenStreetMap Nominatim reverse result (web only) to a Place. Exported for tests. */
export function placeFromOsm(a: Record<string, string | undefined>): Place {
  const pin = clean(a.postcode)?.replace(/\s/g, '') ?? null;
  const locality = clean(a.suburb) ?? clean(a.neighbourhood) ?? clean(a.city_district) ?? clean(a.village) ?? clean(a.town);
  const line = uniq([a.house_number, a.building, a.road, a.neighbourhood, a.suburb]).join(', ');
  return { pincode: pin && PIN.test(pin) ? pin : null, locality, city: clean(a.city) ?? clean(a.town) ?? clean(a.state_district), line: line || null };
}

/**
 * One-time lookup of where the person is, only when they tap "Use my current location".
 * Foreground permission only; no background tracking. Exact coordinates are not stored or sent
 * to Tolofy; a household's address form keeps only a pin rounded to about 100 m (Place.pin), used to
 * group nearby pickups for one collector. On phones the address comes from the device's own
 * geocoder; on the web (no geocoder) it is looked up once with OpenStreetMap.
 */
export async function getCurrentPlace(lang: 'en' | 'hi'): Promise<Place> {
  const perm = await Location.requestForegroundPermissionsAsync();
  if (!perm.granted) throw new PlaceError('denied');
  if (Platform.OS !== 'web' && !(await Location.hasServicesEnabledAsync())) throw new PlaceError('off');

  let coords: { latitude: number; longitude: number };
  try {
    coords = (await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced })).coords;
  } catch {
    throw new PlaceError(Platform.OS === 'web' ? 'denied' : 'failed');
  }

  try {
    if (Platform.OS === 'web') {
      const url = `https://nominatim.openstreetmap.org/reverse?format=jsonv2&addressdetails=1&zoom=18&lat=${coords.latitude.toFixed(5)}&lon=${coords.longitude.toFixed(5)}&accept-language=${lang},en`;
      const res = await fetch(url, { headers: { Accept: 'application/json' } });
      if (!res.ok) throw new Error(String(res.status));
      const body = (await res.json()) as { address?: Record<string, string> };
      if (!body.address) throw new PlaceError('not_found');
      return { ...placeFromOsm(body.address), pin: roundPin(coords.latitude, coords.longitude) };
    }
    const [first] = await Location.reverseGeocodeAsync(coords);
    if (!first) throw new PlaceError('not_found');
    return { ...placeFromDevice(first), pin: roundPin(coords.latitude, coords.longitude) };
  } catch (e) {
    throw e instanceof PlaceError ? e : new PlaceError('failed');
  }
}
