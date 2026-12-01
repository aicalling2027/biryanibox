// One-off data migration: MongoDB -> Supabase Postgres (Prisma).
//
// Phase 1 scope: users + menu_items.
// Phase 4 scope: orders, order_items, cart_items, addresses.
//
// Crucially, the original ObjectId hex is kept as the Postgres `id`. That keeps
// every existing foreign key valid and lets already-issued JWTs
// ({ id: <objectId> }) keep resolving, so nobody is forced to log in again.
//
// Collections are imported in dependency order because Phase 4 introduced real
// foreign keys (Mongo enforced none).
//
// Idempotent: rows are upserted by id, so the script can be re-run safely.
//
// Usage: node prisma/migrate-mongo.js

require('dotenv').config({ path: require('path').resolve(__dirname, '../.env') });

const mongoose = require('mongoose');
const prisma = require('../config/prisma');

const asDate = (value) => {
  if (value === null || value === undefined || value === '') return null;
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
};

const asNumber = (value, fallback = null) => {
  if (value === null || value === undefined || value === '') return fallback;
  const num = Number(value);
  return Number.isNaN(num) ? fallback : num;
};

const asString = (value, fallback = null) => {
  if (value === null || value === undefined || value === '') return fallback;
  return String(value);
};

// ── users ────────────────────────────────────────────────────────────────────
function mapUser(doc) {
  const id = doc._id.toString();
  return {
    id,
    name:          asString(doc.name) || asString(doc.email) || 'Unnamed user',
    first_name:    asString(doc.first_name),
    last_name:     asString(doc.last_name),
    email:         asString(doc.email),
    phone:         asString(doc.phone),
    password_hash: asString(doc.password_hash),
    role:          asString(doc.role) || 'customer',
    avatar_url:    asString(doc.avatar_url),

    otp_code:    asString(doc.otp_code),
    otp_expires: asDate(doc.otp_expires),
    is_verified: doc.is_verified === true,

    dob:                     asDate(doc.dob),
    gender:                  asString(doc.gender),
    address:                 asString(doc.address),
    city:                    asString(doc.city),
    state:                   asString(doc.state),
    pincode:                 asString(doc.pincode),
    emergency_contact_name:  asString(doc.emergency_contact_name),
    emergency_contact_phone: asString(doc.emergency_contact_phone),
    joining_date:            asDate(doc.joining_date),
    id_proof_type:           asString(doc.id_proof_type),
    id_proof_number:         asString(doc.id_proof_number),
    bank_account:            asString(doc.bank_account),
    ifsc_code:               asString(doc.ifsc_code),
    salary:                  asNumber(doc.salary, 0),

    is_active:        doc.is_active !== false,
    is_approved:      doc.is_approved !== false,
    is_checked_in:    doc.is_checked_in === true,
    last_checkin_at:  asDate(doc.last_checkin_at),
    last_checkout_at: asDate(doc.last_checkout_at),
    disabled_reason:  asString(doc.disabled_reason),
    disabled_at:      asDate(doc.disabled_at),

    loyalty_points: asNumber(doc.loyalty_points, 0),
    order_count:    asNumber(doc.order_count, 0),
    total_spent:    asNumber(doc.total_spent, 0),
    reward_coupons: Array.isArray(doc.reward_coupons) ? doc.reward_coupons : null,

    vehicle_type:   asString(doc.vehicle_type),
    driver_rating:  asNumber(doc.driver_rating),
    delivery_count: asNumber(doc.delivery_count, 0),

    reset_token:  asString(doc.reset_token),
    reset_expire: asDate(doc.reset_expire),

    created_at: asDate(doc.created_at) || new Date(),
  };
}

