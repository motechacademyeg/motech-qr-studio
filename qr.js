/**
 * Mo Tech QR — a QR code encoder written from the ISO/IEC 18004 tables.
 *
 * Byte mode only (which covers links, text, WiFi and vCard payloads), versions
 * 1–10, all four error-correction levels. No dependencies.
 *
 * MIT License · Copyright (c) 2026 Mo Tech
 */

export const EC_LEVELS = {
  L: { formatBits: 1, label: 'L — ٧٪' },
  M: { formatBits: 0, label: 'M — ١٥٪' },
  Q: { formatBits: 3, label: 'Q — ٢٥٪' },
  H: { formatBits: 2, label: 'H — ٣٠٪' },
};

/** Alignment pattern centres per version (1..10). */
const ALIGNMENT = {
  1: [],
  2: [6, 18],
  3: [6, 22],
  4: [6, 26],
  5: [6, 30],
  6: [6, 34],
  7: [6, 22, 38],
  8: [6, 24, 42],
  9: [6, 26, 46],
  10: [6, 28, 50],
};

/**
 * Error-correction table per version and level:
 * [ecCodewordsPerBlock, group1Blocks, group1DataCodewords, group2Blocks, group2DataCodewords]
 */
const EC_TABLE = {
  1: { L: [7, 1, 19, 0, 0], M: [10, 1, 16, 0, 0], Q: [13, 1, 13, 0, 0], H: [17, 1, 9, 0, 0] },
  2: { L: [10, 1, 34, 0, 0], M: [16, 1, 28, 0, 0], Q: [22, 1, 22, 0, 0], H: [28, 1, 16, 0, 0] },
  3: { L: [15, 1, 55, 0, 0], M: [26, 1, 44, 0, 0], Q: [18, 2, 17, 0, 0], H: [22, 2, 13, 0, 0] },
  4: { L: [20, 1, 80, 0, 0], M: [18, 2, 32, 0, 0], Q: [26, 2, 24, 0, 0], H: [16, 4, 9, 0, 0] },
  5: { L: [26, 1, 108, 0, 0], M: [24, 2, 43, 0, 0], Q: [18, 2, 15, 2, 16], H: [22, 2, 11, 2, 12] },
  6: { L: [18, 2, 68, 0, 0], M: [16, 4, 27, 0, 0], Q: [24, 4, 19, 0, 0], H: [28, 4, 15, 0, 0] },
  7: { L: [20, 2, 78, 0, 0], M: [18, 4, 31, 0, 0], Q: [18, 2, 14, 4, 15], H: [26, 4, 13, 1, 14] },
  8: { L: [24, 2, 97, 0, 0], M: [22, 2, 38, 2, 39], Q: [22, 4, 18, 2, 19], H: [26, 4, 14, 2, 15] },
  9: { L: [30, 2, 116, 0, 0], M: [22, 3, 36, 2, 37], Q: [20, 4, 16, 4, 17], H: [24, 4, 12, 4, 13] },
  10: { L: [18, 2, 68, 2, 69], M: [26, 4, 43, 1, 44], Q: [24, 6, 19, 2, 20], H: [28, 6, 15, 2, 16] },
};

export const MAX_VERSION = 10;

export function matrixSize(version) {
  return version * 4 + 17;
}

/** Data codewords available for a version/level. */
export function dataCodewordCount(version, level) {
  const [ecPerBlock, g1, d1, g2, d2] = EC_TABLE[version][level];
  void ecPerBlock;
  return g1 * d1 + g2 * d2;
}

/** How many bytes fit for a version/level in byte mode. */
export function byteCapacity(version, level) {
  const codewords = dataCodewordCount(version, level);
  const lengthBits = version >= 10 ? 16 : 8;
  const modeBits = 4;
  return Math.floor((codewords * 8 - modeBits - lengthBits) / 8);
}

/** Smallest version that fits the payload. */
export function chooseVersion(byteLength, level) {
  for (let version = 1; version <= MAX_VERSION; version += 1) {
    if (byteCapacity(version, level) >= byteLength) return version;
  }
  return null;
}

/* ------------------------------------------------------------------ */
/* Bit buffer                                                          */
/* ------------------------------------------------------------------ */

