'use strict';

const express = require('express');
const router = express.Router();
const { authMiddleware } = require('../services/authService');
const inspirationService = require('../services/inspirationService');

router.get('/stale', authMiddleware, async (req, res) => {
  try {
    const items = await inspirationService.listStaleInspirations(req.user.id);
    res.json({ items, followUpHours: inspirationService.FOLLOW_UP_HOURS });
  } catch (error) {
    console.error('List stale inspirations error:', error);
    res.status(500).json({ error: '读取待回看闪念失败' });
  }
});

router.post('/merge', authMiddleware, async (req, res) => {
  try {
    const result = await inspirationService.mergeInspirations(
      req.user.id,
      req.body?.noteIds
    );
    res.json(result);
  } catch (error) {
    res.status(400).json({ error: String(error?.message || '缝合失败') });
  }
});

router.post('/follow-up', authMiddleware, async (req, res) => {
  try {
    const result = await inspirationService.followUpInspiration(
      req.user.id,
      req.body?.noteId,
      req.body?.response
    );
    res.json(result);
  } catch (error) {
    res.status(400).json({ error: String(error?.message || '保存回看失败') });
  }
});

module.exports = router;
