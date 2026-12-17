import { readdirSync, readFileSync, writeFileSync, mkdirSync, chmodSync } from 'node:fs';

const NEEDS_QUOTE = /[",\n\r]/;

function escapeField(s) {
  return NEEDS_QUOTE.test(s) ? '"' + s.replaceAll('"', '""') + '"' : s;
}

// Flatten one object into a sparse array indexed by column discovery order.
// Column names are registered in `colIndex` (name -> index) and `colNames`.
function flattenInto(obj, prefix, row, colIndex, colNames) {
  const keys = Object.keys(obj);
  for (let i = 0; i < keys.length; i++) {
    const key = keys[i];
    const value = obj[key];
    const name = prefix ? prefix + '.' + key : key;
    if (value !== null && typeof value === 'object' && !Array.isArray(value)) {
      flattenInto(value, name, row, colIndex, colNames);
    } else {
      let idx = colIndex[name];
      if (idx === undefined) {
        idx = colNames.length;
        colIndex[name] = idx;
        colNames.push(name);
      }
      // Store the final CSV field text; numbers/booleans never need quoting.
      if (value === null || value === undefined) row[idx] = '';
      else if (typeof value === 'string') row[idx] = escapeField(value);
      else if (Array.isArray(value)) row[idx] = escapeField(JSON.stringify(value));
      else row[idx] = String(value);
    }
  }
}

function convert(text) {
  // Skip empty / whitespace-only input without copying it via trim().
  let start = 0;
  while (start < text.length) {
    const c = text.charCodeAt(start);
    if (c !== 32 && c !== 9 && c !== 10 && c !== 13) break;
    start++;
  }
  if (start === text.length) return '';

  let data = JSON.parse(text);
  if (!Array.isArray(data)) data = [data];
  // The header line is always written: [] gives one LF.
  if (data.length === 0) return '\n';

  const colIndex = Object.create(null);
  const colNames = [];
  const rows = new Array(data.length);
  for (let i = 0; i < data.length; i++) {
    const row = [];
    const item = data[i];
    if (item !== null && typeof item === 'object' && !Array.isArray(item)) {
      flattenInto(item, '', row, colIndex, colNames);
    }
    rows[i] = row;
  }

  // Lexicographic (UTF-16 code unit) column order, as a permutation of
  // discovery indices so rows need no per-cell hash lookups when emitted.
  const order = new Array(colNames.length);
  for (let i = 0; i < order.length; i++) order[i] = i;
  order.sort((a, b) => (colNames[a] < colNames[b] ? -1 : 1));

  const parts = [];
  for (let j = 0; j < order.length; j++) {
    if (j > 0) parts.push(',');
    parts.push(escapeField(colNames[order[j]]));
  }
  parts.push('\n');
  for (let i = 0; i < rows.length; i++) {
    const row = rows[i];
    for (let j = 0; j < order.length; j++) {
      if (j > 0) parts.push(',');
      const v = row[order[j]];
      if (v !== undefined) parts.push(v);
    }
    parts.push('\n');
  }
  return parts.join('');
}

let inputFiles = null;
try {
  const entries = readdirSync('/input');
  inputFiles = entries.filter((f) => f.endsWith('.in')).sort();
  if (inputFiles.length === 0) inputFiles = null;
} catch {
  inputFiles = null;
}

if (inputFiles !== null) {
  mkdirSync('/output', { recursive: true });
  for (const file of inputFiles) {
    const id = file.slice(0, -3);
    const outPath = '/output/' + id + '.out';
    writeFileSync(outPath, convert(readFileSync('/input/' + file, 'utf8')), { mode: 0o644 });
    chmodSync(outPath, 0o644);
  }
} else {
  process.stdout.write(convert(readFileSync(0, 'utf8')));
}