class BitBuffer {
  constructor() {
    this.bits = [];
  }

  put(value, length) {
    for (let index = length - 1; index >= 0; index -= 1) {
      this.bits.push((value >>> index) & 1);
    }
  }

  get length() {
    return this.bits.length;
  }

  toCodewords() {
    const codewords = [];
    for (let index = 0; index < this.bits.length; index += 8) {
      let byte = 0;
      for (let bit = 0; bit < 8; bit += 1) {
        byte = (byte << 1) | (this.bits[index + bit] || 0);
      }
      codewords.push(byte);
    }
    return codewords;
  }
}

/* ------------------------------------------------------------------ */
/* Reed–Solomon over GF(256)                                           */
/* ------------------------------------------------------------------ */

const EXP = new Uint8Array(512);
const LOG = new Uint8Array(256);

(function buildTables() {
  let x = 1;
  for (let i = 0; i < 255; i += 1) {
    EXP[i] = x;
    LOG[x] = i;
    x <<= 1;
    if (x & 0x100) x ^= 0x11d;
  }
  for (let i = 255; i < 512; i += 1) EXP[i] = EXP[i - 255];
})();

function gfMultiply(a, b) {
  if (a === 0 || b === 0) return 0;
  return EXP[LOG[a] + LOG[b]];
}

/** Generator polynomial for `degree` error-correction codewords. */
export function rsGenerator(degree) {
  let poly = [1];
  for (let i = 0; i < degree; i += 1) {
    const next = new Array(poly.length + 1).fill(0);
    for (let j = 0; j < poly.length; j += 1) {
      next[j] ^= poly[j];
      next[j + 1] ^= gfMultiply(poly[j], EXP[i]);
    }
    poly = next;
  }
  return poly;
}

/** Reed–Solomon error-correction codewords for one block. */
export function rsRemainder(data, degree) {
  const generator = rsGenerator(degree);
  const remainder = new Array(degree).fill(0);

  for (const byte of data) {
    const factor = byte ^ remainder[0];
    remainder.shift();
    remainder.push(0);
    for (let i = 0; i < degree; i += 1) {
      remainder[i] ^= gfMultiply(generator[i + 1], factor);
    }
  }

  return remainder;
}

/* ------------------------------------------------------------------ */
/* Encoding                                                            */
/* ------------------------------------------------------------------ */

function encodeData(bytes, version, level) {
  const buffer = new BitBuffer();
  buffer.put(0b0100, 4); // byte mode
  buffer.put(bytes.length, version >= 10 ? 16 : 8);
  for (const byte of bytes) buffer.put(byte, 8);

  const capacityBits = dataCodewordCount(version, level) * 8;
  const terminator = Math.min(4, capacityBits - buffer.length);
  buffer.put(0, terminator);

  while (buffer.length % 8 !== 0) buffer.put(0, 1);

  const codewords = buffer.toCodewords();
  const total = dataCodewordCount(version, level);
  const pads = [0xec, 0x11];
  let index = 0;
  while (codewords.length < total) {
    codewords.push(pads[index % 2]);
    index += 1;
  }
  return codewords;
}

/** Split into blocks, add ECC, interleave. */
export function interleave(dataCodewords, version, level) {
  const [ecPerBlock, g1, d1, g2, d2] = EC_TABLE[version][level];
  const blocks = [];
  let offset = 0;

  for (let i = 0; i < g1; i += 1) {
    const block = dataCodewords.slice(offset, offset + d1);
    offset += d1;
    blocks.push({ data: block, ec: rsRemainder(block, ecPerBlock) });
  }
  for (let i = 0; i < g2; i += 1) {
    const block = dataCodewords.slice(offset, offset + d2);
    offset += d2;
    blocks.push({ data: block, ec: rsRemainder(block, ecPerBlock) });
  }

  const out = [];
  const maxData = Math.max(...blocks.map((block) => block.data.length));
  for (let i = 0; i < maxData; i += 1) {
    for (const block of blocks) {
      if (i < block.data.length) out.push(block.data[i]);
    }
  }
  for (let i = 0; i < ecPerBlock; i += 1) {
    for (const block of blocks) out.push(block.ec[i]);
  }
  return out;
}

