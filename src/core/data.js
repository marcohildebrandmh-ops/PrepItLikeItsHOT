P.define('data', () => {
  const cache = new Map();

  function parseBlock(id) {
    const el = document.getElementById(id);
    if (!el) return null;
    try {
      return JSON.parse(el.textContent);
    } catch (err) {
      console.error(`data: block "${id}" is not valid JSON`, err);
      return null;
    }
  }

  function get(name) {
    if (!cache.has(name)) cache.set(name, parseBlock(`data-${name}`));
    return cache.get(name);
  }

  function has(name) {
    return get(name) != null;
  }

  function build() {
    if (!cache.has('#build')) cache.set('#build', parseBlock('build-info') || { version: '0.0.0', hash: 'dev', icons: '' });
    return cache.get('#build');
  }

  return { get, has, build };
});