// ── menuitems ────────────────────────────────────────────────────────────────
function mapMenuItem(doc) {
  const id = doc._id.toString();
  return {
    id,
    name:         asString(doc.name) || 'Unnamed item',
    description:  asString(doc.description),
    price:        asNumber(doc.price, 0),
    category:     asString(doc.category) || 'Biryani',
    image_url:    asString(doc.image_url),
    prep_time:    asNumber(doc.prep_time),
    rating:       asNumber(doc.rating, 0),
    spice_level:  asNumber(doc.spice_level, 1),
    is_veg:       doc.is_veg === true,
    is_halal:     doc.is_halal !== false,
    stock:        asNumber(doc.stock, 100),
    min_stock:    asNumber(doc.min_stock, 10),
    is_available: doc.is_available !== false,
    created_at:   asDate(doc.created_at) || new Date(),
  };
}

// ── orders ───────────────────────────────────────────────────────────────────
function mapOrder(doc) {
  const id = doc._id.toString();
  return {
    id,
    order_number: asString(doc.order_number),

    customer_id:  asString(doc.customer_id),
    waiter_id:    asString(doc.waiter_id),
    chef_id:      asString(doc.chef_id),
    served_by:    asString(doc.served_by),
    station_id:   asString(doc.station_id),
    table_number: asString(doc.table_number),

    subtotal:           asNumber(doc.subtotal, 0),
    coupon_discount:    asNumber(doc.coupon_discount, 0),
    gift_card_discount: asNumber(doc.gift_card_discount, 0),
    tier_discount:      asNumber(doc.tier_discount, 0),
    delivery_fee:       asNumber(doc.delivery_fee, 0),
    total:              asNumber(doc.total, 0),

    coupon_code:    asString(doc.coupon_code),
    gift_card_code: asString(doc.gift_card_code),

    status:                  asString(doc.status) || 'pending',
    confirmation_expires_at: asDate(doc.confirmation_expires_at),
    order_type:              asString(doc.order_type) || 'dine-in',
    payment_method:          asString(doc.payment_method),
    spiceness:               asString(doc.spiceness) || 'medium',
    rating:                  asNumber(doc.rating),
    feedback:                asString(doc.feedback),

    delivery_address:   asString(doc.delivery_address),
    delivery_notes:     asString(doc.delivery_notes),
    knock_bell:         doc.knock_bell !== false,
    pickup_extra_items: asString(doc.pickup_extra_items),
    distance_km:        asNumber(doc.distance_km),

    delivery_customer_name:  asString(doc.delivery_customer_name),
    delivery_customer_email: asString(doc.delivery_customer_email),
    delivery_customer_phone: asString(doc.delivery_customer_phone),

    customer_name:  asString(doc.customer_name),
    customer_phone: asString(doc.customer_phone),
    customer_email: asString(doc.customer_email),

    cooking_started_at:        asDate(doc.cooking_started_at),
    cooking_completed_at:      asDate(doc.cooking_completed_at),
    estimated_cooking_minutes: asNumber(doc.estimated_cooking_minutes, 20),
    cooking_duration_minutes:  asNumber(doc.cooking_duration_minutes),
    served_at:                 asDate(doc.served_at),
    paid_at:                   asDate(doc.paid_at),

    created_at: asDate(doc.created_at) || new Date(),
  };
}

// ── orderitems ───────────────────────────────────────────────────────────────
function mapOrderItem(doc) {
  const id = doc._id.toString();
  return {
    id,
    order_id:     asString(doc.order_id),
    menu_item_id: asString(doc.menu_item_id),
    name:         asString(doc.name),
    quantity:     asNumber(doc.quantity, 1),
    unit_price:   asNumber(doc.unit_price, 0),
  };
}

// ── cartitems ────────────────────────────────────────────────────────────────
function mapCartItem(doc) {
  const id = doc._id.toString();
  return {
    id,
    user_id:      asString(doc.user_id),
    menu_item_id: asString(doc.menu_item_id),
    quantity:     asNumber(doc.quantity, 1),
    added_at:     asDate(doc.added_at) || new Date(),
  };
}

// ── addresses ────────────────────────────────────────────────────────────────
function mapAddress(doc) {
  const id = doc._id.toString();
  return {
    id,
    user_id: asString(doc.user_id),
    label:   asString(doc.label),

    street:  asString(doc.street),
    city:    asString(doc.city),
    state:   asString(doc.state),
    pincode: asString(doc.pincode),
    address_line: asString(doc.address_line),

    type:       asString(doc.type) || 'home',
    is_default: doc.is_default === true,

    created_at: asDate(doc.created_at) || new Date(),
  };
}