/* ------------------------------------------------------------------ */
/* Matrix                                                              */
/* ------------------------------------------------------------------ */

function createMatrix(version) {
  const size = matrixSize(version);
  const modules = Array.from({ length: size }, () => new Array(size).fill(false));
  const reserved = Array.from({ length: size }, () => new Array(size).fill(false));

  const set = (row, col, dark) => {
    modules[row][col] = dark;
    reserved[row][col] = true;
  };

  // Finder patterns and separators
  for (const [row, col] of [[0, 0], [0, size - 7], [size - 7, 0]]) {
    for (let r = -1; r <= 7; r += 1) {
      for (let c = -1; c <= 7; c += 1) {
        const y = row + r;
        const x = col + c;
        if (y < 0 || y >= size || x < 0 || x >= size) continue;
        const inside = r >= 0 && r <= 6 && c >= 0 && c <= 6;
        const dark = inside && (r === 0 || r === 6 || c === 0 || c === 6 || (r >= 2 && r <= 4 && c >= 2 && c <= 4));
        set(y, x, dark);
      }
    }
  }

  // Timing patterns
  for (let i = 8; i < size - 8; i += 1) {
    set(6, i, i % 2 === 0);
    set(i, 6, i % 2 === 0);
  }

  // Alignment patterns
  const centres = ALIGNMENT[version];
  for (const row of centres) {
    for (const col of centres) {
      if ((row === 6 && col === 6) || (row === 6 && col === size - 7) || (row === size - 7 && col === 6)) continue;
      for (let r = -2; r <= 2; r += 1) {
        for (let c = -2; c <= 2; c += 1) {
          const dark = Math.max(Math.abs(r), Math.abs(c)) !== 1;
          set(row + r, col + c, dark);
        }
      }
    }
  }

  // Reserve format areas (filled later)
  for (let i = 0; i < 9; i += 1) {
    if (!reserved[8][i]) set(8, i, false);
    if (!reserved[i][8]) set(i, 8, false);
  }
  for (let i = 0; i < 8; i += 1) {
    if (!reserved[8][size - 1 - i]) set(8, size - 1 - i, false);
    if (!reserved[size - 1 - i][8]) set(size - 1 - i, 8, false);
  }
  set(size - 8, 8, true); // dark module

  // Version information (version 7+)
  if (version >= 7) {
    const bits = versionInfoBits(version);
    for (let i = 0; i < 18; i += 1) {
      const bit = ((bits >> i) & 1) === 1;
      const row = Math.floor(i / 3);
      const col = size - 11 + (i % 3);
      set(row, col, bit);
      set(col, row, bit);
    }
  }

  return { size, modules, reserved, set };
}

function bchDigit(value) {
  let digit = 0;
  let rest = value;
  while (rest !== 0) {
    digit += 1;
    rest >>>= 1;
  }
  return digit;
}

/** 18-bit version information with BCH(18,6). */
export function versionInfoBits(version) {
  const generator = 0x1f25;
  let value = version << 12;
  while (bchDigit(value) - bchDigit(generator) >= 0) {
    value ^= generator << (bchDigit(value) - bchDigit(generator));
  }
  return (version << 12) | value;
}

/** 15-bit format information with BCH(15,5). */
export function formatInfoBits(level, mask) {
  const data = (EC_LEVELS[level].formatBits << 3) | mask;
  const generator = 0x537;
  let value = data << 10;
  while (bchDigit(value) - bchDigit(generator) >= 0) {
    value ^= generator << (bchDigit(value) - bchDigit(generator));
  }
  return ((data << 10) | value) ^ 0x5412;
}

function placeFormat(matrix, level, mask) {
  const bits = formatInfoBits(level, mask);
  const { size, set } = matrix;

  // First copy: down the left of the top-left finder, then along the top.
  for (let i = 0; i <= 5; i += 1) set(i, 8, ((bits >> i) & 1) === 1);
  set(7, 8, ((bits >> 6) & 1) === 1);
  set(8, 8, ((bits >> 7) & 1) === 1);
  set(8, 7, ((bits >> 8) & 1) === 1);
  for (let i = 9; i < 15; i += 1) set(8, 14 - i, ((bits >> i) & 1) === 1);

  // Second copy: along the bottom-left, then down the bottom-right.
  for (let i = 0; i < 8; i += 1) set(8, size - 1 - i, ((bits >> i) & 1) === 1);
  for (let i = 8; i < 15; i += 1) set(size - 15 + i, 8, ((bits >> i) & 1) === 1);
  set(size - 8, 8, true);
}

