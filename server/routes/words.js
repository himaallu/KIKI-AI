import { Router } from 'express';
import { users } from '../db.js';
import { wordLists } from '../services/words.js';

const router = Router();

// GET /api/words?userId=… → { understands: [...], canSay: [...], counts }
router.get('/', (req, res) => {
  const user = users.get(String(req.query.userId || ''));
  if (!user) return res.status(404).json({ error: 'user_not_found' });
  res.json(wordLists(user.id, user.target_lang));
});

export default router;
