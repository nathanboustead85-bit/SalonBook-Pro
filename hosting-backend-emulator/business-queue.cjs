// Reduce competing read-to-write lock upgrades in a single emulator worker.
// Firestore transactions still enforce cross-worker consistency and permissions.
const tails = new Map();

async function forBusiness(slug, work) {
  const previous = tails.get(slug) || Promise.resolve();
  let release;
  const current = new Promise(resolve => { release = resolve; });
  tails.set(slug, current);
  try {
    await previous;
    return await work();
  } finally {
    release();
    if (tails.get(slug) === current) tails.delete(slug);
  }
}

module.exports = { forBusiness };