function placeData(matrix, codewords) {
  const { size, modules, reserved } = matrix;
  let bitIndex = 0;
  const totalBits = codewords.length * 8;

  let right = size - 1;
  let upward = true;

  while (right > 0) {
    if (right === 6) right -= 1; // skip the vertical timing column

    for (let step = 0; step < size; step += 1) {
      const row = upward ? size - 1 - step : step;
      for (let column = 0; column < 2; column += 1) {
        const col = right - column;
        if (reserved[row][col]) continue;
        let dark = false;
        if (bitIndex < totalBits) {
          const byte = codewords[bitIndex >> 3];
          dark = ((byte >> (7 - (bitIndex & 7))) & 1) === 1;
        }
        modules[row][col] = dark;
        bitIndex += 1;
      }
    }

    upward = !upward;
    right -= 2;
  }
}

const MASKS = [
  (row, col) => (row + col) % 2 === 0,
  (row, col) => row % 2 === 0,
  (row, col) => col % 3 === 0,
  (row, col) => (row + col) % 3 === 0,
  (row, col) => (Math.floor(row / 2) + Math.floor(col / 3)) % 2 === 0,
  (row, col) => ((row * col) % 2) + ((row * col) % 3) === 0,
  (row, col) => (((row * col) % 2) + ((row * col) % 3)) % 2 === 0,
  (row, col) => (((row + col) % 2) + ((row * col) % 3)) % 2 === 0,
];

function applyMask(modules, reserved, maskIndex) {
  const size = modules.length;
  const out = modules.map((row) => [...row]);
  for (let row = 0; row < size; row += 1) {
    for (let col = 0; col < size; col += 1) {
      if (reserved[row][col]) continue;
      if (MASKS[maskIndex](row, col)) out[row][col] = !out[row][col];
    }
  }
  return out;
}

function penalty(modules) {
  const size = modules.length;
  let score = 0;

  // Rule 1: runs of five or more
  for (let i = 0; i < size; i += 1) {
    for (const line of [modules[i], modules.map((row) => row[i])]) {
      let run = 1;
      for (let j = 1; j < size; j += 1) {
        if (line[j] === line[j - 1]) {
          run += 1;
        } else {
          if (run >= 5) score += 3 + (run - 5);
          run = 1;
        }
      }
      if (run >= 5) score += 3 + (run - 5);
    }
  }

  // Rule 2: 2x2 blocks
  for (let row = 0; row < size - 1; row += 1) {
    for (let col = 0; col < size - 1; col += 1) {
      const value = modules[row][col];
      if (value === modules[row][col + 1] && value === modules[row + 1][col] && value === modules[row + 1][col + 1]) {
        score += 3;
      }
    }
  }

  // Rule 3: finder-like patterns
  const pattern = [true, false, true, true, true, false, true];
  const matches = (line, at) => pattern.every((value, index) => line[at + index] === value);
  for (let i = 0; i < size; i += 1) {
    const rowLine = modules[i];
    const colLine = modules.map((row) => row[i]);
    for (let j = 0; j <= size - 7; j += 1) {
      if (matches(rowLine, j)) {
        const before = rowLine.slice(Math.max(0, j - 4), j);
        const after = rowLine.slice(j + 7, j + 11);
        if (before.every((value) => !value) || after.every((value) => !value)) score += 40;
      }
      if (matches(colLine, j)) {
        const before = colLine.slice(Math.max(0, j - 4), j);
        const after = colLine.slice(j + 7, j + 11);
        if (before.every((value) => !value) || after.every((value) => !value)) score += 40;
      }
    }
  }

  // Rule 4: dark ratio
  let dark = 0;
  for (const row of modules) for (const value of row) if (value) dark += 1;
  const ratio = (dark * 100) / (size * size);
  score += Math.floor(Math.abs(ratio - 50) / 5) * 10;

  return score;
}

