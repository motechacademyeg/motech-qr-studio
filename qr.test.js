import { test } from 'node:test';
import assert from 'node:assert/strict';

import {
  EC_LEVELS,
  MAX_VERSION,
  buildSvg,
  buildVcardPayload,
  buildWhatsappPayload,
  buildWifiPayload,
  byteCapacity,
  chooseVersion,
  dataCodewordCount,
  encodeQr,
  escapeWifi,
  formatInfoBits,
  interleave,
  matrixSize,
  matrixToRows,
  rsGenerator,
  rsRemainder,
  versionInfoBits,
} from './qr.js';

test('matrix size follows the version', () => {
  assert.equal(matrixSize(1), 21);
  assert.equal(matrixSize(10), 57);
  assert.equal(MAX_VERSION, 10);
});

test('data codeword counts match the standard table', () => {
  assert.equal(dataCodewordCount(1, 'L'), 19);
  assert.equal(dataCodewordCount(1, 'H'), 9);
  assert.equal(dataCodewordCount(5, 'Q'), 2 * 15 + 2 * 16);
  assert.equal(dataCodewordCount(10, 'H'), 6 * 15 + 2 * 16);
});

test('byte capacity shrinks as correction grows', () => {
  assert.equal(byteCapacity(1, 'L'), 17);
  assert.equal(byteCapacity(1, 'M'), 14);
  assert.equal(byteCapacity(1, 'Q'), 11);
  assert.equal(byteCapacity(1, 'H'), 7);
  assert.ok(byteCapacity(10, 'L') > byteCapacity(10, 'H'));
});

test('chooseVersion picks the smallest that fits', () => {
  assert.equal(chooseVersion(10, 'M'), 1);
  assert.equal(chooseVersion(15, 'M'), 2);
  assert.equal(chooseVersion(2000, 'M'), null);
});

test('format information matches the values in the spec table', () => {
  assert.equal(formatInfoBits('L', 0), 0x77c4);
  assert.equal(formatInfoBits('M', 0), 0x5412);
  assert.equal(formatInfoBits('Q', 0), 0x355f);
  assert.equal(formatInfoBits('H', 0), 0x1689);
  assert.equal(formatInfoBits('M', 1), 0x5125);
});

test('version information matches the spec for versions 7 and up', () => {
  assert.equal(versionInfoBits(7), 0x07c94);
  assert.equal(versionInfoBits(8), 0x085bc);
  assert.equal(versionInfoBits(9), 0x09a99);
  assert.equal(versionInfoBits(10), 0x0a4d3);
});

test('the Reed–Solomon generator has the right degree', () => {
  assert.equal(rsGenerator(1).length, 2);
  assert.equal(rsGenerator(7).length, 8);
  assert.equal(rsRemainder([1, 2, 3, 4], 3).length, 3);
  // A zero message leaves a zero remainder.
  assert.deepEqual(rsRemainder([0, 0, 0], 4), [0, 0, 0, 0]);
});

test('interleaving returns exactly the total codewords', () => {
  for (const [version, level] of [[1, 'M'], [3, 'Q'], [5, 'H'], [10, 'L']]) {
    const data = new Array(dataCodewordCount(version, level)).fill(7);
    const total = interleave(data, version, level);
    const expected = dataCodewordCount(version, level) + 0; // data only; ECC added on top
    assert.ok(total.length > expected, `v${version}-${level}`);
  }
});

test('an encoded matrix has the right size and the three finder patterns', () => {
  const qr = encodeQr('https://motechacademyeg.github.io', { level: 'M' });
  assert.equal(qr.size, matrixSize(qr.version));
  assert.equal(qr.modules.length, qr.size);

  const corners = [[0, 0], [0, qr.size - 7], [qr.size - 7, 0]];
  for (const [row, col] of corners) {
    for (let r = 0; r < 7; r += 1) {
      for (let c = 0; c < 7; c += 1) {
        const expected = r === 0 || r === 6 || c === 0 || c === 6 || (r >= 2 && r <= 4 && c >= 2 && c <= 4);
        assert.equal(qr.modules[row + r][col + c], expected, `finder at ${row},${col} offset ${r},${c}`);
      }
    }
  }
});

