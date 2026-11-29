const factories = new Map();
const instances = new Map();
const resolving = new Set();
const errors = [];

function use(name) {
  if (instances.has(name)) return instances.get(name);
  const factory = factories.get(name);
  if (!factory) throw new Error(`P.use: unknown module "${name}"`);
  if (resolving.has(name)) throw new Error(`P.use: circular dependency while creating "${name}"`);
  resolving.add(name);
  try {
    const api = factory(use) ?? {};
    instances.set(name, api);
    return api;
  } finally {
    resolving.delete(name);
  }
}

window.P = Object.freeze({
  define(name, factory) {
    if (typeof name !== 'string' || !name) throw new Error('P.define: name must be a non-empty string');
    if (typeof factory !== 'function') throw new Error(`P.define: factory for "${name}" must be a function`);
    if (factories.has(name)) throw new Error(`P.define: "${name}" is already defined`);
    factories.set(name, factory);
  },
  use,
  has(name) {
    return factories.has(name);
  },
  all(prefix) {
    const apis = [];
    for (const name of factories.keys()) {
      if (!name.startsWith(prefix)) continue;
      try {
        apis.push(use(name));
      } catch (err) {
        errors.push({ name, err });
        console.error(`P.all: module "${name}" failed to initialise`, err);
      }
    }
    return apis.sort((a, b) => (a.order ?? 100) - (b.order ?? 100));
  },
  names(prefix = '') {
    return [...factories.keys()].filter((n) => n.startsWith(prefix)).sort();
  },
  errors() {
    return errors.slice();
  },
});
