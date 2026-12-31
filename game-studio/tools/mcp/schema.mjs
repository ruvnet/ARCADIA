// A small reader of JSON Schema: as much of 2020-12 as the schemas this server writes for itself use (type, properties, required,
// additionalProperties, items, enum, const, the limits on numbers, text and lists, anyOf and oneOf). It is not a general validator
// and does not follow $ref: nothing here is pointed at a schema from outside. It is used twice: on what a tool is given, so that a
// wrong argument comes back as a sentence a model can act on, and by the test, to hold what a tool answers against its outputSchema.
//
//   problems(schema, value) -> [sentence, ...]      an empty list means the value fits
const kindOf = (v) => (v === null ? 'null' : Array.isArray(v) ? 'array' : Number.isInteger(v) ? 'integer' : typeof v);
const is = (t, v) => { const k = kindOf(v); return t === k || (t === 'number' && k === 'integer') || (t === 'integer' && k === 'number' && Number.isInteger(v)); };
const show = (v) => { const s = JSON.stringify(v); return s === undefined ? String(v) : s.length > 60 ? s.slice(0, 57) + '...' : s; };

export function problems(schema, value, at = '', out = []) {
  if (!schema || typeof schema !== 'object' || out.length >= 8) return out;      // (eight is enough to mend a call by; the rest would only bury them)
  const name = at ? `"${at}"` : 'the value', say = (text) => { out.push(`${name} ${text}`); return out; };
  if (schema.type !== undefined) { const types = Array.isArray(schema.type) ? schema.type : [schema.type]; if (!types.some((t) => is(t, value))) return say(`must be ${types.map((t) => (/^[aeio]/.test(t) ? 'an ' : 'a ') + t).join(' or ')}, not ${show(value)}`); }
  if (schema.const !== undefined && JSON.stringify(value) !== JSON.stringify(schema.const)) return say(`must be ${show(schema.const)}`);
  if (schema.enum && !schema.enum.some((e) => JSON.stringify(e) === JSON.stringify(value))) return say(`must be one of: ${schema.enum.map((e) => (typeof e === 'string' ? e : show(e))).join(', ')}; it is ${show(value)}`);
  for (const key of ['anyOf', 'oneOf']) if (Array.isArray(schema[key])) { const fits = schema[key].filter((s) => !problems(s, value, at, []).length).length; if (!fits || (key === 'oneOf' && fits > 1)) return say(`fits ${fits ? 'more than one' : 'none'} of the forms it may take`); }
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) return say('must be a finite number');
    if (schema.minimum !== undefined && value < schema.minimum) say(`must be at least ${schema.minimum}; it is ${value}`);
    if (schema.maximum !== undefined && value > schema.maximum) say(`must be at most ${schema.maximum}; it is ${value}`);
  } else if (typeof value === 'string') {
    if (schema.minLength !== undefined && value.length < schema.minLength) say(schema.minLength === 1 ? 'must not be empty' : `must be at least ${schema.minLength} characters long`);
    if (schema.maxLength !== undefined && value.length > schema.maxLength) say(`must be at most ${schema.maxLength} characters long; it is ${value.length}`);
    if (schema.pattern !== undefined && !new RegExp(schema.pattern).test(value)) say(`does not look as it should (${schema.pattern})`);
  } else if (Array.isArray(value)) {
    if (schema.minItems !== undefined && value.length < schema.minItems) say(`must hold at least ${schema.minItems}; it holds ${value.length}`);
    if (schema.maxItems !== undefined && value.length > schema.maxItems) say(`must hold at most ${schema.maxItems}; it holds ${value.length}`);
    if (schema.items) for (let i = 0; i < value.length && out.length < 8; i++) problems(schema.items, value[i], `${at}[${i}]`, out);
  } else if (value && typeof value === 'object') {
    for (const k of schema.required || []) if (!Object.hasOwn(value, k) || value[k] === undefined) out.push(`${at ? `"${at}.${k}"` : `"${k}"`} is missing`);
    for (const [k, v] of Object.entries(value)) {
      const sub = schema.properties && Object.hasOwn(schema.properties, k) ? schema.properties[k] : null;      // (its own, not what every object has: "constructor" is not a property a schema names by being an object)
      if (sub) problems(sub, v, at ? `${at}.${k}` : k, out);
      else if (schema.additionalProperties === false) out.push(`${at ? `"${at}"` : 'this'} has nothing called "${k}"${schema.properties ? `; it takes ${Object.keys(schema.properties).join(', ') || 'nothing'}` : ''}`);
      else if (schema.additionalProperties && typeof schema.additionalProperties === 'object') problems(schema.additionalProperties, v, at ? `${at}.${k}` : k, out);
    }
  }
  return out;
}
