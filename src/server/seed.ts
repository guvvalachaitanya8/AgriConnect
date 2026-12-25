import { count, eq } from 'drizzle-orm';
import { db } from '../db/index.ts';
import {
  cropListings,
  crops,
  cropVarieties,
  farmerProfiles,
  listingImages,
  marketPrices,
  users,
} from '../db/schema.ts';

const CROP_CATALOG_SEED = [
  {
    slug: 'tomato',
    name: 'Tomato',
    nameTe: 'టమాటా',
    category: 'Vegetables',
    defaultUnit: 'kg',
    imageUrl: '/src/assets/images/crop_tomatoes_1798192407872.jpg',
    varieties: [
      { name: 'Desi Local', nameTe: 'దేశీ లోకల్' },
      { name: 'Hybrid US-440', nameTe: 'హైబ్రిడ్ US-440' },
      { name: 'Arka Rakshak', nameTe: 'అర్కా రక్షక్' },
    ],
  },
  {
    slug: 'paddy',
    name: 'Paddy',
    nameTe: 'వరి (ధాన్యం)',
    category: 'Grains',
    defaultUnit: 'quintal',
    imageUrl: '/src/assets/images/crop_paddy_rice_1798192406435.jpg',
    varieties: [
      { name: 'Sona Masoori (BPT-5204)', nameTe: 'సోనా మసూరి' },
      { name: 'Telangana Sona (RNR-15048)', nameTe: 'తెలంగాణ సోనా' },
      { name: 'MTU-1010', nameTe: 'MTU-1010' },
    ],
  },
  {
    slug: 'red-chilli',
    name: 'Red Chilli',
    nameTe: 'ఎండు మిర్చి',
    category: 'Spices',
    defaultUnit: 'quintal',
    imageUrl: '/src/assets/images/crop_red_chilli_1798192408198.jpg',
    varieties: [
      { name: 'Teja (S-17)', nameTe: 'తేజా మిర్చి' },
      { name: 'Byadgi', nameTe: 'బ్యాడగి' },
      { name: 'Wondar Hot', nameTe: 'వండర్ హాట్' },
    ],
  },
  {
    slug: 'turmeric',
    name: 'Turmeric',
    nameTe: 'పసుపు',
    category: 'Spices',
    defaultUnit: 'quintal',
    imageUrl: '/src/assets/images/crop_turmeric_1798192408946.jpg',
    varieties: [
      { name: 'Armoor Finger', nameTe: 'ఆర్మూర్ ఫింగర్' },
      { name: 'Duggirala', nameTe: 'దుగ్గిరాల' },
      { name: 'Bulb Polished', nameTe: 'బల్బ్ పాలిష్డ్' },
    ],
  },
  {
    slug: 'cotton',
    name: 'Cotton',
    nameTe: 'పత్తి',
    category: 'Fiber',
    defaultUnit: 'quintal',
    imageUrl: '/src/assets/images/crop_cotton_1798192408504.jpg',
    varieties: [
      { name: 'Long Staple Bt', nameTe: 'లాంగ్ స్టేపుల్ Bt' },
      { name: 'Medium Staple', nameTe: 'మీడియం స్టేపుల్' },
    ],
  },
  {
    slug: 'maize',
    name: 'Maize',
    nameTe: 'మొక్కజొన్న',
    category: 'Grains',
    defaultUnit: 'quintal',
    imageUrl: '',
    varieties: [
      { name: 'Hybrid Yellow', nameTe: 'హైబ్రిడ్ పసుపు' },
      { name: 'Sweet Corn', nameTe: 'స్వీట్ కార్న్' },
    ],
  },
  {
    slug: 'onion',
    name: 'Onion',
    nameTe: 'ఉల్లిపాయ',
    category: 'Vegetables',
    defaultUnit: 'kg',
    imageUrl: '',
    varieties: [
      { name: 'Red Nasik', nameTe: 'ఎర్ర ఉల్లి' },
      { name: 'Local Bellary', nameTe: 'బళ్లారి ఉల్లి' },
    ],
  },
  {
    slug: 'groundnut',
    name: 'Groundnut',
    nameTe: 'వేరుశెనగ',
    category: 'Pulses',
    defaultUnit: 'quintal',
    imageUrl: '',
    varieties: [
      { name: 'TMV-2', nameTe: 'TMV-2' },
      { name: 'Kadiri-6', nameTe: 'కదిరి-6' },
    ],
  },
];

