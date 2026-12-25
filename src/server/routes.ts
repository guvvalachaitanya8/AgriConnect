import { Router, type Response } from 'express';
import { and, asc, count, desc, eq, gte, ilike, lte, or, sql } from 'drizzle-orm';
import crypto from 'node:crypto';
import { z } from 'zod';
import { db } from '../db/index.ts';
import {
  auditLogs,
  cropListings,
  crops,
  cropVarieties,
  deliveries,
  disputes,
  distributorProfiles,
  distributorServiceAreas,
  farmerProfiles,
  listingImages,
  marketPrices,
  negotiationMessages,
  notifications,
  offers,
  orders,
  reviews,
  users,
} from '../db/schema.ts';
import { optionalAuth, requireAuth, requireRole, type AuthRequest } from '../middleware/auth.ts';
import { findDistrict, haversineDistanceKm, TELANGANA_DISTRICTS } from '../shared/locations.ts';
import { priceToPerKg, quantityToKg } from '../shared/units.ts';
import {
  counterOfferSchema,
  createDisputeSchema,
  createListingSchema,
  createOfferSchema,
  languageSchema,
  safeImageUrlSchema,
  updateDistributorProfileSchema,
  updateFarmerProfileSchema,
  updateOrderStatusSchema,
} from '../shared/validation.ts';
import { syncMarketPricesFromProvider } from './marketPriceProvider.ts';
import { ensureSeedData } from './seed.ts';
import { pushNotificationToUser } from './ws.ts';

export const apiRouter = Router();

// Ensure base reference catalog & sample mandi prices exist before handling read routes
apiRouter.use(async (_req, _res, next) => {
  await ensureSeedData();
  next();
});

async function createNotification(
  userId: string,
  title: string,
  body: string,
  type: string,
  relatedEntityType = '',
  relatedEntityId = '',
) {
  try {
    const [row] = await db
      .insert(notifications)
      .values({ userId, title, body, type, relatedEntityType, relatedEntityId })
      .returning();
    if (row) {
      pushNotificationToUser(userId, row);
    }
    return row;
  } catch (err) {
    console.error('Notification insert failed:', err);
    return null;
  }
}

async function writeAuditLog(
  actorUserId: string | null,
  action: string,
  entityType: string,
  entityId: string,
  details = '',
) {
  try {
    await db.insert(auditLogs).values({ actorUserId, action, entityType, entityId, details });
  } catch (err) {
    console.error('Audit log insert failed:', err);
  }
}

function sendError(res: Response, status: number, message: string) {
  res.status(status).json({ error: message });
}

const uuidParamSchema = z.string().uuid();

// -------------------- PUBLIC REFERENCE DATA --------------------

apiRouter.get('/locations/telangana', (_req, res) => {
  res.json({ state: 'Telangana', districts: TELANGANA_DISTRICTS });
});

apiRouter.get('/crops', async (_req, res) => {
  try {
    const cropRows = await db
      .select()
      .from(crops)
      .where(eq(crops.isActive, true))
      .orderBy(asc(crops.name));
    const varietyRows = await db.select().from(cropVarieties).orderBy(asc(cropVarieties.name));
    const varietiesByCrop = new Map<string, typeof varietyRows>();
    for (const v of varietyRows) {
      const list = varietiesByCrop.get(v.cropId) ?? [];
      list.push(v);
      varietiesByCrop.set(v.cropId, list);
    }
    res.json({
      crops: cropRows.map((c) => ({
        ...c,
        varieties: varietiesByCrop.get(c.id) ?? [],
      })),
    });
  } catch (err) {
    console.error('Failed to fetch crops:', err);
    sendError(res, 500, 'Unable to load crop catalogue.');
  }
});

// -------------------- AUTH & ACCOUNT --------------------

apiRouter.get('/auth/me', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = req.appUser!;
    const [farmerProfile] = await db
      .select()
      .from(farmerProfiles)
      .where(eq(farmerProfiles.userId, user.id))
      .limit(1);
    const [distributorProfile] = await db
      .select()
      .from(distributorProfiles)
      .where(eq(distributorProfiles.userId, user.id))
      .limit(1);
    const [{ unreadCount }] = await db
      .select({ unreadCount: count() })
      .from(notifications)
      .where(and(eq(notifications.userId, user.id), eq(notifications.isRead, false)));

    res.json({
      user,
      farmerProfile: farmerProfile ?? null,
      distributorProfile: distributorProfile ?? null,
      unreadNotifications: Number(unreadCount ?? 0),
    });
  } catch (err) {
    console.error('Failed to load profile:', err);
    sendError(res, 500, 'Unable to load account details.');
  }
});

