// Fichier : modules/qr-code.js
// Rôle : générateur de QR Code en JavaScript pur (mode octets UTF-8, correction moyenne M), sans CDN
//        ni dépendance. Il sert uniquement à afficher la grille envoyée par le cabinet sur l'écran du téléphone.
// Version : v10.65 (Lot 15) — tables officielles QR, Reed-Solomon sur GF(256), masques 0 à 7.
// Dépendances : aucune (aucun DOM, aucun fetch, fonctions pures).
// API exportée : qrMatrix, QR_MAX_VERSION, QR_ECC_LEVEL.
// État partagé : aucun.
// Journal erreurs : aucun (l'appelant journalise).
// Tests : tools/test-qr-roundtrip.mjs.
//
// Rappels de format (ISO/IEC 18004) :
// - mode octets (0100) : longueur sur 8 bits (versions 1 à 9) ou 16 bits (versions 10 à 40) ;
// - correction M : 15 % environ, suffisante pour un écran de téléphone propre ;
// - le texte est encodé en UTF-8 puis en octets, jamais interprété comme du code.

export const QR_ECC_LEVEL = 'M';
export const QR_MAX_VERSION = 40;

// Codewords de correction par bloc, niveau M (index = version).
const ECC_PER_BLOCK = [-1, 10, 16, 26, 18, 24, 16, 18, 22, 22, 26, 30, 22, 22, 24, 24, 28, 28, 26, 26,
  26, 26, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28];

// Nombre de blocs de correction, niveau M (index = version).
const BLOCKS = [-1, 1, 1, 1, 2, 2, 4, 4, 4, 5, 5, 5, 8, 9, 9, 10, 10, 11, 13, 14,
  16, 17, 17, 18, 20, 21, 23, 25, 26, 28, 29, 31, 33, 35, 37, 38, 40, 43, 45, 47, 49];

const utf8Encoder = new TextEncoder();

function qrError(message) {
  const error = new Error(message);
  error.qr = true;
  return error;
}

// ---------- 1. Capacité et tables ----------
function rawDataModules(version) {
  let result = (16 * version + 128) * version + 64;
  if (version >= 2) {
    const align = Math.floor(version / 7) + 2;
    result -= (25 * align - 10) * align - 55;
    if (version >= 7) result -= 36;
  }
  return result;
}

function totalCodewords(version) {
  return Math.floor(rawDataModules(version) / 8);
}

function dataCodewords(version) {
  return totalCodewords(version) - ECC_PER_BLOCK[version] * BLOCKS[version];
}

function chooseVersion(byteLength) {
  for (let version = 1; version <= QR_MAX_VERSION; version += 1) {
    const countBits = version <= 9 ? 8 : 16;
    if (4 + countBits + byteLength * 8 <= dataCodewords(version) * 8) return version;
  }
  throw qrError('Ce texte est trop long pour un QR Code.');
}

// ---------- 2. Données : mode octets, remplissage et correction ----------
function appendBits(value, length, bits) {
  for (let i = length - 1; i >= 0; i -= 1) bits.push((value >>> i) & 1);
}

function encodeData(bytes, version) {
  const bits = [];
  appendBits(0b0100, 4, bits);
  appendBits(bytes.length, version <= 9 ? 8 : 16, bits);
  for (const byte of bytes) appendBits(byte, 8, bits);
  const capacity = dataCodewords(version) * 8;
  if (bits.length > capacity) throw qrError('Ce texte est trop long pour un QR Code.');
  appendBits(0, Math.min(4, capacity - bits.length), bits);
  appendBits(0, (8 - (bits.length % 8)) % 8, bits);
  for (let pad = 0xEC; bits.length < capacity; pad ^= 0xEC ^ 0x11) appendBits(pad, 8, bits);
  const out = new Uint8Array(bits.length / 8);
  bits.forEach((bit, index) => { out[index >>> 3] |= bit << (7 - (index & 7)); });
  return out;
}

// Galois GF(256), polynôme primitif 0x11D.
function gfMultiply(x, y) {
  let z = 0;
  for (let i = 7; i >= 0; i -= 1) {
    z = (z << 1) ^ ((z >>> 7) * 0x11D);
    z ^= ((y >>> i) & 1) * x;
  }
  return z & 0xFF;
}

function rsDivisor(degree) {
  const result = new Uint8Array(degree);
  result[degree - 1] = 1;
  let root = 1;
  for (let i = 0; i < degree; i += 1) {
    for (let j = 0; j < degree; j += 1) {
      result[j] = gfMultiply(result[j], root);
      if (j + 1 < degree) result[j] ^= result[j + 1];
    }
    root = gfMultiply(root, 0x02);
  }
  return result;
}

