# K — Empty states — CRUD screens with no records

## K1 First use — no records yet  [nav active: Clinical]
title: Suppliers | subtitle: Pharmacy vendors for purchases and goods receipts
actions: + Add supplier (primary)
toolbar: search "Supplier…" | chips: All 0* | count: 0 suppliers
cols: 2fr 1.4fr 1.2fr 110px 110px 110px 90px
head: Supplier | Contact | Phone | Receipts(R) | Payable(R) | Status | Actions(R)
EMPTY: "No suppliers yet" — Add your first supplier to start recording purchases and goods receipts. You can also import a list from Excel. | buttons: Import Excel / + Add supplier (primary)

## K2 Search / filter returned nothing  [nav active: Clinical]
title: Patients | subtitle: Register and manage patient records · 2,941 total
actions: Export Excel (secondary), Import Excel (secondary), + New patient (primary)
toolbar: search "zakaria 0199" | chips: All 2,941, Active*, Inactive, Gender: Male ▾* | count: 0 of 2,941 match
cols: 130px 2fr 90px 150px 130px 110px 110px
head: Number | Name | Gender | Date of birth | Last visit | Status | Actions(R)
EMPTY: "No patients match “zakaria 0199”" — Check the spelling or MRN, or remove a filter. If this is a new patient, you can register them now. | buttons: Clear filters / + New patient (primary)

## K3 Queue cleared — nothing pending  [nav active: Pharmacy]
title: Rx queue | subtitle: Prescriptions from doctor checkups waiting to be dispensed
actions: Walk-in sale (secondary)
stats: Waiting=0 "Queue clear" #059669 ; Dispensing=0 "Counters idle" #475569 ; Dispensed today=88 "Avg 6 min per Rx" #059669 ; Low stock=3 "Below reorder level" #b91c1c
toolbar: search "Search patient or MRN" | chips: Waiting 0*, Dispensing 0, Done 88 | count: Live · updated 11:02
cols: 2fr 120px 1.4fr 70px 90px 110px
head: Patient | MRN | Checkup | Lines | Waiting | 
EMPTY: "All caught up" — No prescriptions are waiting. New ones from doctor checkups will appear here automatically. | buttons: View dispensed today / Walk-in sale (primary)

# A — Clinical

## A1 Clinical dashboard — OPD overview  [nav active: Clinical]
title: Clinical Dashboard | subtitle: OPD overview for the last 7 days
actions: Last 7 days ▾ (secondary), + New registration (primary)
stats: Visits=812 "▲ 9% vs prior week" #059669 ; Unique patients=640 "71 new" #059669 ; Avg wait=14 min "▼ 3 min" #059669 ; Revenue=$96,310 "▲ 4.8%" #059669
toolbar: search "Search doctor…" | chips: By doctor*, By department, By service | count: 12 doctors
cols: 2fr 1.2fr 100px 100px 120px 1.4fr
head: Doctor | Department | Visits(R) | Avg wait(R) | Revenue(R) | Load
  - Dr. Hassan Raza / Consultant (b) | Internal Medicine | 186 (b) | 11 min (b) | $18,400 (b) | [High|warn]
  - Dr. Amina Khan / Consultant (b) | Paediatrics | 164 (b) | 9 min (b) | $14,920 (b) | [Normal|ok]

## A2 Doctor checkup — OPD queue (before opening a session)  [nav active: Clinical]
title: Doctor Checkup (OPD Patients) | subtitle: Patients assigned OPD services
actions: Today ▾ (secondary), My patients (secondary), Refresh (primary)
stats: Waiting=9 "Oldest 24 min" #b45309 ; In consultation=3 "3 rooms busy" #475569 ; Done today=41 "Avg 12 min" #059669 ; Urgent=2 "Flagged by registration" #b91c1c
toolbar: search "Patient, MRN or token…" | chips: Waiting 9*, In room 3, Done 41 | count: Showing 9
cols: 70px 2fr 120px 1.3fr 1.2fr 110px 120px 120px
head: Token | Patient | MRN | Service | Doctor | Waiting | Status | (R)
  - #04 (b) | Sara Malik / F · 34 · O+ (b) | LF-002941 (mono) (#475569) | General consultation | Dr. Hassan Raza | 4 min (#475569) | [Urgent lab|warn] | [Open session|button]
  - #05 (b) | Li Chen / F · 28 (b) | LF-002939 (mono) (#475569) | Follow-up | Dr. Hassan Raza | 18 min (#b91c1c) | [Waiting|muted] | [Open session|button]

