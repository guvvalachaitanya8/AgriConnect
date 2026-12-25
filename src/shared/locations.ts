export interface DistrictLocation {
  name: string;
  nameTe: string;
  state: string;
  lat: number;
  lng: number;
  mandals: string[];
  primaryMandis: string[];
}

export const TELANGANA_DISTRICTS: DistrictLocation[] = [
  {
    name: 'Hyderabad',
    nameTe: 'హైదరాబాద్',
    state: 'Telangana',
    lat: 17.385,
    lng: 78.4867,
    mandals: ['Bahadurpura', 'Secunderabad', 'Charminar', 'Golconda', 'Amberpet'],
    primaryMandis: ['Bowenpally', 'Gudimalkapur', 'L.B. Nagar'],
  },
  {
    name: 'Rangareddy',
    nameTe: 'రంగారెడ్డి',
    state: 'Telangana',
    lat: 17.1636,
    lng: 78.2091,
    mandals: ['Shadnagar', 'Chevella', 'Ibrahimpatnam', 'Maheshwaram', 'Moinabad'],
    primaryMandis: ['Shadnagar', 'Ibrahimpatnam', 'Chevella'],
  },
  {
    name: 'Warangal',
    nameTe: 'వరంగల్',
    state: 'Telangana',
    lat: 17.9689,
    lng: 79.5941,
    mandals: ['Narsampet', 'Wardhannapet', 'Geesugonda', 'Sangem', 'Parvathagiri'],
    primaryMandis: ['Enumamula (Warangal)', 'Narsampet'],
  },
  {
    name: 'Khammam',
    nameTe: 'ఖమ్మం',
    state: 'Telangana',
    lat: 17.2473,
    lng: 80.1514,
    mandals: ['Khammam Rural', 'Madhira', 'Sathupalli', 'Wyra', 'Kusumanchi'],
    primaryMandis: ['Khammam Agricultural Market', 'Madhira'],
  },
  {
    name: 'Nizamabad',
    nameTe: 'నిజామాబాద్',
    state: 'Telangana',
    lat: 18.6725,
    lng: 78.0941,
    mandals: ['Armoor', 'Bodhan', 'Balkonda', 'Dichpally', 'Bheemgal'],
    primaryMandis: ['Nizamabad Market Yard', 'Armoor Turmeric Yard'],
  },
  {
    name: 'Karimnagar',
    nameTe: 'కరీంనగర్',
    state: 'Telangana',
    lat: 18.4386,
    lng: 79.1288,
    mandals: ['Huzurabad', 'Jammikunta', 'Choppadandi', 'Manakondur', 'Gangadhara'],
    primaryMandis: ['Karimnagar Market Yard', 'Jammikunta'],
  },
  {
    name: 'Nalgonda',
    nameTe: 'నల్గొండ',
    state: 'Telangana',
    lat: 17.0575,
    lng: 79.2684,
    mandals: ['Miryalaguda', 'Suryapet Road', 'Devarakonda', 'Nakrekal', 'Chityal'],
    primaryMandis: ['Miryalaguda', 'Nalgonda'],
  },
  {
    name: 'Medak',
    nameTe: 'మెదక్',
    state: 'Telangana',
    lat: 18.0462,
    lng: 78.2608,
    mandals: ['Toopran', 'Narsapur', 'Ramayampet', 'Chegunta', 'Papannapet'],
    primaryMandis: ['Medak', 'Toopran'],
  },
  {
    name: 'Siddipet',
    nameTe: 'సిద్దిపేట',
    state: 'Telangana',
    lat: 18.1019,
    lng: 78.8521,
    mandals: ['Gajwel', 'Husnabad', 'Dubbak', 'Chinnakodur', 'Kondapak'],
    primaryMandis: ['Siddipet', 'Gajwel'],
  },
  {
    name: 'Adilabad',
    nameTe: 'ఆదిలాబాద్',
    state: 'Telangana',
    lat: 19.6641,
    lng: 78.532,
    mandals: ['Boath', 'Utnoor', 'Ichoda', 'Jainad', 'Bela'],
    primaryMandis: ['Adilabad Cotton Yard', 'Ichoda'],
  },
  {
    name: 'Mahabubnagar',
    nameTe: 'మహబూబ్‌నగర్',
    state: 'Telangana',
    lat: 16.7488,
    lng: 78.0035,
    mandals: ['Jadcherla', 'Balanagar', 'Devarkadra', 'Bhoothpur', 'Midjil'],
    primaryMandis: ['Mahabubnagar', 'Jadcherla'],
  },
  {
    name: 'Sangareddy',
    nameTe: 'సంగారెడ్డి',
    state: 'Telangana',
    lat: 17.6194,
    lng: 78.0816,
    mandals: ['Zahirabad', 'Patancheru', 'Narayankhed', 'Sadasivpet', 'Andole'],
    primaryMandis: ['Zahirabad', 'Sadasivpet'],
  },
  {
    name: 'Suryapet',
    nameTe: 'సూర్యాపేట',
    state: 'Telangana',
    lat: 17.1415,
    lng: 79.6236,
    mandals: ['Kodad', 'Huzurnagar', 'Tungaturthi', 'Chivvemla', 'Mothey'],
    primaryMandis: ['Suryapet', 'Kodad'],
  },
  {
    name: 'Jagtial',
    nameTe: 'జగిత్యాల',
    state: 'Telangana',
    lat: 18.7905,
    lng: 78.912,
    mandals: ['Metpally', 'Korutla', 'Dharmapuri', 'Raikal', 'Mallial'],
    primaryMandis: ['Jagtial', 'Metpally'],
  },
];

export const INDIAN_STATES = ['Telangana'] as const;

export function findDistrict(name: string): DistrictLocation | undefined {
  return TELANGANA_DISTRICTS.find((d) => d.name.toLowerCase() === name.trim().toLowerCase());
}

/** Haversine distance in km for nearby farm discovery without exposing exact coordinates publicly */
export function haversineDistanceKm(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number,
): number {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLng = ((lng2 - lng1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}
