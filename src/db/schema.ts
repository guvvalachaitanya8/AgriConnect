import { relations } from 'drizzle-orm';
import {
  boolean,
  index,
  integer,
  numeric,
  pgTable,
  text,
  timestamp,
  uuid,
} from 'drizzle-orm/pg-core';

export const users = pgTable(
  'users',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    uid: text('uid').notNull().unique(),
    email: text('email').notNull(),
    fullName: text('full_name').notNull().default(''),
    phone: text('phone').default(''),
    phoneVerified: boolean('phone_verified').notNull().default(false),
    role: text('role').notNull().default('farmer'), // farmer | distributor | admin
    language: text('language').notNull().default('en'), // en | te
    isVerified: boolean('is_verified').notNull().default(false),
    isSuspended: boolean('is_suspended').notNull().default(false),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index('idx_users_role').on(table.role)],
);

export const farmerProfiles = pgTable('farmer_profiles', {
  id: uuid('id').defaultRandom().primaryKey(),
  userId: uuid('user_id')
    .notNull()
    .unique()
    .references(() => users.id, { onDelete: 'cascade' }),
  state: text('state').notNull().default('Telangana'),
  district: text('district').notNull().default(''),
  mandal: text('mandal').notNull().default(''),
  village: text('village').notNull().default(''),
  approxLat: numeric('approx_lat', { precision: 9, scale: 6 }),
  approxLng: numeric('approx_lng', { precision: 9, scale: 6 }),
  farmSizeAcres: numeric('farm_size_acres', { precision: 8, scale: 2 }),
  primaryCrops: text('primary_crops').default(''),
  bio: text('bio').default(''),
  verificationStatus: text('verification_status').notNull().default('pending'), // pending | verified | rejected
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
});

export const distributorProfiles = pgTable('distributor_profiles', {
  id: uuid('id').defaultRandom().primaryKey(),
  userId: uuid('user_id')
    .notNull()
    .unique()
    .references(() => users.id, { onDelete: 'cascade' }),
  businessName: text('business_name').notNull().default(''),
  businessType: text('business_type').notNull().default('Wholesaler'), // Wholesaler | Retailer | Processor | Exporter | FPO Buyer
  gstNumber: text('gst_number').default(''),
  licenseNumber: text('license_number').default(''),
  state: text('state').notNull().default('Telangana'),
  district: text('district').notNull().default(''),
  address: text('address').default(''),
  serviceRadiusKm: integer('service_radius_km').notNull().default(120),
  verificationStatus: text('verification_status').notNull().default('pending'),
  bio: text('bio').default(''),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
});

export const distributorServiceAreas = pgTable('distributor_service_areas', {
  id: uuid('id').defaultRandom().primaryKey(),
  distributorId: uuid('distributor_id')
    .notNull()
    .references(() => users.id, { onDelete: 'cascade' }),
  state: text('state').notNull().default('Telangana'),
  district: text('district').notNull(),
  mandal: text('mandal').default(''),
  radiusKm: integer('radius_km').notNull().default(80),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
});

export const crops = pgTable('crops', {
  id: uuid('id').defaultRandom().primaryKey(),
  slug: text('slug').notNull().unique(),
  name: text('name').notNull(),
  nameTe: text('name_te').notNull(),
  category: text('category').notNull(), // Vegetables | Grains | Spices | Fiber | Pulses | Fruits
  defaultUnit: text('default_unit').notNull().default('kg'),
  imageUrl: text('image_url').notNull(),
  isActive: boolean('is_active').notNull().default(true),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
});

export const cropVarieties = pgTable('crop_varieties', {
  id: uuid('id').defaultRandom().primaryKey(),
  cropId: uuid('crop_id')
    .notNull()
    .references(() => crops.id, { onDelete: 'cascade' }),
  name: text('name').notNull(),
  nameTe: text('name_te').notNull(),
});

export const cropListings = pgTable(
  'crop_listings',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    farmerId: uuid('farmer_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    cropId: uuid('crop_id')
      .notNull()
      .references(() => crops.id),
    varietyName: text('variety_name').notNull().default('Standard'),
    title: text('title').notNull(),
    description: text('description').default(''),
    quantityOriginal: numeric('quantity_original', { precision: 12, scale: 2 }).notNull(),
    quantityUnit: text('quantity_unit').notNull().default('kg'), // kg | quintal | tonne
    quantityKgTotal: numeric('quantity_kg_total', { precision: 14, scale: 2 }).notNull(),
    quantityKgAvailable: numeric('quantity_kg_available', { precision: 14, scale: 2 }).notNull(),
    qualityGrade: text('quality_grade').notNull().default('A'), // A+ | A | B | C
    harvestDate: text('harvest_date').notNull(),
    availableFrom: text('available_from').notNull(),
    expectedPricePerKg: numeric('expected_price_per_kg', { precision: 12, scale: 2 }).notNull(),
    expectedPriceDisplay: numeric('expected_price_display', { precision: 12, scale: 2 }).notNull(),
    priceUnit: text('price_unit').notNull().default('kg'), // kg | quintal | tonne
    state: text('state').notNull().default('Telangana'),
    district: text('district').notNull(),
    mandal: text('mandal').default(''),
    village: text('village').default(''),
    approxLat: numeric('approx_lat', { precision: 9, scale: 6 }),
    approxLng: numeric('approx_lng', { precision: 9, scale: 6 }),
    farmAddressPrivate: text('farm_address_private').default(''),
    status: text('status').notNull().default('active'), // draft | active | partially_sold | sold_out | paused | removed
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index('idx_listings_status_district').on(table.status, table.district),
    index('idx_listings_crop').on(table.cropId),
    index('idx_listings_farmer').on(table.farmerId),
  ],
);