apiRouter.post('/auth/onboard', requireAuth, async (req: AuthRequest, res) => {
  const schema = z.object({
    role: z.enum(['farmer', 'distributor']),
    fullName: z.string().trim().min(2).max(120).optional(),
    district: z.string().trim().max(80).optional(),
    businessName: z.string().trim().max(150).optional(),
    language: languageSchema.optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    sendError(res, 400, 'Invalid onboarding details.');
    return;
  }

  try {
    const user = req.appUser!;
    if (user.role === 'admin') {
      res.json({ user });
      return;
    }

    const [updated] = await db
      .update(users)
      .set({
        role: parsed.data.role,
        fullName: parsed.data.fullName || user.fullName,
        language: parsed.data.language || user.language,
        updatedAt: new Date(),
      })
      .where(eq(users.id, user.id))
      .returning();

    if (parsed.data.role === 'farmer') {
      const dist = findDistrict(parsed.data.district || '');
      await db
        .insert(farmerProfiles)
        .values({
          userId: user.id,
          state: 'Telangana',
          district: parsed.data.district || 'Rangareddy',
          approxLat: dist ? dist.lat.toFixed(6) : null,
          approxLng: dist ? dist.lng.toFixed(6) : null,
        })
        .onConflictDoUpdate({
          target: farmerProfiles.userId,
          set: {
            district: parsed.data.district || 'Rangareddy',
            approxLat: dist ? dist.lat.toFixed(6) : null,
            approxLng: dist ? dist.lng.toFixed(6) : null,
            updatedAt: new Date(),
          },
        });
    } else {
      await db
        .insert(distributorProfiles)
        .values({
          userId: user.id,
          state: 'Telangana',
          district: parsed.data.district || 'Hyderabad',
          businessName: parsed.data.businessName || `${updated.fullName} Agro Traders`,
          businessType: 'Wholesaler',
        })
        .onConflictDoUpdate({
          target: distributorProfiles.userId,
          set: {
            district: parsed.data.district || 'Hyderabad',
            businessName: parsed.data.businessName || `${updated.fullName} Agro Traders`,
            updatedAt: new Date(),
          },
        });
    }

    await writeAuditLog(user.id, 'ROLE_ONBOARD', 'users', user.id, `role=${parsed.data.role}`);
    res.json({ user: updated });
  } catch (err) {
    console.error('Onboarding failed:', err);
    sendError(res, 500, 'Unable to update role profile.');
  }
});

apiRouter.patch('/auth/language', requireAuth, async (req: AuthRequest, res) => {
  const parsed = z.object({ language: languageSchema }).safeParse(req.body);
  if (!parsed.success) {
    sendError(res, 400, 'Unsupported language.');
    return;
  }
  try {
    const [updated] = await db
      .update(users)
      .set({ language: parsed.data.language, updatedAt: new Date() })
      .where(eq(users.id, req.appUser!.id))
      .returning();
    res.json({ user: updated });
  } catch (err) {
    console.error('Language update failed:', err);
    sendError(res, 500, 'Unable to update language.');
  }
});

// -------------------- MARKET PRICES --------------------

apiRouter.get('/market-prices/today', async (req, res) => {
  try {
    const commodity = typeof req.query['commodity'] === 'string' ? req.query['commodity'].trim() : '';
    const district = typeof req.query['district'] === 'string' ? req.query['district'].trim() : '';

    const [latestRow] = await db
      .select({ arrivalDate: marketPrices.arrivalDate, fetchedAt: marketPrices.fetchedAt, source: marketPrices.source, isSample: marketPrices.isSample })
      .from(marketPrices)
      .orderBy(desc(marketPrices.arrivalDate), desc(marketPrices.fetchedAt))
      .limit(1);

    if (!latestRow) {
      res.json({ prices: [], isSample: true, source: 'NONE', lastUpdated: null, staleWarning: true });
      return;
    }

    const conditions = [eq(marketPrices.arrivalDate, latestRow.arrivalDate)];
    if (commodity) conditions.push(ilike(marketPrices.commodity, `%${commodity}%`));
    if (district) conditions.push(ilike(marketPrices.district, `%${district}%`));

    const todayRows = await db
      .select()
      .from(marketPrices)
      .where(and(...conditions))
      .orderBy(asc(marketPrices.commodity), asc(marketPrices.district));

    // Fetch previous day for delta calculation
    const [prevRow] = await db
      .select({ arrivalDate: marketPrices.arrivalDate })
      .from(marketPrices)
      .where(sql`${marketPrices.arrivalDate} < ${latestRow.arrivalDate}`)
      .orderBy(desc(marketPrices.arrivalDate))
      .limit(1);

    const prevMap = new Map<string, number>();
    if (prevRow) {
      const prevRows = await db
        .select()
        .from(marketPrices)
        .where(eq(marketPrices.arrivalDate, prevRow.arrivalDate));
      for (const p of prevRows) {
        prevMap.set(`${p.commodity}|${p.market}`, Number(p.modalPricePerQuintal));
      }
    }

    const prices = todayRows.map((row) => {
      const modalQ = Number(row.modalPricePerQuintal);
      const prevQ = prevMap.get(`${row.commodity}|${row.market}`) ?? modalQ;
      const changePct = prevQ > 0 ? Number((((modalQ - prevQ) / prevQ) * 100).toFixed(2)) : 0;
      return {
        ...row,
        minPricePerQuintal: Number(row.minPricePerQuintal),
        maxPricePerQuintal: Number(row.maxPricePerQuintal),
        modalPricePerQuintal: modalQ,
        minPricePerKg: Number((Number(row.minPricePerQuintal) / 100).toFixed(2)),
        maxPricePerKg: Number((Number(row.maxPricePerQuintal) / 100).toFixed(2)),
        modalPricePerKg: Number((modalQ / 100).toFixed(2)),
        previousModalPerQuintal: prevQ,
        changePct,
      };
    });

    const ageHours = (Date.now() - new Date(latestRow.fetchedAt).getTime()) / 3_600_000;
    const staleWarning = latestRow.isSample || ageHours > 24;

    res.json({
      prices,
      arrivalDate: latestRow.arrivalDate,
      lastUpdated: latestRow.fetchedAt,
      source: latestRow.source,
      isSample: latestRow.isSample,
      staleWarning,
    });
  } catch (err) {
    console.error('Failed to fetch market prices:', err);
    sendError(res, 500, 'Unable to load mandi prices.');
  }
});

apiRouter.get('/market-prices/history', async (req, res) => {
  try {
    const commodity = typeof req.query['commodity'] === 'string' && req.query['commodity'].trim()
      ? req.query['commodity'].trim()
      : 'Tomato';
    const district = typeof req.query['district'] === 'string' ? req.query['district'].trim() : '';

    const conditions = [ilike(marketPrices.commodity, commodity)];
    if (district) conditions.push(ilike(marketPrices.district, district));

    const rows = await db
      .select()
      .from(marketPrices)
      .where(and(...conditions))
      .orderBy(asc(marketPrices.arrivalDate));

    const grouped = new Map<string, { min: number[]; max: number[]; modal: number[]; isSample: boolean }>();
    for (const r of rows) {
      const entry = grouped.get(r.arrivalDate) ?? { min: [], max: [], modal: [], isSample: r.isSample };
      entry.min.push(Number(r.minPricePerQuintal));
      entry.max.push(Number(r.maxPricePerQuintal));
      entry.modal.push(Number(r.modalPricePerQuintal));
      grouped.set(r.arrivalDate, entry);
    }

    const series = Array.from(grouped.entries()).map(([date, g]) => {
      const avgModal = g.modal.reduce((a, b) => a + b, 0) / g.modal.length;
      const avgMin = g.min.reduce((a, b) => a + b, 0) / g.min.length;
      const avgMax = g.max.reduce((a, b) => a + b, 0) / g.max.length;
      return {
        date,
        minPerQuintal: Math.round(avgMin),
        maxPerQuintal: Math.round(avgMax),
        modalPerQuintal: Math.round(avgModal),
        modalPerKg: Number((avgModal / 100).toFixed(2)),
        isSample: g.isSample,
      };
    });

    res.json({ commodity, district: district || 'All Telangana', series });
  } catch (err) {
    console.error('Failed to fetch price history:', err);
    sendError(res, 500, 'Unable to load price trend history.');
  }
});

// -------------------- PUBLIC MARKETPLACE & LISTINGS --------------------

apiRouter.get('/listings', optionalAuth, async (req: AuthRequest, res) => {
  try {
    const search = typeof req.query['search'] === 'string' ? req.query['search'].trim() : '';
    const cropId = typeof req.query['cropId'] === 'string' ? req.query['cropId'].trim() : '';
    const district = typeof req.query['district'] === 'string' ? req.query['district'].trim() : '';
    const grade = typeof req.query['grade'] === 'string' ? req.query['grade'].trim() : '';
    const maxPriceKg = Number(req.query['maxPriceKg'] ?? 0);
    const minQtyKg = Number(req.query['minQtyKg'] ?? 0);
    const sortBy = typeof req.query['sort'] === 'string' ? req.query['sort'] : 'newest';
    const nearDistrict = typeof req.query['nearDistrict'] === 'string' ? req.query['nearDistrict'].trim() : '';
    const radiusKm = Number(req.query['radiusKm'] ?? 0);

    const conditions = [or(eq(cropListings.status, 'active'), eq(cropListings.status, 'partially_sold'))!];
    if (cropId && uuidParamSchema.safeParse(cropId).success) {
      conditions.push(eq(cropListings.cropId, cropId));
    }
    if (district) {
      conditions.push(ilike(cropListings.district, district));
    }
    if (grade && ['A+', 'A', 'B', 'C'].includes(grade)) {
      conditions.push(eq(cropListings.qualityGrade, grade));
    }
    if (maxPriceKg > 0 && Number.isFinite(maxPriceKg)) {
      conditions.push(lte(cropListings.expectedPricePerKg, maxPriceKg.toFixed(2)));
    }
    if (minQtyKg > 0 && Number.isFinite(minQtyKg)) {
      conditions.push(gte(cropListings.quantityKgAvailable, minQtyKg.toFixed(2)));
    }
    if (search) {
      conditions.push(
        or(
          ilike(cropListings.title, `%${search}%`),
          ilike(cropListings.varietyName, `%${search}%`),
          ilike(cropListings.district, `%${search}%`),
          ilike(crops.name, `%${search}%`),
        )!,
      );
    }

    const orderExpr =
      sortBy === 'price_asc'
        ? asc(cropListings.expectedPricePerKg)
        : sortBy === 'price_desc'
          ? desc(cropListings.expectedPricePerKg)
          : sortBy === 'qty_desc'
            ? desc(cropListings.quantityKgAvailable)
            : desc(cropListings.createdAt);

    const rows = await db
      .select({
        id: cropListings.id,
        title: cropListings.title,
        varietyName: cropListings.varietyName,
        description: cropListings.description,
        quantityOriginal: cropListings.quantityOriginal,
        quantityUnit: cropListings.quantityUnit,
        quantityKgTotal: cropListings.quantityKgTotal,
        quantityKgAvailable: cropListings.quantityKgAvailable,
        qualityGrade: cropListings.qualityGrade,
        harvestDate: cropListings.harvestDate,
        availableFrom: cropListings.availableFrom,
        expectedPricePerKg: cropListings.expectedPricePerKg,
        expectedPriceDisplay: cropListings.expectedPriceDisplay,
        priceUnit: cropListings.priceUnit,
        state: cropListings.state,
        district: cropListings.district,
        mandal: cropListings.mandal,
        village: cropListings.village,
        approxLat: cropListings.approxLat,
        approxLng: cropListings.approxLng,
        status: cropListings.status,
        createdAt: cropListings.createdAt,
        cropId: crops.id,
        cropName: crops.name,
        cropNameTe: crops.nameTe,
        cropCategory: crops.category,
        cropDefaultImage: crops.imageUrl,
        farmerId: users.id,
        farmerName: users.fullName,
        farmerVerified: users.isVerified,
        farmerUid: users.uid,
      })
      .from(cropListings)
      .innerJoin(crops, eq(cropListings.cropId, crops.id))
      .innerJoin(users, eq(cropListings.farmerId, users.id))
      .where(and(...conditions))
      .orderBy(orderExpr);

    const images = await db.select().from(listingImages).orderBy(asc(listingImages.sortOrder));
    const imagesByListing = new Map<string, typeof images>();
    for (const img of images) {
      const arr = imagesByListing.get(img.listingId) ?? [];
      arr.push(img);
      imagesByListing.set(img.listingId, arr);
    }

    const refCenter = nearDistrict ? findDistrict(nearDistrict) : undefined;
    const mapped = rows
      .map((r) => {
        const listingImgs = imagesByListing.get(r.id) ?? [];
        const distanceKm =
          refCenter && r.approxLat && r.approxLng
            ? Math.round(haversineDistanceKm(refCenter.lat, refCenter.lng, Number(r.approxLat), Number(r.approxLng)))
            : null;
        return {
          id: r.id,
          title: r.title,
          varietyName: r.varietyName,
          description: r.description,
          quantityKgTotal: Number(r.quantityKgTotal),
          quantityKgAvailable: Number(r.quantityKgAvailable),
          quantityUnit: r.quantityUnit,
          qualityGrade: r.qualityGrade,
          harvestDate: r.harvestDate,
          availableFrom: r.availableFrom,
          expectedPricePerKg: Number(r.expectedPricePerKg),
          expectedPriceDisplay: Number(r.expectedPriceDisplay),
          priceUnit: r.priceUnit,
          state: r.state,
          district: r.district,
          mandal: r.mandal,
          village: r.village,
          status: r.status,
          createdAt: r.createdAt,
          crop: {
            id: r.cropId,
            name: r.cropName,
            nameTe: r.cropNameTe,
            category: r.cropCategory,
          },
          farmer: {
            id: r.farmerId,
            name: r.farmerName,
            isVerified: r.farmerVerified,
            isSampleListing: r.farmerUid.startsWith('sample_ref_'),
          },
          images:
            listingImgs.length > 0
              ? listingImgs
              : r.cropDefaultImage
                ? [{ id: 'default', imageUrl: r.cropDefaultImage, caption: r.cropName, sortOrder: 0 }]
                : [],
          distanceKm,
        };
      })
      .filter((item) => {
        if (refCenter && radiusKm > 0 && item.distanceKm !== null) {
          return item.distanceKm <= radiusKm;
        }
        return true;
      });

    res.json({ listings: mapped, total: mapped.length });
  } catch (err) {
    console.error('Failed to fetch listings:', err);
    sendError(res, 500, 'Unable to load crop listings.');
  }
});

apiRouter.get('/listings/:id', optionalAuth, async (req: AuthRequest, res) => {
  const idParse = uuidParamSchema.safeParse(req.params['id']);
  if (!idParse.success) {
    sendError(res, 400, 'Invalid listing ID.');
    return;
  }

  try {
    const [row] = await db
      .select({
        id: cropListings.id,
        title: cropListings.title,
        varietyName: cropListings.varietyName,
        description: cropListings.description,
        quantityOriginal: cropListings.quantityOriginal,
        quantityUnit: cropListings.quantityUnit,
        quantityKgTotal: cropListings.quantityKgTotal,
        quantityKgAvailable: cropListings.quantityKgAvailable,
        qualityGrade: cropListings.qualityGrade,
        harvestDate: cropListings.harvestDate,
        availableFrom: cropListings.availableFrom,
        expectedPricePerKg: cropListings.expectedPricePerKg,
        expectedPriceDisplay: cropListings.expectedPriceDisplay,
        priceUnit: cropListings.priceUnit,
        state: cropListings.state,
        district: cropListings.district,
        mandal: cropListings.mandal,
        village: cropListings.village,
        status: cropListings.status,
        createdAt: cropListings.createdAt,
        cropId: crops.id,
        cropName: crops.name,
        cropNameTe: crops.nameTe,
        cropCategory: crops.category,
        cropDefaultImage: crops.imageUrl,
        farmerId: users.id,
        farmerName: users.fullName,
        farmerVerified: users.isVerified,
        farmerUid: users.uid,
      })
      .from(cropListings)
      .innerJoin(crops, eq(cropListings.cropId, crops.id))
      .innerJoin(users, eq(cropListings.farmerId, users.id))
      .where(eq(cropListings.id, idParse.data))
      .limit(1);

    if (!row) {
      sendError(res, 404, 'Crop listing not found.');
      return;
    }

    const images = await db
      .select()
      .from(listingImages)
      .where(eq(listingImages.listingId, row.id))
      .orderBy(asc(listingImages.sortOrder));

    const latestPrices = await db
      .select()
      .from(marketPrices)
      .where(ilike(marketPrices.commodity, row.cropName))
      .orderBy(desc(marketPrices.arrivalDate))
      .limit(4);

    res.json({
      listing: {
        id: row.id,
        title: row.title,
        varietyName: row.varietyName,
        description: row.description,
        quantityKgTotal: Number(row.quantityKgTotal),
        quantityKgAvailable: Number(row.quantityKgAvailable),
        quantityUnit: row.quantityUnit,
        qualityGrade: row.qualityGrade,
        harvestDate: row.harvestDate,
        availableFrom: row.availableFrom,
        expectedPricePerKg: Number(row.expectedPricePerKg),
        expectedPriceDisplay: Number(row.expectedPriceDisplay),
        priceUnit: row.priceUnit,
        state: row.state,
        district: row.district,
        mandal: row.mandal,
        village: row.village,
        status: row.status,
        createdAt: row.createdAt,
        crop: { id: row.cropId, name: row.cropName, nameTe: row.cropNameTe, category: row.cropCategory },
        farmer: {
          id: row.farmerId,
          name: row.farmerName,
          isVerified: row.farmerVerified,
          isSampleListing: row.farmerUid.startsWith('sample_ref_'),
        },
        images:
          images.length > 0
            ? images
            : row.cropDefaultImage
              ? [{ id: 'default', imageUrl: row.cropDefaultImage, caption: row.cropName, sortOrder: 0 }]
              : [],
      },
      referencePrices: latestPrices.map((p) => ({
        market: p.market,
        district: p.district,
        arrivalDate: p.arrivalDate,
        modalPricePerQuintal: Number(p.modalPricePerQuintal),
        modalPricePerKg: Number((Number(p.modalPricePerQuintal) / 100).toFixed(2)),
        isSample: p.isSample,
        source: p.source,
      })),
    });
  } catch (err) {
    console.error('Failed to fetch listing detail:', err);
    sendError(res, 500, 'Unable to load listing details.');
  }
});

// -------------------- FARMER ROUTES --------------------

apiRouter.get('/farmers/profile', requireAuth, async (req: AuthRequest, res) => {
  try {
    const [profile] = await db
      .select()
      .from(farmerProfiles)
      .where(eq(farmerProfiles.userId, req.appUser!.id))
      .limit(1);
    res.json({ profile: profile ?? null });
  } catch (err) {
    console.error('Farmer profile fetch failed:', err);
    sendError(res, 500, 'Unable to load farmer profile.');
  }
});

apiRouter.put('/farmers/profile', requireAuth, requireRole('farmer', 'admin'), async (req: AuthRequest, res) => {
  const parsed = updateFarmerProfileSchema.safeParse(req.body);
  if (!parsed.success) {
    sendError(res, 400, parsed.error.issues[0]?.message || 'Invalid profile fields.');
    return;
  }
  try {
    const data = parsed.data;
    const dist = findDistrict(data.district);
    await db
      .update(users)
      .set({
        fullName: data.fullName,
        phone: data.phone,
        ...(data.language ? { language: data.language } : {}),
        updatedAt: new Date(),
      })
      .where(eq(users.id, req.appUser!.id));

    const [profile] = await db
      .insert(farmerProfiles)
      .values({
        userId: req.appUser!.id,
        state: data.state,
        district: data.district,
        mandal: data.mandal,
        village: data.village,
        approxLat: dist ? dist.lat.toFixed(6) : null,
        approxLng: dist ? dist.lng.toFixed(6) : null,
        farmSizeAcres: data.farmSizeAcres !== undefined ? data.farmSizeAcres.toFixed(2) : null,
        primaryCrops: data.primaryCrops,
        bio: data.bio,
        updatedAt: new Date(),
      })
      .onConflictDoUpdate({
        target: farmerProfiles.userId,
        set: {
          state: data.state,
          district: data.district,
          mandal: data.mandal,
          village: data.village,
          approxLat: dist ? dist.lat.toFixed(6) : null,
          approxLng: dist ? dist.lng.toFixed(6) : null,
          farmSizeAcres: data.farmSizeAcres !== undefined ? data.farmSizeAcres.toFixed(2) : null,
          primaryCrops: data.primaryCrops,
          bio: data.bio,
          updatedAt: new Date(),
        },
      })
      .returning();

    res.json({ profile });
  } catch (err) {
    console.error('Farmer profile save failed:', err);
    sendError(res, 500, 'Unable to save farmer profile.');
  }
});

apiRouter.post('/listings', requireAuth, requireRole('farmer', 'admin'), async (req: AuthRequest, res) => {
  const parsed = createListingSchema.safeParse(req.body);
  if (!parsed.success) {
    sendError(res, 400, parsed.error.issues[0]?.message || 'Invalid listing details.');
    return;
  }

  try {
    const data = parsed.data;
    const [cropRow] = await db.select().from(crops).where(eq(crops.id, data.cropId)).limit(1);
    if (!cropRow) {
      sendError(res, 400, 'Selected crop does not exist.');
      return;
    }

    const qtyKg = quantityToKg(data.quantity, data.quantityUnit);
    const priceKg = priceToPerKg(data.expectedPrice, data.priceUnit);
    const dist = findDistrict(data.district);

    for (const img of data.images) {
      if (!safeImageUrlSchema(img.imageUrl)) {
        sendError(res, 400, 'Unsupported image format. Upload JPEG, PNG, or WebP.');
        return;
      }
    }

    const [created] = await db
      .insert(cropListings)
      .values({
        farmerId: req.appUser!.id,
        cropId: cropRow.id,
        varietyName: data.varietyName,
        title: data.title,
        description: data.description,
        quantityOriginal: data.quantity.toFixed(2),
        quantityUnit: data.quantityUnit,
        quantityKgTotal: qtyKg.toFixed(2),
        quantityKgAvailable: qtyKg.toFixed(2),
        qualityGrade: data.qualityGrade,
        harvestDate: data.harvestDate,
        availableFrom: data.availableFrom,
        expectedPricePerKg: priceKg.toFixed(2),
        expectedPriceDisplay: data.expectedPrice.toFixed(2),
        priceUnit: data.priceUnit,
        state: data.state,
        district: data.district,
        mandal: data.mandal,
        village: data.village,
        approxLat: dist ? dist.lat.toFixed(6) : null,
        approxLng: dist ? dist.lng.toFixed(6) : null,
        farmAddressPrivate: data.farmAddressPrivate,
        status: data.status,
      })
      .returning();

    if (data.images.length > 0) {
      await db.insert(listingImages).values(
        data.images.map((img, i) => ({
          listingId: created.id,
          imageUrl: img.imageUrl,
          caption: img.caption,
          sortOrder: i,
        })),
      );
    }

    await writeAuditLog(req.appUser!.id, 'LISTING_CREATED', 'crop_listings', created.id, created.title);
    res.status(201).json({ listing: created });
  } catch (err) {
    console.error('Create listing failed:', err);
    sendError(res, 500, 'Unable to publish crop listing.');
  }
});

apiRouter.delete('/listings/:id', requireAuth, async (req: AuthRequest, res) => {
  const idParse = uuidParamSchema.safeParse(req.params['id']);
  if (!idParse.success) {
    sendError(res, 400, 'Invalid listing ID.');
    return;
  }
  try {
    const [existing] = await db
      .select()
      .from(cropListings)
      .where(eq(cropListings.id, idParse.data))
      .limit(1);
    if (!existing) {
      sendError(res, 404, 'Listing not found.');
      return;
    }
    if (existing.farmerId !== req.appUser!.id && req.appUser!.role !== 'admin') {
      sendError(res, 403, 'You can only manage your own listings.');
      return;
    }
    await db
      .update(cropListings)
      .set({ status: 'removed', updatedAt: new Date() })
      .where(eq(cropListings.id, existing.id));
    await writeAuditLog(req.appUser!.id, 'LISTING_REMOVED', 'crop_listings', existing.id);
    res.json({ ok: true });
  } catch (err) {
    console.error('Delete listing failed:', err);
    sendError(res, 500, 'Unable to remove listing.');
  }
});

apiRouter.get('/farmers/listings', requireAuth, requireRole('farmer', 'admin'), async (req: AuthRequest, res) => {
  try {
    const rows = await db
      .select({
        id: cropListings.id,
        title: cropListings.title,
        varietyName: cropListings.varietyName,
        quantityKgTotal: cropListings.quantityKgTotal,
        quantityKgAvailable: cropListings.quantityKgAvailable,
        quantityUnit: cropListings.quantityUnit,
        expectedPricePerKg: cropListings.expectedPricePerKg,
        expectedPriceDisplay: cropListings.expectedPriceDisplay,
        priceUnit: cropListings.priceUnit,
        qualityGrade: cropListings.qualityGrade,
        district: cropListings.district,
        harvestDate: cropListings.harvestDate,
        status: cropListings.status,
        createdAt: cropListings.createdAt,
        cropName: crops.name,
        cropImage: crops.imageUrl,
      })
      .from(cropListings)
      .innerJoin(crops, eq(cropListings.cropId, crops.id))
      .where(and(eq(cropListings.farmerId, req.appUser!.id), sql`${cropListings.status} <> 'removed'`))
      .orderBy(desc(cropListings.createdAt));

    res.json({
      listings: rows.map((r) => ({
        ...r,
        quantityKgTotal: Number(r.quantityKgTotal),
        quantityKgAvailable: Number(r.quantityKgAvailable),
        expectedPricePerKg: Number(r.expectedPricePerKg),
        expectedPriceDisplay: Number(r.expectedPriceDisplay),
      })),
    });
  } catch (err) {
    console.error('Failed to fetch farmer listings:', err);
    sendError(res, 500, 'Unable to load your crop listings.');
  }
});

apiRouter.get('/farmers/dashboard', requireAuth, requireRole('farmer', 'admin'), async (req: AuthRequest, res) => {
  try {
    const farmerId = req.appUser!.id;
    const [profile] = await db
      .select()
      .from(farmerProfiles)
      .where(eq(farmerProfiles.userId, farmerId))
      .limit(1);
    const [{ activeListings }] = await db
      .select({ activeListings: count() })
      .from(cropListings)
      .where(
        and(
          eq(cropListings.farmerId, farmerId),
          or(eq(cropListings.status, 'active'), eq(cropListings.status, 'partially_sold')),
        ),
      );
    const [{ pendingOffers }] = await db
      .select({ pendingOffers: count() })
      .from(offers)
      .where(
        and(
          eq(offers.farmerId, farmerId),
          or(eq(offers.status, 'pending'), eq(offers.status, 'countered')),
        ),
      );
    const [{ confirmedOrders }] = await db
      .select({ confirmedOrders: count() })
      .from(orders)
      .where(and(eq(orders.farmerId, farmerId), sql`${orders.status} <> 'CANCELLED'`));

    const recentOffers = await db
      .select({
        id: offers.id,
        listingId: offers.listingId,
        currentQtyKg: offers.currentQtyKg,
        currentPricePerKg: offers.currentPricePerKg,
        currentTotalAmount: offers.currentTotalAmount,
        status: offers.status,
        lastActorRole: offers.lastActorRole,
        updatedAt: offers.updatedAt,
        listingTitle: cropListings.title,
        buyerName: users.fullName,
      })
      .from(offers)
      .innerJoin(cropListings, eq(offers.listingId, cropListings.id))
      .innerJoin(users, eq(offers.distributorId, users.id))
      .where(eq(offers.farmerId, farmerId))
      .orderBy(desc(offers.updatedAt))
      .limit(5);

    res.json({
      profile: profile ?? null,
      stats: {
        activeListings: Number(activeListings ?? 0),
        pendingOffers: Number(pendingOffers ?? 0),
        confirmedOrders: Number(confirmedOrders ?? 0),
      },
      recentOffers: recentOffers.map((o) => ({
        ...o,
        currentQtyKg: Number(o.currentQtyKg),
        currentPricePerKg: Number(o.currentPricePerKg),
        currentTotalAmount: Number(o.currentTotalAmount),
      })),
    });
  } catch (err) {
    console.error('Farmer dashboard fetch failed:', err);
    sendError(res, 500, 'Unable to load farmer dashboard.');
  }
});

// -------------------- DISTRIBUTOR ROUTES --------------------

apiRouter.get('/distributors/profile', requireAuth, async (req: AuthRequest, res) => {
  try {
    const [profile] = await db
      .select()
      .from(distributorProfiles)
      .where(eq(distributorProfiles.userId, req.appUser!.id))
      .limit(1);
    const areas = await db
      .select()
      .from(distributorServiceAreas)
      .where(eq(distributorServiceAreas.distributorId, req.appUser!.id));
    res.json({ profile: profile ?? null, serviceAreas: areas });
  } catch (err) {
    console.error('Distributor profile fetch failed:', err);
    sendError(res, 500, 'Unable to load business profile.');
  }
});

apiRouter.put(
  '/distributors/profile',
  requireAuth,
  requireRole('distributor', 'admin'),
  async (req: AuthRequest, res) => {
    const parsed = updateDistributorProfileSchema.safeParse(req.body);
    if (!parsed.success) {
      sendError(res, 400, parsed.error.issues[0]?.message || 'Invalid business profile details.');
      return;
    }
    try {
      const data = parsed.data;
      await db
        .update(users)
        .set({
          fullName: data.fullName,
          phone: data.phone,
          ...(data.language ? { language: data.language } : {}),
          updatedAt: new Date(),
        })
        .where(eq(users.id, req.appUser!.id));

      const [profile] = await db
        .insert(distributorProfiles)
        .values({
          userId: req.appUser!.id,
          businessName: data.businessName,
          businessType: data.businessType,
          gstNumber: data.gstNumber,
          licenseNumber: data.licenseNumber,
          state: data.state,
          district: data.district,
          address: data.address,
          serviceRadiusKm: data.serviceRadiusKm,
          bio: data.bio,
          updatedAt: new Date(),
        })
        .onConflictDoUpdate({
          target: distributorProfiles.userId,
          set: {
            businessName: data.businessName,
            businessType: data.businessType,
            gstNumber: data.gstNumber,
            licenseNumber: data.licenseNumber,
            state: data.state,
            district: data.district,
            address: data.address,
            serviceRadiusKm: data.serviceRadiusKm,
            bio: data.bio,
            updatedAt: new Date(),
          },
        })
        .returning();

      res.json({ profile });
    } catch (err) {
      console.error('Distributor profile save failed:', err);
      sendError(res, 500, 'Unable to save business profile.');
    }
  },
);

apiRouter.post(
  '/distributors/service-areas',
  requireAuth,
  requireRole('distributor', 'admin'),
  async (req: AuthRequest, res) => {
    const schema = z.object({
      district: z.string().trim().min(2).max(80),
      mandal: z.string().trim().max(80).optional().default(''),
      radiusKm: z.coerce.number().int().min(10).max(500).default(80),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      sendError(res, 400, 'Invalid service area.');
      return;
    }
    try {
      const [created] = await db
        .insert(distributorServiceAreas)
        .values({
          distributorId: req.appUser!.id,
          state: 'Telangana',
          district: parsed.data.district,
          mandal: parsed.data.mandal,
          radiusKm: parsed.data.radiusKm,
        })
        .returning();
      res.status(201).json({ serviceArea: created });
    } catch (err) {
      console.error('Add service area failed:', err);
      sendError(res, 500, 'Unable to save service area.');
    }
  },
);

apiRouter.delete(
  '/distributors/service-areas/:id',
  requireAuth,
  requireRole('distributor', 'admin'),
  async (req: AuthRequest, res) => {
    const idParse = uuidParamSchema.safeParse(req.params['id']);
    if (!idParse.success) {
      sendError(res, 400, 'Invalid area ID.');
      return;
    }
    await db
      .delete(distributorServiceAreas)
      .where(
        and(
          eq(distributorServiceAreas.id, idParse.data),
          eq(distributorServiceAreas.distributorId, req.appUser!.id),
        ),
      );
    res.json({ ok: true });
  },
);

apiRouter.get(
  '/distributors/dashboard',
  requireAuth,
  requireRole('distributor', 'admin'),
  async (req: AuthRequest, res) => {
    try {
      const distId = req.appUser!.id;
      const [profile] = await db
        .select()
        .from(distributorProfiles)
        .where(eq(distributorProfiles.userId, distId))
        .limit(1);
      const areas = await db
        .select()
        .from(distributorServiceAreas)
        .where(eq(distributorServiceAreas.distributorId, distId));
      const [{ activeOffers }] = await db
        .select({ activeOffers: count() })
        .from(offers)
        .where(
          and(
            eq(offers.distributorId, distId),
            or(eq(offers.status, 'pending'), eq(offers.status, 'countered')),
          ),
        );
      const [{ confirmedPurchases }] = await db
        .select({ confirmedPurchases: count() })
        .from(orders)
        .where(and(eq(orders.distributorId, distId), sql`${orders.status} <> 'CANCELLED'`));

      const [{ availableListings }] = await db
        .select({ availableListings: count() })
        .from(cropListings)
        .where(or(eq(cropListings.status, 'active'), eq(cropListings.status, 'partially_sold')));

      res.json({
        profile: profile ?? null,
        serviceAreas: areas,
        stats: {
          availableListings: Number(availableListings ?? 0),
          activeOffers: Number(activeOffers ?? 0),
          confirmedPurchases: Number(confirmedPurchases ?? 0),
        },
      });
    } catch (err) {
      console.error('Distributor dashboard failed:', err);
      sendError(res, 500, 'Unable to load distributor dashboard.');
    }
  },
);

// -------------------- OFFERS & TRANSACTIONAL NEGOTIATION ENGINE --------------------

apiRouter.get('/offers', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = req.appUser!;
    const condition =
      user.role === 'admin'
        ? undefined
        : user.role === 'distributor'
          ? eq(offers.distributorId, user.id)
          : eq(offers.farmerId, user.id);

    const rows = await db
      .select({
        id: offers.id,
        listingId: offers.listingId,
        farmerId: offers.farmerId,
        distributorId: offers.distributorId,
        currentQtyKg: offers.currentQtyKg,
        currentPricePerKg: offers.currentPricePerKg,
        currentTotalAmount: offers.currentTotalAmount,
        lastActorRole: offers.lastActorRole,
        status: offers.status,
        deliveryPreference: offers.deliveryPreference,
        expiresAt: offers.expiresAt,
        updatedAt: offers.updatedAt,
        listingTitle: cropListings.title,
        listingDistrict: cropListings.district,
        listingAvailableKg: cropListings.quantityKgAvailable,
        listingExpectedPricePerKg: cropListings.expectedPricePerKg,
        cropName: crops.name,
      })
      .from(offers)
      .innerJoin(cropListings, eq(offers.listingId, cropListings.id))
      .innerJoin(crops, eq(cropListings.cropId, crops.id))
      .where(condition)
      .orderBy(desc(offers.updatedAt));

    const userRows = await db.select({ id: users.id, fullName: users.fullName }).from(users);
    const nameById = new Map(userRows.map((u) => [u.id, u.fullName]));

    res.json({
      offers: rows.map((o) => ({
        ...o,
        currentQtyKg: Number(o.currentQtyKg),
        currentPricePerKg: Number(o.currentPricePerKg),
        currentTotalAmount: Number(o.currentTotalAmount),
        listingAvailableKg: Number(o.listingAvailableKg),
        listingExpectedPricePerKg: Number(o.listingExpectedPricePerKg),
        farmerName: nameById.get(o.farmerId) ?? 'Farmer',
        distributorName: nameById.get(o.distributorId) ?? 'Distributor',
      })),
    });
  } catch (err) {
    console.error('Failed to list offers:', err);
    sendError(res, 500, 'Unable to load offers.');
  }
});

