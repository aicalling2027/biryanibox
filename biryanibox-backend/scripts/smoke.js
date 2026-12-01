// End-to-end smoke test for the converted (Prisma) domains.
//
// Asserts the two things that matter after a migration:
//   1. every collection response still carries `_id`
//   2. auth (register / login / me) works against Postgres
//
// Usage: node scripts/smoke.js   (server must be running on PORT, default 5000)

const BASE = process.env.SMOKE_BASE_URL || `http://localhost:${process.env.PORT || 5000}`;
const prisma = require('../config/prisma');

let passed = 0;
let failed = 0;

const check = (name, condition, detail = '') => {
  if (condition) {
    passed++;
    console.log(`  PASS  ${name}`);
  } else {
    failed++;
    console.log(`  FAIL  ${name}${detail ? ` -> ${detail}` : ''}`);
  }
};

const req = async (method, path, { token, body } = {}) => {
  const res = await fetch(`${BASE}${path}`, {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  let json = null;
  try { json = await res.json(); } catch { /* non-JSON */ }
  return { status: res.status, json };
};

const everyHasId = (rows) => Array.isArray(rows) && rows.length > 0 && rows.every(r => r && typeof r._id === 'string');

(async () => {
  const email = `smoke.${Date.now()}@biryanibox.test`;
  const password = 'SmokeTest123!';
  let createdId = null;
  const createdOrders = [];

  try {
    console.log(`\nTarget: ${BASE}\n`);

    // ── health ───────────────────────────────────────────────────────────────
    console.log('Health');
    const health = await req('GET', '/');
    check('GET / returns ok', health.status === 200 && health.json?.status === 'ok', `status=${health.status}`);

    // ── menu (Prisma read path, public) ──────────────────────────────────────
    console.log('\nMenu (public)');
    const menu = await req('GET', '/api/menu');
    check('GET /api/menu succeeds', menu.status === 200 && menu.json?.success === true, `status=${menu.status}`);
    check('menu returns rows', Array.isArray(menu.json?.data) && menu.json.data.length > 0, `count=${menu.json?.count}`);
    check('every menu row has _id', everyHasId(menu.json?.data));
    check('menu rows have no __v', !menu.json?.data?.some(r => '__v' in r));

    const search = await req('GET', '/api/menu?search=Biryani');
    check('GET /api/menu?search= returns matches', search.json?.success === true && search.json?.count > 0, `count=${search.json?.count}`);

    const firstId = menu.json?.data?.[0]?._id;
    const one = await req('GET', `/api/menu/${firstId}`);
    check('GET /api/menu/:id by _id works', one.status === 200 && one.json?.data?._id === firstId, `status=${one.status}`);

    const missing = await req('GET', '/api/menu/does-not-exist');
    check('unknown menu id -> 404', missing.status === 404, `status=${missing.status}`);

    // ── register ─────────────────────────────────────────────────────────────
    console.log('\nAuth: register');
    const register = await req('POST', '/api/auth/register', {
      body: { name: 'Smoke Test', email, password, role: 'customer' },
    });
    check('POST /api/auth/register -> 201', register.status === 201, `status=${register.status} ${register.json?.message || ''}`);
    check('register returns a token', typeof register.json?.token === 'string');
    check('register user has id', typeof register.json?.user?.id === 'string');
    check('register splits name into first_name', register.json?.user?.first_name === 'Smoke', `first_name=${register.json?.user?.first_name}`);
    createdId = register.json?.user?.id || null;

    const dup = await req('POST', '/api/auth/register', { body: { name: 'Dup', email, password } });
    check('duplicate email -> 409', dup.status === 409, `status=${dup.status}`);

    // ── login ────────────────────────────────────────────────────────────────
    console.log('\nAuth: login');
    const login = await req('POST', '/api/auth/login', { body: { email, password } });
    check('POST /api/auth/login -> 200', login.status === 200, `status=${login.status} ${login.json?.message || ''}`);
    check('login returns a token', typeof login.json?.token === 'string');

    const token = login.json?.token;
    const badLogin = await req('POST', '/api/auth/login', { body: { email, password: 'wrong-password' } });
    check('wrong password -> 401', badLogin.status === 401, `status=${badLogin.status}`);

    // ── protected reads ──────────────────────────────────────────────────────
    console.log('\nAuth: protected routes');
    const me = await req('GET', '/api/auth/me', { token });
    check('GET /api/auth/me -> 200', me.status === 200, `status=${me.status}`);
    check('/me returns _id', typeof me.json?.data?._id === 'string');
    check('/me _id matches login id', me.json?.data?._id === login.json?.user?.id, `${me.json?.data?._id} vs ${login.json?.user?.id}`);
    check('/me hides password_hash', me.json?.data && !('password_hash' in me.json.data));
    check('/me hides reset_token', me.json?.data && !('reset_token' in me.json.data));

    const usersMe = await req('GET', '/api/users/me', { token });
    check('GET /api/users/me -> 200', usersMe.status === 200, `status=${usersMe.status}`);
    check('/users/me returns _id', typeof usersMe.json?.data?._id === 'string');
    check('/users/me hides password_hash', usersMe.json?.data && !('password_hash' in usersMe.json.data));

    const refresh = await req('POST', '/api/auth/refresh', { token });
    check('POST /api/auth/refresh -> 200', refresh.status === 200 && typeof refresh.json?.token === 'string', `status=${refresh.status}`);

    const noToken = await req('GET', '/api/auth/me');
    check('missing token -> 401', noToken.status === 401, `status=${noToken.status}`);

    const badToken = await req('GET', '/api/auth/me', { token: 'not-a-real-token' });
    check('bad token -> 401', badToken.status === 401, `status=${badToken.status}`);

    // ── migrated data integrity ──────────────────────────────────────────────
    console.log('\nMigrated data');
    const dbUsers = await prisma.user.count();
    const dbMenu = await prisma.menuItem.count();
    check('users table populated', dbUsers >= 24, `count=${dbUsers}`);
    check('menu_items table populated', dbMenu >= 59, `count=${dbMenu}`);

    const legacyRoles = await prisma.user.groupBy({ by: ['role'], _count: { _all: true } });
    const roleNames = legacyRoles.map(r => r.role).sort();
    check('legacy waiter/delivery roles preserved', roleNames.includes('waiter') && roleNames.includes('delivery'), roleNames.join(','));

    // ── cart (Phase 4) ───────────────────────────────────────────────────────
    console.log('\nCart');
    const cartEmpty = await req('GET', '/api/cart', { token });
    check('GET /api/cart -> 200', cartEmpty.status === 200, `status=${cartEmpty.status}`);

    const addToCart = await req('POST', '/api/cart/items', { token, body: { menu_item_id: firstId, quantity: 2 } });
    check('POST /api/cart/items -> 201', addToCart.status === 201, `status=${addToCart.status} ${addToCart.json?.message || ''}`);
    check('cart item has _id', typeof addToCart.json?.data?._id === 'string');

    const cart = await req('GET', '/api/cart', { token });
    check('cart lists the added item', cart.json?.data?.length === 1, `count=${cart.json?.data?.length}`);
    check('cart populates menu_item_id with _id', cart.json?.data?.[0]?.menu_item_id?._id === firstId, JSON.stringify(cart.json?.data?.[0]?.menu_item_id)?.slice(0, 80));
    check('cart menu_item_id carries name+price', typeof cart.json?.data?.[0]?.menu_item_id?.name === 'string' && typeof cart.json?.data?.[0]?.menu_item_id?.price === 'number');
    check('cart computes a total', typeof cart.json?.total === 'number' && cart.json.total > 0, `total=${cart.json?.total}`);

    const setQty = await req('PUT', `/api/cart/items/${firstId}`, { token, body: { quantity: 3 } });
    check('PUT /api/cart/items/:id -> 200', setQty.status === 200 && setQty.json?.data?.quantity === 3, `status=${setQty.status} qty=${setQty.json?.data?.quantity}`);

    const dupAdd = await req('POST', '/api/cart/items', { token, body: { menu_item_id: firstId, quantity: 1 } });
    check('re-adding increments instead of duplicating', dupAdd.status === 200 && dupAdd.json?.data?.quantity === 4, `status=${dupAdd.status} qty=${dupAdd.json?.data?.quantity}`);

    // ── addresses (Phase 4) ──────────────────────────────────────────────────
    console.log('\nAddresses');
    const addr = await req('POST', '/api/addresses', {
      token,
      body: { label: 'Home', street: '1 Test St', city: 'Chennai', state: 'TN', pincode: '600001', is_default: true },
    });
    check('POST /api/addresses -> 201', addr.status === 201, `status=${addr.status} ${addr.json?.message || ''}`);
    check('address has _id', typeof addr.json?.data?._id === 'string');
    check('address_line is built from structured fields', addr.json?.data?.address_line === '1 Test St, Chennai, TN, 600001', `address_line=${addr.json?.data?.address_line}`);

    const addrId = addr.json?.data?._id;
    const addrList = await req('GET', '/api/addresses', { token });
    check('GET /api/addresses lists it', addrList.status === 200 && addrList.json?.data?.length === 1, `count=${addrList.json?.data?.length}`);

    const addrDel = await req('DELETE', `/api/addresses/${addrId}`, { token });
    check('DELETE /api/addresses/:id -> 200', addrDel.status === 200, `status=${addrDel.status}`);

    // ── orders (Phase 4) ─────────────────────────────────────────────────────
    console.log('\nOrders');
    const orderList = await req('GET', '/api/orders', { token });
    check('GET /api/orders -> 200', orderList.status === 200 && orderList.json?.success === true, `status=${orderList.status}`);
    check('orders rows all carry _id', Array.isArray(orderList.json?.data) && orderList.json.data.every(o => typeof o._id === 'string'));
    check('orders rows have no __v', !orderList.json?.data?.some(o => '__v' in o));

    check('orders table populated', (await prisma.order.count()) >= 21, `count=${await prisma.order.count()}`);
    check('order_items table populated', (await prisma.orderItem.count()) >= 39, `count=${await prisma.orderItem.count()}`);

    // A migrated order must still resolve its line items and populated customer.
    const sampleOrder = await prisma.order.findFirst({ where: { customer_id: { not: null } }, orderBy: { created_at: 'asc' } });
    if (sampleOrder) {
      const sampleItems = await prisma.orderItem.count({ where: { order_id: sampleOrder.id } });
      check('migrated order keeps its line items', sampleItems > 0, `order=${sampleOrder.order_number} items=${sampleItems}`);
      const detailed = await req('GET', `/api/orders/${sampleOrder.id}`, { token });
      check('GET /api/orders/:id -> 200 with _id', detailed.status === 200 && detailed.json?.data?._id === sampleOrder.id, `status=${detailed.status}`);
    }

    const cleared = await req('DELETE', '/api/cart', { token });
    check('DELETE /api/cart -> 200', cleared.status === 200, `status=${cleared.status}`);

    const emptyValidate = await req('POST', '/api/checkout/validate', { token });
    check('checkout/validate rejects empty cart', emptyValidate.status === 400 && /empty/i.test(emptyValidate.json?.message || ''), `status=${emptyValidate.status} ${emptyValidate.json?.message || ''}`);

    // ── checkout (Phase 4: Prisma $transaction) ──────────────────────────────
    console.log('\nCheckout');
    await req('POST', '/api/cart/items', { token, body: { menu_item_id: firstId, quantity: 2 } });

    const ordersBefore = await prisma.order.count({ where: { customer_id: createdId } });
    const pointsBefore = await prisma.user.findUnique({ where: { id: createdId }, select: { loyalty_points: true } });

    const placed = await req('POST', '/api/checkout', { token, body: { order_type: 'dine-in', payment_method: 'cash' } });
    check('POST /api/checkout -> 201', placed.status === 201, `status=${placed.status} ${placed.json?.message || ''}`);
    const placedOrder = placed.json?.data?.order;
    check('checkout returns an order with _id', typeof placedOrder?._id === 'string');
    check('checkout assigns an order_number', /^BOX-\d+$/.test(placedOrder?.order_number || ''), `order_number=${placedOrder?.order_number}`);
    check('checkout computes subtotal and total', placedOrder?.subtotal > 0 && placedOrder?.total > 0, `subtotal=${placedOrder?.subtotal} total=${placedOrder?.total}`);
    if (placedOrder?._id) createdOrders.push(placedOrder._id);

    const placedItems = await prisma.orderItem.count({ where: { order_id: placedOrder?._id } });
    check('order items written in the same transaction', placedItems === 1, `items=${placedItems}`);

    const cartAfter = await req('GET', '/api/cart', { token });
    check('checkout clears the cart', cartAfter.json?.data?.length === 0, `count=${cartAfter.json?.data?.length}`);

    const pointsAfter = await prisma.user.findUnique({ where: { id: createdId }, select: { loyalty_points: true } });
    check('checkout awards loyalty points', pointsAfter.loyalty_points > pointsBefore.loyalty_points, `${pointsBefore.loyalty_points} -> ${pointsAfter.loyalty_points}`);

    const invoice = await req('GET', `/api/checkout/invoice/${placedOrder?._id}`, { token });
    check('GET /api/checkout/invoice/:id -> 200', invoice.status === 200 && /^INV-/.test(invoice.json?.data?.invoice_number || ''), `status=${invoice.status}`);
    check('invoice items carry _id', (invoice.json?.data?.items || []).every(i => typeof i._id === 'string'));

    // ── concurrency: two simultaneous checkouts on one cart ──────────────────
    // The transaction claims the cart by deleting it first, so exactly one
    // request can win and the loser sees 409 instead of minting a second order.
    await req('POST', '/api/cart/items', { token, body: { menu_item_id: firstId, quantity: 1 } });
    const [raceA, raceB] = await Promise.all([
      req('POST', '/api/checkout', { token, body: { order_type: 'dine-in', payment_method: 'cash' } }),
      req('POST', '/api/checkout', { token, body: { order_type: 'dine-in', payment_method: 'cash' } }),
    ]);
    const raceStatuses = [raceA.status, raceB.status].sort((a, b) => a - b);
    check('concurrent checkout: exactly one wins', raceStatuses[0] === 201 && raceStatuses[1] === 409, `statuses=${raceStatuses.join(',')}`);
    for (const r of [raceA, raceB]) {
      const id = r.json?.data?.order?._id;
      if (id) createdOrders.push(id);
    }
    const ordersAfter = await prisma.order.count({ where: { customer_id: createdId } });
    check('concurrent checkout creates one order, not two', ordersAfter === ordersBefore + 2, `before=${ordersBefore} after=${ordersAfter}`);
  } catch (err) {
    failed++;
    console.error('\nSMOKE CRASHED:', err.message);
  } finally {
    // Remove the account this run created so re-runs stay clean.
    for (const orderId of createdOrders) {
      try { await prisma.orderItem.deleteMany({ where: { order_id: orderId } }); } catch { /* best effort */ }
      try { await prisma.order.delete({ where: { id: orderId } }); } catch { /* best effort */ }
    }
    if (createdId) {
      try { await prisma.user.delete({ where: { id: createdId } }); } catch { /* best effort */ }
    }
    await prisma.$disconnect();
    console.log(`\n${passed} passed, ${failed} failed`);
    process.exit(failed === 0 ? 0 : 1);
  }
})();
