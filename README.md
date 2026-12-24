# مدیریت یکپارچه ایمیل‌ها | MailHub

یک اپلیکیشن دسکتاپ **ویندوزی، سبک، امن و کاملاً لوکال** (به همراه افزونه همراه مرورگر) برای مدیریت یکپارچه تمام حساب‌های Gmail، Google Workspace و ایمیل‌های کاری (مانند `info@company.com` و صندوق‌های `IMAP/SMTP`).

---

## ویژگی‌های کلیدی
- **۱۰۰٪ لوکال و آفلاین:** تمام فونت‌ها (`Vazirmatn` و `Inter`)، آیکون‌های متریال گوگل (`Material Symbols Rounded`) و کدها به‌صورت محلی باندل شده‌اند — بدون هیچ CDN خارجی یا سرور واسط.
- **پشتیبانی کامل از فارسی (RTL) و انگلیسی (LTR):** تغییر جهت خودکار، ایزوله‌سازی متن‌های دوزبانه و اعداد/زمان‌های محلی.
- **کپی سریع بدون باز کردن پیام:** استخراج هوشمند **کدهای ورود/ثبت‌نام (OTP)** و **لینک‌های ورود/تایید/ثبت‌نام** و دکمه کپی تک‌کلیک روی ردیف هر ایمیل.
- **پاسخگویی از داخل برنامه:** فرم پاسخ سریع (`Ctrl+Enter`) با پشتیبانی از Gmail OAuth API (`messages/send`) یا باز کردن پاسخ از پیش پرشده در مرورگر.
- **مینیمایز و اجرا در پس‌زمینه:** دکمه مینیمایز به سینی سیستم (System Tray) و ادامه رصد پیام‌ها در پس‌زمینه.
- **اعلان و صدای اختصاصی برای هر پیام:** نوتیفیکیشن بومی ویندوز ۱۰/۱۱ + صدای زنگ انتخابی یا آپلود فایل `.wav`/`.mp3` دلخواه + حالت مزاحم نشوید (DND) و ساعات سکوت.
- **اتصال ایمیل‌های کاری مانند `info@`:** پشتیبانی از نام مستعار Google Workspace (مثل `to:info@company.com`) و صندوق‌های اختصاصی `IMAP/SMTP`.

---

## ساختار پروژه
```text
gmail-pulse/
├── packages/protocol/          # اسکیمای مشترک WebSocket + استخراج کد تایید و لینک ورود
├── browser-extension/          # افزونه MV3 برای Chrome, Edge, Brave و Firefox
│   ├── dist/chrome/            # بیلد آماده کروم/اج/بریو
│   └── dist/firefox/           # بیلد آماده فایرفاکس
├── desktop-app/                # رابط React 19 + Tailwind CSS v4 + فونت و آیکون لوکال + Tauri v2
│   ├── dist/                   # خروجی آماده آفلاین فرانت‌اند
│   └── src-tauri/
│       ├── crates/pulse-core/  # سرور WebSocket محلی (127.0.0.1:48921)، احراز هویت و XML Toast
│       └── src/                # Tray ویندوز، نوتیفیکیشن، مینیمایز پس‌زمینه و TTS
├── .github/workflows/          # ساخت خودکار فایل‌های .msi و .exe ویندوز
└── scripts/generate_icons.py   # تولید آیکون‌های PNG و icon.ico
```

---

## اجرای محلی و ساخت خروجی ویندوز

```bash
pnpm install
pnpm build       # ساخت پروتکل، افزونه‌های Chrome/Firefox و فرانت‌اند لوکال دسکتاپ
pnpm typecheck   # بررسی سخت‌گیرانه TypeScript
pnpm test        # تست‌های Vitest (افزونه و دسکتاپ)
pnpm test:rust   # تست‌های Rust هسته pulse-core
```

### بارگذاری افزونه مرورگر
- **Chrome / Edge / Brave:** به `chrome://extensions` بروید، **Developer mode** را روشن کنید و پوشه `browser-extension/dist/chrome` (یا فایل اکسترکت‌شده `mailhub-extension-chrome-v1.0.0.zip`) را با **Load unpacked** اضافه کنید.
- **Firefox:** به `about:debugging#/runtime/this-firefox` بروید و فایل `manifest.json` داخل `browser-extension/dist/firefox` را بارگذاری کنید.

### ساخت فایل نصب ویندوز (`.msi` و `.exe`)
روی سیستم ویندوز ۱۰/۱۱ (دارای MSVC Build Tools و WebView2):
```powershell
pnpm install
pnpm build
pnpm tauri:build
```
خروجی در مسیرهای زیر ساخته می‌شود:
- `desktop-app/src-tauri/target/release/bundle/msi/MailHub_1.0.0_x64_en-US.msi`
- `desktop-app/src-tauri/target/release/bundle/nsis/MailHub_1.0.0_x64-setup.exe`
