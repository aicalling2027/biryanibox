const express = require('express');
const router  = express.Router();
const prisma = require('../config/prisma');
const { withId, foldRelations } = require('../utils/serialize');
// Converted to Prisma in Phase 4: CartItem, Order, OrderItem, User.
// Still on Mongoose until Phase 5:
const MenuRecipe          = require('../models/MenuRecipe');
const Ingredient          = require('../models/Ingredient');
const GiftCard            = require('../models/GiftCard');
const GiftCardTransaction = require('../models/GiftCardTransaction');
const LoyaltyTransaction  = require('../models/LoyaltyTransaction');
const Delivery            = require('../models/Delivery');
const { protect } = require('../middleware/auth');

// models/Order.js generated this in a pre('save') hook; Prisma has no hooks.
const nextOrderNumber = () => 'BOX-' + Date.now();

// Cart rows with their menu item, resolved by FK. `menuItem` is null only if the
// item was hard-deleted, which the Mongo populate also surfaced as null.
const loadCart = (userId) =>
  prisma.cartItem.findMany({
    where: { user_id: userId },
    include: { menuItem: true },
  });

// ── POST /api/checkout/validate
router.post('/validate', protect, async (req, res, next) => {
  try {
    const cartItems = await loadCart(req.user.id);
    if (!cartItems.length) return res.status(400).json({ success: false, message: 'Cart is empty' });
    const issues = [];
    for (const ci of cartItems) {
      if (!ci.menuItem) {
        issues.push('An item in your cart is no longer on the menu');
        continue;
      }
      if (!ci.menuItem.is_available) {
        issues.push(`${ci.menuItem.name} is no longer available`);
        continue;
      }
      const recipes = await MenuRecipe.find({ menu_item_id: ci.menuItem.id }).populate('ingredient_id');
      for (const r of recipes) {
        if (r.ingredient_id && r.ingredient_id.stock < r.qty_per_serving * ci.quantity) {
          issues.push(`Insufficient stock for ${r.ingredient_id.name}`);
        }
      }
    }
    if (issues.length) return res.status(400).json({ success: false, issues });
    const total = cartItems.reduce((s, i) => s + (i.menuItem?.price || 0) * i.quantity, 0);
    res.json({ success: true, message: 'Cart is valid', total: +total.toFixed(2) });
  } catch (err) { next(err); }
});

// ── GET /api/checkout/invoice/:orderId
router.get('/invoice/:orderId', protect, async (req, res, next) => {
  try {
    const order = await prisma.order.findUnique({
      where: { id: req.params.orderId },
      include: { customer: { select: { id: true, name: true, email: true, phone: true } } },
    });
    if (!order) return res.status(404).json({ success: false, message: 'Order not found' });
    const items = await prisma.orderItem.findMany({ where: { order_id: order.id } });

    // Use stored subtotal if available; fall back to order.total for legacy orders
    const subtotal = order.subtotal || order.total;

    res.json({
      success: true,
      data: {
        invoice_number:   `INV-${order.id.slice(-8).toUpperCase()}`,
        order:            foldRelations(order, { customer_id: 'customer' }),
        items:            items.map(withId),
        subtotal,
        coupon_discount:    order.coupon_discount    || 0,
        gift_card_discount: order.gift_card_discount || 0,
        delivery_fee:       order.delivery_fee       || 0,
        grand_total:        order.total,
        issued_at:          new Date(),
      },
    });
  } catch (err) { next(err); }
});

