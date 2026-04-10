function toPlain(doc) {
  if (!doc) return doc;
  const copy = { ...doc };
  for (const key of Object.keys(copy)) {
    const val = copy[key];
    if (val && typeof val === 'object' && typeof val.toHexString === 'function') {
      copy[key] = val.toString();
    }
  }
  return copy;
}

module.exports = { toPlain };
