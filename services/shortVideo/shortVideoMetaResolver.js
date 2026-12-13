'use strict';

function selectMetaArtifact(artifacts) {
  const list = Array.isArray(artifacts) ? artifacts : [];
  for (let i = list.length - 1; i >= 0; i -= 1) {
    const artifact = list[i];
    if (artifact?.kind !== 'meta' || !artifact.payload) continue;
    try {
      const parsed = JSON.parse(artifact.payload);
      if (parsed && typeof parsed === 'object') return parsed;
    } catch {}
  }
  return null;
}

async function resolveMeta(source, deps = {}) {
  const dal = deps.dal || require('./shortVideoDAL');
  const fetchMeta = deps.fetchMeta || require('./shortVideoMetaService').fetchMeta;

  const artifacts = await dal.listArtifacts(source.id);
  const existing = selectMetaArtifact(artifacts);
  if (existing) return existing;

  const meta = await fetchMeta(source.normalizedUrl);
  await dal.createArtifact({
    sourceId: source.id,
    kind: 'meta',
    payload: JSON.stringify(meta),
    metadata: { status: meta.status, finalUrl: meta.finalUrl },
  });
  return meta;
}

module.exports = {
  selectMetaArtifact,
  resolveMeta,
};