## A3 Doctors  [nav active: Clinical]
title: Doctors | subtitle: Clinical staff linked to departments
actions: Export (secondary), + Add doctor (primary)
toolbar: search "Name, department, specialty…" | chips: All 24*, Active 22, On leave 2 | count: Showing 1–10 of 24
cols: 2fr 1.3fr 1.2fr 1fr 110px 110px 90px
head: Doctor | Department | Specialty | Schedule | Fee(R) | Status | Actions(R)
  - Dr. Hassan Raza / hassan.raza@lakeside.health (b) | Internal Medicine | Consultant | Mon–Fri · 9–2 | $40 (b) | [Active|ok] | {actions}
  - Dr. Amina Khan / amina.khan@lakeside.health (b) | Paediatrics | Consultant | Mon–Sat · 10–4 | $35 (b) | [Active|ok] | {actions}

## A4 Clinical departments  [nav active: Clinical]
title: Clinical Departments | subtitle: Wards, beds, and department codes
actions: + Add department (primary)
toolbar: search "Department name or code…" | chips: All 9*, With IPD wards 4 | count: 9 departments
cols: 100px 2fr 1fr 100px 100px 120px 90px
head: Code | Department | Head | Doctors(R) | Wards(R) | Status | Actions(R)
  - MED (mono) (#475569) | Internal Medicine / OPD + IPD (b) | Dr. Hassan Raza | 6 (b) | 2 (b) | [Active|ok] | {actions}
  - PAED (mono) (#475569) | Paediatrics / OPD + IPD (b) | Dr. Amina Khan | 4 (b) | 1 (b) | [Active|ok] | {actions}

## A5 Services catalog  [nav active: Clinical]
title: Clinical Services | subtitle: OPD, IPD, and other billable services
actions: Import Excel (secondary), Export (secondary), + New service (primary)
toolbar: search "Service name or code…" | chips: All 86*, OPD, IPD, Lab, Radiology | count: Showing 1–10 of 86
cols: 110px 2fr 1.2fr 1fr 100px 110px 90px
head: Code | Service | Category | Type | Price(R) | Status | Actions(R)
  - SVC-001 (mono) (#475569) | General consultation (b) | Consultation | OPD | $40.00 (b) | [Active|ok] | {actions}
  - SVC-014 (mono) (#475569) | Specialist consultation (b) | Consultation | OPD | $55.00 (b) | [Active|ok] | {actions}

## A6 Service editor (new / edit) — form + pricing aside  [nav active: Clinical]
title: Edit service — Complete blood count | subtitle: Clinical › Services › LAB-CBC
actions: Cancel (secondary), Save service (primary)
form "Service details": Service name=Complete blood count [span 2] ; Code=LAB-CBC ; Category=Haematology ▾ ; Type=Lab test ▾ ; Department=Laboratory ▾ ; Base price=18.00 ; Tax=None ▾ ; Default doctor=Optional ▾ ; Description=Full blood count with differential; fasting not required. [1/-1] ; Lab parameters=18 parameters configured — Hb, WBC, RBC, Platelets, MCV… [1/-1]
aside "Pricing & status": Status=Active ; Price=$18.00 ; Linked lab test=Yes ; Used in visits (30d)=412 ; Last edited=Yesterday · Admin | cta: Save service

## A7 Service categories  [nav active: Clinical]
title: Service Categories | subtitle: Group services for catalog and pricing
actions: + Add category (primary)
toolbar: search "Category…" | chips: All 11* | count: 11 categories
cols: 100px 2fr 1fr 100px 110px 90px
head: Code | Category | Parent | Services(R) | Status | Actions(R)
  - CONS (mono) (#475569) | Consultation (b) | — | 6 (b) | [Active|ok] | {actions}
  - HAEM (mono) (#475569) | Haematology (b) | Laboratory | 14 (b) | [Active|ok] | {actions}

## A8 Medicines catalog  [nav active: Clinical]
title: Medicines | subtitle: Catalog for prescribing and inventory
actions: Import Excel (secondary), + Add medicine (primary)
toolbar: search "Name, generic, barcode…" | chips: All 412*, Low stock 3, Expiring 7 | count: Showing 1–10 of 412
cols: 2fr 1.4fr 110px 1fr 100px 100px 110px 90px
head: Medicine | Generic | Form | Manufacturer | MRP(R) | Stock(R) | Status | Actions(R)
  - Paracetamol 500 mg / PCM-500 (b) | Paracetamol | Tablet | GSK | $0.12 (b) | 1,240 (b) | [In stock|ok] | {actions}
  - Amoxicillin 500 mg / AMX-500 (b) | Amoxicillin | Capsule | Abbott | $0.40 (b) | 480 (b) | [In stock|ok] | {actions}

## A9 Medicine usages (dose patterns)  [nav active: Clinical]
title: Medicine Usage | subtitle: Dose patterns used when prescribing
actions: + Add usage (primary)
toolbar: search "Usage…" | chips: All 18* | count: 18 patterns
cols: 140px 2fr 1.2fr 100px 110px 90px
head: Code | Usage | Meaning | Per day(R) | Status | Actions(R)
  - OD (mono) (#475569) | Once daily (b) | 1-0-0 | 1 (b) | [Active|ok] | {actions}
  - BD (mono) (#475569) | Twice daily (b) | 1-0-1 | 2 (b) | [Active|ok] | {actions}

## A10 Checkup templates  [nav active: Clinical]
title: Checkup Templates | subtitle: Form templates for doctor checkups
actions: + New template (primary)
toolbar: search "Template…" | chips: All 6*, Default 1 | count: 6 templates
cols: 2fr 1.3fr 100px 1fr 110px 110px 90px
head: Template | Department | Fields(R) | Updated | Default | Status | Actions(R)
  - General OPD / Complaint, exam, diagnosis, follow-up (b) | All | 8 (b) | 2 Oct 2026 | [Default|info] | [Active|ok] | {actions}
  - Paediatric visit / Growth, vaccination, feeding (b) | Paediatrics | 12 (b) | 28 Sep 2026 | — | [Active|ok] | {actions}

## A11 Checkup template editor — fields + preview  [nav active: Clinical]
title: Edit template — Paediatric visit | subtitle: Clinical › Checkup templates
actions: Preview (secondary), Cancel (secondary), Save template (primary)
form "Template fields (drag to reorder)": Template name=Paediatric visit [span 2] ; Department=Paediatrics ▾ ; Field 1 · Chief complaint=Text · required ; Field 2 · Weight (kg)=Number · required ; Field 3 · Height (cm)=Number ; Field 4 · Head circumference=Number ; Field 5 · Vaccination status=Select · Up to date / Due / Unknown ; Field 6 · Feeding=Select · Breast / Formula / Mixed / Solids ; Field 7 · Development milestones=Checklist · 6 items [span 2] ; Field 8 · Diagnosis=ICD-10 lookup · required ; + Add field=Text · Number · Select · Checklist · Date · ICD-10 [1/-1]
aside "Template settings": Status=Active ; Default for department=Yes ; Fields=12 (3 required) ; Used in checkups (30d)=164 ; Print layout=Prescription slip A5 | cta: Save template

# B — IPD

## B1 IPD dashboard  [nav active: IPD]
title: IPD Dashboard | subtitle: Inpatient overview for this branch
actions: Today ▾ (secondary), + New admission (primary)
stats: Occupancy=37 / 48 "77% · 9 available" #475569 ; Admissions today=6 "2 from OPD referral" #059669 ; Discharges today=4 "1 pending clearance" #b45309 ; Avg length of stay=3.8 days "▼ 0.4 vs last month" #059669
toolbar: search "Ward…" | chips: By ward*, By department | count: 5 wards
cols: 2fr 1.2fr 100px 100px 100px 100px 1.4fr
head: Ward | Department | Beds(R) | Occupied(R) | Available(R) | Cleaning(R) | Occupancy
  - Ward A — General Medicine / Ground floor (b) | Internal Medicine | 12 (b) | 10 (b) | 1 (b) | 1 (b) | [83%|warn]
  - Ward B — Surgical / 1st floor (b) | Surgery | 8 (b) | 7 (b) | 0 (b) | 1 (b) | [88%|warn]

## B2 Wards  [nav active: IPD]
title: IPD Wards | subtitle: Ward units under clinical departments
actions: All departments ▾ (secondary), + Add ward (primary)
toolbar: search "Ward name…" | chips: All 5* | count: 5 wards
cols: 90px 2fr 1.3fr 1fr 100px 110px 110px 90px
head: Code | Ward | Department | Floor | Beds(R) | Rate / day(R) | Status | Actions(R)
  - WA (mono) (#475569) | Ward A — General Medicine (b) | Internal Medicine | Ground | 12 (b) | $60 (b) | [Active|ok] | {actions}
  - WB (mono) (#475569) | Ward B — Surgical (b) | Surgery | 1st | 8 (b) | $75 (b) | [Active|ok] | {actions}

## B3 Admissions desk — list + admit panel  [nav active: IPD]
title: IPD Admissions | subtitle: Admission desk — admit patients to wards and beds
actions: Status: All ▾ (secondary), + Admit patient (primary)
layout: 1fr 360px
toolbar: search "Patient, MRN, admission no…" | chips: Admitted 37*, Pending 2, Discharged 128 | count: Showing 1–10 of 167
cols: 110px 2fr 1.4fr 110px 110px 110px 110px
head: Adm. no | Patient | Ward / bed | Admitted | Doctor | Status | (R)
  - ADM-1042 (mono) (#475569) | Ahmed Yusuf / M · 58 · LF-002811 (b) | Ward A · A-01 | 5 Oct | Dr. Raza | [Admitted|ok] | [Open|button]
  - ADM-1041 (mono) (#475569) | Omar Farouk / M · 71 · LF-002790 (b) | Ward A · A-05 | 5 Oct | Dr. Raza | [Critical|bad] | [Open|button]
panel "Admit — Sara Malik": Referred from OPD by Dr. Hassan Raza · Dx J06.9 · Urgent | Department=Internal Medicine ▾ ; Ward=Ward A — General ▾ ; Bed=A-03 (available) ▾ ; Attending doctor=Dr. Hassan Raza ▾ ; Deposit=$200.00 ; Expected stay=3 days | cta: Confirm admission

## B4 Active inpatients — charges, rounds, transfer, discharge  [nav active: IPD]
title: Active Inpatients | subtitle: Charge, rounds, transfer, and discharge
actions: Refresh (secondary), Print census (secondary)
layout: 1fr 360px
toolbar: search "Patient or bed…" | chips: All 37*, Critical 3, Discharge today 4 | count: 37 inpatients
cols: 80px 2fr 1.2fr 80px 110px 110px 110px 100px
head: Bed | Patient | Doctor | Day(R) | Charges(R) | Paid(R) | Status | (R)
  - A-01 (mono) (#475569) | Ahmed Yusuf / Pneumonia · ADM-1042 (b) | Dr. Raza | 3 (b) | $640 (b) | $400 (b) | [Stable|ok] | [Round|button]
  - A-05 (mono) (#475569) | Omar Farouk / Sepsis · ADM-1041 (b) | Dr. Raza | 3 (b) | $1,820 (b) | $1,000 (b) | [Critical|bad] | [Round|button]
panel "Zainab Ali — discharge": A-10 · Day 8 · Dr. Omar Farid · all charges settled | Bed charges (8 d)=$480.00 ; Procedures=$1,900.00 ; Medicines=$380.00 ; Lab & imaging=$200.00 ; Total=$2,960.00 ; Balance=$0.00(#047857) | cta: Discharge & print summary

## B5 IPD reports  [nav active: IPD]
title: IPD Reports | subtitle: Admissions, discharges, and occupancy
actions: 1 Oct – 8 Oct ▾ (secondary), Export Excel (secondary), Print (secondary)
stats: Admissions=48 "Period total" #475569 ; Discharges=44 "2 LAMA · 1 referred" #475569 ; Avg occupancy=74% "Peak 88% on 5 Oct" #b45309 ; Avg LOS=3.8 days "▼ 0.4" #059669
toolbar: search "Date…" | chips: Daily*, By ward, By doctor | count: 8 days
cols: 140px 1fr 1fr 1fr 1fr 1fr 1.6fr
head: Date | Admissions(R) | Discharges(R) | Occupied(R) | Occupancy(R) | Revenue(R) | Trend
  - Thu 8 Oct (b) | 6 (b) | 4 (b) | 37 (b) | 77% (b) | $4,210 (b) | [▲|ok]
  - Wed 7 Oct (b) | 7 (b) | 5 (b) | 35 (b) | 73% (b) | $4,980 (b) | [▲|ok]

# C — Laboratory

## C1 Lab dashboard  [nav active: Laboratory]
title: Lab Dashboard | subtitle: Test services and workload — last 7 days
actions: Last 7 days ▾ (secondary), Open worklist (primary)
stats: Orders=418 "▲ 6%" #059669 ; Pending=23 "5 STAT" #b45309 ; Avg TAT=1h 40m "▼ 12 min" #059669 ; Revenue=$9,870 "▲ 3.1%" #059669
toolbar: search "Test…" | chips: Top tests*, By category, By doctor | count: 42 tests
cols: 2fr 1.3fr 100px 100px 110px 1.4fr
head: Test | Category | Orders(R) | Avg TAT(R) | Revenue(R) | Share
  - Complete blood count / LAB-CBC (b) | Haematology | 142 (b) | 55 min (b) | $2,556 (b) | [34%|info]
  - Blood glucose (fasting) / LAB-FBS (b) | Chemistry | 96 (b) | 40 min (b) | $768 (b) | [23%|info]

## C2 Lab categories  [nav active: Laboratory]
title: Lab Categories | subtitle: Organize tests into groups (Hematology, Chemistry, etc.)
actions: + Add category (primary)
toolbar: search "Category…" | chips: All 7* | count: 7 categories
cols: 100px 2fr 1.4fr 100px 110px 90px
head: Code | Category | Section head | Tests(R) | Status | Actions(R)
  - HAEM (mono) (#475569) | Haematology (b) | Zara Iqbal | 14 (b) | [Active|ok] | {actions}
  - CHEM (mono) (#475569) | Clinical chemistry (b) | Bilal Ahmed | 22 (b) | [Active|ok] | {actions}

## C3 Lab reports — pending / completed / daily volume  [nav active: Laboratory]
title: Lab Reports | subtitle: Pending, completed, daily volume
actions: 1 Oct – 8 Oct ▾ (secondary), Export Excel (secondary), Print (secondary)
stats: Completed=395 "94.5% of orders" #059669 ; Pending=23 "Oldest 2h 10m" #b45309 ; STAT within target=91% "Target ≤ 30 min" #475569 ; Rejected samples=4 "Haemolysed 3 · Clotted 1" #b91c1c
toolbar: search "Order, patient…" | chips: Pending*, Completed, Daily volume | count: 23 pending
cols: 110px 2fr 1.6fr 1.2fr 100px 120px 130px
head: Order | Patient | Tests | Ordered by | Priority | Pending for(R) | Stage
  - LO-5120 (mono) (#475569) | Li Chen / LF-002939 (b) | Troponin I, ECG | Dr. Hassan Raza | [STAT|bad] | 11 min (b) | [In progress|info]
  - LO-5119 (mono) (#475569) | Sara Malik / LF-002941 (b) | CBC | Dr. Hassan Raza | [Urgent|warn] | 18 min (b) | [Collected|muted]

## C4 Result entry — from worklist row  [nav active: Laboratory]
title: Enter results — LO-5119 · CBC | subtitle: Sara Malik · LF-002941 · F · 34 · Collected 09:30 by Zara Iqbal
actions: Reject sample (secondary), Save draft (secondary), Save & send for verification (primary)
form "Complete blood count — 18 parameters": Haemoglobin (g/dL)=12.8 ; WBC (×10⁹/L)=11.4 ↑ ; RBC (×10¹²/L)=4.6 ; Haematocrit (%)=38.5 ; MCV (fL)=84 ; MCH (pg)=28 ; MCHC (g/dL)=33 ; Platelets (×10⁹/L)=245 ; Neutrophils (%)=72 ↑ ; Lymphocytes (%)=21 ; Monocytes (%)=5 ; Eosinophils (%)=2 ; Comments=Mild neutrophilic leucocytosis, consistent with acute infection. [1/-1]
aside "Order": Priority=Urgent ; Ordered by=Dr. Hassan Raza ; Sample=EDTA · LO-5119-1 ; Analyser=Sysmex XN-550 ; Reference ranges=Adult female ; Flags=2 high | cta: Send for verification

# D — Pharmacy

## D1 Pharmacy dashboard  [nav active: Pharmacy]
title: Pharmacy Dashboard | subtitle: Sales, stock health, and queue — today
actions: Today ▾ (secondary), Open Rx queue (primary)
stats: Sales today=$2,140 "88 Rx · 14 walk-in" #059669 ; Rx waiting=9 "Oldest 18 min" #b45309 ; Low stock=3 "Below reorder level" #b91c1c ; Expiring ≤ 90 d=7 "$1,120 at cost" #b45309
toolbar: search "Medicine…" | chips: Top sellers*, Low stock, Expiring | count: Top 5 today
cols: 2fr 1.2fr 100px 100px 110px 1.4fr
head: Medicine | Form | Qty sold(R) | On hand(R) | Revenue(R) | Stock health
  - Paracetamol 500 mg (b) | Tablet | 640 (b) | 1,240 (b) | $76.80 (b) | [Healthy|ok]
  - Amoxicillin 500 mg (b) | Capsule | 210 (b) | 480 (b) | $84.00 (b) | [Healthy|ok]

## D2 Dispense / POS — catalog + cart  [nav active: Pharmacy]
title: Dispense / POS | subtitle: Tap a medicine to add it to the cart. Stock is taken from the earliest-expiring batch.
actions: Hold sale (secondary), Recall held (2) (secondary)
layout: 1fr 400px
toolbar: search "Scan barcode or type name…" | chips: All*, Analgesics, Antibiotics, Antihistamines, GI | count: 412 items
cols: 2fr 100px 110px 100px 100px 90px
head: Medicine | Form | Nearest expiry | On hand(R) | Price(R) | (R)
  - Paracetamol 500 mg / Batch PC-2291 (b) | Tablet | 03/2028 | 1,240 (b) | $0.12 (b) | [+ Add|button]
  - Amoxicillin 500 mg / Batch AM-118 (b) | Capsule | 11/2027 | 480 (b) | $0.40 (b) | [+ Add|button]
panel "Cart — walk-in": Customer: Walk-in · Counter 2 · Tahir Baig | Paracetamol 500 mg × 20=$2.40 ; Cetirizine 10 mg × 10=$0.80 ; ORS sachet × 4=$0.60 ; Subtotal=$3.80 ; Discount=$0.00 ; Total=$3.80(#101828) | cta: Take payment · Cash

## D3 Sales history  [nav active: Pharmacy]
title: Sales History | subtitle: Completed pharmacy sales
actions: Today ▾ (secondary), Export Excel (secondary)
toolbar: search "Sale no / patient…" | chips: All 102*, Rx 88, Walk-in 14, Returned 2 | count: Showing 1–10 of 102
cols: 120px 90px 2fr 1fr 80px 110px 110px 110px 80px
head: Sale no | Time | Customer | Cashier | Lines(R) | Amount(R) | Payment | Type | (R)
  - PS-20418 (mono) (#475569) | 09:48 | Sara Malik / LF-002941 (b) | Tahir Baig | 2 (b) | $7.40 (b) | [Prepaid|muted] | [Rx|info] | [Receipt|button]
  - PS-20417 (mono) (#475569) | 09:41 | Walk-in (b) | Tahir Baig | 3 (b) | $3.80 (b) | [Cash|ok] | [Walk-in|muted] | [Receipt|button]

## D4 Stock — on-hand by medicine with batches  [nav active: Pharmacy]
title: Stock | subtitle: On-hand quantity by medicine (branch stock)
actions: Stock take (secondary), Export Excel (secondary), + Adjust stock (primary)
toolbar: search "Medicine or batch…" | chips: All 412*, Low 3, Expiring 7, Zero 5 | count: Showing 1–10 of 412
cols: 2fr 100px 110px 110px 100px 100px 110px 110px
head: Medicine | Form | Batches | Nearest expiry | On hand(R) | Reorder(R) | Value(R) | Status
  - Paracetamol 500 mg / PCM-500 (b) | Tablet | 3 | 03/2028 | 1,240 (b) | 300 (b) | $99 (b) | [OK|ok]
  - Omeprazole 20 mg / OMP-20 (b) | Capsule | 1 | 01/2027 | 36 (b) | 100 (b) | $7 (b) | [Low|warn]

## D5 Stock purchases — receipt entry + recent receipts  [nav active: Pharmacy]
title: Stock Purchases | subtitle: Enter supplier deliveries here to add medicines into stock. Recent receipts appear on the right.
actions: Cancel (secondary), Post receipt (primary)
form "Goods receipt — GRN-0912": Supplier=MedSupply Co. ▾ ; Invoice no=MS-55821 ; Invoice date=7 Oct 2026 ; Line 1 · Medicine=Paracetamol 500 mg [span 2] ; Batch / Expiry / Qty / Cost=PC-2301 · 03/2028 · 1,000 · $0.08 ; Line 2 · Medicine=Omeprazole 20 mg [span 2] ; Batch / Expiry / Qty / Cost=OM-81 · 05/2028 · 500 · $0.18 ; + Add line=Scan or search medicine… [1/-1]
aside "Receipt totals": Lines=2 ; Units=1,500 ; Subtotal=$170.00 ; Tax=$0.00 ; Total=$170.00 | cta: Post receipt to stock
toolbar: search "Recent receipts…" | chips: This month* | count: 9 receipts
cols: 110px 110px 2fr 1.2fr 80px 110px 110px
head: GRN | Date | Supplier | Invoice | Lines(R) | Total(R) | Status
  - GRN-0911 (mono) (#475569) | 6 Oct | MedSupply Co. (b) | MS-55790 (mono) (#475569) | 6 (b) | $1,240.00 (b) | [Posted|ok]
  - GRN-0910 (mono) (#475569) | 3 Oct | PharmaLink Ltd. (b) | PL-2201 (mono) (#475569) | 3 (b) | $860.00 (b) | [Posted|ok]

## D6 Suppliers  [nav active: Pharmacy]
title: Suppliers | subtitle: Pharmacy vendors for purchases and goods receipts
actions: + Add supplier (primary)
toolbar: search "Supplier…" | chips: All 8* | count: 8 suppliers
cols: 2fr 1.4fr 1.2fr 110px 110px 110px 90px
head: Supplier | Contact | Phone | Receipts(R) | Payable(R) | Status | Actions(R)
  - MedSupply Co. / medsupply.com (b) | Imran Qureshi | +1 555 0301 | 42 (b) | $1,240 (b) | [Active|ok] | {actions}
  - PharmaLink Ltd. (b) | Nadia Rehman | +1 555 0322 | 28 (b) | $0 (b) | [Active|ok] | {actions}

## D7 Returns  [nav active: Pharmacy]
title: Returns | subtitle: Return sold medicines to stock
actions: + New return (primary)
toolbar: search "Return no / sale no…" | chips: All 14*, Pending approval 1 | count: 14 returns
cols: 110px 110px 110px 2fr 1fr 80px 110px 120px
head: Return no | Date | Sale no | Medicine | Reason | Qty(R) | Refund(R) | Status
  - RT-0088 (mono) (#475569) | Today | PS-20414 (mono) (#475569) | Insulin glargine 100 IU (b) | Wrong item | 1 (b) | $24.00 (b) | [Pending approval|warn]
  - RT-0087 (mono) (#475569) | 6 Oct | PS-20390 (mono) (#475569) | Amoxicillin 500 mg (b) | Patient declined | 10 (b) | $4.00 (b) | [Restocked|ok]
