# Health ERP — "All Screens" design system (board 2)

Source: Claude Design project "Modern app UI redesign", file `Health ERP All Screens.dc.html`.
Per-screen content specs: `screens-spec-1.md` (K, A–D7) and `screens-spec-2.md` (D8–J).
Every screen is designed at 1280px wide. Board 1 (Login, Dashboard, Patients, Registration,
Doctor checkup session, Rx queue, Lab worklist, IPD beds) uses the same system.

## Tokens
- Font: **Figtree** 400/500/600/700/800 (Google Fonts), fallback system-ui. Mono: ui-monospace, Menlo.
- Canvas (page background): `#f5f7fa`. Surface: `#fff`.
- Primary (navy): `#101828`; hover `#243044`. Text `#0f172a`; secondary text `#475569`; muted `#64748b`; subtle `#94a3b8`.
- Borders: `#e2e8f0` (bar/popover), `#eef2f6` (card inner dividers), `#f1f5f9` (row dividers), input `#cbd5e1`.
- Table header bg `#f8fafc`; zebra row `#f8fafc` (even rows) ; footer/dialog footer bg `#fafbfc`.
- Status colours (pill bg / text):
  ok `#ecfdf5/#047857` · warn `#fffbeb/#b45309` · bad `#fef2f2/#b91c1c` · info `#e0e7ff/#1e3a8a` · muted `#f1f5f9/#475569` · lab `#f3e8ff/#6d28d9`.
- KPI note colours: positive `#059669`, warn `#b45309`, bad `#b91c1c`, neutral `#475569`.
- Radii: cards 12px, dialogs 14px, inputs 8px (search 9px), row-action buttons 7px, pills/buttons 999px.
- Card shadow: `0 1px 2px rgba(15,23,42,.05)`. Popover shadow `0 12px 32px rgba(16,24,40,.14)`. Dialog shadow `0 24px 60px rgba(16,24,40,.35)`.
- Density: page padding 8px (8px 8px 10px), gap between cards 8px.

## App shell (top bar)
- Height 52px, white, bottom border `#e2e8f0`, padding 0 20px, gap 20px.
- Brand: 30×30 navy square, radius 9px, white "H" weight 800 14px + "Health ERP" 700 15px.
- Module nav: Dashboard · Clinical · IPD · Laboratory · Pharmacy · HR · Billing · Reports · Admin. 13.5px/500 `#64748b`,
  padding 0 12px, full bar height. Active: `#101828`, 600, `box-shadow: inset 0 -2px 0 #101828` (underline). Each module opens a dropdown of its pages (board 1 "2a").
- Right side: search pill (36px tall, 200px, radius 999, bg `#f1f5f9`, "Search patients, MRN…" `#94a3b8` + `⌘K` kbd chip: 11px, border `#e2e8f0`, radius 5, white bg);
  branch pill (36px, border `#e2e8f0`, radius 999, 8px green dot `#059669`, "Main Branch" 12.5px/600);
  avatar 36px circle navy, initials 12px/700 white.
- Popovers (M3): white, border `#e2e8f0`, radius 12, popover shadow, top 58px.
  - Branch switcher 300w: uppercase hospital label (11px/600 .06em `#94a3b8`), rows (dot, name 13/600, sub 11.5 `#64748b`), selected row bg `#f1f5f9` + ✓; disabled row opacity .6 with amber dot; footer note.
  - Notifications 380w: header "Notifications" 14/700 + "Mark all read"; tabs (All 3 · Clinical · Lab · Pharmacy) with underline; items with colour dot (red critical, amber warn, navy info), unread bg `#fafbfc`; footer "View all notifications".
  - User menu 260w: avatar + name/role, items (My profile, Change password, Theme ▾, Keyboard shortcuts `?`), divider, red "Sign out".
- Offline banner (M2): 36px navy bar above the top bar, amber dot, "You're offline — changes will sync when the connection returns · last synced 09:41".

## Page anatomy (every page)
1. **Header card**: white, radius 12, padding 12px 16px, flex space-between. Title `h1` 18px/700 letter-spacing -.02em; subtitle 12px `#64748b`.
   Actions on the right, gap 6px: pill buttons 32px tall, padding 0 14px, 12.5px/600.
   - primary: bg/border `#101828`, white text. secondary: white bg, border `#cbd5e1`, text `#0f172a`. warn: bg `#fffbeb`, text `#b45309`, border `#fcd34d`.
   - Date-range / filter dropdowns appear as secondary buttons with "▾" (e.g. "Last 7 days ▾").
