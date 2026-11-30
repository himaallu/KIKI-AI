import { Router } from 'express';
import { users } from '../db.js';
import { buildMemoryMap } from '../services/memoryMap.js';

const router = Router();

// GET /api/map?userId=… → everything Kiki remembers about this person, grouped and linked.
router.get('/', (req, res) => {
  const user = users.get(String(req.query.userId || ''));
  if (!user) return res.status(404).json({ error: 'user_not_found' });
  res.json(buildMemoryMap(user));
});

export default router;