apiRouter.post('/offers', requireAuth, requireRole('distributor', 'admin'), async (req: AuthRequest, res) => {
  const parsed = createOfferSchema.safeParse(req.body);
  if (!parsed.success) {
    sendError(res, 400, parsed.error.issues[0]?.message || 'Invalid offer parameters.');
    return;
  }

  try {
    const data = parsed.data;
    const [listing] = await db
      .select()
      .from(cropListings)
      .where(eq(cropListings.id, data.listingId))
      .limit(1);

    if (!listing || !['active', 'partially_sold'].includes(listing.status)) {
      sendError(res, 400, 'This crop listing is no longer available for offers.');
      return;
    }
    if (listing.farmerId === req.appUser!.id) {
      sendError(res, 400, 'You cannot submit an offer on your own listing.');
      return;
    }
    const availableKg = Number(listing.quantityKgAvailable);
    if (data.quantityKg > availableKg) {
      sendError(res, 400, `Requested quantity exceeds available stock (${availableKg} kg).`);
      return;
    }

    const totalAmount = Number((data.quantityKg * data.pricePerKg).toFixed(2));
    const expiresAt = new Date(Date.now() + data.expiresInHours * 3_600_000);

    const [created] = await db
      .insert(offers)
      .values({
        listingId: listing.id,
        farmerId: listing.farmerId,
        distributorId: req.appUser!.id,
        currentQtyKg: data.quantityKg.toFixed(2),
        currentPricePerKg: data.pricePerKg.toFixed(2),
        currentTotalAmount: totalAmount.toFixed(2),
        lastActorRole: 'distributor',
        status: 'pending',
        deliveryPreference: data.deliveryPreference,
        notes: data.notes,
        expiresAt,
      })
      .returning();

    await db.insert(negotiationMessages).values({
      offerId: created.id,
      senderId: req.appUser!.id,
      senderRole: 'distributor',
      action: 'offer',
      proposedQtyKg: data.quantityKg.toFixed(2),
      proposedPricePerKg: data.pricePerKg.toFixed(2),
      message: data.notes || `Initial offer: ${data.quantityKg} kg at ₹${data.pricePerKg}/kg.`,
    });

    await createNotification(
      listing.farmerId,
      'New purchase offer received',
      `${req.appUser!.fullName} offered ₹${data.pricePerKg}/kg for ${data.quantityKg} kg of ${listing.title}.`,
      'offer_received',
      'offer',
      created.id,
    );

    await writeAuditLog(req.appUser!.id, 'OFFER_CREATED', 'offers', created.id, `total=${totalAmount}`);
    res.status(201).json({ offer: created });
  } catch (err) {
    console.error('Create offer failed:', err);
    sendError(res, 500, 'Unable to submit offer.');
  }
});

