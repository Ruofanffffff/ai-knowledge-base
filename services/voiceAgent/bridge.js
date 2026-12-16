'use strict';

const { spawn } = require('node:child_process');
const { constants, accessSync, statSync, mkdtempSync, rmSync } = require('node:fs');
const { isAbsolute, join } = require('node:path');
const { tmpdir } = require('node:os');
const { MAX_CALLS, TURN_MS } = require('./turn');

// Shisi's private, per-turn stdio protocol. No shell, inherited provider keys,
// caller-supplied paths, model text, database results or account identifiers.
function executable(file) {
  if (!file || !isAbsolute(file)) return false;
  try {
    accessSync(file, constants.X_OK);
    return statSync(file).isFile();
  } catch {
    return false;
  }
}

function scheduleWith(file, args = []) {
  return async function schedule(turn, signal) {
    if (signal.aborted) throw new Error('Cancelled');
    return new Promise((resolve, reject) => {
      // Also remove AF's temporary database when cancellation kills the interpreter.
      const cwd = mkdtempSync(join(tmpdir(), 'shisi-turn-'));
      const dispose = () => {
        try {
          rmSync(cwd, { recursive: true, force: true, maxRetries: 2 });
        } catch {
          console.warn('Voice workspace cleanup failed');
        }
      };
      let child;
      try {
        child = spawn(file, args, {
          cwd,
          env: { PATH: '/usr/bin:/bin', LANG: 'en_US.UTF-8' },
          stdio: ['pipe', 'pipe', 'ignore'],
          shell: false,
        });
      } catch (error) {
        dispose();
        throw error;
      }
      child.once('close', dispose);
      let closed = false,
        busy = false,
        done = false,
        complete = false;
      let buffer = '',
        bytes = 0;
      const timer = setTimeout(fail, TURN_MS);
      function cleanup() {
        closed = true;
        clearTimeout(timer);
        signal.removeEventListener('abort', fail);
      }
      function fail() {
        if (closed) return;
        cleanup();
        child.kill('SIGKILL');
        reject(new Error('Voice runtime unavailable'));
      }
      function send(message) {
        if (!closed) child.stdin.write(JSON.stringify(message) + '\n');
      }
      async function processLine(line) {
        if (busy || complete || closed) return fail();
        const msg = JSON.parse(line);
        if (done) {
          if (msg?.type !== 'complete' || Object.keys(msg).length !== 1) return fail();
          complete = true;
          child.stdin.end();
          return;
        }
        busy = true;
        let response;
        if (msg?.type === 'model' && Object.keys(msg).length === 1) {
          response = await turn.model();
        } else if (msg?.type === 'invoke' && Object.keys(msg).length === 3) {
          response = await turn.invoke(msg.name, msg.ref);
        } else {
          return fail();
        }
        if (closed) return;
        busy = false;
        done = response.type === 'done';
        send(response);
      }

      signal.addEventListener('abort', fail, { once: true });
      child.on('error', fail);
      child.stdin.on('error', fail);
      child.stdout.on('error', fail);
      child.stdout.setEncoding('utf8');
      child.stdout.on('data', (chunk) => {
        bytes += Buffer.byteLength(chunk);
        if (bytes > 8192 || busy || complete || closed) return fail();
        buffer += chunk;
        const i = buffer.indexOf('\n');
        if (i === -1) return;
        // There can be only one outstanding request.
        if (i !== buffer.length - 1) return fail();
        const line = buffer.slice(0, i);
        buffer = '';
        processLine(line).catch(fail);
      });
      child.once('close', (code) => {
        if (closed) return;
        if (code !== 0 || !complete || busy || buffer) return fail();
        cleanup();
        resolve();
      });
      send({ type: 'start', version: 1, tools: turn.names, maxCalls: MAX_CALLS });
    });
  };
}

function voiceRuntime({
  mode = process.env.SHISI_VOICE_RUNTIME ?? 'local',
  bridge = process.env.SHISI_AF_BRIDGE,
  python = process.env.SHISI_AF_PYTHON,
} = {}) {
  if (mode === 'local') return { ready: true };
  if (mode === 'agentforge' && python) {
    if (bridge || !executable(python)) return { ready: false };
    return { ready: true, schedule: scheduleWith(python, ['-I', '-B', join(__dirname, 'af_runtime.py')]) };
  }
  if (mode !== 'agentforge' || !executable(bridge)) return { ready: false };
  return { ready: true, schedule: scheduleWith(bridge) };
}
module.exports = { voiceRuntime, scheduleWith };