2. **KPI row** (optional): 4-column grid, gap 8. Card padding 12px 14px: label 12.5/600 `#64748b`, value 24px/700 letter-spacing -.03em (margin 6px 0 2px), note 12.5/600 coloured.
3. **Form + aside** (editor pages): grid `1fr 320px`. Form card padding 14px 16px, title 14/700 mb 12; fields in a 3-column grid, gap 12px 14px;
   labels 11px/600 uppercase .04em `#64748b`; inputs min-height 34–36px, border `#cbd5e1`, radius 8, padding 7px 11px, 13px. Fields can span 2 or full width.
   Aside card: title 14/700, key/value rows (13px, k `#475569`, v 600 `#0f172a`, padding 7px 0, divider `#f1f5f9`), full-width primary pill CTA 36px.
4. **Table card**: white radius 12, overflow hidden.
   - Toolbar: padding 10px 14px, divider `#eef2f6`, gap 8. Search box 34px × 260px, border `#cbd5e1`, radius 9, 13px placeholder `#94a3b8`.
     Filter chips: 30px, padding 0 12px, radius 999, 12.5/600. Active chip navy bg white text; inactive white bg, `#334155`, border `#e2e8f0`. Chips show counts ("Active 22").
     Right-aligned count text 12.5px `#64748b` ("Showing 1–10 of 24").
   - Header row: padding 7px 14px, 11px/600 uppercase .04em `#64748b`, bg `#f8fafc`, bottom border `#eef2f6`.
   - Rows: padding 8px 14px, 13px, border-bottom `#f1f5f9`, zebra `#f8fafc` on odd index (2nd, 4th…).
     Cell kinds: primary text 600 `#0f172a` with optional sub-line 11.5px `#94a3b8`; codes in mono `#475569`; numbers right-aligned 600; status pill (11.5/600, padding 3px 9px, radius 999).
     Row actions: right-aligned 28×28 icon buttons radius 7, `#64748b` (edit pencil, delete trash) — quiet, no border.
     Row CTA (e.g. "Open session", "Collect", "Receipt", "+ Add", "Run"): small outline pill button.
   - Paginator footer: padding 9px 14px, 12.5px `#64748b`: "Rows per page **10 ▾**" left; page buttons 28×28 radius 7, current = navy bg white 600, prev/next with border `#e2e8f0`.
   - Optional side panel: page grid `1fr 360px` (or `1fr 400px` for POS cart). Panel card: title 14/700, note 12.5 `#64748b`, k/v rows, navy CTA pill.
5. **Empty state** (K1–K3), inside table card under the header row: padding 48px 24px, centered; 56px icon tile radius 16 bg `#f1f5f9`;
   title 15/700; note 13px `#64748b` max-width 420 line-height 1.5; buttons: secondary + primary pills 34px.
   Variants: first use ("No suppliers yet" + Import Excel / + Add), no results ("No patients match “q”" + Clear filters / + New), queue cleared ("All caught up").
6. **Loading** (M1): skeletons (no spinners) — header pills `#eef2f6`, KPI blocks, table rows with bars `#e2e8f0`/`#eef2f6`, radius 4.
7. **Errors** (M2): card with 52px tile radius 14: inline API failure (red "!" tile, "Couldn't load the worklist", explanation, Report issue + Retry, mono ref), 403 (amber lock tile, "You don't have access to Admin › Users", Request access + Go to dashboard), 404 (big grey "404", message, search field, "← Back to Patients").

## Dialogs (L) — one shell for every CRUD
"Every + New … and row edit opens the same dialog shell: dim backdrop rgba(16,24,40,.45), 14px-radius white card, header (title · subtitle · ✕), body in a field grid, footer with Cancel + primary Save.
Sizes: **S 440px** (confirm), **M 640px** (simple records: categories, usages, wards), **L 860px** (doctor, medicine, staff, supplier with photo/tabs).
Long forms scroll inside the body; header and footer stay pinned. Delete is always a confirm dialog with the record name and a red button. Toasts (bottom-right) confirm success."
- Header: padding 18px 22px 14px, divider `#eef2f6`; title 17px/700 -.01em; subtitle 12.5px `#64748b` mt 2; close ✕ 32×32 radius 8 bg `#f1f5f9` `#64748b`.
- Optional tabs row (L): padding 0 22px, 13/600 `#64748b`, active navy with inset underline; e.g. Details · Schedule · Fees & services · User account.
- Body: padding 18px 22px. L dialog: grid `150px 1fr` with photo uploader (110px dashed circle `#cbd5e1`, "Photo JPG / PNG", Upload / Clear) + 3-col field grid. M dialog: 2-col grid gap 12px 14px.
- Field: label 11px/600 uppercase `#64748b` (required `*` in `#b91c1c`); input 36px, border `#cbd5e1`, radius 8, padding 0 11px, 13px. Focus: border `#101828` + `box-shadow 0 0 0 3px rgba(16,24,40,.08)`.
  Error: border `#b91c1c`, bg `#fff7f7`, message 11.5px/500 `#b91c1c` below. Selects show "▾" `#94a3b8`; placeholder `#94a3b8`. Money right-aligned 600. Codes mono.
  Toggle: 34×20 pill navy with white 16px knob + label.