// `updatedAt` is Prisma-managed (@updatedAt), so it cannot be written through a
// normal create. A parameterized raw UPDATE pins it to the Mongo value.
// Mongoose stored the field under whatever name the schema's `timestamps` option
// gave it — `updatedAt` for most models, `updated_at` for Order.
async function pinUpdatedAt(table, column, id, value) {
  const date = asDate(value);
  if (!date) return;
  await prisma.$executeRawUnsafe(
    `UPDATE "${table}" SET "${column}" = $1 WHERE id = $2`,
    date,
    id,
  );
}

async function migrateCollection({ collection, model, mapper, table, updatedAtColumn }) {
  const docs = await mongoose.connection.db.collection(collection).find({}).toArray();
  let written = 0;
  let failed = 0;

  for (const doc of docs) {
    const data = mapper(doc);
    try {
      await prisma[model].upsert({
        where: { id: data.id },
        update: data,
        create: data,
      });
      if (updatedAtColumn) {
        await pinUpdatedAt(table, updatedAtColumn, data.id, doc.updated_at ?? doc.updatedAt);
      }
      written++;
    } catch (err) {
      failed++;
      console.error(`  [${collection}] failed ${data.id}: ${err.message.split('\n')[0]}`);
    }
  }

  console.log(`${collection.padEnd(14)} mongo=${String(docs.length).padStart(4)}  written=${String(written).padStart(4)}  failed=${failed}`);
  return { total: docs.length, written, failed };
}

(async () => {
  console.log('Connecting to MongoDB...');
  await mongoose.connect(process.env.MONGO_URI);
  console.log(`Connected: ${mongoose.connection.host}\n`);

  const results = [];
  results.push(await migrateCollection({
    collection: 'users',
    model: 'user',
    mapper: mapUser,
    table: 'users',
    updatedAtColumn: 'updatedAt',
  }));
  results.push(await migrateCollection({
    collection: 'menuitems',
    model: 'menuItem',
    mapper: mapMenuItem,
    table: 'menu_items',
    updatedAtColumn: 'updatedAt',
  }));

  // ── Phase 4: commerce, in FK dependency order ──
  results.push(await migrateCollection({
    collection: 'orders',
    model: 'order',
    mapper: mapOrder,
    table: 'orders',
    updatedAtColumn: 'updated_at',
  }));
  results.push(await migrateCollection({
    collection: 'orderitems',
    model: 'orderItem',
    mapper: mapOrderItem,
    table: 'order_items',
  }));
  results.push(await migrateCollection({
    collection: 'cartitems',
    model: 'cartItem',
    mapper: mapCartItem,
    table: 'cart_items',
  }));
  results.push(await migrateCollection({
    collection: 'addresses',
    model: 'address',
    mapper: mapAddress,
    table: 'addresses',
  }));

  console.log('\nVerifying Postgres row counts...');
  const counts = {
    users:       await prisma.user.count(),
    menu_items:  await prisma.menuItem.count(),
    orders:      await prisma.order.count(),
    order_items: await prisma.orderItem.count(),
    cart_items:  await prisma.cartItem.count(),
    addresses:   await prisma.address.count(),
  };
  for (const [table, count] of Object.entries(counts)) {
    console.log(`${table.padEnd(12)} postgres=${count}`);
  }

  const failed = results.reduce((sum, r) => sum + r.failed, 0);
  console.log(failed === 0 ? '\nMigration completed with no errors.' : `\nCompleted with ${failed} row error(s).`);

  await mongoose.disconnect();
  await prisma.$disconnect();
  process.exit(failed === 0 ? 0 : 1);
})().catch(async (err) => {
  console.error('MIGRATION FAILED:', err);
  try { await mongoose.disconnect(); } catch {}
  try { await prisma.$disconnect(); } catch {}
  process.exit(1);
});
