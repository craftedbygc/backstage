/** `react-merge-refs` is an ES module only, which jest doesn't load here. */
exports.mergeRefs = (refs) => (value) => {
  for (const ref of refs) {
    if (typeof ref === 'function') ref(value)
    else if (ref) ref.current = value
  }
}
