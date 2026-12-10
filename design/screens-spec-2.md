## D8 Pharmacy reports — expiry / low stock / sales / movements  [nav active: Pharmacy]
title: Pharmacy Reports | subtitle: Expiry, low stock, sales, movements
actions: Next 90 days ▾ (secondary), Export Excel (secondary), Print (secondary)
stats: Expiring ≤ 90 d=7 "$1,120 at cost" #b45309 ; Low stock=3 "Below reorder" #b91c1c ; Sales (month)=$41,200 "▲ 5.2%" #059669 ; Stock value=$28,640 "412 items" #475569
toolbar: search "Medicine…" | chips: Expiring*, Low stock, Sales, Movements | count: 7 batches
cols: 2fr 110px 110px 110px 100px 110px 1.4fr
head: Medicine | Batch | Expiry | Days left(R) | Qty(R) | Value(R) | Action
  - Insulin glargine 100 IU (b) | IG-2210 (mono) (#475569) | 12/2026 | 84 (b) | 12 (b) | $216 (b) | [Return to supplier|warn]
  - Omeprazole 20 mg (b) | OM-77 (mono) (#475569) | 01/2027 | 115 (b) | 36 (b) | $7 (b) | [Sell first|info]

# E — HR

## E1 HR dashboard  [nav active: HR]
title: HR Dashboard | subtitle: Staff registry and petty cash at a glance
actions: This month ▾ (secondary), + Add staff (primary)
stats: Staff=148 "12 departments" #475569 ; On duty today=112 "76%" #059669 ; Petty cash spent=$1,860 "of $3,000 budget" #b45309 ; Pending claims=4 "$420 awaiting approval" #b45309
toolbar: search "Department…" | chips: By department*, By role | count: 12 departments
cols: 2fr 1.3fr 100px 100px 100px 1.4fr
head: Department | Head | Staff(R) | On duty(R) | On leave(R) | Attendance
  - Nursing (b) | Sister Mary Joseph | 52 (b) | 41 (b) | 3 (b) | [79%|ok]
  - Medical (b) | Dr. Hassan Raza | 24 (b) | 19 (b) | 2 (b) | [79%|ok]

## E2 HR departments  [nav active: HR]
title: HR Departments | subtitle: Admin, nursing, finance, and other org units
actions: + Add department (primary)
toolbar: search "Department…" | chips: All 12* | count: 12 departments
cols: 100px 2fr 1.4fr 100px 110px 90px
head: Code | Department | Head | Staff(R) | Status | Actions(R)
  - NUR (mono) (#475569) | Nursing (b) | Sister Mary Joseph | 52 (b) | [Active|ok] | {actions}
  - MED (mono) (#475569) | Medical (b) | Dr. Hassan Raza | 24 (b) | [Active|ok] | {actions}

## E3 Staff registry  [nav active: HR]
title: Staff | subtitle: Staff registry linked to hospital user accounts
actions: Export Excel (secondary), + Add staff (primary)
toolbar: search "Name, employee no, CNIC…" | chips: All 148*, Active 141, On leave 5, Left 2 | count: Showing 1–10 of 148
cols: 110px 2fr 1.2fr 1.2fr 1fr 110px 110px 90px
head: Emp. no | Name | Department | Designation | Joined | User account | Status | Actions(R)
  - EMP-0012 (mono) (#475569) | Sister Mary Joseph / mary.j@lakeside.health (b) | Nursing | Head nurse | Mar 2019 | [Linked|ok] | [Active|ok] | {actions}
  - EMP-0048 (mono) (#475569) | Zara Iqbal / zara.i@lakeside.health (b) | Laboratory | Lab technologist | Jun 2021 | [Linked|ok] | [Active|ok] | {actions}

## E4 Petty cash expenses — claims workflow  [nav active: HR]
title: Petty Cash Expenses | subtitle: Branch petty-cash claims — draft, submit, approve, or reject
actions: This month ▾ (secondary), + New claim (primary)
layout: 1fr 360px
toolbar: search "Claim no, staff, purpose…" | chips: All 31*, Pending 4, Approved 24, Rejected 3 | count: Showing 1–10 of 31
cols: 110px 100px 1.6fr 2fr 1fr 110px 120px
head: Claim | Date | Claimed by | Purpose | Category | Amount(R) | Status
  - PC-0231 (mono) (#475569) | Today | Yousaf Ali / Housekeeping (b) | Cleaning supplies — Ward B | Supplies | $120.00 (b) | [Pending|warn]
  - PC-0230 (mono) (#475569) | Today | Zara Iqbal / Laboratory (b) | Courier — external samples | Logistics | $45.00 (b) | [Pending|warn]
panel "PC-0231 — review": Yousaf Ali · Housekeeping · submitted 08:52 · receipt attached | Purpose=Cleaning supplies — Ward B ; Category=Supplies ; Amount=$120.00 ; Budget remaining=$1,140.00(#047857) ; Attachment=receipt-0231.jpg | cta: Approve claim

## E5 HR reports  [nav active: HR]
title: HR Reports | subtitle: Staff breakdown and expense summaries
actions: 1 Oct – 8 Oct ▾ (secondary), Export Excel (secondary), Print (secondary)
stats: Headcount=148 "+3 this month" #059669 ; Attrition (12 m)=4.1% "6 leavers" #475569 ; Petty cash (month)=$1,860 "62% of budget" #b45309 ; Avg claim=$78 "24 approved" #475569
toolbar: search "Category…" | chips: Expenses*, Staff by department, Staff by role | count: 6 categories
cols: 2fr 100px 110px 110px 110px 1.6fr
head: Category | Claims(R) | Approved(R) | Rejected(R) | Amount(R) | Share of spend
  - Supplies (b) | 9 (b) | 8 (b) | 1 (b) | $640 (b) | [34%|info]
  - Medical (b) | 4 (b) | 4 (b) | 0 (b) | $520 (b) | [28%|info]

# F — Billing

## F1 Invoices  [nav active: Billing]
title: Invoices | subtitle: Visit and OPD billing — services, test fees, payments, and receipts
actions: Today ▾ (secondary), Export Excel (secondary), + New invoice (primary)
toolbar: search "Invoice no, patient, MRN…" | chips: All 98*, Paid 84, Partial 9, Unpaid 5 | count: Showing 1–10 of 98
cols: 120px 90px 2fr 1.2fr 110px 110px 110px 110px 90px
head: Invoice | Time | Patient | Doctor | Total(R) | Paid(R) | Balance(R) | Status | (R)
  - INV-30412 (mono) (#475569) | 09:24 | Sara Malik / LF-002941 · Visit V-18422 (b) | Dr. Hassan Raza | $88.00 (b) | $88.00 (b) | $0.00 (b) | [Paid|ok] | [Receipt|button]
  - INV-30411 (mono) (#475569) | 09:10 | James Okafor / LF-002940 (b) | Dr. Amina Khan | $132.00 (b) | $100.00 (b) | $32.00 (b) | [Partial|warn] | [Collect|button]

## F2 Cashier — drawer, collections, day-end  [nav active: Billing]
title: Cashier | subtitle: Open your drawer, collect cash on invoices, close at end of day
actions: Drawer: Open since 08:00 (secondary), Close drawer (warn)
stats: Opening float=$200.00 "Front Desk 1" #475569 ; Cash collected=$1,984.00 "61 receipts" #059669 ; Card / online=$2,310.00 "29 receipts" #059669 ; Expected in drawer=$2,184.00 "Float + cash" #475569
layout: 1fr 360px
toolbar: search "Invoice no or patient…" | chips: Unpaid 5*, Partial 9, My receipts 61 | count: 14 open
cols: 110px 1.6fr 1.5fr 100px 100px 100px 100px
head: Invoice | Patient | Doctor | Total(R) | Paid(R) | Balance(R) | (R)
  - INV-30411 (mono) (#475569) | James Okafor / LF-002940 (b) | Dr. Amina Khan | $132.00 (b) | $100.00 (b) | $32.00 (b) | [Collect|button]
  - INV-30409 (mono) (#475569) | Daniel Kim / LF-002937 (b) | Dr. Omar Farid | $45.00 (b) | $0.00 (b) | $45.00 (b) | [Collect|button]
panel "Collect — INV-30411": James Okafor · Balance $32.00 | Amount=$32.00 ; Method=Cash ▾ ; Tendered=$40.00 ; Change=$8.00(#047857) ; Print receipt=Yes | cta: Record payment

## F3 Billing reports — collections by cashier, day-end  [nav active: Billing]
title: Billing Reports | subtitle: Daily collection by cashier and day-end summary
actions: 8 Oct 2026 ▾ (secondary), Export Excel (secondary), Print day-end (secondary)
stats: Gross billed=$18,420 "98 invoices" #059669 ; Collected=$17,210 "93%" #059669 ; Discounts=$640 "3.5%" #b45309 ; Outstanding=$1,210 "14 invoices" #b91c1c
toolbar: search "Cashier…" | chips: By cashier*, By method, By department | count: 4 cashiers
cols: 2fr 1.2fr 100px 110px 110px 110px 110px 110px
head: Cashier | Counter | Receipts(R) | Cash(R) | Card(R) | Online(R) | Total(R) | Drawer
  - Ayesha Karim / Front Desk 1 (b) | FD-1 | 61 (b) | $1,984 (b) | $1,620 (b) | $690 (b) | $4,294 (b) | [Open|ok]
  - Saad Malik / Front Desk 2 (b) | FD-2 | 44 (b) | $1,310 (b) | $2,040 (b) | $410 (b) | $3,760 (b) | [Open|ok]

# G — Reports

## G1 Cross-module reports hub  [nav active: Reports]
title: Reports | subtitle: Visits, revenue, lab, pharmacy, IPD and HR — one place
actions: 1 Oct – 8 Oct ▾ (secondary), Export Excel (secondary), Schedule email (secondary)
stats: Visits=812 "▲ 9%" #059669 ; Revenue=$96,310 "▲ 4.8%" #059669 ; Lab orders=418 "▲ 6%" #059669 ; Pharmacy sales=$14,600 "▲ 5.2%" #059669
toolbar: search "Report name…" | chips: All*, Clinical, Finance, Operations | count: 18 reports
cols: 2fr 1.2fr 1.4fr 1fr 110px 100px
head: Report | Module | Description | Last run | Format | (R)
  - Daily visits by doctor (b) | [Clinical|info] | Visits, wait time, revenue per doctor | Today 08:00 | Excel · PDF | [Run|button]
  - Revenue by service category (b) | [Finance|warn] | Gross, discount, net by category | Today 08:00 | Excel · PDF | [Run|button]

# H — Admin — Hospital settings

## H1 Hospital profile  [nav active: Admin]
title: Hospital profile | subtitle: Identity, contact details, compliance, and branding
actions: Cancel (secondary), Save changes (primary)
form "Identity & contact": Hospital name=Lakeside Family Hospital [span 2] ; Short code=LF ; Registration no=HR-2019-04471 ; Tax ID=TX-88120034 ; Type=Private · Multi-specialty ▾ ; Phone=+1 555 0100 ; Email=info@lakeside.health ; Website=lakeside.health ; Address=14 Lakeside Drive, Northgate [1/-1] ; Logo=lakeside-logo.svg · 24 KB [span 2] ; Brand colour=#101828
aside "Branches": Main Branch=Active ; Northgate Clinic=Active ; Riverside Annex=Setting up ; Licensed modules=9 / 9 ; License valid until=31 Dec 2026 | cta: Manage branches

## H2 Localization & formats  [nav active: Admin]
title: Localization & formats | subtitle: Currency, date/time formats, language, and timezone
actions: Reset to defaults (secondary), Save changes (primary)
form "Settings": Language=English (US) ▾ ; Timezone=America/New_York (UTC−4) ▾ ; First day of week=Monday ▾ ; Currency=USD — $ ▾ ; Currency position=Before amount ▾ ; Decimal places=2 ▾ ; Date format=DD MMM YYYY → 08 Oct 2026 ▾ ; Time format=24-hour → 09:24 ▾ ; Number format=1,234.56 ▾
aside "Preview": Date=08 Oct 2026 ; Time=09:24 ; Amount=$1,234.56 ; Week starts=Monday | cta: Save changes

## H3 MRN numbering  [nav active: Admin]
title: MRN numbering | subtitle: Medical record number format used for patient registration
actions: Save changes (primary)
form "Format": Prefix=LF- ; Sequence length=6 digits ▾ ; Next number=002942 ; Per branch sequence=No — shared across branches ▾ ; Reset=Never ▾ ; Allow manual MRN=No ▾ ; Checksum=None ▾ [span 2] ; Barcode on slip=Code 128 ▾
aside "Preview": Next MRN=LF-002942 ; Example=LF-002941 · Sara Malik ; Issued (total)=2,941 | cta: Save changes

## H4 Feature settings — workflow toggles  [nav active: Admin]
title: Feature settings | subtitle: Workflow options for your hospital
actions: Save changes (primary)
toolbar: search "Setting…" | chips: All 14*, Clinical, Billing, Pharmacy, Lab | count: 14 settings
cols: 2fr 2.4fr 1fr 120px
head: Setting | Description | Module | Enabled
  - Require payment before checkup (b) | Patients must settle the registration invoice before the doctor can open a session | [Billing|warn] | [On|ok]
  - Auto-send lab orders from checkup (b) | Lab tests added in a checkup create a lab order immediately | [Laboratory|lab] | [On|ok]

## H5 Registration slip designer — controls + live preview  [nav active: Admin]
title: Registration Slip Designer | subtitle: Pick a template, then fine-tune spacing, alignment, logo, typography, and sections. Saved for your hospital and used on patient registration printouts.
actions: Reset (secondary), Test print (secondary), Save design (primary)
form "Design controls": Template=Compact A5 ▾ ; Paper=A5 portrait ▾ ; Margins=8 mm ; Logo=Left · 28 mm ; Hospital name=Bold · 14 pt ; Body font=Figtree · 10 pt ▾ ; Sections=Patient · Services · Totals · QR · Footer note [1/-1] ; Show MRN barcode=Yes ▾ ; Show doctor=Yes ▾ ; Show token number=Yes ▾ ; Footer note=Please arrive 10 minutes before your appointment. Keep this slip for pharmacy and lab. [1/-1]
aside "Live preview": Lakeside Family Hospital=LF-002941 ; Sara Malik · F · 34=Token #04 ; General consultation=$40.00 ; CBC (Urgent)=$18.00 ; Chest X-ray=$35.00 ; Net=$88.00 | cta: Test print

## H6 Medicine slip designer  [nav active: Admin]
title: Medicine Slip Designer | subtitle: Prescription template — spacing, logo, typography, medicine columns, and sections. Used on doctor checkup medicine printouts.
actions: Reset (secondary), Test print (secondary), Save design (primary)
form "Design controls": Template=Classic Rx A5 ▾ ; Paper=A5 portrait ▾ ; Margins=10 mm ; Medicine columns=Name · Dose · Frequency · Duration · Instructions [1/-1] ; Show diagnosis=Yes ▾ ; Show vitals=Yes ▾ ; Show follow-up date=Yes ▾ ; Doctor signature block=Right · with PMDC no. [span 2] ; Language=English + local ▾
aside "Live preview": Dr. Hassan Raza=Internal Medicine ; Sara Malik · LF-002941=8 Oct 2026 ; Dx=J06.9 Acute URTI ; Paracetamol 500 mg=1 tab TDS × 5 d ; Cetirizine 10 mg=1 tab HS × 5 d ; Follow-up=13 Oct 2026 | cta: Test print

# I — Admin — Platform console

## I1 Platform home (developer / super-admin)  [nav active: Admin]
title: Platform home | subtitle: All hospitals, licenses, and system health
actions: Last 30 days ▾ (secondary), + New hospital (primary)
stats: Hospitals=12 "3 trial · 9 paid" #475569 ; Active users (30 d)=1,842 "▲ 7%" #059669 ; Visits processed=38,410 "▲ 11%" #059669 ; Licenses expiring ≤ 30 d=2 "Riverside, Crescent" #b45309
toolbar: search "Hospital…" | chips: All 12*, Trial 3, Expiring 2 | count: 12 hospitals
cols: 2fr 1fr 100px 100px 1.2fr 120px 110px
head: Hospital | Plan | Branches(R) | Users(R) | License until | Status | (R)
  - Lakeside Family Hospital / lakeside.health (b) | Enterprise | 3 (b) | 148 (b) | 31 Dec 2026 | [Active|ok] | [Open|button]
  - Riverside General (b) | Standard | 1 (b) | 62 (b) | 28 Oct 2026 | [Expiring|warn] | [Open|button]

## I2 Hospitals & branches — expandable  [nav active: Admin]
title: Hospitals & Branches | subtitle: Manage tenants and their locations in one place — expand a hospital to work with its branches
actions: + New hospital (primary)
toolbar: search "Hospital or branch…" | chips: All*, Active, Suspended | count: 12 hospitals · 19 branches
cols: 30px 2fr 1.2fr 1.2fr 1fr 110px 110px 90px
head:  | Hospital / branch | Code | City | Admin | Modules | Status | Actions(R)
  - ▾ (b) | Lakeside Family Hospital / Enterprise · 3 branches (b) | LF (mono) (#475569) | Northgate | Ayesha Karim | 9 / 9 | [Active|ok] | {actions}
  -  | ↳ Main Branch (#475569) | LF-MB (mono) (#475569) | Northgate | — | 9 | [Active|ok] | {actions}

## I3 Hospital editor  [nav active: Admin]
title: Edit hospital — Lakeside Family Hospital | subtitle: Admin › Hospitals
actions: Cancel (secondary), Save hospital (primary)
form "Tenant details": Hospital name=Lakeside Family Hospital [span 2] ; Code=LF ; Plan=Enterprise ▾ ; License package=Full suite ▾ ; License valid until=31 Dec 2026 ; Primary admin=Ayesha Karim ▾ ; Max users=200 ; Max branches=5 ; Domain=lakeside.health [span 2] ; Status=Active ▾
aside "Usage": Branches=3 / 5 ; Users=148 / 200 ; Storage=12.4 GB ; Visits (30 d)=3,420 ; Created=Mar 2019 | cta: Save hospital

## I4 Hospital menus — licensed module access  [nav active: Admin]
title: Hospital menus — Lakeside Family Hospital | subtitle: Choose which modules and pages this hospital can access
actions: Apply package ▾ (secondary), Save menus (primary)
toolbar: search "Menu…" | chips: All 9 modules*, Enabled 9, Disabled 0 | count: 9 modules · 48 pages
cols: 30px 2fr 1.4fr 100px 110px 120px
head:  | Module / page | Route | Pages(R) | Licensed | Access
  - ▾ (b) | Clinical (b) | /app/clinical (mono) (#475569) | 13 (b) | [Yes|ok] | [Enabled|ok]
  -  | ↳ Patients (#475569) | /clinical/patients (mono) (#475569) | — (b) | [Yes|ok] | [Enabled|ok]

## I5 Users  [nav active: Admin]
title: Users | subtitle: Accounts, roles, and access control
actions: Export (secondary), + Invite user (primary)
toolbar: search "Name, email, role…" | chips: All 148*, Active 141, Invited 4, Disabled 3 | count: Showing 1–10 of 148
cols: 2fr 1.4fr 1.2fr 1.2fr 110px 110px 90px
head: User | Role | Branch | Last sign-in | 2FA | Status | Actions(R)
  - Ayesha Karim / ayesha.k@lakeside.health (b) | [Hospital admin|info] | All branches | Today 08:02 | [On|ok] | [Active|ok] | {actions}
  - Dr. Hassan Raza / hassan.raza@lakeside.health (b) | [Doctor|muted] | Main Branch | Today 08:40 | [On|ok] | [Active|ok] | {actions}

## I6 Roles  [nav active: Admin]
title: Roles | subtitle: System and custom permission sets
actions: + New role (primary)
toolbar: search "Role…" | chips: All 9*, System 5, Custom 4 | count: 9 roles
cols: 2fr 1fr 100px 100px 1.6fr 90px
head: Role | Type | Users(R) | Permissions(R) | Scope | Actions(R)
  - Hospital admin / Full access to hospital settings (b) | [System|info] | 2 (b) | All (b) | All branches | {actions}
  - Doctor / Checkups, prescriptions, lab orders (b) | [System|info] | 24 (b) | 38 (b) | Own branch | {actions}

## I7 Role editor — permission matrix  [nav active: Admin]
title: Edit role — Ward nurse | subtitle: Admin › Roles
actions: Cancel (secondary), Save role (primary)
toolbar: search "Permission…" | chips: All modules*, IPD, Clinical, Pharmacy | count: 14 of 96 granted
cols: 2fr 1fr 100px 100px 100px 100px 100px
head: Menu / page | Module | View | Create | Edit | Delete | Export
  - Active inpatients (b) | [IPD|muted] | [✓|ok] | [✓|ok] | [✓|ok] | [—|muted] | [✓|ok]
  - Admissions (b) | [IPD|muted] | [✓|ok] | [—|muted] | [—|muted] | [—|muted] | [—|muted]

## I8 Modules  [nav active: Admin]
title: Modules | subtitle: Platform modules and their pages
actions: Refresh registry (secondary)
toolbar: search "Module…" | chips: All 9* | count: 9 modules · 48 pages
cols: 100px 2fr 1.4fr 100px 100px 110px
head: Order | Module | Route prefix | Pages(R) | Hospitals(R) | Status
  - 1 (b) | Dashboard (b) | /app/dashboard (mono) (#475569) | 1 (b) | 12 (b) | [Active|ok]
  - 2 (b) | Clinical (b) | /app/clinical (mono) (#475569) | 13 (b) | 12 (b) | [Active|ok]

## I9 License packages  [nav active: Admin]
title: License packages | subtitle: Reusable menu license sets to apply to hospitals
actions: + New package (primary)
toolbar: search "Package…" | chips: All 4* | count: 4 packages
cols: 2fr 2fr 100px 100px 110px 90px
head: Package | Modules | Pages(R) | Hospitals(R) | Status | Actions(R)
  - Full suite / Everything (b) | Clinical · IPD · Lab · Pharmacy · HR · Billing · Reports | 48 (b) | 5 (b) | [Active|ok] | {actions}
  - Clinic / OPD only (b) | Clinical · Pharmacy · Billing | 25 (b) | 4 (b) | [Active|ok] | {actions}

## I10 Platform users  [nav active: Admin]
title: Platform users | subtitle: Developer accounts for the platform console
actions: + Add platform user (primary)
toolbar: search "Name or email…" | chips: All 5* | count: 5 users
cols: 2fr 1.2fr 1.2fr 110px 110px 90px
head: User | Role | Last sign-in | 2FA | Status | Actions(R)
  - Platform owner / owner@healtherp.dev (b) | [Super admin|bad] | Today 07:30 | [On|ok] | [Active|ok] | {actions}
  - Dev — Ahsan / ahsan@healtherp.dev (b) | [Developer|info] | Today 08:12 | [On|ok] | [Active|ok] | {actions}

## I11 Audit logs  [nav active: Admin]
title: Audit logs | subtitle: Platform activity across hospitals, users, and configuration
actions: Today ▾ (secondary), Export (secondary)
toolbar: search "User, action, entity…" | chips: All*, Config changes, Sign-ins, Deletions | count: Showing 1–10 of 1,204
cols: 140px 1.6fr 1.4fr 2fr 1.2fr 110px
head: Time | User | Action | Entity | Hospital | Result
  - 09:41:12 (mono) (#475569) | Dr. Hassan Raza (b) | checkup.save | Visit V-18422 · Sara Malik | Lakeside · Main | [OK|ok]
  - 09:30:05 (mono) (#475569) | Ayesha Karim (b) | settings.update | Features › Allergy warnings = On | Lakeside | [OK|ok]

## I12 Application configuration — branding, maintenance, login hero  [nav active: Admin]
title: Application Configuration | subtitle: Branding, maintenance mode, and login page hero images
actions: Save changes (primary)
form "Branding & login": Product name=Health ERP ; Tagline=Modern Hospital Management Software [span 2] ; Logo (light)=health-erp-logo.svg ; Logo (dark)=health-erp-logo-dark.svg ; Favicon=favicon.png ; Login hero images=3 images · rotate every 8 s [1/-1] ; Maintenance mode=Off ▾ ; Maintenance message=Shown to users during maintenance [span 2] ; Support email=support@healtherp.dev ; Release channel=Stable ▾
aside "Status": Version=v4.2.0 ; Maintenance=Off ; Login hero=3 images ; Last deployed=6 Oct 2026 | cta: Save changes

# J — Account & Auth

## J1 My profile  [nav active: Dashboard]
title: Profile | subtitle: Your account, preferences, access, and security
actions: Change password (secondary), Save changes (primary)
form "Account": Full name=Dr. Amina Khan [span 2] ; Employee no=EMP-0031 ; Email=dr.amina@lakeside.health ; Phone=+1 555 0144 ; Department=Paediatrics ; Default branch=Main Branch ▾ ; Language=English (US) ▾ ; Landing page=Doctor checkup ▾ ; Signature=amina-signature.png [span 2] ; Theme=Light ▾
aside "Access & security": Role=Doctor ; Branches=Main · Northgate ; 2FA=Enabled ; Last sign-in=Today 08:40 ; Active sessions=2 | cta: Sign out other sessions

## J5 My hospital (account/my-hospital) — read-only view for non-admins  [nav active: Dashboard]
title: My hospital | subtitle: Lakeside Family Hospital · what your account can see and do
actions: Request change (secondary)
form "Hospital & branch": Hospital=Lakeside Family Hospital [span 2] ; Code=LF ; Your branch=Main Branch ; Address=14 Lakeside Drive, Northgate [span 2] ; Phone=+1 555 0100 ; Support email=it@lakeside.health ; Hospital admin=Ayesha Karim ; Working hours=Mon–Sat · 08:00–20:00 [span 2] ; Modules you can use=Clinical · Laboratory (view) · Pharmacy (view) [1/-1]
aside "Your access": Role=Doctor ; Branches=Main · Northgate ; License valid until=31 Dec 2026 ; Slip designs=Hospital default ; Last policy update=1 Oct 2026 | cta: View permissions

## J6 Branches (admin/branches) — all branches across hospitals  [nav active: Admin]
title: Branches | subtitle: Locations under each hospital — modules, admins, and status
actions: Hospital: All ▾ (secondary), + Add branch (primary)
toolbar: search "Branch or hospital…" | chips: All 19*, Active 17, Setting up 2 | count: 19 branches
cols: 90px 2fr 1.6fr 1fr 1fr 100px 110px 90px
head: Code | Branch | Hospital | City | Branch admin | Modules(R) | Status | Actions(R)
  - LF-MB (mono) (#475569) | Main Branch / 14 Lakeside Drive (b) | Lakeside Family Hospital | Northgate | Ayesha Karim | 9 (b) | [Active|ok] | {actions}
  - LF-NC (mono) (#475569) | Northgate Clinic / 8 Hill Street (b) | Lakeside Family Hospital | Northgate | Saad Malik | 5 (b) | [Active|ok] | {actions}

## J2 Change password  [nav active: Dashboard]
title: Change Password | subtitle: Use at least 12 characters with a number and a symbol
actions: Update password (primary)
form "Password": Current password=•••••••••• [1/-1] ; New password=•••••••••••• [1/-1] ; Confirm new password=•••••••••••• [1/-1]
aside "Requirements": 12+ characters=✓ ; Number=✓ ; Symbol=✓ ; Not a previous password=✓ | cta: Update password

## J3 Forgot password (public) — same split layout as Login  [nav active: Dashboard]
title: Forgot password | subtitle: Enter your email and we will send a reset link
actions: Back to sign in (secondary), Send reset link (primary)
form "Reset your password": Email or username=dr.amina@lakeside.health [1/-1]
aside "What happens next": 1=We email a one-time link ; 2=Link is valid 30 minutes ; 3=Choose a new password | cta: Send reset link

## J4 Reset password (public)  [nav active: Dashboard]
title: Reset password | subtitle: Choose a new password for dr.amina@lakeside.health
actions: Set new password (primary)
form "New password": New password=•••••••••••• [1/-1] ; Confirm new password=•••••••••••• [1/-1]
aside "Requirements": 12+ characters=✓ ; Number=✓ ; Symbol=— | cta: Set new password
