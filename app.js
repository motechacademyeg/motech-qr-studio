import {
  buildSvg,
  buildVcardPayload,
  buildWhatsappPayload,
  buildWifiPayload,
  encodeQr,
} from './qr.js';

const $ = (id) => document.getElementById(id);
const canvas = $('canvas');
const ctx = canvas.getContext('2d');

const ERROR_TEXT = {
  empty: 'اكتب حاجة الأول.',
  too_long: 'المحتوى طويل زيادة على الأداة (بتغطي حتى ٢١٣ بايت تقريبًا). اختصره شوية.',
  missing_ssid: 'اسم الشبكة مطلوب.',
  missing_name: 'الاسم مطلوب.',
  missing_number: 'رقم الواتساب لازم يكون ٨ أرقام على الأقل.',
};

let mode = 'text';
let payload = '';
let qr = null;

/* ---------------- payload ---------------- */

function buildPayload() {
  if (mode === 'wifi') {
    return buildWifiPayload({
      ssid: $('wifi-ssid').value,
      password: $('wifi-pass').value,
      security: $('wifi-security').value,
      hidden: $('wifi-hidden').value === 'yes',
    });
  }
  if (mode === 'vcard') {
    return buildVcardPayload({
      name: $('card-name').value,
      org: $('card-org').value.trim(),
      phone: $('card-phone').value.trim(),
      email: $('card-email').value.trim(),
      url: $('card-url').value.trim(),
    });
  }
  if (mode === 'whatsapp') {
    return buildWhatsappPayload({ number: $('wa-number').value, message: $('wa-message').value });
  }
  const text = $('text-value').value.trim();
  if (!text) throw new Error('empty');
  return text;
}

/* ---------------- drawing ---------------- */

function draw() {
  if (!qr) return;
  const margin = Number($('margin').value) || 4;
  const total = qr.size + margin * 2;
  const cell = Math.max(1, Math.round(400 / total));

  canvas.width = total * cell;
  canvas.height = total * cell;

  ctx.fillStyle = $('light').value;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = $('dark').value;

  for (let row = 0; row < qr.size; row += 1) {
    for (let col = 0; col < qr.size; col += 1) {
      if (!qr.modules[row][col]) continue;
      ctx.fillRect((col + margin) * cell, (row + margin) * cell, cell, cell);
    }
  }
}

function render() {
  const errorBox = $('error');
  errorBox.hidden = true;
  errorBox.textContent = '';

  try {
    payload = buildPayload();
    qr = encodeQr(payload, { level: $('level').value });
  } catch (error) {
    qr = null;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = '#93a1b5';
    ctx.font = '16px "Segoe UI", Tahoma, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('الكود هيظهر هنا', canvas.width / 2, canvas.height / 2);
    errorBox.hidden = false;
    errorBox.textContent = ERROR_TEXT[error.message] || 'مش عارف أعمل الكود من المحتوى ده.';
    $('info').textContent = '';
    return;
  }

  draw();

  const bytes = new TextEncoder().encode(payload).length;
  $('info').textContent =
    `الإصدار ${qr.version} · ${qr.size}×${qr.size} وحدة · ${bytes} بايت · تصحيح ${qr.level}`;
}

/* ---------------- inputs ---------------- */

$('tabs').addEventListener('click', (event) => {
  const button = event.target.closest('.tab');
  if (!button) return;
  mode = button.dataset.mode;

  for (const tab of document.querySelectorAll('.tab')) {
    tab.setAttribute('aria-selected', String(tab === button));
  }
  for (const panel of document.querySelectorAll('[data-panel]')) {
    panel.hidden = panel.dataset.panel !== mode;
  }
  render();
});

for (const element of document.querySelectorAll('input, textarea, select')) {
  element.addEventListener('input', render);
  element.addEventListener('change', render);
}

/* ---------------- downloads ---------------- */

$('png').addEventListener('click', () => {
  if (!qr) return;
  const scale = Number($('scale').value) || 10;
  const margin = Number($('margin').value) || 4;
  const total = qr.size + margin * 2;

  const out = document.createElement('canvas');
  out.width = total * scale;
  out.height = total * scale;
  const octx = out.getContext('2d');
  octx.fillStyle = $('light').value;
  octx.fillRect(0, 0, out.width, out.height);
  octx.fillStyle = $('dark').value;
  for (let row = 0; row < qr.size; row += 1) {
    for (let col = 0; col < qr.size; col += 1) {
      if (!qr.modules[row][col]) continue;
      octx.fillRect((col + margin) * scale, (row + margin) * scale, scale, scale);
    }
  }

  const link = document.createElement('a');
  link.href = out.toDataURL('image/png');
  link.download = 'motech-qr.png';
  link.click();
});

$('svg').addEventListener('click', () => {
  if (!qr) return;
  const svg = buildSvg(qr.modules, {
    margin: Number($('margin').value) || 4,
    dark: $('dark').value,
    light: $('light').value,
  });
  const blob = new Blob([svg], { type: 'image/svg+xml;charset=utf-8' });
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob);
  link.download = 'motech-qr.svg';
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 2000);
});

$('copy').addEventListener('click', async () => {
  if (!payload) return;
  try {
    await navigator.clipboard.writeText(payload);
    $('copy').textContent = 'اتنسخ ✓';
  } catch {
    $('copy').textContent = 'معرفتش أنسخ';
  }
  setTimeout(() => {
    $('copy').textContent = 'انسخ المحتوى';
  }, 1600);
});

render();
