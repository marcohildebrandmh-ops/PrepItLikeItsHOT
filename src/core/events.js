P.define('events', () => {
  const handlers = new Map();

  function on(evt, cb) {
    if (!handlers.has(evt)) handlers.set(evt, new Set());
    handlers.get(evt).add(cb);
    return () => handlers.get(evt)?.delete(cb);
  }

  function once(evt, cb) {
    const off = on(evt, (payload) => {
      off();
      cb(payload);
    });
    return off;
  }

  function emit(evt, payload) {
    for (const cb of [...(handlers.get(evt) || [])]) {
      try {
        cb(payload);
      } catch (err) {
        console.error(`events: handler for "${evt}" failed`, err);
      }
    }
  }

  return { on, once, emit };
});