apiRouter.get('/offers/:id', requireAuth, async (req: AuthRequest, res) => {
  const idParse = uuidParamSchema.safeParse(req.params['id']);
  if (!idParse.success) {
    sendError(res, 400, 'Invalid offer ID.');
    return;
  }
  try {
    const [offer] = await db.select().from(offers).where(eq(offers.id, idParse.data)).limit(1);
    if (!offer) {
      sendError(res, 404, 'Offer not found.');
      return;
    }
    const u = req.appUser!;
    if (offer.farmerId !== u.id && offer.distributorId !== u.id && u.role !== 'admin') {
      sendError(res, 403, 'You do not have access to this negotiation.');
      return;
    }

    const [listing] = await db
      .select({
        id: cropListings.id,
        title: cropListings.title,
        varietyName: cropListings.varietyName,
        district: cropListings.district,
        quantityKgAvailable: cropListings.quantityKgAvailable,
        expectedPricePerKg: cropListings.expectedPricePerKg,
        status: cropListings.status,
      })
      .from(cropListings)
      .where(eq(cropListings.id, offer.listingId))
      .limit(1);

    const msgs = await db
      .select({
        id: negotiationMessages.id,
        senderId: negotiationMessages.senderId,
        senderRole: negotiationMessages.senderRole,
        action: negotiationMessages.action,
        proposedQtyKg: negotiationMessages.proposedQtyKg,
        proposedPricePerKg: negotiationMessages.proposedPricePerKg,
        message: negotiationMessages.message,
        createdAt: negotiationMessages.createdAt,
        senderName: users.fullName,
      })
      .from(negotiationMessages)
      .innerJoin(users, eq(negotiationMessages.senderId, users.id))
      .where(eq(negotiationMessages.offerId, offer.id))
      .orderBy(asc(negotiationMessages.createdAt));

    res.json({
      offer: {
        ...offer,
        currentQtyKg: Number(offer.currentQtyKg),
        currentPricePerKg: Number(offer.currentPricePerKg),
        currentTotalAmount: Number(offer.currentTotalAmount),
      },
      listing: listing
        ? {
            ...listing,
            quantityKgAvailable: Number(listing.quantityKgAvailable),
            expectedPricePerKg: Number(listing.expectedPricePerKg),
          }
        : null,
      messages: msgs.map((m) => ({
        ...m,
        proposedQtyKg: Number(m.proposedQtyKg),
        proposedPricePerKg: Number(m.proposedPricePerKg),
      })),
    });
  } catch (err) {
    console.error('Offer detail fetch failed:', err);
    sendError(res, 500, 'Unable to load negotiation details.');
  }
});

