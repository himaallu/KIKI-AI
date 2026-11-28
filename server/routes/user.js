import crypto from 'node:crypto';
import { Router } from 'express';
import { users, messages } from '../db.js';
import { GREETING } from '../services/onboarding.js';
import { publicUser } from '../services/userView.js';

const router = Router();
const validId = (id) => typeof id === 'string' && /^[A-Za-z0-9_-]{8,64}$/.test(id);

function createWithGreeting(id) {
  const user = users.create(id);
  messages.add({ userId: id, role: 'kiki', text: GREETING, meta: { voice: true } });
  return user;
}

function payload(id) {
  return { user: publicUser(users.get(id)), messages: messages.listChat(id) };
}

// POST /api/user { id? } → get-or-create. The browser keeps the id in localStorage.
router.post('/', (req, res) => {
  let { id } = req.body || {};
  if (id != null && !validId(id)) return res.status(400).json({ error: 'bad_user_id' });
  id = id || crypto.randomUUID();
  if (!users.get(id)) createWithGreeting(id);
  res.json(payload(id));
});

// GET /api/user/:id → { user, messages }
router.get('/:id', (req, res) => {
  if (!validId(req.params.id) || !users.get(req.params.id)) return res.status(404).json({ error: 'not_found' });
  res.json(payload(req.params.id));
});

// POST /api/user/reset { id } → wipe this user's data and start onboarding again.
router.post('/reset', (req, res) => {
  const { id } = req.body || {};
  if (!validId(id)) return res.status(400).json({ error: 'bad_user_id' });
  users.deleteAll(id);
  createWithGreeting(id);
  res.json(payload(id));
});

export default router;