function rsRemainder(data, divisor) {
  const result = new Uint8Array(divisor.length);
  for (const byte of data) {
    const factor = byte ^ result[0];
    result.copyWithin(0, 1);
    result[result.length - 1] = 0;
    for (let i = 0; i < result.length; i += 1) result[i] ^= gfMultiply(divisor[i], factor);
  }
  return result;
}

function interleave(data, version) {
  const numBlocks = BLOCKS[version];
  const eccLength = ECC_PER_BLOCK[version];
  const raw = totalCodewords(version);
  const total = data.length;
  if (total !== dataCodewords(version)) throw qrError('Capacité du QR Code incohérente.');
  const numShort = numBlocks - (raw % numBlocks);
  const shortLength = Math.floor(raw / numBlocks);
  const divisor = rsDivisor(eccLength);
  const blocks = [];
  let offset = 0;
  for (let i = 0; i < numBlocks; i += 1) {
    const length = shortLength - eccLength + (i < numShort ? 0 : 1);
    const block = Array.from(data.subarray(offset, offset + length));
    offset += length;
    const ecc = rsRemainder(Uint8Array.from(block), divisor);
    if (i < numShort) block.push(0);
    blocks.push({ data: block, ecc });
  }
  const out = [];
  for (let i = 0; i < blocks[0].data.length; i += 1) {
    for (let j = 0; j < blocks.length; j += 1) {
      if (i !== shortLength - eccLength || j >= numShort) out.push(blocks[j].data[i]);
    }
  }
  for (let i = 0; i < eccLength; i += 1) {
    for (let j = 0; j < blocks.length; j += 1) out.push(blocks[j].ecc[i]);
  }
  return Uint8Array.from(out);
}

// ---------- 3. Dessin des modules ----------
function alignmentPositions(version) {
  if (version <= 1) return [];
  const count = Math.floor(version / 7) + 2;
  const step = version === 32 ? 26 : Math.ceil((version * 4 + 4) / (count * 2 - 2)) * 2;
  const result = [6];
  for (let pos = version * 4 + 10; result.length < count; pos -= step) result.splice(1, 0, pos);
  return result;
}

