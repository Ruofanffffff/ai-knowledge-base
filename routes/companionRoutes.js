const express = require('express');
const { authMiddleware, requirePermission } = require('../services/authService');
const { ensureUserExists } = require('../services/notes/noteDAL');

module.exports = function companionRoutes(prisma) {
  const router = express.Router();
  router.use(authMiddleware, (req, res, next) => {
    res.set('Cache-Control', 'private, no-store');
    if (!req.user?.id) return res.sendStatus(401);
    next();
  });

  async function handle(req, res) {
    const userId = String(req.user.id);
    const key = 'companion.v1:' + userId;
    const cmd = req.method === 'PATCH' ? req.body : null;
    if (req.method === 'PATCH' && (!cmd || !Number.isSafeInteger(cmd.rev))) return res.sendStatus(400);
    try {
      const { initial, snapshot, change } = await import('../shared/companion.mjs');
      if (cmd && !(await prisma.user.findUnique({ where: { id: userId }, select: { id: true } }))) {
        await ensureUserExists(req.user);
      }
      const data = await prisma.$transaction(async (db) => {
        const row = await db.setting.findUnique({ where: { key } });
        if (row && row.userId !== userId) throw new Error('invalid owner');
        const settings = row ? JSON.parse(row.value) : initial();
        const now = Date.now();
        const active = {
          userId,
          status: { in: ['inbox', 'archived'] },
          OR: [{ sourceType: 'manual' }, { sourceType: null }],
        };
        // Check uniqueness across the whole account, even outside the displayed page.
        const notes = await db.note.findMany({
          where:
            cmd?.type === 'star' ? active : { ...active, createdAt: { gt: new Date(now - 90 * 86400000) } },
          select: { id: true, content: true, createdAt: true, updatedAt: true, status: true },
        });
        if (settings.stars.length) {
          const live = await db.note.findMany({
            where: { ...active, id: { in: settings.stars } },
            select: { id: true },
          });
          const ids = new Set(live.map((n) => n.id));
          settings.stars = settings.stars.filter((id) => ids.has(id));
        }
        const next = cmd ? change(notes, settings, cmd, now) : settings;
        if (next !== settings) {
          const value = JSON.stringify(next);
          if (!row) await db.setting.create({ data: { key, userId, value } });
          else {
            const write = await db.setting.updateMany({
              where: { key, userId, value: row.value },
              data: { value },
            });
            if (!write.count) throw Object.assign(new Error('stale'), { status: 409 });
          }
        }
        return snapshot(notes, next, now);
      });
      res.json(data);
    } catch (error) {
      const conflict = ['P2002', 'P2034', 'P1008', 'P2028'].includes(error.code) || error.status === 409;
      const status = conflict ? 409 : error.status === 400 ? 400 : 500;
      res
        .status(status)
        .json({
          error: conflict ? '内容已变化，请刷新后重试' : status === 400 ? '不支持的操作' : '档案暂不可用',
        });
    }
  }

  router.get('/', handle);
  router.patch('/', requirePermission('document:write'), handle);
  return router;
};