apiRouter.post('/offers/:id/counter', requireAuth, async (req: AuthRequest, res) => {
  const idParse = uuidParamSchema.safeParse(req.params['id']);
  const parsed = counterOfferSchema.safeParse(req.body);
  if (!idParse.success || !parsed.success) {
    sendError(res, 400, 'Invalid counteroffer details.');
    return;
  }

  try {
    const user = req.appUser!;
    const [offer] = await db.select().from(offers).where(eq(offers.id, idParse.data)).limit(1);
    if (!offer) {
      sendError(res, 404, 'Offer not found.');
      return;
    }
    const isFarmer = offer.farmerId === user.id;
    const isDistributor = offer.distributorId === user.id;
    if (!isFarmer && !isDistributor) {
      sendError(res, 403, 'Not authorized to counter this offer.');
      return;
    }
    if (!['pending', 'countered'].includes(offer.status)) {
      sendError(res, 400, 'This negotiation is already closed.');
      return;
    }
    if (new Date(offer.expiresAt).getTime() < Date.now()) {
      sendError(res, 400, 'This offer has expired.');
      return;
    }

    const [listing] = await db
      .select()
      .from(cropListings)
      .where(eq(cropListings.id, offer.listingId))
      .limit(1);
    if (!listing || parsed.data.quantityKg > Number(listing.quantityKgAvailable)) {
      sendError(res, 400, 'Counter quantity exceeds currently available harvest stock.');
      return;
    }

    const role = isFarmer ? 'farmer' : 'distributor';
    const totalAmount = Number((parsed.data.quantityKg * parsed.data.pricePerKg).toFixed(2));

    const [updated] = await db
      .update(offers)
      .set({
        currentQtyKg: parsed.data.quantityKg.toFixed(2),
        currentPricePerKg: parsed.data.pricePerKg.toFixed(2),
        currentTotalAmount: totalAmount.toFixed(2),
        lastActorRole: role,
        status: 'countered',
        updatedAt: new Date(),
      })
      .where(eq(offers.id, offer.id))
      .returning();

    await db.insert(negotiationMessages).values({
      offerId: offer.id,
      senderId: user.id,
      senderRole: role,
      action: 'counter',
      proposedQtyKg: parsed.data.quantityKg.toFixed(2),
      proposedPricePerKg: parsed.data.pricePerKg.toFixed(2),
      message:
        parsed.data.message ||
        `Counteroffer: ${parsed.data.quantityKg} kg at ₹${parsed.data.pricePerKg}/kg.`,
    });

    const recipientId = isFarmer ? offer.distributorId : offer.farmerId;
    await createNotification(
      recipientId,
      'Counteroffer received',
      `${user.fullName} countered with ₹${parsed.data.pricePerKg}/kg for ${parsed.data.quantityKg} kg.`,
      'offer_countered',
      'offer',
      offer.id,
    );

    res.json({ offer: updated });
  } catch (err) {
    console.error('Counteroffer failed:', err);
    sendError(res, 500, 'Unable to send counteroffer.');
  }
});