export const listingImages = pgTable('listing_images', {
  id: uuid('id').defaultRandom().primaryKey(),
  listingId: uuid('listing_id')
    .notNull()
    .references(() => cropListings.id, { onDelete: 'cascade' }),
  imageUrl: text('image_url').notNull(),
  caption: text('caption').default(''),
  sortOrder: integer('sort_order').notNull().default(0),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
});

export const marketPrices = pgTable(
  'market_prices',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    source: text('source').notNull(), // DATA_GOV_IN_AGMARKNET | SAMPLE_DEV_DATASET
    isSample: boolean('is_sample').notNull().default(true),
    commodity: text('commodity').notNull(),
    variety: text('variety').notNull().default('General'),
    state: text('state').notNull().default('Telangana'),
    district: text('district').notNull(),
    market: text('market').notNull(),
    arrivalDate: text('arrival_date').notNull(), // YYYY-MM-DD
    minPricePerQuintal: numeric('min_price_per_quintal', { precision: 12, scale: 2 }).notNull(),
    maxPricePerQuintal: numeric('max_price_per_quintal', { precision: 12, scale: 2 }).notNull(),
    modalPricePerQuintal: numeric('modal_price_per_quintal', { precision: 12, scale: 2 }).notNull(),
    originalPriceUnit: text('original_price_unit').notNull().default('quintal'),
    fetchedAt: timestamp('fetched_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index('idx_market_prices_commodity_date').on(table.commodity, table.arrivalDate),
    index('idx_market_prices_district').on(table.district),
  ],
);

export const offers = pgTable(
  'offers',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    listingId: uuid('listing_id')
      .notNull()
      .references(() => cropListings.id, { onDelete: 'cascade' }),
    farmerId: uuid('farmer_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    distributorId: uuid('distributor_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    currentQtyKg: numeric('current_qty_kg', { precision: 14, scale: 2 }).notNull(),
    currentPricePerKg: numeric('current_price_per_kg', { precision: 12, scale: 2 }).notNull(),
    currentTotalAmount: numeric('current_total_amount', { precision: 14, scale: 2 }).notNull(),
    lastActorRole: text('last_actor_role').notNull(), // farmer | distributor
    status: text('status').notNull().default('pending'), // pending | countered | accepted | rejected | withdrawn | expired
    deliveryPreference: text('delivery_preference').notNull().default('Farm pickup'),
    notes: text('notes').default(''),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index('idx_offers_listing').on(table.listingId),
    index('idx_offers_farmer').on(table.farmerId),
    index('idx_offers_distributor').on(table.distributorId),
  ],
);

export const negotiationMessages = pgTable(
  'negotiation_messages',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    offerId: uuid('offer_id')
      .notNull()
      .references(() => offers.id, { onDelete: 'cascade' }),
    senderId: uuid('sender_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    senderRole: text('sender_role').notNull(),
    action: text('action').notNull(), // offer | counter | accept | reject | withdraw
    proposedQtyKg: numeric('proposed_qty_kg', { precision: 14, scale: 2 }).notNull(),
    proposedPricePerKg: numeric('proposed_price_per_kg', { precision: 12, scale: 2 }).notNull(),
    message: text('message').default(''),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index('idx_neg_messages_offer').on(table.offerId)],
);

export const orders = pgTable(
  'orders',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    orderNumber: text('order_number').notNull().unique(),
    offerId: uuid('offer_id')
      .notNull()
      .unique()
      .references(() => offers.id),
    listingId: uuid('listing_id')
      .notNull()
      .references(() => cropListings.id),
    farmerId: uuid('farmer_id')
      .notNull()
      .references(() => users.id),
    distributorId: uuid('distributor_id')
      .notNull()
      .references(() => users.id),
    cropName: text('crop_name').notNull(),
    varietyName: text('variety_name').notNull().default(''),
    agreedQtyKg: numeric('agreed_qty_kg', { precision: 14, scale: 2 }).notNull(),
    agreedPricePerKg: numeric('agreed_price_per_kg', { precision: 12, scale: 2 }).notNull(),
    totalAmount: numeric('total_amount', { precision: 14, scale: 2 }).notNull(),
    pickupLocation: text('pickup_location').notNull(),
    deliveryLocation: text('delivery_location').notNull(),
    transportMode: text('transport_mode').notNull().default('Buyer arranges pickup'),
    scheduledPickupDate: text('scheduled_pickup_date').default(''),
    status: text('status').notNull().default('CONFIRMED'),
    // PENDING_CONFIRMATION | CONFIRMED | PICKUP_SCHEDULED | IN_TRANSIT | DELIVERED | COMPLETED | CANCELLED | DISPUTED
    idempotencyKey: text('idempotency_key').unique(),
    confirmedAt: timestamp('confirmed_at', { withTimezone: true }).defaultNow().notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index('idx_orders_farmer').on(table.farmerId),
    index('idx_orders_distributor').on(table.distributorId),
  ],
);

