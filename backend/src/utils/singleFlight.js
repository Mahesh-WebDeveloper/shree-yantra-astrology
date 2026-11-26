'use strict';

// Share concurrent work for an identical cache key within one server process.
// Completed/rejected jobs are removed; Mongo remains the persistent cache.
module.exports = function createSingleFlight() {
  const pending = new Map();
  return function singleFlight(key, producer) {
    if (pending.has(key)) return pending.get(key);
    const job = Promise.resolve().then(producer).finally(() => pending.delete(key));
    pending.set(key, job);
    return job;
  };
};
