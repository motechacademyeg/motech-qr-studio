# Mo Tech QR

An Arabic-first QR generator that runs in the browser: a link, text, a WiFi network, a contact card, or a WhatsApp message — exported as PNG or SVG.

The code is built in the browser from the ISO/IEC 18004 tables, **with no library**, and nothing is uploaded or tracked.

**[Live demo](https://motechacademyeg.github.io/motech-qr-studio/)** — or download the repo and open `index.html`.

---

## The problem

QR codes from free sites usually come with one of three problems: a watermark on the code, a redirect through the site before your link, or a code far bigger than it needs to be because the site uses a fixed version. And none of them care about Arabic: a long Arabic payload gets truncated.

This tool builds the code itself: the smallest version that fits, the correction level you pick, colours you control, and an SVG that prints at any size.

## Built-in types

| Type | Becomes |
| --- | --- |
| Link or text | The text as-is (UTF-8) |
| WiFi | `WIFI:T:WPA;S:...;P:...;;` with separators escaped |
| Contact | vCard 3.0 (name, company, mobile, email, site) |
| WhatsApp | `https://wa.me/<number>?text=...` with the message encoded |

## Features

- **Smallest fitting version**: versions 1–10 across all four correction levels (L/M/Q/H), so the code matches the payload.
- **Spec-compliant mask choice**: all eight masks are scored and the lowest penalty wins, as the standard requires.
- **PNG and SVG**: PNG at a size you choose, SVG vector for large printing.
- **Full Arabic**: right-to-left UI, and Arabic text is UTF-8 encoded and reads back correctly.
- **No dependencies**: no libraries, no network, no keys.

## Usage

1. Open the tool.
2. Pick a type and type the content.
3. Set the correction level, quiet zone and colours.
4. Download PNG or SVG.

## Tests

```bash
node --test
```

17 tests on Node's built-in runner: capacity tables per level, version choice, **format and version information matching the published spec table**, the Reed–Solomon generator, block interleaving, the three finder patterns, timing pattern and dark module, deterministic encoding and a valid mask, refusing empty or oversized payloads, WiFi/vCard/WhatsApp payload building with escaping and encoding, and the SVG covering every dark module.

**And proof that the codes actually scan:**
- I generated five codes (English, a long URL, Arabic, a vCard, WiFi), rendered them to images and decoded them with OpenCV: **5 of 5 returned the original text exactly**.
- I compared my matrices with a well-known reference QR library: **identical in 6 of 8 cases** (the two differences were the reference using numeric/alphanumeric mode instead of byte mode, not an encoder bug).
- I decoded the code rendered in the UI itself from a screenshot: it returned the right URL.

## Project layout

```
index.html   UI (HTML + CSS, no libraries)
app.js       Content, drawing, downloads
qr.js        Encoder: tables, Reed–Solomon, matrix, masks, SVG
qr.test.js   Tests
```

## Notes

- Covers versions 1–10 (about 213 bytes at level M), enough for a long link or a full vCard. Larger payloads get a clear message.
- Everything is encoded in byte mode, so Arabic and lowercase work as typed.
- No logo in the middle: a logo cuts the effective error correction and breaks scanning on cheap printers. Keep it clean.

## License

MIT.

## Contributing

Issues are welcome. Run `node --test` before sending a pull request.

**All tools in one place:** [Mo Tech tools hub](https://motechacademyeg.github.io/motech-tools/)

---

Part of the [Mo Tech tools program](https://github.com/motechacademyeg) — free, open-source tools for Arabic content.

**العربية:** [README.md](README.md)
