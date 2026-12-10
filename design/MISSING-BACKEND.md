# Design features with no backend support yet

These items are in the Claude Design board ("Health ERP All Screens") but were **left out of the UI** because the API has no data or endpoint for them.
Screen IDs (A1, D2, …) refer to `screens-spec-1.md` / `screens-spec-2.md`. "Suggested API" is a starting point, not a contract.

## Cross-cutting
| Feature | Where | Suggested API |
|---|---|---|
| Notifications (bell, unread count, tabs All/Clinical/Lab/Pharmacy, mark all read) | Top bar (M3) | `GET /notifications?module=&unread=`, `POST /notifications/read-all` |
| Global search (patients, MRN, invoices…) | Top bar ⌘K | `GET /search?q=` (currently just opens Patients) |
| Excel import with column mapping, preview, duplicate rules, error report | All "Import Excel" (M4) | `POST /imports/{entity}/preview` (returns columns + sample + row errors), `POST /imports/{entity}/commit`, `GET /imports/{id}/errors` |
| Excel (.xlsx) export | Many list/report pages | `GET /{entity}/export?format=xlsx&filters…` (UI exports CSV in the browser for now) |
| Server-side text search on lists | Doctors, Users, Platform users, Expenses | `?search=` parameter on the list endpoints |
| Chip counts per status/type | Invoices, Cashier, Services (OPD/IPD/Lab), others | `GET /{entity}/counts` or counts in the list response |
| Offline banner / last synced | M2 | Health/heartbeat endpoint + client queue |
| Keyboard shortcuts, theme preference | User menu (M3) | User preferences endpoint |

## Clinical
| Feature | Screen | Suggested API / field |
|---|---|---|
| Unique patients, new patients, average wait time KPIs | A1 dashboard | Add to clinical dashboard summary |
| Breakdown by doctor and by department (visits, avg wait, revenue, load) | A1 | `GET /clinical/dashboard/by-doctor`, `/by-department` |
| Token number, MRN, urgent flag, "in room / in consultation" status, rooms busy | A2 OPD queue | Fields on queue items; consultation status |
| Consultation fee per doctor | A3 Doctors | `consultationFee` on doctor |
| Doctor photo, employment type, license/PMDC no | L1 doctor dialog | Doctor fields + photo upload |
| Doctor search | A3 | `?search=` |
| Wards count per department | A4 | `wardCount` on department |
| Service type filter (OPD / IPD / Lab / Radiology), service status, import/export | A5 Services | `type` filter, `status` field, import/export endpoints |
| "Used in visits (30d)" | A6 Service editor | Usage count on service |
| Category parent, services count, status | A7 Service categories | Fields on category |
| Stock on hand, low-stock / expiring filters on catalog | A8 Medicines | Join stock summary into medicines list |
| "Per day" quantity for a dose pattern | A9 Medicine usages | `perDay` field |
| Template department, default-for-department flag, usage count (30d), print layout | A10/A11 Checkup templates | Fields on template |
| Duplicate patient detection while registering | M5 Register patient | `GET /patients/duplicates?name=&phone=` |
| Next MRN preview | M5, H3 | `GET /patients/next-mrn` |
| Patient last visit, Lab tab, Billing tab, Print card | Patients drawer (L3), K2 | Patient summary endpoint (last visit, lab orders, invoices, balance) |
| Open registration with a patient pre-selected ("New visit") | L3 | Registration page needs a `patientId` input (UI side) |

## IPD
| Feature | Screen | Suggested API / field |
|---|---|---|
| Ward floor, rate per day | B2 Wards | Fields on ward |
| Beds in cleaning state | B1 | Bed status `Cleaning` |
| Average length of stay, discharges pending clearance | B1, B5 | Add to IPD summary |
| Admit as side panel with referral info (referred from OPD, Dx, urgency), deposit, expected stay | B3 | Referral link + deposit/expected-stay fields on admission |
| Charges vs paid split per inpatient, balance | B4 | Per-admission billing summary |
| Daily IPD report table (admissions, discharges, occupancy, revenue per day), by ward / by doctor, export, print | B5 | `GET /ipd/reports/daily?from=&to=` |

## Laboratory
| Feature | Screen | Suggested API / field |
|---|---|---|
| Per-test stats (orders, avg TAT, revenue, share), by category, by doctor | C1 | `GET /lab/dashboard/tests` |
| Turnaround time (TAT) KPIs, STAT within target | C1, C3 | Timestamps per stage + summary |
| Section head on category | C2 | Field on lab category |
| Rejected samples (reason, count) and "Reject sample" action | C3, C4 | `POST /lab/orders/{id}/reject` with reason |
| Save draft results | C4 | Draft status on results |
| Analyser, sample ID | C4 | Fields on order/sample |
| Previous result + delta (% change, Worsened, New) | M6 verification | `GET /lab/patients/{id}/previous-results?parameters=` |
| Critical value notify: Log call, Notify in app | M6 | Critical-notification log endpoint |
| Release target (doctor + patient portal), verifier note | M6 | Fields on release |