/**
 * Encode text (UTF-8) into a QR module matrix.
 * Returns { version, level, size, modules, mask } or throws on overflow.
 */
export function encodeQr(text, options = {}) {
  const level = EC_LEVELS[options.level] ? options.level : 'M';
  const bytes = new TextEncoder().encode(String(text ?? ''));
  if (bytes.length === 0) throw new Error('empty');

  const version = options.version || chooseVersion(bytes.length, level);
  if (!version || version > MAX_VERSION) throw new Error('too_long');
  if (byteCapacity(version, level) < bytes.length) throw new Error('too_long');

  const data = encodeData(bytes, version, level);
  const codewords = interleave(data, version, level);

  const matrix = createMatrix(version);
  placeData(matrix, codewords);

  let best = null;
  for (let mask = 0; mask < 8; mask += 1) {
    const candidate = applyMask(matrix.modules, matrix.reserved, mask);
    const withFormat = candidate.map((row) => [...row]);
    const scratch = { size: matrix.size, set: (row, col, dark) => { withFormat[row][col] = dark; } };
    placeFormat(scratch, level, mask);
    const score = penalty(withFormat);
    if (!best || score < best.score) best = { score, mask, modules: withFormat };
  }

  return {
    version,
    level,
    size: matrix.size,
    mask: best.mask,
    modules: best.modules,
  };
}

/** Matrix as rows of "1"/"0" strings — handy for tests and debugging. */
export function matrixToRows(modules) {
  return modules.map((row) => row.map((value) => (value ? '1' : '0')).join(''));
}

/* ------------------------------------------------------------------ */
/* Payload builders — the strings people actually scan                 */
/* ------------------------------------------------------------------ */

/** Escape the characters the WIFI: scheme treats as separators. */
export function escapeWifi(value) {
  return String(value ?? '').replace(/([\\;,:"])/g, '\\$1');
}

export function buildWifiPayload({ ssid, password, security = 'WPA', hidden = false }) {
  const name = String(ssid ?? '').trim();
  if (!name) throw new Error('missing_ssid');
  const type = ['WPA', 'WEP', 'nopass'].includes(security) ? security : 'WPA';
  const parts = [`WIFI:T:${type}`, `S:${escapeWifi(name)}`];
  if (type !== 'nopass') parts.push(`P:${escapeWifi(password)}`);
  if (hidden) parts.push('H:true');
  return `${parts.join(';')};;`;
}

export function buildVcardPayload({ name, org, phone, email, url }) {
  const full = String(name ?? '').trim();
  if (!full) throw new Error('missing_name');
  const lines = ['BEGIN:VCARD', 'VERSION:3.0', `FN:${full}`, `N:${full};;;`];
  if (org) lines.push(`ORG:${org}`);
  if (phone) lines.push(`TEL;TYPE=CELL:${phone}`);
  if (email) lines.push(`EMAIL:${email}`);
  if (url) lines.push(`URL:${url}`);
  lines.push('END:VCARD');
  return lines.join('\n');
}

export function buildWhatsappPayload({ number, message }) {
  const digits = String(number ?? '').replace(/[^\d]/g, '');
  if (digits.length < 8) throw new Error('missing_number');
  const text = String(message ?? '').trim();
  return `https://wa.me/${digits}${text ? `?text=${encodeURIComponent(text)}` : ''}`;
}

/** A complete SVG file for the matrix — vector, prints perfectly. */
export function buildSvg(modules, options = {}) {
  const size = modules.length;
  const margin = Math.max(0, Math.round(Number(options.margin ?? 4)));
  const total = size + margin * 2;
  const dark = String(options.dark || '#0d1117');
  const light = String(options.light || '#ffffff');

  let path = '';
  for (let row = 0; row < size; row += 1) {
    for (let col = 0; col < size; col += 1) {
      if (modules[row][col]) path += `M${col + margin} ${row + margin}h1v1h-1z`;
    }
  }

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${total * 10}" height="${total * 10}" viewBox="0 0 ${total} ${total}" shape-rendering="crispEdges">
<rect width="${total}" height="${total}" fill="${light}"/>
<path d="${path}" fill="${dark}"/>
</svg>
`;
}