const SAMPLE_MANDI_BASES = [
  { commodity: 'Tomato', variety: 'Desi Local', district: 'Hyderabad', market: 'Bowenpally', modal: 2350, min: 1900, max: 2700 },
  { commodity: 'Tomato', variety: 'Hybrid US-440', district: 'Hyderabad', market: 'Gudimalkapur', modal: 2250, min: 1850, max: 2600 },
  { commodity: 'Tomato', variety: 'Desi Local', district: 'Rangareddy', market: 'Shadnagar', modal: 2150, min: 1800, max: 2500 },
  { commodity: 'Tomato', variety: 'Hybrid US-440', district: 'Siddipet', market: 'Gajwel', modal: 2200, min: 1850, max: 2550 },
  { commodity: 'Paddy', variety: 'Sona Masoori (BPT-5204)', district: 'Nalgonda', market: 'Miryalaguda', modal: 2720, min: 2540, max: 2920 },
  { commodity: 'Paddy', variety: 'Telangana Sona (RNR-15048)', district: 'Karimnagar', market: 'Karimnagar Market Yard', modal: 2680, min: 2490, max: 2880 },
  { commodity: 'Paddy', variety: 'Sona Masoori (BPT-5204)', district: 'Suryapet', market: 'Suryapet', modal: 2700, min: 2520, max: 2890 },
  { commodity: 'Red Chilli', variety: 'Teja (S-17)', district: 'Khammam', market: 'Khammam Agricultural Market', modal: 18200, min: 16400, max: 19800 },
  { commodity: 'Red Chilli', variety: 'Teja (S-17)', district: 'Warangal', market: 'Enumamula (Warangal)', modal: 17900, min: 16100, max: 19400 },
  { commodity: 'Turmeric', variety: 'Armoor Finger', district: 'Nizamabad', market: 'Nizamabad Market Yard', modal: 13400, min: 11800, max: 14900 },
  { commodity: 'Turmeric', variety: 'Armoor Finger', district: 'Jagtial', market: 'Metpally', modal: 13150, min: 11500, max: 14600 },
  { commodity: 'Cotton', variety: 'Long Staple Bt', district: 'Adilabad', market: 'Adilabad Cotton Yard', modal: 6850, min: 6300, max: 7250 },
  { commodity: 'Cotton', variety: 'Long Staple Bt', district: 'Warangal', market: 'Enumamula (Warangal)', modal: 6780, min: 6250, max: 7180 },
  { commodity: 'Maize', variety: 'Hybrid Yellow', district: 'Nizamabad', market: 'Nizamabad Market Yard', modal: 2280, min: 2100, max: 2420 },
  { commodity: 'Onion', variety: 'Red Nasik', district: 'Hyderabad', market: 'Bowenpally', modal: 2850, min: 2400, max: 3250 },
  { commodity: 'Groundnut', variety: 'Kadiri-6', district: 'Mahabubnagar', market: 'Jadcherla', modal: 6420, min: 5900, max: 6950 },
];

let seededInProcess = false;

