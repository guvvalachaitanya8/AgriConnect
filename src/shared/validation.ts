import { z } from 'zod';

export const weightUnitSchema = z.enum(['kg', 'quintal', 'tonne']);
export const qualityGradeSchema = z.enum(['A+', 'A', 'B', 'C']);
export const userRoleSchema = z.enum(['farmer', 'distributor', 'admin']);
export const languageSchema = z.enum(['en', 'te']);

export const ORDER_STATUSES = [
  'PENDING_CONFIRMATION',
  'CONFIRMED',
  'PICKUP_SCHEDULED',
  'IN_TRANSIT',
  'DELIVERED',
  'COMPLETED',
  'CANCELLED',
  'DISPUTED',
] as const;

export type OrderStatus = (typeof ORDER_STATUSES)[number];

export const updateFarmerProfileSchema = z.object({
  fullName: z.string().trim().min(2).max(120),
  phone: z.string().trim().max(20).optional().default(''),
  language: languageSchema.optional(),
  state: z.string().trim().min(2).max(60).default('Telangana'),
  district: z.string().trim().min(2).max(80),
  mandal: z.string().trim().max(80).optional().default(''),
  village: z.string().trim().max(80).optional().default(''),
  farmSizeAcres: z.coerce.number().min(0).max(10000).optional(),
  primaryCrops: z.string().trim().max(200).optional().default(''),
  bio: z.string().trim().max(500).optional().default(''),
});

export const updateDistributorProfileSchema = z.object({
  fullName: z.string().trim().min(2).max(120),
  phone: z.string().trim().max(20).optional().default(''),
  language: languageSchema.optional(),
  businessName: z.string().trim().min(2).max(150),
  businessType: z.enum(['Wholesaler', 'Retailer', 'Processor', 'Exporter', 'FPO Buyer']),
  gstNumber: z.string().trim().max(30).optional().default(''),
  licenseNumber: z.string().trim().max(60).optional().default(''),
  state: z.string().trim().min(2).max(60).default('Telangana'),
  district: z.string().trim().min(2).max(80),
  address: z.string().trim().max(240).optional().default(''),
  serviceRadiusKm: z.coerce.number().int().min(10).max(1000).default(120),
  bio: z.string().trim().max(500).optional().default(''),
});

export const createListingSchema = z.object({
  cropId: z.string().uuid(),
  varietyName: z.string().trim().min(1).max(100),
  title: z.string().trim().min(3).max(140),
  description: z.string().trim().max(1000).optional().default(''),
  quantity: z.coerce.number().positive().max(1000000),
  quantityUnit: weightUnitSchema,
  qualityGrade: qualityGradeSchema,
  harvestDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  availableFrom: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  expectedPrice: z.coerce.number().positive().max(10000000),
  priceUnit: weightUnitSchema,
  state: z.string().trim().min(2).max(60).default('Telangana'),
  district: z.string().trim().min(2).max(80),
  mandal: z.string().trim().max(80).optional().default(''),
  village: z.string().trim().max(80).optional().default(''),
  farmAddressPrivate: z.string().trim().max(240).optional().default(''),
  status: z.enum(['draft', 'active']).default('active'),
  images: z
    .array(
      z.object({
        imageUrl: z.string().max(1_500_000),
        caption: z.string().max(120).optional().default(''),
      }),
    )
    .max(5)
    .optional()
    .default([]),
});

export const createOfferSchema = z.object({
  listingId: z.string().uuid(),
  quantityKg: z.coerce.number().positive().max(10000000),
  pricePerKg: z.coerce.number().positive().max(100000),
  deliveryPreference: z.string().trim().min(2).max(100).default('Farm pickup'),
  notes: z.string().trim().max(500).optional().default(''),
  expiresInHours: z.coerce.number().int().min(6).max(336).default(72),
});

export const counterOfferSchema = z.object({
  quantityKg: z.coerce.number().positive().max(10000000),
  pricePerKg: z.coerce.number().positive().max(100000),
  message: z.string().trim().max(500).optional().default(''),
});

export const updateOrderStatusSchema = z.object({
  status: z.enum(ORDER_STATUSES),
  vehicleNumber: z.string().trim().max(40).optional(),
  driverName: z.string().trim().max(100).optional(),
  driverPhone: z.string().trim().max(20).optional(),
  scheduledPickupDate: z.string().trim().max(30).optional(),
  trackingNote: z.string().trim().max(300).optional(),
});

export const createDisputeSchema = z.object({
  orderId: z.string().uuid(),
  reason: z.string().trim().min(3).max(120),
  description: z.string().trim().min(10).max(1000),
});

export const safeImageUrlSchema = (url: string): boolean => {
  if (!url) return false;
  if (url.startsWith('/src/assets/images/')) return true;
  if (/^data:image\/(jpeg|jpg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(url)) return true;
  if (/^https:\/\//.test(url)) return true;
  return false;
};
