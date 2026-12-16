// Synthetic Shisi stdio peer for failure injection. No SDK or network.
const assert = require('node:assert/strict');
const { createInterface } = require('node:readline');
const mode = process.argv[2];
const send = (obj) => process.stdout.write(JSON.stringify(obj) + '\n');
let ref = 0;
assert.deepEqual(
  Object.keys(process.env)
    .filter((k) => k !== '__CF_USER_TEXT_ENCODING')
    .sort(),
  ['LANG', 'PATH']
);
let allowed;
createInterface({ input: process.stdin }).on('line', (line) => {
  const msg = JSON.parse(line);
  if (msg.type === 'start') {
    assert.deepEqual(Object.keys(msg).sort(), ['maxCalls', 'tools', 'type', 'version']);
    assert.equal(msg.version, 1);
    assert.equal(msg.maxCalls, 4);
    allowed = msg.tools;
    if (mode === 'denied')
      assert.deepEqual(allowed, ['clarify', 'open_page', 'prepare_note', 'prepare_star']);
    if (mode === 'quit') return process.exit(0);
    if (mode === 'silent') return;
    if (mode === 'oversize') return process.stdout.write('a'.repeat(8200));
    if (mode === 'malformed') return process.stdout.write('x\n');
    if (mode === 'early') return send({ type: 'complete' });
    if (mode === 'parallel') return process.stdout.write('{"type":"model"}\n{"type":"model"}\n');
    send({ type: 'model' });
  } else if (msg.type === 'call') {
    assert.deepEqual(Object.keys(msg).sort(), ['name', 'ref', 'type']);
    assert.ok(allowed.includes(msg.name));
    assert.equal(++ref, msg.ref);
    if (mode === 'drop') return process.exit(1);
    send({
      type: 'invoke',
      name: mode === 'swap' ? 'prepare_note' : msg.name,
      ref: mode === 'replay' ? 0 : ref,
      ...(mode === 'args' ? { args: {} } : {}),
    });
  } else if (msg.type === 'observed') {
    assert.deepEqual(msg, { type: 'observed' });
    send({ type: 'model' });
  } else {
    assert.deepEqual(msg, { type: 'done' });
    if (mode === 'unacknowledged') return process.exit(0);
    send({ type: 'complete' });
    if (mode === 'failed') process.exitCode = 1;
  }
});