export async function ensureSeedData(): Promise<void> {
  if (seededInProcess) return;
  try {
    const [{ totalCrops }] = await db.select({ totalCrops: count() }).from(crops);
    if (totalCrops === 0) {
      for (const item of CROP_CATALOG_SEED) {
        const [inserted] = await db
          .insert(crops)
          .values({
            slug: item.slug,
            name: item.name,
            nameTe: item.nameTe,
            category: item.category,
            defaultUnit: item.defaultUnit,
            imageUrl: item.imageUrl,
            isActive: true,
          })
          .onConflictDoNothing()
          .returning();

        const targetCrop =
          inserted ??
          (await db.select().from(crops).where(eq(crops.slug, item.slug)).limit(1))[0];

        if (targetCrop) {
          for (const v of item.varieties) {
            await db.insert(cropVarieties).values({
              cropId: targetCrop.id,
              name: v.name,
              nameTe: v.nameTe,
            });
          }
        }
      }
    }

    const [{ totalPrices }] = await db.select({ totalPrices: count() }).from(marketPrices);
    if (totalPrices === 0) {
      const today = new Date();
      const rows: Array<typeof marketPrices.$inferInsert> = [];
      for (let dayOffset = 13; dayOffset >= 0; dayOffset--) {
        const dt = new Date(today);
        dt.setDate(today.getDate() - dayOffset);
        const dateStr = dt.toISOString().slice(0, 10);
        for (let idx = 0; idx < SAMPLE_MANDI_BASES.length; idx++) {
          const base = SAMPLE_MANDI_BASES[idx];
          const wave = Math.sin((14 - dayOffset + idx) * 0.55) * 0.035;
          const trend = ((13 - dayOffset) / 13) * 0.025 * (idx % 2 === 0 ? 1 : -0.4);
          const factor = 1 + wave + trend;
          rows.push({
            source: 'SAMPLE_DEV_DATASET',
            isSample: true,
            commodity: base.commodity,
            variety: base.variety,
            state: 'Telangana',
            district: base.district,
            market: base.market,
            arrivalDate: dateStr,
            minPricePerQuintal: (base.min * factor).toFixed(2),
            maxPricePerQuintal: (base.max * factor).toFixed(2),
            modalPricePerQuintal: (base.modal * factor).toFixed(2),
            originalPriceUnit: 'quintal',
          });
        }
      }
      await db.insert(marketPrices).values(rows);
    }

    const [{ totalListings }] = await db.select({ totalListings: count() }).from(cropListings);
    if (totalListings === 0) {
      const allCrops = await db.select().from(crops);
      const bySlug = new Map(allCrops.map((c) => [c.slug, c]));

      const demoFarmers = [
        {
          uid: 'sample_ref_farmer_rangareddy',
          email: 'sample.rangareddy@agriconnect.local',
          fullName: 'Venkateshwar Reddy',
          district: 'Rangareddy',
          mandal: 'Shadnagar',
          village: 'Kothur',
          lat: '17.071500',
          lng: '78.209800',
          acres: '8.50',
          crops: 'Tomato, Onion',
        },
        {
          uid: 'sample_ref_farmer_khammam',
          email: 'sample.khammam@agriconnect.local',
          fullName: 'Lakshmi Narayana',
          district: 'Khammam',
          mandal: 'Madhira',
          village: 'Yerrupalem',
          lat: '16.952200',
          lng: '80.369500',
          acres: '11.00',
          crops: 'Red Chilli, Cotton',
        },
        {
          uid: 'sample_ref_farmer_nizamabad',
          email: 'sample.nizamabad@agriconnect.local',
          fullName: 'Padmavathi Devi',
          district: 'Nizamabad',
          mandal: 'Armoor',
          village: 'Perkit',
          lat: '18.789100',
          lng: '78.288200',
          acres: '6.25',
          crops: 'Turmeric, Maize',
        },
        {
          uid: 'sample_ref_farmer_nalgonda',
          email: 'sample.nalgonda@agriconnect.local',
          fullName: 'Srinivas Rao',
          district: 'Nalgonda',
          mandal: 'Miryalaguda',
          village: 'Vemulapally',
          lat: '16.874200',
          lng: '79.566100',
          acres: '14.00',
          crops: 'Paddy',
        },
        {
          uid: 'sample_ref_farmer_adilabad',
          email: 'sample.adilabad@agriconnect.local',
          fullName: 'Ramesh Jadhav',
          district: 'Adilabad',
          mandal: 'Ichoda',
          village: 'Neradigonda',
          lat: '19.442200',
          lng: '78.462200',
          acres: '9.00',
          crops: 'Cotton, Soyabean',
        },
      ];

      const farmerIds = new Map<string, string>();
      for (const f of demoFarmers) {
        const [u] = await db
          .insert(users)
          .values({
            uid: f.uid,
            email: f.email,
            fullName: f.fullName,
            role: 'farmer',
            isVerified: true,
          })
          .onConflictDoNothing()
          .returning();
        const resolved =
          u ?? (await db.select().from(users).where(eq(users.uid, f.uid)).limit(1))[0];
        if (resolved) {
          farmerIds.set(f.district, resolved.id);
          await db
            .insert(farmerProfiles)
            .values({
              userId: resolved.id,
              state: 'Telangana',
              district: f.district,
              mandal: f.mandal,
              village: f.village,
              approxLat: f.lat,
              approxLng: f.lng,
              farmSizeAcres: f.acres,
              primaryCrops: f.crops,
              verificationStatus: 'verified',
              bio: 'Sample reference listing for marketplace demonstration.',
            })
            .onConflictDoNothing();
        }
      }

      const todayStr = new Date().toISOString().slice(0, 10);
      const sampleLots = [
        {
          slug: 'tomato',
          district: 'Rangareddy',
          mandal: 'Shadnagar',
          village: 'Kothur',
          lat: '17.071500',
          lng: '78.209800',
          variety: 'Desi Local',
          title: 'Fresh Desi Tomatoes — First Picking',
          description:
            'Firm, vine-ripened red desi tomatoes harvested at dawn and sorted into uniform Grade A+ crates. Ready for immediate farm-gate loading near Shadnagar highway.',
          qtyOrig: '2000',
          qtyUnit: 'kg',
          qtyKg: '2000',
          grade: 'A+',
          pricePerKg: '25',
          priceDisplay: '25',
          priceUnit: 'kg',
          img: '/src/assets/images/crop_tomatoes_1798192407872.jpg',
        },
        {
          slug: 'paddy',
          district: 'Nalgonda',
          mandal: 'Miryalaguda',
          village: 'Vemulapally',
          lat: '16.874200',
          lng: '79.566100',
          variety: 'Sona Masoori (BPT-5204)',
          title: 'Sona Masoori Paddy — Low Moisture Lot',
          description:
            'Well-dried BPT-5204 Sona Masoori grain stored in clean jute bags at 13.5% moisture. Ideal for rice millers and regional grain distributors.',
          qtyOrig: '50',
          qtyUnit: 'quintal',
          qtyKg: '5000',
          grade: 'A',
          pricePerKg: '28',
          priceDisplay: '2800',
          priceUnit: 'quintal',
          img: '/src/assets/images/crop_paddy_rice_1798192406435.jpg',
        },
        {
          slug: 'red-chilli',
          district: 'Khammam',
          mandal: 'Madhira',
          village: 'Yerrupalem',
          lat: '16.952200',
          lng: '80.369500',
          variety: 'Teja (S-17)',
          title: 'Sun-Dried Teja Red Chilli — High Pungency',
          description:
            'Deep crimson glossy Teja S-17 chillies sun-dried on clean tarps with intact stems. Low seed breakage and ready in 40 kg gunny bags.',
          qtyOrig: '12',
          qtyUnit: 'quintal',
          qtyKg: '1200',
          grade: 'A+',
          pricePerKg: '185',
          priceDisplay: '18500',
          priceUnit: 'quintal',
          img: '/src/assets/images/crop_red_chilli_1798192408198.jpg',
        },
        {
          slug: 'turmeric',
          district: 'Nizamabad',
          mandal: 'Armoor',
          village: 'Perkit',
          lat: '18.789100',
          lng: '78.288200',
          variety: 'Armoor Finger',
          title: 'Cured Armoor Finger Turmeric Rhizomes',
          description:
            'Bright golden Armoor finger turmeric boiled, cured, and naturally sun-dried. Strong aroma and high curcumin profile suited for spice processors.',
          qtyOrig: '15',
          qtyUnit: 'quintal',
          qtyKg: '1500',
          grade: 'A',
          pricePerKg: '138',
          priceDisplay: '13800',
          priceUnit: 'quintal',
          img: '/src/assets/images/crop_turmeric_1798192408946.jpg',
        },
        {
          slug: 'cotton',
          district: 'Adilabad',
          mandal: 'Ichoda',
          village: 'Neradigonda',
          lat: '19.442200',
          lng: '78.462200',
          variety: 'Long Staple Bt',
          title: 'Hand-Picked Long Staple Raw Cotton',
          description:
            'Clean white first-flush cotton bolls picked dry with minimal leaf trash. Stored indoors in dry shelter near Adilabad NH-44 corridor.',
          qtyOrig: '30',
          qtyUnit: 'quintal',
          qtyKg: '3000',
          grade: 'A',
          pricePerKg: '70',
          priceDisplay: '7000',
          priceUnit: 'quintal',
          img: '/src/assets/images/crop_cotton_1798192408504.jpg',
        },
      ];

      for (const lot of sampleLots) {
        const crop = bySlug.get(lot.slug);
        const farmerId = farmerIds.get(lot.district);
        if (!crop || !farmerId) continue;
        const [inserted] = await db
          .insert(cropListings)
          .values({
            farmerId,
            cropId: crop.id,
            varietyName: lot.variety,
            title: lot.title,
            description: lot.description,
            quantityOriginal: lot.qtyOrig,
            quantityUnit: lot.qtyUnit,
            quantityKgTotal: lot.qtyKg,
            quantityKgAvailable: lot.qtyKg,
            qualityGrade: lot.grade,
            harvestDate: todayStr,
            availableFrom: todayStr,
            expectedPricePerKg: lot.pricePerKg,
            expectedPriceDisplay: lot.priceDisplay,
            priceUnit: lot.priceUnit,
            state: 'Telangana',
            district: lot.district,
            mandal: lot.mandal,
            village: lot.village,
            approxLat: lot.lat,
            approxLng: lot.lng,
            status: 'active',
          })
          .returning();

        if (inserted) {
          await db.insert(listingImages).values({
            listingId: inserted.id,
            imageUrl: lot.img,
            caption: `${lot.title} harvest lot`,
            sortOrder: 0,
          });
        }
      }
    }

    seededInProcess = true;
  } catch (err) {
    console.error('Seed check error:', err);
  }
}
