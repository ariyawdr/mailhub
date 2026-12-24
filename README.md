# MailHub — مدیریت یکپارچه ایمیل‌ها

<p align="center">
  <strong>Unified Email Manager for Windows & Cross-Browser Companion Extension</strong><br />
  <a href="#english">English Documentation</a> · <a href="#persian">مستندات فارسی</a> · <a href="https://github.com/ariyawdr/mailhub/releases/tag/v1.0.0">Releases (v1.0.0)</a>
</p>

<p align="center">
  <img alt="Platform" src="https://img.shields.io/badge/Platform-Windows%2010%2F11-0078D4" />
  <img alt="Tauri" src="https://img.shields.io/badge/Tauri-v2-24C8DB" />
  <img alt="React" src="https://img.shields.io/badge/React-19-61DAFB" />
  <img alt="Manifest" src="https://img.shields.io/badge/Extension-Manifest%20V3-4285F4" />
  <img alt="Languages" src="https://img.shields.io/badge/i18n-English%20%7C%20فارسی-10B981" />
</p>

---

<a id="persian"></a>
<div dir="rtl">

## مستندات فارسی

**مدیریت یکپارچه ایمیل‌ها (`MailHub`)** یک برنامه دسکتاپ سبک برای ویندوز ۱۰/۱۱ به همراه افزونه همراه مرورگر (`Manifest V3`) است که تمام حساب‌های **Gmail**، **Google Workspace** و ایمیل‌های کاری (مانند `info@company.com`) را در یک رابط سریع و یکپارچه در نوار وظیفه ویندوز نمایش می‌دهد و برای پیام‌های جدید اعلان بومی و صدا پخش می‌کند.

MailHub به دلیل محدودیت‌های امنیتی مرورگرهای مدرن (DPAPI / App-Bound Encryption) به پایگاه داده کوکی‌های مرورگر دسترسی پیدا نمی‌کند؛ در عوض، افزونه همراه به‌صورت ایمن نشست‌های فعال مرورگر را شناسایی کرده و اطلاعات را از طریق پل ارتباطی `127.0.0.1:48921` به برنامه دسکتاپ منتقل می‌کند.

### دانلود نسخه آماده (`v1.0.0`)

