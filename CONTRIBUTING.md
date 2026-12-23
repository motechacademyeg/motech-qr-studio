# المساهمة · Contributing

- بلاغ: اكتب المحتوى اللي حطيته (رابط/عربي/vCard) والجهاز اللي مش بيقرا الكود.
- المولّد كله في `qr.js`؛ أي تغيير لازم يبقى معاه اختبار، وأي تغيير في الجداول أو الأقنعة لازم يتحقق منه بكود بيتقرأ فعلًا.
- شغّل `node --test` قبل أي Pull Request.
- مفيش مكتبات خارجية ولا خطوة بناء.

- Bug reports: include the payload (link/Arabic/vCard) and the device that cannot read the code.
- The encoder lives in `qr.js`; every change needs a test, and any change to tables or masks must be checked against a code that actually scans.
- Run `node --test` before a pull request.
- No external dependencies, no build step.
