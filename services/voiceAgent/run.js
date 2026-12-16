'use strict';
const { createTurn } = require('./turn');

async function localLoop(turn) {
  while (true) {
    const action = await turn.model();
    if (action.type === 'done') return;
    const observation = await turn.invoke(action.name, action.ref);
    if (observation.type === 'done') return;
  }
}

async function run(options) {
  const turn = await createTurn(options);
  const schedule = options.schedule ?? localLoop;
  await schedule(turn, options.signal);
  return turn.result();
}
module.exports = { run };