| فایل | کاربرد | لینک |
| :--- | :--- | :--- |
| `MailHub_1.0.0_x64-setup.exe` | نصاب ویندوز (NSIS — پیشنهادی) | [دانلود](https://github.com/ariyawdr/mailhub/releases/download/v1.0.0/MailHub_1.0.0_x64-setup.exe) |
| `MailHub_1.0.0_x64_en-US.msi` | نصاب ویندوز (WiX MSI) | [دانلود](https://github.com/ariyawdr/mailhub/releases/download/v1.0.0/MailHub_1.0.0_x64_en-US.msi) |
| `MailHub-Android-v1.0.0.apk` | اپلیکیشن اندروید (Android 8.0+، حدود ۲.۱ مگابایت) | [دانلود](https://github.com/ariyawdr/mailhub/releases/download/v1.0.0/MailHub-Android-v1.0.0.apk) |
| `mailhub-extension-chrome-v1.0.0.zip` | افزونه Chrome / Edge / Brave | [دانلود](https://github.com/ariyawdr/mailhub/releases/download/v1.0.0/mailhub-extension-chrome-v1.0.0.zip) |
| `mailhub-extension-firefox-v1.0.0.zip` | افزونه Firefox (نسخه ۱۲۱ به بالا) | [دانلود](https://github.com/ariyawdr/mailhub/releases/download/v1.0.0/mailhub-extension-firefox-v1.0.0.zip) |

---

### معماری و نحوه ارتباط اجزا

</div>

```mermaid
flowchart LR
    G["Gmail / Workspace Sessions<br/>(u/0, u/1, ...)"] -->|Atom XML Feed| EXT["Browser Extension (MV3)<br/>Chrome / Edge / Brave / Firefox"]
    EXT <-->|"ws://127.0.0.1:48921/ws<br/>Pairing Token Auth"| CORE["pulse-core (Rust / Axum)<br/>HTTP + WebSocket Bridge"]
    CORE <--> APP["MailHub Desktop (Tauri v2)<br/>React 19 + System Tray + Toasts"]
    APP -.->|"Optional Fallback"| OAUTH["Gmail OAuth 2.0 API<br/>(Closed-browser Mode)"]
```

<div dir="rtl">

### معرفی کامل بخش‌های برنامه

#### ۱. پنجره پاپ‌آپ سینی سیستم (`Tray Popup` — `430×610`)
پنجره اصلی دسترسی سریع بدون حاشیه که با کلیک روی آیکون سینی سیستم (System Tray) در کنار نوار وظیفه ویندوز باز می‌شود:
- **نوار تغییر حساب (`AccountPills`):** نمایش تب **همه (`All`)** به‌عنوان صندوق یکپارچه (Unified Inbox) در کنار تب رنگی هر حساب به همراه نشانگر نشست (`u/0`، `u/1`، ...) و شمارنده پیام‌های خوانده‌نشده.
- **نوار وضعیت اتصال (`ConnectionBar`):** نمایش مرورگر متصل، زمان آخرین همگام‌سازی و دسترسی سریع به راهنمای اتصال در صورت قطع بودن افزونه.
- **جستجو و ابزارهای سریع:** فیلتر لحظه‌ای ایمیل‌ها، همگام‌سازی دستی، دکمه **مینیمایز به سینی سیستم**، باز کردن در پنجره مستقل (`Pop out`) و میانبر ورود به تنظیمات.
- **منوی مزاحم نشوید (`DndMenu`):** بی‌صدا کردن موقت اعلان‌ها برای **۳۰ دقیقه**، **۱ ساعت**، **تا فردا ساعت ۸ صبح** یا روشن/خاموش کردن دستی حالت DND.
- **لیست ایمیل‌ها (`EmailList`):** نمایش آواتار/حروف اول فرستنده، برچسب حساب، موضوع، پیش‌نمایش کوتاه، زمان پیام و **دکمه‌های کپی تک‌کلیک** برای کدهای ورود/تأیید (OTP) و لینک‌های ورود، تأیید، ثبت‌نام یا بازیابی رمز **بدون نیاز به باز کردن ایمیل**.
- **پیش‌نمایش ایمیل و پاسخ سریع (`EmailPreview`):** نمایش متن کامل‌تر پیام، لیست لینک‌های شناسایی‌شده قابل کلیک، دکمه **باز کردن در Gmail** (دقیقاً در تب نشست همان حساب)، عملیات **خوانده‌شده**، **آرشیو** و **حذف**، به همراه فرم **پاسخ سریع از داخل برنامه** (`Ctrl+Enter`).

#### ۲. سینی سیستم و اجرای پس‌زمینه (`tray.rs` و `badge.rs`)
- تولید پویای آیکون `32×32` با نشانگر عددی پیام‌های خوانده‌نشده و وضعیت اتصال.
- راهنمای شناور (`Tooltip`) روی آیکون که مرورگر متصل و تعداد ایمیل‌های خوانده‌نشده را نشان می‌دهد.
- منوی کلیک راست شامل: **Open Inbox**، **Sync Now**، **Toggle Do Not Disturb**، **Settings...** و **Quit MailHub**.
- جلوگیری از خروج کامل برنامه هنگام بستن پنجره و انتقال آن به پس‌زمینه تا پایش ایمیل‌ها، صدا و اعلان‌ها متوقف نشوند.

#### ۳. اعلان‌ها، صدا و خوانش صوتی (`notifications.rs`، `tts.rs`، `sound.ts`، `dnd.ts`)
- **نوتیفیکیشن بومی ویندوز ۱۰/۱۱:** نمایش نام فرستنده، موضوع، خلاصه پیام و دکمه‌های تعاملی (*Mark as Read*، *Archive*، *Delete*، *Open in Browser*).
- **اعلان برای هر پیام جدید:** امکان فعال‌سازی هشدار و پخش صدا به‌ازای تک‌تک ایمیل‌های دریافتی حتی در حالت مینیمایز.
- **مدیریت صدا:** ۳ زنگ پیش‌فرض (*Subtle chime*، *Soft pulse*، *Glass ping*)، گزینه بی‌صدا و قابلیت آپلود فایل صوتی دلخواه (`.wav` / `.mp3`) با دکمه پیش‌نمایش.
- **خوانش صوتی (`TTS`):** خواندن نام فرستنده و موضوع ایمیل با موتور گفتاری ویندوز (*Windows Speech Synthesis*).
- **ساعات سکوت (`Quiet Hours`):** زمان‌بندی روزانه شروع و پایان برای غیرفعال‌سازی خودکار اعلان‌ها.

#### ۴. پنجره تنظیمات (`SettingsWindow` — `860×640`)
شامل ۴ بخش مجزا:
1. **مرورگر و جفت‌سازی (`Browser & Pairing`):** وضعیت اتصال افزونه، پورت پل ارتباطی (پیش‌فرض `48921`)، بازه بررسی پیام‌ها (پیش‌فرض `30` ثانیه)، برچسب پیش‌فرض Gmail، انتخاب حالت ارائه‌دهنده داده (**افزونه مرورگر** یا **Gmail OAuth 2.0 API** به‌همراه فیلد `Client ID`)، نمایش/کپی/بازتولید توکن جفت‌سازی، راهنمای مرحله‌به‌مرحله اتصال (`SetupWizard`) و مسیر الگوهای *Native Messaging Host*.
2. **حساب‌ها و ایمیل کاری (`Accounts & Work Mail`):** مدیریت حساب‌های شناسایی‌شده (روشن/خاموش کردن پایش، انتخاب برچسب اختصاصی و زنگ هشدار هر حساب) و افزودن ایمیل‌های کاری مانند `info@company.com` در دو حالت:
   - نام مستعار یا برچسب اشتراکی **Google Workspace** (مثال: `to:info@company.com`) متصل به یکی از نشست‌های Gmail.
   - تنظیمات صندوق اختصاصی **IMAP / SMTP** (نام سرورها، پورت‌ها و نام کاربری).
3. **اعلان‌ها و صدا (`Alerts & Audio`):** کنترل اعلان‌های ویندوز، اعلان به‌ازای هر پیام، پخش صدا، ارسال اعلان آزمایشی، انتخاب/آپلود زنگ، تنظیمات TTS و ساعات سکوت.
4. **عمومی (`General`):** اجرای خودکار همراه با ویندوز (`autostart`)، مینیمایز به سینی سیستم هنگام بستن پنجره، تغییر زبان و جهت نمایش (**فارسی RTL** / **English LTR**)، تم (**سیستم** / **روشن** / **تاریک**) و شفافیت **Mica** در ویندوز ۱۱.

#### ۵. افزونه همراه مرورگر (`browser-extension/`)
- سازگار با **Manifest V3** برای مرورگرهای **Chrome، Edge، Brave** (`service_worker`) و **Firefox** (`background.scripts`، نسخه ۱۲۱+).
- حداقل مجوزهای ممکن: `alarms`، `storage`، `tabs` و دسترسی دامنه محدود به `https://mail.google.com/*`.
- **شناسایی خودکار حساب‌ها (`account-detector.ts`):** بررسی ترتیبی `u/0` تا `u/9` از فید Atom جیمیل (`credentials: 'include'`) و توقف تمیز در مواجهه با خطای `401/403`، ریدایرکت به `accounts.google.com` یا `u/0` و ایمیل‌های تکراری.
- **تجزیه‌گر XML (`atom-parser.ts`):** استخراج ایمیل حساب، تعداد کل خوانده‌نشده‌ها (`<fullcount>`)، فرستنده، موضوع، خلاصه، زمان، لینک مستقیم مکالمه و فراخوانی استخراجگر OTP و لینک.
- **کلاینت پل ارتباطی (`bridge-client.ts`):** احراز هویت با توکن جفت‌سازی، پیام‌های ضربان (`PING`/`PONG`) و اتصال مجدد با تأخیر نمایی (`exponential backoff`).
- **اجرای دستورات (`actions.ts`):** باز کردن مستقیم مکالمه با اولویت استفاده مجدد از تب باز همان حساب (`OPEN_THREAD`)، باز کردن فرم پاسخ از پیش پرشده در Gmail (`REPLY_THREAD`) و انتقال ایمن عملیات خوانده‌نشده/آرشیو/حذف به تب مرورگر (چون فید Atom فقط خواندنی است).
- **پاپ‌آپ وضعیت (`src/popup/`):** وارد کردن توکن جفت‌سازی، پورت پل، وضعیت اتصال و دکمه همگام‌سازی فوری.

#### ۶. پروتکل مشترک و استخراج هوشمند (`packages/protocol/`)
- اسکیمای تایپ‌شده پیام‌های WebSocket و HTTP (`AUTH`، `SYNC`، `OPEN_THREAD`، `REFRESH_NOW`، `MARK_READ`، `ARCHIVE`، `DELETE`، `REPLY_THREAD`، `UPDATE_CONFIG`، `PING`/`PONG`، `ACTION_RESULT`).
- اعتبارسنجی ورودی‌ها (`validation.ts`) و ماژول استخراج کدهای تایید عددی/متنی دوزبانه (فارسی و انگلیسی) و دسته‌بندی ایمن لینک‌های `http`/`https` به `login`، `verify`، `signup`، `reset` و `general` (`otp.ts`).

#### ۷. لایه ارائه‌دهندگان داده (`desktop-app/src/providers/`)
- **`BrowserBridgeProvider`:** حالت اصلی و بدون نیاز به OAuth از طریق افزونه مرورگر.
- **`GmailOAuthProvider`:** حالت جایگزین اختیاری مبتنی بر Google OAuth 2.0 و Gmail REST API برای انجام بی‌صدای *خوانده‌شده*، *آرشیو*، *حذف* و ارسال پاسخ واقعی (`messages/send`) حتی زمانی که مرورگر بسته است.
- **`MockProvider`:** داده‌های نمونه صرفاً برای توسعه و پیش‌نمایش رابط کاربری.

#### ۸. هسته Rust و پوسته Tauri v2 (`desktop-app/src-tauri/`)
- **`crates/pulse-core`:** کریت مستقل Rust شامل سرور `Axum` روی `127.0.0.1:48921` (مسیرهای `GET /api/health` و `GET /ws`)، بررسی Origin برای جلوگیری از CSWSH، محدودیت ۵ ثانیه‌ای احراز هویت `AUTH`، مقایسه زمان‌ثابت توکن، مدیریت وضعیت، رندر آیکون Badge و تولید/تجزیه XML نوتیفیکیشن ویندوز.
- **پوسته دسکتاپ (`src-tauri/src/`):** یکپارچه‌سازی پلاگین‌های `autostart`، `notification`، `shell`، `single-instance` و `store`، به‌همراه `tauri-winrt-notification` و `window-vibrancy` (افکت Mica روی ویندوز ۱۱).

#### ۹. اتوماسیون بیلد ویندوز (`.github/workflows/build-windows.yml`)
- اجرای خودکار روی `windows-latest` با نصب Node.js 22، pnpm 12.21.0 و Rust stable.
- اجرای `build`، `typecheck`، تست‌های Vitest و تست‌های `cargo test` روی `pulse-core`.
- تولید فایل‌های نصبی `.msi` و `.exe` با `tauri build`، بسته‌بندی افزونه‌های Chrome و Firefox در فایل‌های `.zip`، آپلود Artifact و انتشار خودکار GitHub Release (`v1.0.0`).

#### ۱۰. اپلیکیشن اندروید (`android-app/`)
- برنامه بومی اندروید ساخته‌شده با **Kotlin**، **Jetpack Compose** و **Material Design 3** (پشتیبانی از حالت روشن، تاریک و سیستم، زبان **فارسی RTL** و **English LTR** و تایپوگرافی استاندارد `Vazirmatn`).
- دو روش رسمی اتصال به جیمیل و ایمیل کاری:
  - **رمز برنامه گوگل / IMAP & SMTP:** مناسب Gmail (بدون نیاز به Google Cloud) و ایمیل‌های کاری (`info@company.com`).
  - **Gmail REST API v1 + OAuth 2.0 (PKCE با Chrome Custom Tabs):** نمایش نام بسته، اثر انگشت `SHA-1` و آدرس بازگشت با کپی تک‌کلیک.
- دریافت کامل پوشه‌ها و برچسب‌های سفارشی، لیست پیام‌ها با صفحه‌بندی و جستجو، ژست کشیدن (Swipe) برای بایگانی/حذف، کپی سریع کد ورود (OTP) و لینک‌ها، نمایش امن ایمیل HTML و متن ساده، ذخیره پیوست‌ها در پوشه `Downloads`، ارسال و پاسخ، ذخیره‌سازی رمزنگاری‌شده (`AES-256-GCM`) و بررسی دوره‌ای پس‌زمینه (`WorkManager`).
- بیلد خودکار APK در `.github/workflows/build-android.yml` با R8 و انتشار در Release `v1.0.0`.

---

### راهنمای سریع نصب و راه‌اندازی

1. **نصب برنامه دسکتاپ:** فایل `MailHub_1.0.0_x64-setup.exe` را روی ویندوز اجرا کنید. (در صورت نمایش هشدار *SmartScreen* روی **More info ← Run anyway** کلیک کنید.)
2. **بارگذاری افزونه مرورگر:**
   - **Chrome / Edge / Brave:** فایل `mailhub-extension-chrome-v1.0.0.zip` را استخراج کنید، به `chrome://extensions` (یا `edge://extensions` / `brave://extensions`) بروید، **Developer mode** را فعال کنید و پوشه را با **Load unpacked** اضافه کنید.
   - **Firefox:** فایل `mailhub-extension-firefox-v1.0.0.zip` را استخراج کنید، به `about:debugging#/runtime/this-firefox` بروید و با **Load Temporary Add-on** فایل `manifest.json` را انتخاب کنید.
3. **اتصال افزونه به برنامه:** در `MailHub` وارد **تنظیمات ← مرورگر و جفت‌سازی** شوید، توکن جفت‌سازی را کپی کنید و در پاپ‌آپ افزونه مرورگر ذخیره کنید.

### امنیت و حریم خصوصی
- بدون خواندن یا رمزگشایی دیتابیس کوکی‌های مرورگر.
- اتصال سرور پل منحصراً روی `127.0.0.1:48921` با بررسی `Origin`، مهلت ۵ ثانیه‌ای احراز هویت و مقایسه زمان‌ثابت توکن.
- سیاست امنیتی محدود (`CSP`)، حداقل مجوزهای افزونه و بدون هیچ سرویس تحلیل یا ارسال تله‌متری به سرور خارجی.

---

</div>

<a id="english"></a>

## English Documentation

**MailHub** (*مدیریت یکپارچه ایمیل‌ها*) is a lightweight Windows 10/11 desktop application paired with a cross-browser Manifest V3 companion extension. It brings together **Gmail**, **Google Workspace**, and work email addresses (such as `info@company.com`) in a unified taskbar popup with native Windows notifications, audio alerts, inline OTP/link extraction, and quick replies.

Because modern browsers protect session cookies with App-Bound Encryption / DPAPI, MailHub never reads or decrypts browser cookie databases. Instead, the companion extension safely queries active authenticated sessions and syncs updates to the desktop app over a token-authenticated loopback bridge (`127.0.0.1:48921`).

### Downloads (`v1.0.0`)

| File | Description | Link |
| :--- | :--- | :--- |
| `MailHub_1.0.0_x64-setup.exe` | Windows Installer (NSIS — Recommended) | [Download](https://github.com/ariyawdr/mailhub/releases/download/v1.0.0/MailHub_1.0.0_x64-setup.exe) |
| `MailHub_1.0.0_x64_en-US.msi` | Windows Installer (WiX MSI) | [Download](https://github.com/ariyawdr/mailhub/releases/download/v1.0.0/MailHub_1.0.0_x64_en-US.msi) |
| `MailHub-Android-v1.0.0.apk` | Android App (Android 8.0+, ~2.1 MB) | [Download](https://github.com/ariyawdr/mailhub/releases/download/v1.0.0/MailHub-Android-v1.0.0.apk) |
| `mailhub-extension-chrome-v1.0.0.zip` | Chrome / Edge / Brave Extension | [Download](https://github.com/ariyawdr/mailhub/releases/download/v1.0.0/mailhub-extension-chrome-v1.0.0.zip) |
| `mailhub-extension-firefox-v1.0.0.zip` | Firefox Extension (v121+) | [Download](https://github.com/ariyawdr/mailhub/releases/download/v1.0.0/mailhub-extension-firefox-v1.0.0.zip) |

---

### Complete Feature & Module Overview

#### 1. System Tray Popup (`Tray Popup` — `430×610`)
A borderless quick-access window anchored above the Windows taskbar when clicking the tray icon:
- **Account Switcher (`AccountPills`):** Displays the **Unified Inbox (`All`)** alongside color-coded per-account tabs with session slot badges (`u/0`, `u/1`, ...) and unread counters.
- **Connection Bar (`ConnectionBar`):** Shows the linked browser, last sync time, and a direct button to open the setup wizard when disconnected.
- **Toolbar & Quick Filter:** Live search/filter box, manual sync button, **Minimize to tray** action, **Pop out** window toggle, and Settings shortcut.
- **Do Not Disturb Menu (`DndMenu`):** One-click snooze for **30 minutes**, **1 hour**, **until tomorrow at 8:00 AM**, or manual DND toggle.
- **Email List (`EmailList`):** Sender avatar/initials, account badge, subject, snippet, timestamp, and **1-click inline copy buttons** for detected verification/OTP codes and login/verify/signup/reset links **without opening the message**.
- **Email Preview & Quick Reply (`EmailPreview`):** Message preview body, clickable extracted links, **Open in Gmail** (targeting the exact `u/{index}` session slot), **Mark as read**, **Archive**, **Delete**, and an inline **Reply composer** (`Ctrl+Enter` to send).

#### 2. System Tray & Background Execution (`tray.rs`, `badge.rs`)
- Dynamically renders a `32×32` RGBA tray icon with unread counter badge and connection indicator.
- Live tooltip reporting linked browser status and unread count.
- Context menu actions: **Open Inbox**, **Sync Now**, **Toggle Do Not Disturb**, **Settings...**, and **Quit MailHub**.
- Optional close interception minimizes the app to the tray so monitoring, sound alerts, and notifications continue in the background.

#### 3. Notifications, Sound & TTS (`notifications.rs`, `tts.rs`, `sound.ts`, `dnd.ts`)
- **Native Windows 10/11 Toast Notifications:** Displays sender, subject, snippet, and interactive action buttons (*Mark as Read*, *Archive*, *Delete*, *Open in Browser*).
- **Per-Message Alerts:** Optional notification and chime for every individual incoming email, including while minimized to the tray.
- **Sound Options:** Built-in presets (*Subtle chime*, *Soft pulse*, *Glass ping*), silent mode, and custom `.wav`/`.mp3` file upload with preview playback.
- **Voice Notifications (TTS):** Reads sender name and subject aloud via Windows Speech Synthesis.
- **Quiet Hours:** Daily start/end schedule that automatically silences alerts.

#### 4. Settings Window (`SettingsWindow` — `860×640`)
Organized into four tabs:
1. **Browser & Pairing:** Companion connection status, bridge port (default `48921`), polling interval (default `30s`), default Gmail label, data provider switch (**Browser Companion** vs. **Gmail OAuth 2.0 API** with `Client ID`), pairing token reveal/copy/regenerate controls, step-by-step `SetupWizard`, and Native Messaging Host template path.
2. **Accounts & Work Mail:** Manage auto-detected accounts (toggle monitoring, feed label override, per-account sound override) and link work addresses such as `info@company.com` either as a **Google Workspace alias/label filter** (e.g., `to:info@company.com`) or as a **Custom Domain IMAP/SMTP** mailbox configuration.
3. **Alerts & Audio:** Toggle Windows toasts, per-message alerts, sound playback, test alert button, chime selection/custom upload, TTS controls & voice test, and Quiet Hours scheduling.
4. **General:** Auto-start with Windows (`autostart`), minimize-to-tray behavior, language & direction (**Persian RTL** / **English LTR**), theme (**System** / **Light** / **Dark**), and Windows 11 **Mica** translucency.

#### 5. Browser Companion Extension (`browser-extension/`)
- Cross-browser **Manifest V3** targeting **Chrome, Edge, Brave** (`service_worker`) and **Firefox 121+** (`background.scripts`).
- Minimal permissions: `alarms`, `storage`, `tabs`, and `host_permissions: ["https://mail.google.com/*"]`.
- **Sequential Account Auto-Detection (`account-detector.ts`):** Probes `u/0`..`u/9` Atom XML feeds with `credentials: 'include'` and stops cleanly on `401/403`, redirects to `accounts.google.com` or `u/0`, or duplicate accounts.
- **Atom XML Parser (`atom-parser.ts`):** Extracts account email, `<fullcount>`, sender, subject, snippet, timestamp, direct thread URL, OTP codes, and action links.
- **Bridge Client (`bridge-client.ts`):** Handles pairing-token `AUTH` handshake, `PING`/`PONG` heartbeat, and exponential backoff reconnection.
- **Action Handler (`actions.ts`):** Reuses existing account tabs on `OPEN_THREAD`, opens pre-filled Gmail compose views on `REPLY_THREAD`, and gracefully falls back to opening the thread for mutations since Gmail's Atom feed is read-only.
- **Popup UI (`src/popup/`):** Configure bridge port and pairing token, inspect connection status, and trigger manual sync.

#### 6. Shared Protocol & Smart Extraction (`packages/protocol/`)
- Strongly typed WebSocket/HTTP schema (`AUTH`, `SYNC`, `OPEN_THREAD`, `REFRESH_NOW`, `MARK_READ`, `ARCHIVE`, `DELETE`, `REPLY_THREAD`, `UPDATE_CONFIG`, `PING`/`PONG`, `ACTION_RESULT`) and runtime validators (`validation.ts`).
- Bilingual EN/FA verification-code (OTP) detector and safe `http`/`https` link classifier (`login`, `verify`, `signup`, `reset`, `general`) in `otp.ts`.

#### 7. Data Providers (`desktop-app/src/providers/`)
- **`BrowserBridgeProvider`:** Primary zero-OAuth provider backed by the companion browser extension.
- **`GmailOAuthProvider`:** Optional Google OAuth 2.0 + Gmail REST API fallback enabling silent Mark-as-Read, Archive, Delete, and direct `messages/send` replies when the browser is closed.
- **`MockProvider`:** Sample dataset for UI development and testing.

#### 8. Rust Bridge Core & Tauri v2 Shell (`desktop-app/src-tauri/`)
- **`crates/pulse-core`:** Standalone Rust workspace crate providing the Axum bridge server on `127.0.0.1:48921` (`GET /api/health`, `GET /ws`), Origin allowlist against CSWSH, 5-second `AUTH` timeout, constant-time token comparison, dynamic tray badge renderer, and Windows Toast XML builder/parser.
- **Desktop Shell (`src-tauri/src/`):** Integrates `tauri-plugin-autostart`, `tauri-plugin-notification`, `tauri-plugin-shell`, `tauri-plugin-single-instance`, `tauri-plugin-store`, `tauri-winrt-notification`, and `window-vibrancy` (Windows 11 Mica).

#### 9. CI/CD Pipeline (`.github/workflows/build-windows.yml`)
- Runs on `windows-latest` with Node.js 22, pnpm 12.21.0, and Rust stable.
- Executes workspace builds, TypeScript checks, Vitest suites, and `cargo test` for `pulse-core`.
- Builds `.msi` and `.exe` Windows installers, zips Chrome and Firefox extensions, uploads workflow artifacts, and publishes GitHub Release `v1.0.0`.

#### 10. Android App (`android-app/`)
- Native Android app built with **Kotlin**, **Jetpack Compose**, and **Material Design 3** (Light, Dark, and System themes, **Persian RTL** & **English LTR**, and bundled `Vazirmatn` typography).
- Two official Gmail & work email connection methods:
  - **App Password / IMAP & SMTP:** Works with Gmail (zero Google Cloud setup) and custom business mailboxes (`info@company.com`).
  - **Gmail REST API v1 + OAuth 2.0 (PKCE via Chrome Custom Tabs):** Displays package name, live `SHA-1` fingerprint, and redirect URI with 1-tap copy.
- Full folder/label listing, paginated inbox & search, swipe actions (Archive / Delete), 1-tap OTP & link copy chips, sandboxed HTML and plain-text viewer, attachment download to `Downloads`, compose/reply, encrypted credential storage (`AES-256-GCM`), and periodic `WorkManager` notifications.
- Automated R8 release APK build and GitHub Release upload via `.github/workflows/build-android.yml`.

---

### Repository Structure

```text
mailhub/
├── packages/protocol/                  # Shared WS/HTTP types, validators & OTP/link extractor
├── browser-extension/                  # Cross-browser Manifest V3 companion extension
│   ├── manifests/                      # Separate Chrome/Chromium & Firefox MV3 manifests
│   ├── native-messaging/               # Enterprise Native Messaging Host manifest templates
│   ├── scripts/build.mjs               # Dual esbuild pipeline (dist/chrome & dist/firefox)
│   ├── src/background/                 # Detector, Atom parser, WS client & action handlers
│   ├── src/popup/                      # Extension toolbar status & pairing UI
│   └── tests/                          # Vitest unit tests
├── desktop-app/                        # Tauri v2 + React 19 + TypeScript + Tailwind CSS v4
│   ├── src/components/                 # TrayPopup, EmailList, EmailPreview, SettingsWindow, etc.
│   ├── src/hooks/                      # Central app state & event hook (usePulseApp)
│   ├── src/i18n/                       # Persian (fa, RTL) & English (en, LTR) translations
│   ├── src/providers/                  # BrowserBridge, GmailOAuth & Mock providers
│   ├── src/services/                   # Tauri IPC bridge, Web Audio chimes & DND scheduler
│   ├── src-tauri/
│   │   ├── crates/pulse-core/          # Axum bridge, auth, state, badge renderer & Toast XML
│   │   └── src/                        # Tray icon, Windows notifications, TTS & window lifecycle
│   └── tests/                          # Vitest desktop tests
├── scripts/generate_icons.py           # Generates PNG icons & Windows icon.ico
└── .github/workflows/build-windows.yml # Automated Windows build & Release workflow
```

---

### Quick Start

1. **Install on Windows:** Run `MailHub_1.0.0_x64-setup.exe` (if *SmartScreen* appears, choose **More info → Run anyway**).
2. **Load Companion Extension:**
   - **Chrome / Edge / Brave:** Extract `mailhub-extension-chrome-v1.0.0.zip`, open `chrome://extensions` (or `edge://extensions` / `brave://extensions`), enable **Developer mode**, and click **Load unpacked**.
   - **Firefox:** Extract `mailhub-extension-firefox-v1.0.0.zip`, open `about:debugging#/runtime/this-firefox`, click **Load Temporary Add-on**, and select `manifest.json`.
3. **Pair:** Open **Settings → Browser & Pairing** in MailHub, copy the pairing token, paste it into the extension popup, and click **Save & Connect**.

### Development & Build

Prerequisites: **Node.js ≥ 20**, **pnpm ≥ 9**, **Rust (stable)**, and for Windows packaging: **MSVC Build Tools** + **WebView2 Runtime**.

```bash
pnpm install        # Install monorepo dependencies
pnpm build          # Build protocol, browser extensions, and desktop frontend
pnpm typecheck      # Run TypeScript checks across all packages
pnpm test           # Run Vitest unit tests (extension & desktop)
pnpm test:rust      # Run Rust tests in crates/pulse-core
pnpm tauri:dev      # Launch Tauri desktop app in development mode
pnpm tauri:build    # Produce Windows .msi and .exe installers
pnpm icons          # Regenerate PNG and ICO icon assets
```

### Security & Privacy
- Never reads or decrypts browser cookie databases from disk.
- Bridge binds strictly to `127.0.0.1:48921` with Origin allowlisting (CSWSH protection), a 5-second `AUTH` deadline, and constant-time pairing token validation.
- Strict Content Security Policy (`CSP`), minimal extension permissions, and zero external analytics or telemetry servers.

### Tech Stack

| Layer | Technologies |
| :--- | :--- |
| Desktop Shell | Tauri v2, Rust, `tauri-winrt-notification`, `window-vibrancy` |
| Bridge Core | Axum, Tokio, Serde, `pulse-core` |
| Frontend UI | React 19, TypeScript, Tailwind CSS v4, Material Symbols Rounded, Vazirmatn, Inter |
| Browser Extension | Manifest V3, esbuild (Chrome / Edge / Brave / Firefox 121+) |
| Testing & CI | Vitest, Cargo Test, GitHub Actions (`windows-latest`) |
