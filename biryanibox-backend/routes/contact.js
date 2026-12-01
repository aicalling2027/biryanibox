const express = require('express');
const router = express.Router();
const ContactMessage = require('../models/ContactMessage');
const Notification = require('../models/Notification');
const prisma = require('../config/prisma');
// ContactMessage and Notification are still Mongoose until their own phase.
// User is not: the staff list is read from Postgres, where accounts now live.
const { protect, authorize } = require('../middleware/auth');

// POST /api/contact
router.post('/', async (req, res, next) => {
  try {
    const msg = await ContactMessage.create(req.body);

    // Alert owners/managers in-app — there is no dedicated inbox screen yet,
    // so the notification bell is how staff learn about a new enquiry.
    const staff = await prisma.user.findMany({
      where: { role: { in: ['owner', 'manager'] }, is_active: true },
      select: { id: true },
    });
    if (staff.length) {
      await Notification.insertMany(staff.map(u => ({
        user_id: u.id,
        type: 'contact',
        title: '✉️ New Contact Message',
        message: `${msg.name} (${msg.email})${msg.guest_count ? ` — ${msg.guest_count} guests` : ''}: ${(msg.message || '').slice(0, 140)}`,
      })));
    }

    res.status(201).json({ success: true, data: msg, message: 'Message received! We will contact you shortly.' });
  } catch (err) { next(err); }
});

// GET /api/contact
router.get('/', protect, authorize('owner','manager'), async (req, res, next) => {
  try {
    const { status } = req.query;
    const filter = status ? { status } : {};
    const msgs = await ContactMessage.find(filter).sort({ created_at: -1 });
    res.json({ success: true, count: msgs.length, data: msgs });
  } catch (err) { next(err); }
});

// PATCH /api/contact/:id/status
router.patch('/:id/status', protect, authorize('owner','manager'), async (req, res, next) => {
  try {
    const msg = await ContactMessage.findByIdAndUpdate(
      req.params.id, { status: req.body.status }, { new: true }
    );
    if (!msg) return res.status(404).json({ success: false, message: 'Message not found' });
    res.json({ success: true, data: msg });
  } catch (err) { next(err); }
});

// DELETE /api/contact/:id
router.delete('/:id', protect, authorize('owner'), async (req, res, next) => {
  try {
    await ContactMessage.findByIdAndDelete(req.params.id);
    res.json({ success: true, message: 'Message deleted' });
  } catch (err) { next(err); }
});

module.exports = router;