function draw(version, codewords) {
  const size = version * 4 + 17;
  const modules = new Uint8Array(size * size);
  const func = new Uint8Array(size * size);
  const set = (x, y, dark) => {
    if (x < 0 || y < 0 || x >= size || y >= size) return;
    modules[y * size + x] = dark ? 1 : 0;
    func[y * size + x] = 1;
  };

  const drawFinder = (cx, cy) => {
    for (let dy = -4; dy <= 4; dy += 1) {
      for (let dx = -4; dx <= 4; dx += 1) {
        const dist = Math.max(Math.abs(dx), Math.abs(dy));
        set(cx + dx, cy + dy, dist !== 2 && dist !== 4);
      }
    }
  };

  const drawAlignment = (cx, cy) => {
    for (let dy = -2; dy <= 2; dy += 1) {
      for (let dx = -2; dx <= 2; dx += 1) {
        set(cx + dx, cy + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1);
      }
    }
  };

  for (let i = 0; i < size; i += 1) {
    set(6, i, i % 2 === 0);
    set(i, 6, i % 2 === 0);
  }
  drawFinder(3, 3);
  drawFinder(size - 4, 3);
  drawFinder(3, size - 4);
  const align = alignmentPositions(version);
  const last = align.length - 1;
  for (let i = 0; i <= last; i += 1) {
    for (let j = 0; j <= last; j += 1) {
      if ((i === 0 && j === 0) || (i === 0 && j === last) || (i === last && j === 0)) continue;
      drawAlignment(align[i], align[j]);
    }
  }

  const drawFormat = (mask) => {
    const data = mask; // niveau M : 2 bits de correction = 00
    let rem = data;
    for (let i = 0; i < 10; i += 1) rem = (rem << 1) ^ ((rem >>> 9) * 0x537);
    const bits = ((data << 10) | rem) ^ 0x5412;
    for (let i = 0; i <= 5; i += 1) set(8, i, (bits >>> i) & 1);
    set(8, 7, (bits >>> 6) & 1);
    set(8, 8, (bits >>> 7) & 1);
    set(7, 8, (bits >>> 8) & 1);
    for (let i = 9; i < 15; i += 1) set(14 - i, 8, (bits >>> i) & 1);
    for (let i = 0; i < 8; i += 1) set(size - 1 - i, 8, (bits >>> i) & 1);
    for (let i = 8; i < 15; i += 1) set(8, size - 15 + i, (bits >>> i) & 1);
    set(8, size - 8, true);
  };
  drawFormat(0);

  if (version >= 7) {
    let rem = version;
    for (let i = 0; i < 12; i += 1) rem = (rem << 1) ^ ((rem >>> 11) * 0x1F25);
    const bits = (version << 12) | rem;
    for (let i = 0; i < 18; i += 1) {
      const bit = (bits >>> i) & 1;
      const a = size - 11 + (i % 3);
      const b = Math.floor(i / 3);
      set(a, b, bit);
      set(b, a, bit);
    }
  }

  // Codewords en zigzag depuis la droite, en sautant la colonne de synchronisation 6.
  let bitIndex = 0;
  const totalBits = codewords.length * 8;
  for (let right = size - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5;
    for (let vert = 0; vert < size; vert += 1) {
      for (let j = 0; j < 2; j += 1) {
        const x = right - j;
        const upward = ((right + 1) & 2) === 0;
        const y = upward ? size - 1 - vert : vert;
        if (!func[y * size + x] && bitIndex < totalBits) {
          modules[y * size + x] = (codewords[bitIndex >>> 3] >>> (7 - (bitIndex & 7))) & 1;
          bitIndex += 1;
        }
      }
    }
  }

  const maskBit = (mask, x, y) => {
    switch (mask) {
      case 0: return (x + y) % 2 === 0;
      case 1: return y % 2 === 0;
      case 2: return x % 3 === 0;
      case 3: return (x + y) % 3 === 0;
      case 4: return (Math.floor(x / 3) + Math.floor(y / 2)) % 2 === 0;
      case 5: return ((x * y) % 2) + ((x * y) % 3) === 0;
      case 6: return (((x * y) % 2) + ((x * y) % 3)) % 2 === 0;
      default: return (((x + y) % 2) + ((x * y) % 3)) % 2 === 0;
    }
  };

  const applyMask = (mask) => {
    for (let y = 0; y < size; y += 1) {
      for (let x = 0; x < size; x += 1) {
        if (!func[y * size + x] && maskBit(mask, x, y)) modules[y * size + x] ^= 1;
      }
    }
  };

  const addHistory = (run, history) => {
    if (history[0] === 0) run += size;
    history.pop();
    history.unshift(run);
  };
  const countPatterns = (history) => {
    const n = history[1];
    const core = n > 0 && history[2] === n && history[3] === n * 3 && history[4] === n && history[5] === n;
    return (core && history[0] >= n * 4 && history[6] >= n ? 1 : 0)
      + (core && history[6] >= n * 4 && history[0] >= n ? 1 : 0);
  };
  const finishRun = (color, run, history) => {
    if (color) { addHistory(run, history); run = 0; }
    run += size;
    addHistory(run, history);
    return countPatterns(history);
  };

  const penalty = () => {
    let score = 0;
    for (let y = 0; y < size; y += 1) {
      let color = 0;
      let run = 0;
      const history = [0, 0, 0, 0, 0, 0, 0];
      for (let x = 0; x < size; x += 1) {
        const cell = modules[y * size + x];
        if (cell === color) {
          run += 1;
          if (run === 5) score += 3;
          else if (run > 5) score += 1;
        } else {
          addHistory(run, history);
          if (!color) score += countPatterns(history) * 40;
          color = cell;
          run = 1;
        }
      }
      score += finishRun(color, run, history) * 40;
    }
    for (let x = 0; x < size; x += 1) {
      let color = 0;
      let run = 0;
      const history = [0, 0, 0, 0, 0, 0, 0];
      for (let y = 0; y < size; y += 1) {
        const cell = modules[y * size + x];
        if (cell === color) {
          run += 1;
          if (run === 5) score += 3;
          else if (run > 5) score += 1;
        } else {
          addHistory(run, history);
          if (!color) score += countPatterns(history) * 40;
          color = cell;
          run = 1;
        }
      }
      score += finishRun(color, run, history) * 40;
    }
    for (let y = 0; y < size - 1; y += 1) {
      for (let x = 0; x < size - 1; x += 1) {
        const cell = modules[y * size + x];
        if (cell === modules[y * size + x + 1] && cell === modules[(y + 1) * size + x]
          && cell === modules[(y + 1) * size + x + 1]) score += 3;
      }
    }
    let dark = 0;
    for (let i = 0; i < modules.length; i += 1) dark += modules[i];
    const total = size * size;
    score += (Math.ceil(Math.abs(dark * 20 - total * 10) / total) - 1) * 10;
    return score;
  };

  let bestMask = 0;
  let bestScore = Infinity;
  for (let mask = 0; mask < 8; mask += 1) {
    applyMask(mask);
    drawFormat(mask);
    const score = penalty();
    if (score < bestScore) { bestScore = score; bestMask = mask; }
    applyMask(mask);
  }
  applyMask(bestMask);
  drawFormat(bestMask);

  return { size, version, mask: bestMask, modules };
}

// ---------- 4. Point d'entrée ----------
export function qrMatrix(text) {
  const bytes = utf8Encoder.encode(String(text ?? ''));
  if (!bytes.length) throw qrError('Le texte du QR Code est vide.');
  const version = chooseVersion(bytes.length);
  const data = encodeData(bytes, version);
  return draw(version, interleave(data, version));
}
