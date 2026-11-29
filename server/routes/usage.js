import { Router } from 'express';
import { usageSummary } from '../services/usage.js';

const router = Router();

// GET /api/usage → how many LLM requests Kiki has made today / in total, and how many are left.
router.get('/', (_req, res) => res.json(usageSummary()));

export default router;
