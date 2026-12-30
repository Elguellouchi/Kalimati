// archive-zip.js — Lot AL (A18-09) : lire et écrire une archive .obz, et décompresser sans jamais dépasser une limite.
// Sorti de obf.js (plafond de 800 lignes). Un fichier reçu peut être piégé : 50 Ko compressés donnaient 1 000 Mo en mémoire.
// Dépendances : aucune (fonctions pures, testables dans Node).
// API exportée : zipStore, readZip, isZip, inflateLimited, crc32, ZIP_MAX_BYTES, ZIP_MAX_ENTRIES.
// État partagé : aucun.
// Journal erreurs : aucun (l'appelant journalise).
// Tests : tools/test-lot-al-a18.mjs, tools/test-obf-roundtrip.mjs, tools/test-obf-privacy.mjs.

export const ZIP_MAX_BYTES = 40 * 1024 * 1024; // tout le contenu décompressé d'une archive
export const ZIP_MAX_ENTRIES = 4000;
const ENTREE_UTILE = /^manifest\.json$|\.(?:obf|png|jpe?g|webp|gif)$|^images\/./i; // le reste de l'archive n'est pas ouvert

const utf8Encoder = new TextEncoder();
const utf8Decoder = new TextDecoder();

function zipError(message) {
  const error = new Error(message);
  error.obf = true;
  return error;
}

function concatBytes(parts) {
  const total = parts.reduce((sum, part) => sum + part.length, 0);
  const out = new Uint8Array(total);
  let offset = 0;
  for (const part of parts) { out.set(part, offset); offset += part.length; }
  return out;
}

// Décompresse morceau par morceau et s'arrête dès que `max` octets sont dépassés. Rend null dans ce cas.
export async function inflateLimited(data, max) {
  const reader = new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader();
  const parts = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) return concatBytes(parts);
    total += value.length;
    if (total > max) { reader.cancel().catch(() => {}); return null; }
    parts.push(value);
  }
}

// ---------- Zip « store » (aucune compression) : lisible partout, même hors ligne ----------
const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n += 1) {
    let value = n;
    for (let k = 0; k < 8; k += 1) value = value & 1 ? 0xEDB88320 ^ (value >>> 1) : value >>> 1;
    table[n] = value >>> 0;
  }
  return table;
})();

export function crc32(data) {
  let crc = 0xFFFFFFFF;
  for (let i = 0; i < data.length; i += 1) crc = CRC_TABLE[(crc ^ data[i]) & 0xFF] ^ (crc >>> 8);
  return (crc ^ 0xFFFFFFFF) >>> 0;
}

