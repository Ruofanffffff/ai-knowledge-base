'use strict';

const express = require('express');
const router = express.Router();
const { authMiddleware } = require('../services/authService');
const thoughtMemoryService = require('../services/thoughtMemoryService');

const rebuilding = new Set();

router.get('/', authMiddleware, async (req, res) => {
  try {
    const items = await thoughtMemoryService.listThoughtMemories(req.user.id);
    res.json({ items });
  } catch (error) {
    console.error('List thought memories error:', error);
    res.status(500).json({ error: '读取思想画像失败' });
  }
});

router.post('/rebuild', authMiddleware, async (req, res) => {
  const userId = req.user.id;
  if (rebuilding.has(userId)) {
    return res.status(409).json({ error: '正在整理中，请稍候' });
  }
  rebuilding.add(userId);
  try {
    const result = await thoughtMemoryService.rebuildThoughtMemories(userId);
    res.json(result);
  } catch (error) {
    console.error('Rebuild thought memories error:', error);
    res.status(500).json({ error: '整理思想画像失败，请稍后再试' });
  } finally {
    rebuilding.delete(userId);
  }
});

router.post('/', authMiddleware, async (req, res) => {
  try {
    const item = await thoughtMemoryService.createThoughtMemory(req.user.id, req.body || {});
    res.json({ item });
  } catch (error) {
    res.status(400).json({ error: String(error?.message || '创建失败') });
  }
});

router.patch('/:id', authMiddleware, async (req, res) => {
  try {
    const item = await thoughtMemoryService.updateThoughtMemory(
      req.user.id,
      req.params.id,
      req.body || {}
    );
    res.json({ item });
  } catch (error) {
    res.status(400).json({ error: String(error?.message || '更新失败') });
  }
});

router.delete('/:id', authMiddleware, async (req, res) => {
  try {
    await thoughtMemoryService.deleteThoughtMemory(req.user.id, req.params.id);
    res.json({ ok: true });
  } catch (error) {
    console.error('Delete thought memory error:', error);
    res.status(500).json({ error: '删除失败' });
  }
});

module.exports = router;
