'use strict';
const express = require('express');
const { authMiddleware, requirePermission } = require('../services/authService');
const { catalog } = require('../services/voiceAgent/catalog');
const { run } = require('../services/voiceAgent/run');
const { TURN_MS, validFollowUp } = require('../services/voiceAgent/turn');
const { voiceRuntime } = require('../services/voiceAgent/bridge');

const fields = ['input', 'consent', 'library', 'profile', 'offset'];
function isTurn(body) {
  const continuation = body && Object.hasOwn(body, 'followUp');
  return (
    body &&
    Object.keys(body).length === fields.length + (continuation ? 1 : 0) &&
    (!continuation || validFollowUp(body.followUp)) &&
    fields.every((k) => Object.hasOwn(body, k)) &&
    body.consent === true &&
    typeof body.library === 'boolean' &&
    typeof body.profile === 'boolean' &&
    typeof body.input === 'string' &&
    body.input.trim().length > 0 &&
    body.input.length <= 4000 &&
    Number.isInteger(body.offset) &&
    body.offset >= -840 &&
    body.offset <= 840
  );
}

module.exports = function voiceAgentRoutes({
  db,
  userDb,
  wikiEnabled,
  llm,
  runtime = voiceRuntime(),
  enabled = process.env.SHISI_VOICE_AGENT_ENABLED === '1',
}) {
  const router = express.Router();
  const running = new Set();
  const ready = () => enabled && runtime.ready && llm.supportsToolCalls();
  router.use(authMiddleware, (req, res, next) => {
    res.set('Cache-Control', 'private, no-store');
    if (!req.user?.id) return res.sendStatus(401);
    next();
  });
  router.get('/tools', (_req, res) => {
    const tools = ready()
      ? catalog({ wikiEnabled, library: true, profile: true }).map(({ label, scope, kind, tool }) => ({
          label,
          scope,
          kind,
          tool,
        }))
      : [];
    res.json({ enabled: tools.length > 0, tools });
  });
  router.post(
    '/turn',
    (req, res, next) => {
      if (!ready()) return res.status(503).json({ error: 'Agent 尚未启用' });
      if (!isTurn(req.body)) return res.status(400).json({ error: '需要确认本轮输入与授权范围' });
      next();
    },
    requirePermission('ai:use'),
    async (req, res) => {
      const userId = String(req.user.id);
      if (running.has(userId)) return res.status(429).json({ error: '上一轮仍在处理' });
      running.add(userId);
      const abort = new AbortController();
      const cancel = () => abort.abort();
      res.once('close', cancel);
      const timer = setTimeout(cancel, TURN_MS);
      try {
        const result = await run({
          db,
          userDb,
          wikiEnabled,
          llm,
          userId,
          turn: req.body,
          signal: abort.signal,
          schedule: runtime.schedule,
        });
        if (!res.destroyed) res.json(result);
      } catch {
        const status = abort.signal.aborted ? 504 : 502;
        abort.abort();
        if (!res.destroyed) res.status(status).json({ error: '本轮未完成，未执行写入' });
      } finally {
        clearTimeout(timer);
        running.delete(userId);
        res.off('close', cancel);
      }
    }
  );
  return router;
};