function dosStamp(date) {
  const d = date || new Date();
  const year = Math.max(1980, d.getFullYear());
  return {
    time: (d.getHours() << 11) | (d.getMinutes() << 5) | Math.floor(d.getSeconds() / 2),
    date: ((year - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate(),
  };
}

function localHeader({ name, crc, size, time, date }) {
  const header = new Uint8Array(30 + name.length);
  const view = new DataView(header.buffer);
  view.setUint32(0, 0x04034B50, true);
  view.setUint16(4, 20, true);
  view.setUint16(6, 0x0800, true);
  view.setUint16(8, 0, true);
  view.setUint16(10, time, true);
  view.setUint16(12, date, true);
  view.setUint32(14, crc, true);
  view.setUint32(18, size, true);
  view.setUint32(22, size, true);
  view.setUint16(26, name.length, true);
  view.setUint16(28, 0, true);
  header.set(name, 30);
  return header;
}

function centralHeader({ name, crc, size, offset, time, date }) {
  const header = new Uint8Array(46 + name.length);
  const view = new DataView(header.buffer);
  view.setUint32(0, 0x02014B50, true);
  view.setUint16(4, 20, true);
  view.setUint16(6, 20, true);
  view.setUint16(8, 0x0800, true);
  view.setUint16(10, 0, true);
  view.setUint16(12, time, true);
  view.setUint16(14, date, true);
  view.setUint32(16, crc, true);
  view.setUint32(20, size, true);
  view.setUint32(24, size, true);
  view.setUint16(28, name.length, true);
  view.setUint32(42, offset, true);
  header.set(name, 46);
  return header;
}

export function zipStore(files) {
  const locals = [];
  const centrals = [];
  const stamp = dosStamp(new Date());
  let offset = 0;
  for (const file of files) {
    const name = utf8Encoder.encode(String(file.name));
    const data = file.data instanceof Uint8Array ? file.data : new Uint8Array(file.data || []);
    const crc = crc32(data);
    const local = localHeader({ name, crc, size: data.length, time: stamp.time, date: stamp.date });
    centrals.push(centralHeader({ name, crc, size: data.length, offset, time: stamp.time, date: stamp.date }));
    locals.push(local, data);
    offset += local.length + data.length;
  }
  const central = concatBytes(centrals);
  const end = new Uint8Array(22);
  const view = new DataView(end.buffer);
  view.setUint32(0, 0x06054B50, true);
  view.setUint16(8, centrals.length, true);
  view.setUint16(10, centrals.length, true);
  view.setUint32(12, central.length, true);
  view.setUint32(16, offset, true);
  return concatBytes([...locals, central, end]);
}

export function isZip(bytes) {
  return bytes.length > 3 && bytes[0] === 0x50 && bytes[1] === 0x4B && [3, 5, 7].includes(bytes[2]);
}

function viewOf(bytes) {
  return new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
}

function findEndOfCentralDirectory(view) {
  const limit = Math.max(0, view.byteLength - 22 - 0xFFFF);
  for (let i = view.byteLength - 22; i >= limit; i -= 1) {
    if (view.getUint32(i, true) === 0x06054B50) return i;
  }
  return -1;
}

// Rend [{ name, data }]. Seuls le manifeste, les grilles et les images sont ouverts, et leur taille totale est comptée au fur et
// à mesure, y compris quand plusieurs entrées visent le même morceau de l'archive.
export async function readZip(bytes) {
  const data = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes || []);
  const view = viewOf(data);
  const end = findEndOfCentralDirectory(view);
  if (end < 0) throw Object.assign(zipError('Ce fichier .obz n’est pas une archive lisible.'), { pasUneGrille: true });
  const count = Math.min(view.getUint16(end + 10, true), ZIP_MAX_ENTRIES);
  const files = [];
  let cursor = view.getUint32(end + 16, true);
  let reste = ZIP_MAX_BYTES;
  for (let index = 0; index < count; index += 1) {
    if (cursor + 46 > data.length || view.getUint32(cursor, true) !== 0x02014B50) break;
    const method = view.getUint16(cursor + 10, true);
    const compressedSize = view.getUint32(cursor + 20, true);
    const nameLength = view.getUint16(cursor + 28, true);
    const extraLength = view.getUint16(cursor + 30, true);
    const commentLength = view.getUint16(cursor + 32, true);
    const localOffset = view.getUint32(cursor + 42, true);
    const name = utf8Decoder.decode(data.subarray(cursor + 46, cursor + 46 + nameLength));
    cursor += 46 + nameLength + extraLength + commentLength;
    if (!ENTREE_UTILE.test(name)) continue;
    const entry = await readZipEntry(data, view, { localOffset, method, compressedSize, reste });
    if (!entry) continue;
    reste -= entry.length;
    files.push({ name, data: entry });
  }
  return files;
}

async function readZipEntry(data, view, { localOffset, method, compressedSize, reste }) {
  if (localOffset + 30 > data.length || view.getUint32(localOffset, true) !== 0x04034B50) return null;
  const nameLength = view.getUint16(localOffset + 26, true);
  const extraLength = view.getUint16(localOffset + 28, true);
  const start = localOffset + 30 + nameLength + extraLength;
  const raw = data.subarray(start, start + compressedSize);
  if (method === 0) {
    if (raw.length > reste) throw zipError('Ce fichier est trop volumineux.');
    return raw.slice();
  }
  if (method !== 8) throw zipError('Cette archive .obz utilise une compression non prise en charge.');
  if (typeof DecompressionStream === 'undefined') throw zipError('Cette archive .obz comprimée demande un navigateur plus récent.');
  const out = await inflateLimited(raw, reste);
  if (!out) throw zipError('Ce fichier est trop volumineux.');
  return out;
}