- Footer: padding 14px 22px, border-top `#eef2f6`, bg `#fafbfc`; left text (" * Required · 1 field needs attention" or red "Delete ward" link); right: Cancel (secondary pill 36px), optional "Save & add another" (secondary), primary "✓ Save doctor" (navy, padding 0 18px).
- Confirm S (440): padding 22px 22px 6px, 40px tile radius 10 (danger: `#fef2f2/#b91c1c` trash icon; warn: `#fffbeb/#b45309` "!"); title 16/700 ("Delete doctor?"); body 13px `#475569` with bold record name;
  optional amber callout (bg `#fffbeb`, border `#fde68a`, text `#92400e`, radius 8); buttons right: Cancel + red `#b91c1c` "Delete doctor" (or navy "Discard" for "Discard unsaved changes?" with "Keep editing").
- Toast: navy `#101828` card radius 10, padding 12px 14px, shadow `0 8px 24px rgba(16,24,40,.3)`, 380w; green ✓ circle 24px; text 13px with bold entity; optional "View" action; ✕. Bottom-right, auto-dismiss 5s.
- Side drawer (L3) 480px from right, backdrop rgba(16,24,40,.25), shadow `-16px 0 40px rgba(16,24,40,.18)`. Header: 44px avatar initials (bg `#e0e7ff` text `#3730a3`), name 16/700 + status pill, sub-line mono MRN · gender · age · blood; ✕.
  Tabs (Overview · Visits (6) · Lab · Billing). Body: 2-col label/value grid (labels 11px uppercase), allergy tag (11px/700 red on `#fef2f2`, radius 5), "Recent visits" list rows bordered radius 8, outstanding balance row.
  Footer bg `#fafbfc`: Edit, Print card (secondary) … "+ New visit" primary on the right. The selected table row is highlighted bg `#f1f5f9` with `inset 3px 0 0 #101828`.

## Flows (M)
- **M4 Import Excel** (860 dialog): header "Import patients from Excel" + "file · 312 rows · 9 columns"; stepper Upload ✓ → 2 Map columns → 3 Preview → 4 Result.
  Map table: Excel column → Health ERP field (select) + sample value; date format select; duplicate rule ("Duplicates: match on Phone ▾ · If duplicate: Skip row ▾"); footer "Download template · ← Back · Preview 312 rows →", status "6 of 9 columns mapped · 2 required ✓".
  Step 1 drag-drop .xlsx/.csv + template download; Step 3 preview with red error cells, "Fix in Excel" / "Skip invalid rows"; Step 4 "298 imported · 9 skipped (duplicates) · 5 failed — download error report".
- **M5 Register new patient** dialog (from Registration page): sub "Next MRN LF-002942 · Main Branch"; Full name*, Phone*; inline amber "Possible duplicate" card (existing patient summary, "Use existing" / "Register anyway");
  Gender* segmented M/F/O; Date of birth or Age; Blood group select; CNIC/ID; Guardian/emergency contact; Address; Allergies; footer note "Full details (photo, insurance) can be added later from Patients" · Cancel · "Register & continue visit →".
- **M6 Lab verification & release**: header "Verify results — LO-5117 · …", sub with patient + "Entered by … · Awaiting verification 50 min"; actions Send back for re-entry · Previous (3) · ✓ Verify & release.
  Table: Parameter · Result · Previous · Reference · Flag (HIGH/ABN pills) · Delta ("▲ 58% in 30 d", "Worsened", "New"), grouped by section; technologist comment.
  Side: red "Critical / notify" card (Log call · Notify in app), "Verification" k/v (Entered by, Verifier (you), Analyser QC, Flags), Release to ▾, verifier note, ✓ Verify & release.
- **M7 Print layouts**: registration slip A5, prescription A5 (℞, doctor header, vitals, Dx, numbered medicines, advice, follow-up, signature), lab report A4 (ISO line, H/A flags, verified by), 80mm thermal receipt (monospace, TOTAL, Cash/Change, return policy).
- **M8 Responsive**: ≥1280 full top bar + tables. 1024–1279: module names stay, search collapses to icon, low-priority columns hide (sub-text under name).
  768–1023: tables scroll horizontally with sticky first column; dialogs full-width with 24px gutter. <768: ☰ drawer replaces top nav (brand + branch, collapsible module groups, user + Sign out),
  table rows become cards (avatar initials, name + status pill, mono MRN · sex · age · last visit, ›), header actions move to a bottom bar (Home · Patients · + · Queue · More), dialogs become bottom sheets. Min tap target 44px.