apiRouter.post('/offers/:id/accept', requireAuth, async (req: AuthRequest, res) => {
  const idParse = uuidParamSchema.safeParse(req.params['id']);
  if (!idParse.success) {
    sendError(res, 400, 'Invalid offer ID.');
    return;
  }

  try {
    const user = req.appUser!;
    const result = await db.transaction(async (tx) => {
      // Lock offer row to prevent double acceptance
      const offerLock = await tx.execute(
        sql`SELECT * FROM offers WHERE id = ${idParse.data} FOR UPDATE`,
      );
      const lockedOffer = offerLock.rows[0] as Record<string, unknown> | undefined;
      if (!lockedOffer) {
        return { error: 'Offer not found.', status: 404 as const };
      }

      const farmerId = String(lockedOffer['farmer_id']);
      const distributorId = String(lockedOffer['distributor_id']);
      const listingId = String(lockedOffer['listing_id']);
      const lastActorRole = String(lockedOffer['last_actor_role']);
      const currentStatus = String(lockedOffer['status']);
      const expiresAt = new Date(String(lockedOffer['expires_at']));

      const isFarmer = farmerId === user.id;
      const isDistributor = distributorId === user.id;
      if (!isFarmer && !isDistributor) {
        return { error: 'You are not a participant in this offer.', status: 403 as const };
      }
      if (!['pending', 'countered'].includes(currentStatus)) {
        return { error: 'This offer has already been closed.', status: 400 as const };
      }
      if (expiresAt.getTime() < Date.now()) {
        return { error: 'This offer has expired.', status: 400 as const };
      }
      const actorRole = isFarmer ? 'farmer' : 'distributor';
      if (actorRole === lastActorRole) {
        return { error: 'Waiting for the other party to respond before accepting.', status: 400 as const };
      }

      // Lock crop listing row to prevent overselling under concurrent requests
      const listingLock = await tx.execute(
        sql`SELECT * FROM crop_listings WHERE id = ${listingId} FOR UPDATE`,
      );
      const lockedListing = listingLock.rows[0] as Record<string, unknown> | undefined;
      if (!lockedListing) {
        return { error: 'Associated crop listing not found.', status: 404 as const };
      }

      const availableKg = Number(lockedListing['quantity_kg_available']);
      const agreedQtyKg = Number(lockedOffer['current_qty_kg']);
      const agreedPricePerKg = Number(lockedOffer['current_price_per_kg']);
      if (agreedQtyKg <= 0 || agreedQtyKg > availableKg) {
        return {
          error: `Insufficient remaining stock (${availableKg} kg available).`,
          status: 409 as const,
        };
      }

      const totalAmount = Number((agreedQtyKg * agreedPricePerKg).toFixed(2));
      const remainingKg = Number((availableKg - agreedQtyKg).toFixed(2));
      const newListingStatus = remainingKg <= 0.01 ? 'sold_out' : 'partially_sold';

      await tx
        .update(cropListings)
        .set({
          quantityKgAvailable: Math.max(0, remainingKg).toFixed(2),
          status: newListingStatus,
          updatedAt: new Date(),
        })
        .where(eq(cropListings.id, listingId));

      await tx
        .update(offers)
        .set({ status: 'accepted', updatedAt: new Date() })
        .where(eq(offers.id, idParse.data));

      await tx.insert(negotiationMessages).values({
        offerId: idParse.data,
        senderId: user.id,
        senderRole: actorRole,
        action: 'accept',
        proposedQtyKg: agreedQtyKg.toFixed(2),
        proposedPricePerKg: agreedPricePerKg.toFixed(2),
        message: `Terms accepted: ${agreedQtyKg} kg at ₹${agreedPricePerKg}/kg.`,
      });

      const [cropRow] = await tx
        .select({ name: crops.name })
        .from(crops)
        .where(eq(crops.id, String(lockedListing['crop_id'])))
        .limit(1);

      const [distProfile] = await tx
        .select({ district: distributorProfiles.district, address: distributorProfiles.address })
        .from(distributorProfiles)
        .where(eq(distributorProfiles.userId, distributorId))
        .limit(1);

      const orderNumber = `AGC-${new Date().getFullYear()}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
      const pickupLocation = [
        String(lockedListing['village'] || ''),
        String(lockedListing['mandal'] || ''),
        String(lockedListing['district'] || ''),
        'Telangana',
      ]
        .filter(Boolean)
        .join(', ');

      const deliveryLocation =
        [distProfile?.address, distProfile?.district, 'Telangana'].filter(Boolean).join(', ') ||
        'Telangana';

      const [order] = await tx
        .insert(orders)
        .values({
          orderNumber,
          offerId: idParse.data,
          listingId,
          farmerId,
          distributorId,
          cropName: cropRow?.name ?? String(lockedListing['title']),
          varietyName: String(lockedListing['variety_name'] || ''),
          agreedQtyKg: agreedQtyKg.toFixed(2),
          agreedPricePerKg: agreedPricePerKg.toFixed(2),
          totalAmount: totalAmount.toFixed(2),
          pickupLocation,
          deliveryLocation,
          transportMode: String(lockedOffer['delivery_preference'] || 'Farm pickup'),
          status: 'CONFIRMED',
          idempotencyKey: `offer-accept-${idParse.data}`,
        })
        .returning();

      await tx.insert(deliveries).values({ orderId: order.id });

      return { order, farmerId, distributorId, remainingKg };
    });

    if ('error' in result || !result.order) {
      sendError(
        res,
        ('status' in result && typeof result.status === 'number' ? result.status : 400),
        ('error' in result && typeof result.error === 'string' ? result.error : 'Offer could not be accepted.'),
      );
      return;
    }

    const counterpartyId = result.farmerId === user.id ? result.distributorId : result.farmerId;
    await createNotification(
      counterpartyId,
      'Order confirmed',
      `Order ${result.order.orderNumber} created for ${result.order.agreedQtyKg} kg at ₹${result.order.agreedPricePerKg}/kg.`,
      'offer_accepted',
      'order',
      result.order.id,
    );
    await writeAuditLog(
      user.id,
      'OFFER_ACCEPTED_ORDER_CREATED',
      'orders',
      result.order.id,
      `order=${result.order.orderNumber} remainingKg=${result.remainingKg}`,
    );

    res.status(201).json({ order: result.order, remainingListingKg: result.remainingKg });
  } catch (err) {
    console.error('Accept offer failed:', err);
    sendError(res, 500, 'Unable to accept offer due to a transaction conflict.');
  }
});

apiRouter.post('/offers/:id/reject', requireAuth, async (req: AuthRequest, res) => {
  const idParse = uuidParamSchema.safeParse(req.params['id']);
  if (!idParse.success) {
    sendError(res, 400, 'Invalid offer ID.');
    return;
  }
  try {
    const user = req.appUser!;
    const [offer] = await db.select().from(offers).where(eq(offers.id, idParse.data)).limit(1);
    if (!offer) {
      sendError(res, 404, 'Offer not found.');
      return;
    }
    const isFarmer = offer.farmerId === user.id;
    const isDistributor = offer.distributorId === user.id;
    if (!isFarmer && !isDistributor) {
      sendError(res, 403, 'Not authorized.');
      return;
    }
    await db.update(offers).set({ status: 'rejected', updatedAt: new Date() }).where(eq(offers.id, offer.id));
    await db.insert(negotiationMessages).values({
      offerId: offer.id,
      senderId: user.id,
      senderRole: isFarmer ? 'farmer' : 'distributor',
      action: 'reject',
      proposedQtyKg: offer.currentQtyKg,
      proposedPricePerKg: offer.currentPricePerKg,
      message: 'Offer declined.',
    });
    await createNotification(
      isFarmer ? offer.distributorId : offer.farmerId,
      'Offer declined',
      `${user.fullName} declined the current offer terms.`,
      'offer_rejected',
      'offer',
      offer.id,
    );
    res.json({ ok: true });
  } catch (err) {
    console.error('Reject offer failed:', err);
    sendError(res, 500, 'Unable to decline offer.');
  }
});

apiRouter.post('/offers/:id/withdraw', requireAuth, async (req: AuthRequest, res) => {
  const idParse = uuidParamSchema.safeParse(req.params['id']);
  if (!idParse.success) {
    sendError(res, 400, 'Invalid offer ID.');
    return;
  }
  try {
    const [offer] = await db.select().from(offers).where(eq(offers.id, idParse.data)).limit(1);
    if (!offer || offer.distributorId !== req.appUser!.id) {
      sendError(res, 403, 'Only the submitting distributor can withdraw this offer.');
      return;
    }
    await db.update(offers).set({ status: 'withdrawn', updatedAt: new Date() }).where(eq(offers.id, offer.id));
    res.json({ ok: true });
  } catch (err) {
    console.error('Withdraw offer failed:', err);
    sendError(res, 500, 'Unable to withdraw offer.');
  }
});

// -------------------- ORDERS & LOGISTICS --------------------

apiRouter.get('/orders', requireAuth, async (req: AuthRequest, res) => {
  try {
    const user = req.appUser!;
    const condition =
      user.role === 'admin'
        ? undefined
        : user.role === 'distributor'
          ? eq(orders.distributorId, user.id)
          : eq(orders.farmerId, user.id);

    const rows = await db.select().from(orders).where(condition).orderBy(desc(orders.createdAt));
    const userRows = await db.select({ id: users.id, fullName: users.fullName }).from(users);
    const nameMap = new Map(userRows.map((u) => [u.id, u.fullName]));
    const deliveryRows = await db.select().from(deliveries);
    const deliveryMap = new Map(deliveryRows.map((d) => [d.orderId, d]));

    res.json({
      orders: rows.map((o) => ({
        ...o,
        agreedQtyKg: Number(o.agreedQtyKg),
        agreedPricePerKg: Number(o.agreedPricePerKg),
        totalAmount: Number(o.totalAmount),
        farmerName: nameMap.get(o.farmerId) ?? 'Farmer',
        distributorName: nameMap.get(o.distributorId) ?? 'Distributor',
        delivery: deliveryMap.get(o.id) ?? null,
      })),
    });
  } catch (err) {
    console.error('Orders fetch failed:', err);
    sendError(res, 500, 'Unable to load orders.');
  }
});

apiRouter.patch('/orders/:id/status', requireAuth, async (req: AuthRequest, res) => {
  const idParse = uuidParamSchema.safeParse(req.params['id']);
  const parsed = updateOrderStatusSchema.safeParse(req.body);
  if (!idParse.success || !parsed.success) {
    sendError(res, 400, 'Invalid order update payload.');
    return;
  }
  try {
    const user = req.appUser!;
    const [order] = await db.select().from(orders).where(eq(orders.id, idParse.data)).limit(1);
    if (!order) {
      sendError(res, 404, 'Order not found.');
      return;
    }
    if (order.farmerId !== user.id && order.distributorId !== user.id && user.role !== 'admin') {
      sendError(res, 403, 'Not authorized to update this order.');
      return;
    }

    const [updated] = await db
      .update(orders)
      .set({
        status: parsed.data.status,
        ...(parsed.data.scheduledPickupDate ? { scheduledPickupDate: parsed.data.scheduledPickupDate } : {}),
        updatedAt: new Date(),
      })
      .where(eq(orders.id, order.id))
      .returning();

    await db
      .insert(deliveries)
      .values({
        orderId: order.id,
        vehicleNumber: parsed.data.vehicleNumber ?? '',
        driverName: parsed.data.driverName ?? '',
        driverPhone: parsed.data.driverPhone ?? '',
        trackingNote: parsed.data.trackingNote ?? '',
        updatedAt: new Date(),
      })
      .onConflictDoUpdate({
        target: deliveries.orderId,
        set: {
          ...(parsed.data.vehicleNumber !== undefined ? { vehicleNumber: parsed.data.vehicleNumber } : {}),
          ...(parsed.data.driverName !== undefined ? { driverName: parsed.data.driverName } : {}),
          ...(parsed.data.driverPhone !== undefined ? { driverPhone: parsed.data.driverPhone } : {}),
          ...(parsed.data.trackingNote !== undefined ? { trackingNote: parsed.data.trackingNote } : {}),
          updatedAt: new Date(),
        },
      });

    const counterparty = order.farmerId === user.id ? order.distributorId : order.farmerId;
    await createNotification(
      counterparty,
      `Order ${order.orderNumber} updated`,
      `Order status changed to ${parsed.data.status.replaceAll('_', ' ')}.`,
      'order_status',
      'order',
      order.id,
    );

    res.json({ order: updated });
  } catch (err) {
    console.error('Order status update failed:', err);
    sendError(res, 500, 'Unable to update order status.');
  }
});

apiRouter.post('/orders/:id/disputes', requireAuth, async (req: AuthRequest, res) => {
  const idParse = uuidParamSchema.safeParse(req.params['id']);
  const parsed = createDisputeSchema.safeParse({ ...req.body, orderId: req.params['id'] });
  if (!idParse.success || !parsed.success) {
    sendError(res, 400, 'Please describe the issue clearly.');
    return;
  }
  try {
    const [order] = await db.select().from(orders).where(eq(orders.id, idParse.data)).limit(1);
    if (!order) {
      sendError(res, 404, 'Order not found.');
      return;
    }
    if (order.farmerId !== req.appUser!.id && order.distributorId !== req.appUser!.id) {
      sendError(res, 403, 'Not authorized.');
      return;
    }
    const [created] = await db
      .insert(disputes)
      .values({
        orderId: order.id,
        raisedByUserId: req.appUser!.id,
        reason: parsed.data.reason,
        description: parsed.data.description,
      })
      .returning();
    await db.update(orders).set({ status: 'DISPUTED', updatedAt: new Date() }).where(eq(orders.id, order.id));
    res.status(201).json({ dispute: created });
  } catch (err) {
    console.error('Dispute create failed:', err);
    sendError(res, 500, 'Unable to file dispute.');
  }
});

apiRouter.post('/orders/:id/reviews', requireAuth, async (req: AuthRequest, res) => {
  const schema = z.object({ rating: z.coerce.number().int().min(1).max(5), comment: z.string().max(400).optional().default('') });
  const idParse = uuidParamSchema.safeParse(req.params['id']);
  const parsed = schema.safeParse(req.body);
  if (!idParse.success || !parsed.success) {
    sendError(res, 400, 'Invalid review details.');
    return;
  }
  const [order] = await db.select().from(orders).where(eq(orders.id, idParse.data)).limit(1);
  if (!order || (order.farmerId !== req.appUser!.id && order.distributorId !== req.appUser!.id)) {
    sendError(res, 403, 'Not authorized to review this order.');
    return;
  }
  const revieweeId = order.farmerId === req.appUser!.id ? order.distributorId : order.farmerId;
  const [created] = await db
    .insert(reviews)
    .values({ orderId: order.id, reviewerId: req.appUser!.id, revieweeId, rating: parsed.data.rating, comment: parsed.data.comment })
    .returning();
  res.status(201).json({ review: created });
});

// -------------------- NOTIFICATIONS --------------------

apiRouter.get('/notifications', requireAuth, async (req: AuthRequest, res) => {
  try {
    const rows = await db
      .select()
      .from(notifications)
      .where(eq(notifications.userId, req.appUser!.id))
      .orderBy(desc(notifications.createdAt))
      .limit(50);
    res.json({ notifications: rows });
  } catch (err) {
    console.error('Notifications fetch failed:', err);
    sendError(res, 500, 'Unable to load notifications.');
  }
});

apiRouter.patch('/notifications/:id/read', requireAuth, async (req: AuthRequest, res) => {
  const idParse = uuidParamSchema.safeParse(req.params['id']);
  if (!idParse.success) {
    sendError(res, 400, 'Invalid notification ID.');
    return;
  }
  await db
    .update(notifications)
    .set({ isRead: true })
    .where(and(eq(notifications.id, idParse.data), eq(notifications.userId, req.appUser!.id)));
  res.json({ ok: true });
});

apiRouter.post('/notifications/read-all', requireAuth, async (req: AuthRequest, res) => {
  await db
    .update(notifications)
    .set({ isRead: true })
    .where(eq(notifications.userId, req.appUser!.id));
  res.json({ ok: true });
});

// -------------------- ADMIN ROUTES --------------------

apiRouter.get('/admin/dashboard', requireAuth, requireRole('admin'), async (_req, res) => {
  try {
    const [{ totalUsers }] = await db.select({ totalUsers: count() }).from(users);
    const [{ totalListings }] = await db.select({ totalListings: count() }).from(cropListings);
    const [{ totalOffers }] = await db.select({ totalOffers: count() }).from(offers);
    const [{ totalOrders }] = await db.select({ totalOrders: count() }).from(orders);
    const [{ openDisputes }] = await db
      .select({ openDisputes: count() })
      .from(disputes)
      .where(eq(disputes.status, 'open'));

    const allUsers = await db.select().from(users).orderBy(desc(users.createdAt)).limit(50);
    const allListings = await db
      .select({
        id: cropListings.id,
        title: cropListings.title,
        district: cropListings.district,
        quantityKgAvailable: cropListings.quantityKgAvailable,
        expectedPricePerKg: cropListings.expectedPricePerKg,
        status: cropListings.status,
        farmerName: users.fullName,
      })
      .from(cropListings)
      .innerJoin(users, eq(cropListings.farmerId, users.id))
      .orderBy(desc(cropListings.createdAt))
      .limit(50);
    const allDisputes = await db.select().from(disputes).orderBy(desc(disputes.createdAt)).limit(30);
    const logs = await db.select().from(auditLogs).orderBy(desc(auditLogs.createdAt)).limit(30);

    res.json({
      stats: {
        totalUsers: Number(totalUsers ?? 0),
        totalListings: Number(totalListings ?? 0),
        totalOffers: Number(totalOffers ?? 0),
        totalOrders: Number(totalOrders ?? 0),
        openDisputes: Number(openDisputes ?? 0),
      },
      users: allUsers,
      listings: allListings.map((l) => ({
        ...l,
        quantityKgAvailable: Number(l.quantityKgAvailable),
        expectedPricePerKg: Number(l.expectedPricePerKg),
      })),
      disputes: allDisputes,
      auditLogs: logs,
    });
  } catch (err) {
    console.error('Admin dashboard fetch failed:', err);
    sendError(res, 500, 'Unable to load admin overview.');
  }
});

apiRouter.patch('/admin/users/:id/verify', requireAuth, requireRole('admin'), async (req: AuthRequest, res) => {
  const idParse = uuidParamSchema.safeParse(req.params['id']);
  const schema = z.object({ isVerified: z.boolean().optional(), isSuspended: z.boolean().optional() });
  const parsed = schema.safeParse(req.body);
  if (!idParse.success || !parsed.success) {
    sendError(res, 400, 'Invalid update payload.');
    return;
  }
  const [updated] = await db
    .update(users)
    .set({
      ...(parsed.data.isVerified !== undefined ? { isVerified: parsed.data.isVerified } : {}),
      ...(parsed.data.isSuspended !== undefined ? { isSuspended: parsed.data.isSuspended } : {}),
      updatedAt: new Date(),
    })
    .where(eq(users.id, idParse.data))
    .returning();
  if (!updated) {
    sendError(res, 404, 'User not found.');
    return;
  }
  if (parsed.data.isVerified !== undefined) {
    const statusText = parsed.data.isVerified ? 'verified' : 'pending';
    await db
      .update(farmerProfiles)
      .set({ verificationStatus: statusText })
      .where(eq(farmerProfiles.userId, updated.id));
    await db
      .update(distributorProfiles)
      .set({ verificationStatus: statusText })
      .where(eq(distributorProfiles.userId, updated.id));
  }
  await writeAuditLog(req.appUser!.id, 'ADMIN_USER_UPDATE', 'users', updated.id, JSON.stringify(parsed.data));
  res.json({ user: updated });
});

apiRouter.patch('/admin/listings/:id/moderate', requireAuth, requireRole('admin'), async (req: AuthRequest, res) => {
  const idParse = uuidParamSchema.safeParse(req.params['id']);
  const schema = z.object({ status: z.enum(['active', 'paused', 'removed']) });
  const parsed = schema.safeParse(req.body);
  if (!idParse.success || !parsed.success) {
    sendError(res, 400, 'Invalid moderation status.');
    return;
  }
  const [updated] = await db
    .update(cropListings)
    .set({ status: parsed.data.status, updatedAt: new Date() })
    .where(eq(cropListings.id, idParse.data))
    .returning();
  await writeAuditLog(req.appUser!.id, 'ADMIN_LISTING_MOD', 'crop_listings', idParse.data, parsed.data.status);
  res.json({ listing: updated });
});

apiRouter.post('/admin/market-prices/sync', requireAuth, requireRole('admin'), async (req: AuthRequest, res) => {
  try {
    const result = await syncMarketPricesFromProvider();
    await writeAuditLog(req.appUser!.id, 'MARKET_PRICE_SYNC', 'market_prices', result.source, result.message);
    res.json(result);
  } catch (err) {
    console.error('Market price sync failed:', err);
    sendError(res, 500, 'Market price sync failed.');
  }
});
