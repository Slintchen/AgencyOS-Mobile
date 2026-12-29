import './style.css';

// Chrome <98: sheets, scene setup and TA cards clone plain data. Do not silently
// stringify binary objects, lose undefined keys, or pretend to support transfer.
if (typeof globalThis.structuredClone !== 'function') {
  Object.defineProperty(globalThis, 'structuredClone', {
    writable: true, configurable: true,
    value(data: unknown, options?: StructuredSerializeOptions) {
      const seen = new Map<object, object>();
      const invalid = () => { throw new DOMException('Unsupported data for clone', 'DataCloneError'); };
      if (options?.transfer?.length) invalid();
      function copy(value: unknown): unknown {
        if (typeof value === 'symbol' || typeof value === 'function') invalid();
        if (value === null || typeof value !== 'object') return value;
        if (seen.has(value)) return seen.get(value);
        const result = Array.isArray(value) ? new Array(value.length) : {};
        if (!Array.isArray(value) && ![null, Object.prototype].includes(Object.getPrototypeOf(value))) invalid();
        seen.set(value, result);
        for (const [key, item] of Object.entries(value)) {
          Object.defineProperty(result, key, {value: copy(item), writable: true, enumerable: true, configurable: true});
        }
        return result;
      }
      return copy(data);
    },
  });
}