export const deliveries = pgTable('deliveries', {
  id: uuid('id').defaultRandom().primaryKey(),
  orderId: uuid('order_id')
    .notNull()
    .unique()
    .references(() => orders.id, { onDelete: 'cascade' }),
  vehicleNumber: text('vehicle_number').default(''),
  driverName: text('driver_name').default(''),
  driverPhone: text('driver_phone').default(''),
  estimatedArrival: text('estimated_arrival').default(''),
  trackingNote: text('tracking_note').default(''),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
});

export const payments = pgTable('payments', {
  id: uuid('id').defaultRandom().primaryKey(),
  orderId: uuid('order_id')
    .notNull()
    .references(() => orders.id, { onDelete: 'cascade' }),
  amount: numeric('amount', { precision: 14, scale: 2 }).notNull(),
  currency: text('currency').notNull().default('INR'),
  provider: text('provider').notNull().default('OFFLINE_SETTLEMENT'), // PREPARED_GATEWAY | OFFLINE_SETTLEMENT
  status: text('status').notNull().default('pending'), // pending | verified | failed | refunded
  providerRef: text('provider_ref').default(''),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
});

export const reviews = pgTable('reviews', {
  id: uuid('id').defaultRandom().primaryKey(),
  orderId: uuid('order_id')
    .notNull()
    .references(() => orders.id, { onDelete: 'cascade' }),
  reviewerId: uuid('reviewer_id')
    .notNull()
    .references(() => users.id, { onDelete: 'cascade' }),
  revieweeId: uuid('reviewee_id')
    .notNull()
    .references(() => users.id, { onDelete: 'cascade' }),
  rating: integer('rating').notNull(),
  comment: text('comment').default(''),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
});

export const notifications = pgTable(
  'notifications',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    title: text('title').notNull(),
    body: text('body').notNull(),
    type: text('type').notNull(), // offer_received | offer_countered | offer_accepted | offer_rejected | order_status | verification
    relatedEntityType: text('related_entity_type').default(''),
    relatedEntityId: text('related_entity_id').default(''),
    isRead: boolean('is_read').notNull().default(false),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index('idx_notifications_user_unread').on(table.userId, table.isRead)],
);

export const userDocuments = pgTable('user_documents', {
  id: uuid('id').defaultRandom().primaryKey(),
  userId: uuid('user_id')
    .notNull()
    .references(() => users.id, { onDelete: 'cascade' }),
  docType: text('doc_type').notNull(), // land_passbook | gst_cert | trade_license | id_proof
  docLabel: text('doc_label').notNull(),
  status: text('status').notNull().default('submitted'), // submitted | verified | rejected
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
});

export const disputes = pgTable('disputes', {
  id: uuid('id').defaultRandom().primaryKey(),
  orderId: uuid('order_id')
    .notNull()
    .references(() => orders.id, { onDelete: 'cascade' }),
  raisedByUserId: uuid('raised_by_user_id')
    .notNull()
    .references(() => users.id),
  reason: text('reason').notNull(),
  description: text('description').notNull(),
  status: text('status').notNull().default('open'), // open | under_review | resolved | closed
  resolutionNotes: text('resolution_notes').default(''),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
});

export const auditLogs = pgTable('audit_logs', {
  id: uuid('id').defaultRandom().primaryKey(),
  actorUserId: uuid('actor_user_id').references(() => users.id, { onDelete: 'set null' }),
  action: text('action').notNull(),
  entityType: text('entity_type').notNull(),
  entityId: text('entity_id').default(''),
  details: text('details').default(''),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
});

export const usersRelations = relations(users, ({ one, many }) => ({
  farmerProfile: one(farmerProfiles, {
    fields: [users.id],
    references: [farmerProfiles.userId],
  }),
  distributorProfile: one(distributorProfiles, {
    fields: [users.id],
    references: [distributorProfiles.userId],
  }),
  listings: many(cropListings),
  notifications: many(notifications),
}));

export const cropListingsRelations = relations(cropListings, ({ one, many }) => ({
  farmer: one(users, { fields: [cropListings.farmerId], references: [users.id] }),
  crop: one(crops, { fields: [cropListings.cropId], references: [crops.id] }),
  images: many(listingImages),
  offers: many(offers),
}));

export const offersRelations = relations(offers, ({ one, many }) => ({
  listing: one(cropListings, { fields: [offers.listingId], references: [cropListings.id] }),
  messages: many(negotiationMessages),
}));
