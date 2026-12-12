/** Key order is not part of a record. Retries that only reorder fields match. */
export function canonical(value) {
    if (Array.isArray(value))
        return `[${value.map(canonical).join(',')}]`;
    if (value !== null && typeof value === 'object')
        return `{${Object.keys(value).sort().filter(key => Reflect.get(value, key) !== undefined).map(key => `${JSON.stringify(key)}:${canonical(Reflect.get(value, key))}`).join(',')}}`;
    return JSON.stringify(value);
}
//# sourceMappingURL=shared.js.map