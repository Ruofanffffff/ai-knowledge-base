'use strict';

const express = require('express');
const router = express.Router();
const { authMiddleware } = require('../services/authService');
const ritualService = require('../services/ritualService');

router.get('/today-question', authMiddleware, async (req, res) => {
  try {
    const result = await ritualService.getTodayQuestion(req.user.id);
    res.json(result);
  } catch (error) {
    console.error('Today question error:', error);
    res.status(500).json({ error: '今日一问暂时不可用' });
  }
});

router.get('/weekly-letter', authMiddleware, async (req, res) => {
  try {
    const result = await ritualService.getWeeklyLetter(req.user.id);
    res.json(result);
  } catch (error) {
    console.error('Weekly letter error:', error);
    res.status(500).json({ error: '思想来信暂时不可用' });
  }
});

router.post('/evening', authMiddleware, async (req, res) => {
  try {
    const result = await ritualService.completeEvening(req.user.id, req.body || {});
    res.json(result);
  } catch (error) {
    res.status(400).json({ error: String(error?.message || '晚间收尾失败') });
  }
});

module.exports = router;
