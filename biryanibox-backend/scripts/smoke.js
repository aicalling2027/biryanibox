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
  let createdIngredientId = null;
  let createdChefId = null;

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

    // ── Phase 5a: ingredients / recipes / deliveries / dashboard ─────────────
    // These routes are role-gated. protect() re-reads the role from Postgres on
    // every request, so promoting this throwaway account is enough — the token
    // issued at login stays valid and no second login is needed.
    await prisma.user.update({ where: { id: createdId }, data: { role: 'owner' } });

    console.log('\nIngredients (Phase 5a)');
    const ingCreate = await req('POST', '/api/ingredients', {
      token,
      body: { name: `Smoke Spice ${Date.now()}`, unit: 'kg', stock: 10, min_stock: 5, unit_cost: 2.5, category: 'spice' },
    });
    check('POST /api/ingredients -> 201', ingCreate.status === 201, `status=${ingCreate.status} ${ingCreate.json?.message || ''}`);
    const ingId = ingCreate.json?.data?._id;
    check('ingredient has _id', typeof ingId === 'string');
    createdIngredientId = ingId || null;
    check('ingredient keeps the numeric stock', ingCreate.json?.data?.stock === 10, `stock=${ingCreate.json?.data?.stock}`);

    const ingList = await req('GET', '/api/ingredients', { token });
    check('GET /api/ingredients -> 200', ingList.status === 200 && ingList.json?.count > 0, `status=${ingList.status} count=${ingList.json?.count}`);
    check('ingredients rows all carry _id', everyHasId(ingList.json?.data));
    check('ingredients list includes the new row', (ingList.json?.data || []).some(i => i._id === ingId));

    const ingGet = await req('GET', `/api/ingredients/${ingId}`, { token });
    check('GET /api/ingredients/:id -> 200', ingGet.status === 200 && ingGet.json?.data?._id === ingId, `status=${ingGet.status}`);

    const ingMissing = await req('GET', '/api/ingredients/does-not-exist', { token });
    check('unknown ingredient -> 404 (P2025 mapped)', ingMissing.status === 404, `status=${ingMissing.status}`);

    const ingPatch = await req('PATCH', `/api/ingredients/${ingId}/stock`, { token, body: { stock: 3 } });
    check('PATCH /api/ingredients/:id/stock -> 200', ingPatch.status === 200 && ingPatch.json?.data?.stock === 3, `status=${ingPatch.status} stock=${ingPatch.json?.data?.stock}`);

    const forecast = await req('GET', '/api/ingredients/reorder-forecast', { token });
    const forecastRow = (forecast.json?.data || []).find(i => i._id === ingId);
    check('reorder-forecast flags stock below min_stock', forecastRow?.needsReorder === true, JSON.stringify(forecastRow)?.slice(0, 90));

    // reorder_lead_days never existed on the model; the whitelist must drop it
    // rather than let Prisma reject the unknown key.
    const ingPut = await req('PUT', `/api/ingredients/${ingId}`, { token, body: { stock: 20, reorder_lead_days: 5 } });
    check('PUT /api/ingredients/:id -> 200', ingPut.status === 200 && ingPut.json?.data?.stock === 20, `status=${ingPut.status} stock=${ingPut.json?.data?.stock}`);
    check('PUT drops unknown fields instead of throwing', !('reorder_lead_days' in (ingPut.json?.data || {})));

    console.log('\nRecipes (Phase 5a)');
    const recipePost = await req('POST', `/api/recipes/${firstId}`, { token, body: { ingredients: [{ ingredient_id: ingId, qty_per_serving: 0.25 }] } });
    check('POST /api/recipes/:menuItemId -> 201', recipePost.status === 201, `status=${recipePost.status} ${recipePost.json?.message || ''}`);
    check('recipe folds ingredient_id into an object', recipePost.json?.data?.[0]?.ingredient_id?._id === ingId, JSON.stringify(recipePost.json?.data?.[0]?.ingredient_id)?.slice(0, 80));
    check('recipe folds menu_item_id into an object', recipePost.json?.data?.[0]?.menu_item_id?._id === firstId, JSON.stringify(recipePost.json?.data?.[0]?.menu_item_id)?.slice(0, 80));
    check('recipe row carries _id', typeof recipePost.json?.data?.[0]?._id === 'string');

    const recipePut = await req('PUT', `/api/recipes/${firstId}`, { token, body: { ingredients: [{ ingredient_id: ingId, qty_per_serving: 0.5 }] } });
    check('PUT /api/recipes/:menuItemId replaces atomically', recipePut.status === 200 && recipePut.json?.data?.length === 1 && recipePut.json.data[0].qty_per_serving === 0.5, `status=${recipePut.status} len=${recipePut.json?.data?.length} qty=${recipePut.json?.data?.[0]?.qty_per_serving}`);

    const recipeGet = await req('GET', `/api/recipes/${firstId}`, { token });
    check('GET /api/recipes/:menuItemId -> 200', recipeGet.status === 200 && recipeGet.json?.data?.length === 1, `status=${recipeGet.status} len=${recipeGet.json?.data?.length}`);

    const recipeDel = await req('DELETE', `/api/recipes/${firstId}`, { token });
    check('DELETE /api/recipes/:menuItemId -> 200', recipeDel.status === 200, `status=${recipeDel.status}`);
    const recipeAfter = await req('GET', `/api/recipes/${firstId}`, { token });
    check('recipe rows are gone after delete', recipeAfter.json?.data?.length === 0, `len=${recipeAfter.json?.data?.length}`);

    const ingDel = await req('DELETE', `/api/ingredients/${ingId}`, { token });
    check('DELETE /api/ingredients/:id -> 200', ingDel.status === 200, `status=${ingDel.status}`);
    createdIngredientId = null;
    const ingGone = await req('GET', `/api/ingredients/${ingId}`, { token });
    check('deleted ingredient -> 404', ingGone.status === 404, `status=${ingGone.status}`);

    console.log('\nDeliveries (Phase 5a)');
    const deliveryCreate = await req('POST', '/api/deliveries', {
      token,
      body: { order_id: placedOrder?._id, delivery_address: '1 Test St, Chennai', customer_name: 'Smoke Test', customer_id: createdId, delivery_fee: 40 },
    });
    check('POST /api/deliveries -> 201', deliveryCreate.status === 201, `status=${deliveryCreate.status} ${deliveryCreate.json?.message || ''}`);
    const deliveryId = deliveryCreate.json?.data?._id;
    check('delivery has _id', typeof deliveryId === 'string');

    const deliveryDup = await req('POST', '/api/deliveries', { token, body: { order_id: placedOrder?._id, delivery_address: '1 Test St, Chennai' } });
    check('second delivery for the same order -> 409 (P2002 mapped)', deliveryDup.status === 409, `status=${deliveryDup.status}`);

    const deliveryGet = await req('GET', `/api/deliveries/${deliveryId}`, { token });
    check('GET /api/deliveries/:id -> 200', deliveryGet.status === 200 && deliveryGet.json?.data?._id === deliveryId, `status=${deliveryGet.status}`);
    check('delivery folds order_id into the order', deliveryGet.json?.data?.order_id?._id === placedOrder?._id, JSON.stringify(deliveryGet.json?.data?.order_id)?.slice(0, 80));

    const dispatchEarly = await req('PATCH', `/api/deliveries/${deliveryId}/dispatch`, { token });
    check('dispatch before a rider accepts -> 400', dispatchEarly.status === 400, `status=${dispatchEarly.status} ${dispatchEarly.json?.message || ''}`);

    const deliveryList = await req('GET', '/api/deliveries', { token });
    check('GET /api/deliveries -> 200', deliveryList.status === 200 && deliveryList.json?.success === true, `status=${deliveryList.status}`);
    check('delivery rows all carry _id', everyHasId(deliveryList.json?.data));
    check('deliveries list includes the new row', (deliveryList.json?.data || []).some(d => d._id === deliveryId));

    const deliveryStats = await req('GET', '/api/deliveries/stats', { token });
    check('GET /api/deliveries/stats -> 200', deliveryStats.status === 200 && typeof deliveryStats.json?.data?.total_deliveries === 'number', `status=${deliveryStats.status}`);

    console.log('\nDashboard (Phase 5a: raw SQL reports)');
    const hub = await req('GET', '/api/dashboard/command-hub?period=all', { token });
    const hubData = hub.json?.data;
    check('GET /api/dashboard/command-hub -> 200', hub.status === 200 && hub.json?.success === true, `status=${hub.status} ${hub.json?.message || ''}`);
    check('command-hub reports numeric revenue', typeof hubData?.revenue === 'number' && typeof hubData?.avg_order_value === 'number');
    check('command-hub returns a revenue chart array', Array.isArray(hubData?.revenue_chart));
    check('revenue chart points keep the _id shape', (hubData?.revenue_chart || []).every(p => p && typeof p._id === 'object' && typeof p.revenue === 'number' && typeof p.orders === 'number'));
    check('command-hub returns a numeric status pipeline', ['pending', 'pending_confirmation', 'start_cooking', 'completed_cooking', 'served', 'paid', 'cancelled', 'dispatched', 'delivered'].every(k => typeof hubData?.pipeline?.[k] === 'number'), JSON.stringify(hubData?.pipeline));
    check('command-hub returns top dishes', (hubData?.top_dishes_all || []).every(d => typeof d.total_qty === 'number' && typeof d.total_revenue === 'number'));
    check('command-hub reports a cancelled count', typeof hubData?.cancelled_count === 'number');

    // The split-brain check: the dashboard must see the orders this run created
    // through the Prisma checkout, not only the rows the ETL copied from Mongo.
    // A dashboard still reading Mongo would report the pre-run total.
    const dbOrderCount = await prisma.order.count();
    check('dashboard counts every order in Postgres', hubData?.total_all_orders === dbOrderCount, `dashboard=${hubData?.total_all_orders} db=${dbOrderCount}`);
    check('dashboard pipeline accounts for this run\'s pending orders', hubData?.pipeline?.pending >= 2, `pending=${hubData?.pipeline?.pending}`);

    const hubDay = await req('GET', '/api/dashboard/command-hub?period=day', { token });
    check('command-hub?period=day buckets by hour', (hubDay.json?.data?.revenue_chart || []).every(p => typeof p._id?.hour === 'number'), JSON.stringify(hubDay.json?.data?.revenue_chart?.[0]));

    const calDay = new Date().toISOString().slice(0, 10);
    const cal = await req('GET', `/api/dashboard/command-hub?period=all&calendar_date=${calDay}`, { token });
    check('command-hub calendar lists today\'s orders', (cal.json?.data?.calendar_orders || []).length >= 1, `len=${cal.json?.data?.calendar_orders?.length}`);
    check('calendar orders keep the _id alias', (cal.json?.data?.calendar_orders || []).every(o => typeof o._id === 'string'));

    const overview = await req('GET', '/api/dashboard/overview', { token });
    check('GET /api/dashboard/overview -> 200', overview.status === 200 && typeof overview.json?.data?.total_orders === 'number', `status=${overview.status}`);
    check('overview total_orders matches Postgres', overview.json?.data?.total_orders === dbOrderCount, `${overview.json?.data?.total_orders} vs ${dbOrderCount}`);
    check('overview counts customers', typeof overview.json?.data?.total_customers === 'number');

    const fin = await req('GET', '/api/dashboard/financials', { token });
    check('GET /api/dashboard/financials -> 200', fin.status === 200, `status=${fin.status} ${fin.json?.message || ''}`);
    check('financials returns revenue, cost and profit', typeof fin.json?.data?.revenue === 'number' && typeof fin.json?.data?.cost_of_goods === 'number' && typeof fin.json?.data?.gross_profit === 'number', JSON.stringify(fin.json?.data));
    check('financials counts the paid orders it summed', typeof fin.json?.data?.total_paid_orders === 'number');

    const revDaily = await req('GET', '/api/dashboard/revenue?period=daily', { token });
    check('GET /api/dashboard/revenue?period=daily -> 200', revDaily.status === 200 && Array.isArray(revDaily.json?.data), `status=${revDaily.status}`);
    check('revenue points keep the _id shape', (revDaily.json?.data || []).every(p => typeof p._id?.year === 'number' && typeof p.revenue === 'number'));

    const topItems = await req('GET', '/api/dashboard/top-items', { token });
    check('GET /api/dashboard/top-items -> 200', topItems.status === 200 && Array.isArray(topItems.json?.data), `status=${topItems.status}`);

    const staff = await req('GET', '/api/dashboard/staff-performance', { token });
    check('GET /api/dashboard/staff-performance -> 200', staff.status === 200 && Array.isArray(staff.json?.data?.waiters) && Array.isArray(staff.json?.data?.drivers), `status=${staff.status}`);

    const alerts = await req('GET', '/api/dashboard/inventory-alerts', { token });
    check('GET /api/dashboard/inventory-alerts -> 200', alerts.status === 200 && typeof alerts.json?.data?.total_alerts === 'number', `status=${alerts.status}`);
    check('inventory-alerts compares stock against min_stock', (alerts.json?.data?.low_menu_items || []).every(m => m.stock <= m.min_stock) && (alerts.json?.data?.low_ingredients || []).every(i => i.stock <= i.min_stock));

    // ── Staff accounts: every User write must reach Postgres ─────────────────
    // These routes kept Mongoose `User` handles after the users table moved to
    // Postgres, so POST /api/chefs wrote the account to Mongo and the chef could
    // never sign in (auth.js reads Postgres). This pair of assertions is the
    // regression test for that: create, then actually log in as the new chef.
    console.log('\nStaff accounts (User writes reach Postgres)');
    const chefEmail = `chef.${Date.now()}@biryanibox.test`;
    const chefPassword = 'ChefSmoke123!';
    const chefCreate = await req('POST', '/api/chefs', {
      token,
      body: { name: 'Smoke Chef', email: chefEmail, phone: '5550001111', password: chefPassword },
    });
    check('POST /api/chefs -> 201', chefCreate.status === 201, `status=${chefCreate.status} ${chefCreate.json?.message || ''}`);
    createdChefId = chefCreate.json?.data?.user?._id || null;
    check('chef response carries _id', typeof createdChefId === 'string');
    check('chef response hides password_hash', !('password_hash' in (chefCreate.json?.data?.user || {})));

    const chefRow = createdChefId
      ? await prisma.user.findUnique({ where: { id: createdChefId }, select: { role: true, is_verified: true, password_hash: true } })
      : null;
    check('chef row exists in Postgres with role chef', chefRow?.role === 'chef', JSON.stringify(chefRow?.role));
    check('chef password was hashed, not stored literally',
      typeof chefRow?.password_hash === 'string'
        && chefRow.password_hash.startsWith('$2')
        && chefRow.password_hash !== chefPassword,
      String(chefRow?.password_hash).slice(0, 7));

    const chefLogin = await req('POST', '/api/auth/login', { body: { email: chefEmail, password: chefPassword } });
    check('new chef can sign in', chefLogin.status === 200, `status=${chefLogin.status} ${chefLogin.json?.message || ''}`);
    check('chef session carries role chef', chefLogin.json?.user?.role === 'chef', JSON.stringify(chefLogin.json?.user?.role));

    const chefRemoved = await req('DELETE', `/api/chefs/${createdChefId}`, { token });
    check('DELETE /api/chefs/:id -> 200', chefRemoved.status === 200, `status=${chefRemoved.status}`);
    const chefAfterDelete = await prisma.user.findUnique({ where: { id: createdChefId }, select: { is_active: true, role: true } });
    check('removed chef is deactivated in Postgres',
      chefAfterDelete?.is_active === false && chefAfterDelete?.role === 'customer',
      JSON.stringify(chefAfterDelete));

    // Reverting the role keeps the account at the shape the other assertions saw.
    await prisma.user.update({ where: { id: createdId }, data: { role: 'customer' } });
  } catch (err) {
    failed++;
    console.error('\nSMOKE CRASHED:', err.message);
  } finally {
    // Remove the account this run created so re-runs stay clean.
    if (createdChefId) {
      try { await prisma.user.delete({ where: { id: createdChefId } }); } catch { /* best effort */ }
    }
    if (createdIngredientId) {
      try { await prisma.ingredient.delete({ where: { id: createdIngredientId } }); } catch { /* best effort */ }
    }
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