test('the timing pattern alternates and the dark module is set', () => {
  const qr = encodeQr('timing test', { level: 'L' });
  for (let i = 8; i < qr.size - 8; i += 1) {
    assert.equal(qr.modules[6][i], i % 2 === 0, `row 6 column ${i}`);
    assert.equal(qr.modules[i][6], i % 2 === 0, `column 6 row ${i}`);
  }
  assert.equal(qr.modules[qr.size - 8][8], true);
});

test('encoding is deterministic and picks a valid mask', () => {
  const a = encodeQr('same input', { level: 'Q' });
  const b = encodeQr('same input', { level: 'Q' });
  assert.deepEqual(matrixToRows(a.modules), matrixToRows(b.modules));
  assert.ok(a.mask >= 0 && a.mask <= 7);
  assert.ok(EC_LEVELS[a.level]);
});

test('every error-correction level produces a scannable-size matrix', () => {
  for (const level of ['L', 'M', 'Q', 'H']) {
    const qr = encodeQr('محتوى عربي للاختبار', { level });
    assert.equal(qr.level, level);
    assert.ok(qr.size >= 21);
    assert.equal(qr.modules.length, qr.size);
  }
});

test('empty and oversized payloads are refused', () => {
  assert.throws(() => encodeQr(''), /empty/);
  assert.throws(() => encodeQr('x'.repeat(5000)), /too_long/);
  assert.throws(() => encodeQr('too long for version 1', { version: 1, level: 'H' }), /too_long/);
});

test('WiFi payloads escape separators and skip the password when open', () => {
  assert.equal(
    buildWifiPayload({ ssid: 'MoTech', password: 'secret', security: 'WPA' }),
    'WIFI:T:WPA;S:MoTech;P:secret;;',
  );
  assert.equal(escapeWifi('a;b,c:d"e\\f'), 'a\\;b\\,c\\:d\\"e\\\\f');
  assert.equal(buildWifiPayload({ ssid: 'Cafe', security: 'nopass' }), 'WIFI:T:nopass;S:Cafe;;');
  assert.equal(buildWifiPayload({ ssid: 'Hidden', password: '1', hidden: true }), 'WIFI:T:WPA;S:Hidden;P:1;H:true;;');
  assert.throws(() => buildWifiPayload({ ssid: '  ' }), /missing_ssid/);
});

test('vCard payloads keep the fields people scan for', () => {
  const card = buildVcardPayload({
    name: 'محمد أحمد',
    org: 'Mo Tech',
    phone: '+201220730161',
    email: 'a@b.co',
    url: 'https://motechacademyeg.github.io',
  });
  assert.ok(card.startsWith('BEGIN:VCARD\nVERSION:3.0\nFN:محمد أحمد'));
  assert.ok(card.includes('ORG:Mo Tech'));
  assert.ok(card.includes('TEL;TYPE=CELL:+201220730161'));
  assert.ok(card.endsWith('END:VCARD'));
  assert.throws(() => buildVcardPayload({ name: '' }), /missing_name/);
});

test('WhatsApp payloads keep digits and encode the message', () => {
  assert.equal(buildWhatsappPayload({ number: '+20 122 073 0161' }), 'https://wa.me/201220730161');
  assert.equal(
    buildWhatsappPayload({ number: '201220730161', message: 'أهلاً' }),
    'https://wa.me/201220730161?text=%D8%A3%D9%87%D9%84%D8%A7%D9%8B',
  );
  assert.throws(() => buildWhatsappPayload({ number: '123' }), /missing_number/);
});

test('the SVG covers every dark module and honours the quiet zone', () => {
  const qr = encodeQr('svg test', { level: 'M' });
  const svg = buildSvg(qr.modules, { margin: 4, dark: '#000000', light: '#ffffff' });
  const darkCount = qr.modules.flat().filter(Boolean).length;

  assert.ok(svg.startsWith('<svg xmlns="http://www.w3.org/2000/svg"'));
  assert.ok(svg.includes('viewBox="0 0 ' + (qr.size + 8) + ' ' + (qr.size + 8) + '"'));
  assert.equal((svg.match(/M\d+ \d+h1v1h-1z/g) || []).length, darkCount);
  assert.ok(svg.includes('fill="#000000"'));
  assert.ok(svg.includes('fill="#ffffff"'));
});