// ── POST /api/checkout
router.post('/', protect, async (req, res, next) => {
  try {
    const {
      payment_method,
      gift_card_code,
      order_type,          // 'delivery' | 'pickup' | 'dine-in'
      delivery_address,    // required when order_type === 'delivery'
      delivery_notes,
      knock_bell,          // true = ring bell/knock, false = do not disturb (delivery only)
      pickup_extra_items,  // extra items requested at pickup (e.g. spoons, sambar)
      // ── DISCOUNT FIELDS (sent from Checkout.jsx) ──────────────────────────
      coupon_code,         // reward coupon code used
      coupon_discount: rawCouponDiscount, // discount amount from reward coupon ($200 etc.)
    } = req.body;

    // Validate delivery address
    if (order_type === 'delivery' && !delivery_address) {
      return res.status(400).json({ success: false, message: 'Delivery address is required for delivery orders.' });
    }

    const cartItems = await loadCart(req.user.id);
    if (!cartItems.length) return res.status(400).json({ success: false, message: 'Cart is empty' });

    // A deleted menu item would have crashed the old populate path too; surface it.
    if (cartItems.some((ci) => !ci.menuItem)) {
      return res.status(400).json({ success: false, message: 'An item in your cart is no longer on the menu' });
    }

    // ── 1. Calculate base subtotal from cart ──────────────────────────────
    const subtotal = +cartItems.reduce((s, i) => s + i.menuItem.price * i.quantity, 0).toFixed(2);

    // ── 2. Gift card handling ──────────────────────────────────────────────
    let giftCard     = null;
    let giftCardUsed = 0;
    if (gift_card_code) {
      giftCard = await GiftCard.findOne({ code: gift_card_code.toUpperCase().trim(), status: 'active' });
      if (!giftCard) return res.status(400).json({ success: false, message: 'Invalid or expired gift card' });
      if (giftCard.expiry_date && giftCard.expiry_date < new Date()) {
        giftCard.status = 'expired';
        await giftCard.save();
        return res.status(400).json({ success: false, message: 'Gift card has expired' });
      }
      // Deduct gift card BEFORE coupon so coupon applies to the already-reduced price
      giftCardUsed = +Math.min(giftCard.balance, subtotal).toFixed(2);
    }

    // ── 3. Reward coupon discount ──────────────────────────────────────────
    // Only trust non-negative values; cap at remaining price after gift card
    const afterGiftCard  = subtotal - giftCardUsed;
    const couponDiscount = +Math.max(0, Math.min(
      parseFloat(rawCouponDiscount) || 0,
      afterGiftCard
    )).toFixed(2);

    // ── 4. Delivery fee (dynamic — computed by pricing engine) ─────────────
    let deliveryFee = 0;
    let deliveryDistanceKm = 0;
    if (order_type === 'delivery' && delivery_address) {
      try {
        const { calculateDeliveryPrice } = require('../services/deliveryPricingService');
        const pricing = await calculateDeliveryPrice(delivery_address, subtotal);
        if (!pricing.error) {
          deliveryFee        = pricing.deliveryFee;
          deliveryDistanceKm = pricing.distanceKm || 0;
        } else {
          // Address out of range — reject order
          return res.status(422).json({ success: false, message: pricing.error });
        }
      } catch (pErr) {
        console.error('[Checkout] Pricing engine error:', pErr.message);
        deliveryFee = 40; // safe fallback if service is temporarily unavailable
      }
    }

    // ── 5. Final total ─────────────────────────────────────────────────────
    const finalTotal = +Math.max(0, subtotal - giftCardUsed - couponDiscount + deliveryFee).toFixed(2);

    // ── 6. Stock check ─────────────────────────────────────────────────────
    for (const ci of cartItems) {
      const recipes = await MenuRecipe.find({ menu_item_id: ci.menuItem.id }).populate('ingredient_id');
      for (const r of recipes) {
        if (r.ingredient_id && r.ingredient_id.stock < r.qty_per_serving * ci.quantity) {
          return res.status(400).json({ success: false, message: `Insufficient stock: ${r.ingredient_id.name}` });
        }
      }
    }

    // ── 7. Determine payment method ────────────────────────────────────────
    let finalPaymentMethod = payment_method || 'cash';
    if (giftCardUsed > 0 && couponDiscount > 0) finalPaymentMethod = 'mixed';
    else if (giftCardUsed > 0) finalPaymentMethod = 'gift_card';

    // ── 8. Create order + items, award loyalty, clear cart atomically ──────
    // Mongo could not do this as one unit: a failure mid-way left an order with
    // no items and a cart still populated. The Prisma models are grouped in a
    // single transaction; writes to still-Mongoose models (ingredients, gift
    // cards) stay outside it because they cannot join a Prisma transaction.
    const points = Math.floor(finalTotal);

    let order;
    try {
      order = await prisma.$transaction(async (tx) => {
        // ── 8a. Claim the cart ──────────────────────────────────────────────
        // Deleting first is what makes two simultaneous checkouts exclusive:
        // under READ COMMITTED the second DELETE blocks on the row locks, then
        // re-checks and finds the rows gone, so it reports count 0. Mongo had
        // no such guard, so parallel requests could each mint an order from the
        // same cart. A 0 count here means another request already checked out.
        const claimed = await tx.cartItem.deleteMany({ where: { user_id: req.user.id } });
        if (claimed.count === 0) {
          const raced = new Error('Cart is empty');
          raced.code = 'CART_EMPTY';
          throw raced;
        }

        const created = await tx.order.create({
          data: {
            order_number:       nextOrderNumber(),
            customer_id:        req.user.id,
            subtotal,                                    // pre-discount item total
            coupon_discount:    couponDiscount,           // reward coupon deduction
            gift_card_discount: giftCardUsed,             // gift card deduction
            delivery_fee:       deliveryFee,
            total:              finalTotal,               // ← CORRECT final amount
            coupon_code:        couponDiscount > 0 ? (coupon_code || null) : null,
            gift_card_code:     giftCardUsed > 0 ? gift_card_code : null,
            status:             'pending',
            order_type:         order_type || 'dine-in',
            payment_method:     finalPaymentMethod,
            delivery_address:   order_type === 'delivery' ? delivery_address : null,
            delivery_notes:     order_type === 'delivery' ? (delivery_notes || '') : null,
            knock_bell:         order_type === 'delivery' ? (knock_bell !== false) : undefined,
            pickup_extra_items: order_type === 'pickup' ? (pickup_extra_items || '') : null,
            distance_km:        order_type === 'delivery' ? deliveryDistanceKm : null,
          },
        });

        await tx.orderItem.createMany({
          data: cartItems.map((ci) => ({
            order_id:     created.id,
            menu_item_id: ci.menuItem.id,
            name:         ci.menuItem.name,
            quantity:     ci.quantity,
            unit_price:   ci.menuItem.price,
          })),
        });

        // ── 11. Award loyalty points (based on final amount paid, not subtotal) ─
        await tx.user.update({
          where: { id: req.user.id },
          data: {
            loyalty_points: { increment: points },
            order_count:    { increment: 1 },
          },
        });

        return created;
      });
    } catch (err) {
      // 409 rather than 400 so a client can tell a lost race from an empty cart.
      if (err.code === 'CART_EMPTY') {
        return res.status(409).json({ success: false, message: 'Cart is empty' });
      }
      throw err;
    }

    // ── 9. Deduct ingredients ──────────────────────────────────────────────
    for (const ci of cartItems) {
      const recipes = await MenuRecipe.find({ menu_item_id: ci.menuItem.id });
      for (const r of recipes) {
        await Ingredient.findByIdAndUpdate(r.ingredient_id, {
          $inc: { stock: -(r.qty_per_serving * ci.quantity) },
        });
      }
    }

    // ── 10. Commit gift card deduction ─────────────────────────────────────
    if (giftCard && giftCardUsed > 0) {
      giftCard.balance = +(giftCard.balance - giftCardUsed).toFixed(2);
      if (giftCard.balance <= 0) {
        giftCard.status = 'used';
        giftCard.redeemed_by_order_id = order.id;
        giftCard.redeemed_at = new Date();
      }
      await giftCard.save();
      await GiftCardTransaction.create({
        gift_card_id: giftCard._id,
        order_id:     order.id,
        amount_used:  giftCardUsed,
      });
    }

    await LoyaltyTransaction.create({
      user_id:     req.user.id,
      order_id:    order.id,
      type:        'earn',
      points,
      description: `Points for order #${order.order_number}`,
    });

    // ── 12. Auto-create delivery record ────────────────────────────────────
    let deliveryRecord = null;
    if (order_type === 'delivery') {
      const customer = await prisma.user.findUnique({
        where: { id: req.user.id },
        select: { name: true, phone: true },
      });
      deliveryRecord = await Delivery.create({
        order_id:         order.id,
        customer_id:      req.user.id,
        customer_name:    customer?.name || '',
        phone:            customer?.phone || '',
        delivery_address,
        delivery_notes:   delivery_notes || '',
        knock_bell:       knock_bell !== false,
        delivery_fee:     deliveryFee,
        distance_km:      deliveryDistanceKm || undefined,
        status:           'pending',
        order_placed_at:  new Date(),
      });
    }

    res.status(201).json({
      success: true,
      data: {
        order:                 withId(order),
        delivery:              deliveryRecord,
        message:               'Order placed successfully',
        loyalty_points_earned: points,
        delivery_fee:          deliveryFee,
        // Discount summary for frontend confirmation screen
        discount_summary: {
          subtotal,
          coupon_discount:    couponDiscount,
          gift_card_discount: giftCardUsed,
          delivery_fee:       deliveryFee,
          final_total:        finalTotal,
        },
      },
    });
  } catch (err) { next(err); }
});

module.exports = router;
