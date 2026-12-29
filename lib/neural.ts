// Compiled once per Worker isolate. Lookup implements one-hot projection,
// with the learned int8 matrix dequantized and passed through tanh.
import weights from "./weights.json";

function initialize(model: typeof weights) {
  const { width, words, scale, values } = model;
  if (model.version !== 1 || width !== 32 || !Number.isFinite(scale) || scale <= 0 ||
    values.length !== words.length * width || new Set(words).size !== words.length ||
    values.some(v => !Number.isInteger(v) || Math.abs(v) > 127)) return null;
  const vectors = new Map<string, Float32Array>();
  words.forEach((name, i) => {
    const row = new Float32Array(width);
    for (let j=0; j<width; j++) row[j] = Math.tanh(values[i*width+j] * scale);
    vectors.set(name, row);
  });
  return vectors;
}

const vectors = initialize(weights);

export function embedAliases(aliases: Iterable<string>): Float32Array | null {
  if (!vectors) return null;
  const known = new Set<Float32Array>();
  for (const alias of aliases) {
    const row = vectors.get(alias.toLowerCase());
    if (row) known.add(row);
  }
  if (!known.size) return null;
  const sum = new Float32Array(weights.width);
  for (const row of known)
    for (let j=0; j<sum.length; j++) sum[j] += row[j];
  const norm = Math.hypot(...sum);
  if (!Number.isFinite(norm) || !norm) return null;
  for (let j=0; j<sum.length; j++) sum[j] /= norm;
  return sum;
}

export function embeddingCosine(a: Float32Array | null, b: Float32Array | null) {
  if (!a || !b || a.length !== b.length) return null;
  let dot = 0;
  for (let j=0; j<a.length; j++) dot += a[j]*b[j];
  return Number.isFinite(dot) ? Math.min(1, Math.max(-1, dot)) : null;
}