## Pharmacy
| Feature | Screen | Suggested API / field |
|---|---|---|
| ~~Top sellers today (qty sold, revenue)~~ | D1 dashboard | **Done 2026-12-10** — `topSellers` on `GET /pharmacy/dashboard` |
| "Dispensing" count (Rx in progress), counters | D1, K3 | Rx status `Dispensing` |
| Hold sale / Recall held sales | D2 POS | `POST /pharmacy/sales/hold`, `GET /pharmacy/sales/held`, `POST …/{id}/recall` |
| ~~Payment method (Cash / Card / Prepaid) on sale~~ | D2, D3 | **Done 2026-12-10** — `PhrmySalePayments`: method, tendered, change, split, khata |
| ~~Cashier name on sale~~ | D3 | **Done 2026-12-10** — `cashierName` on the sale response |
| Stock take (count + variance posting) | D4 | `POST /pharmacy/stock-takes` |
| "+ Adjust stock" from page header (not per row) | D4 | Adjustment endpoint accepting any medicine |
| Supplier receipts count, amount payable | D6 | Supplier summary fields |
| Supplier import | K1 | Import endpoint |
| ~~Return medicine name, reason~~; approval workflow (Pending approval → Restocked) | D7 | **Names/reason done 2026-12-10**; approval still open |
| ~~Thermal receipt print (80 mm)~~ | M7 | **Done 2026-12-10** — shop letterhead, payment lines, cash + change, khata balance |
| Khata (credit) customers, receivables | — | **Done 2026-12-10** — `/pharmacy/customers`, statement, receipts |
| Counter shift / day close + Z-report | — | **Done 2026-12-10** — `/pharmacy/counter/*` over the platform's cash sessions |
| Pack ↔ loose conversion (buy a box, sell a tablet) | D2, D5 | **Done 2026-12-10** — `purchasePackSize` / `salePackSize` on the medicine |

## HR
| Feature | Screen | Suggested API / field |
|---|---|---|
| Department head | E1, E2 | `headStaffId` on HR department |
| On duty today, on leave, attendance % | E1 | Attendance data |
| Employee number, CNIC, designation, joined date, linked user account | E3 | Fields on staff |
| Claimant (claimed by), receipt attachment, budget remaining | E4 | Fields on expense claim + budget endpoint |
| Expense search | E4 | `?search=` |
| Attrition, headcount change | E5 | HR report summary |

## Billing
| Feature | Screen | Suggested API / field |
|---|---|---|
| Invoice status counts (Paid / Partial / Unpaid) | F1, F2 | Counts endpoint |
| "My receipts" filter for cashier | F2 | `?cashierId=me` |
| Collections by department, by method across cashiers | F3 | Billing report breakdowns |

## Reports hub
| Feature | Screen | Suggested API / field |
|---|---|---|
| Report "Last run", scheduled email, Excel + PDF formats | G1 | `GET /reports/catalog`, `POST /reports/{id}/schedule` |

## Hospital settings & account
| Feature | Screen | Suggested API / field |
|---|---|---|
| Module tag per feature setting | H4 | `module` on setting schema (UI guesses from the key now) |
| MRN checksum, per-branch sequence, reset policy, barcode type (if not already in settings) | H3 | Settings fields |
| "Request change" to hospital admin | J5 | `POST /hospital/change-requests` |
| "View permissions" for current user | J5 | `GET /me/permissions` |
| Sign out other sessions, active sessions count | J1 | `GET /me/sessions`, `DELETE /me/sessions/others` |
| 2FA status | J1, I5, I10 | 2FA fields/endpoints |
| "Not a previous password" rule; 12+ chars + symbol rules | J2, J4 | Password policy (API currently: 8+ chars, uppercase, number) |
| Branches page route | J6 | Not backend — `admin/branches` redirects to Hospitals in `app.routes.ts` |

## Platform admin
| Feature | Screen | Suggested API / field |
|---|---|---|
| KPIs beyond current summary (active users 30 d, visits processed, expiring licenses), "Last 30 days" filter | I1 | Extend platform summary with period |
| 2FA column | I5, I10 | 2FA fields |
| Users export, audit log export | I5, I11 | Export endpoints |
| Audit "Result" (OK / Failed) column | I11 | `result` on audit entry |
| Users and permission counts per role | I6 | Counts on role list |
| Hospitals using each module / package | I8, I9 | Counts on module/package list |
| Hospital storage used | I3 | Usage stats |
