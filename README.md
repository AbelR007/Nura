# Nura — Clinical Ward Duty Roster

**Nura** is a free, open-source, mobile-first Progressive Web App (PWA) built for nurse managers and ward in-charges to plan monthly shift rosters, handle sudden mid-month leaves, and export print-ready schedules from an Android phone or desktop.

---

## Key Features

* **Auto-Roster Generator:** Builds a balanced monthly roster respecting shift timings (`M`, `E`, `N`, `G`), experience-tier skill mix (`>5Y`, `3–5Y`, `1–3Y`, `0–1Y`), consecutive Night blocks (`4–5` nights), mandatory recovery Offs, forbidden transitions (e.g. `N → M`), Sunday/Night fairness rotation, and **month-to-month carry-over** from the previous month's ending days.
* **Dynamic Repair Mode:** When a nurse takes sudden leave (`SL`, `A`, `PL`, etc.) mid-month, Nura suggests minimal-disruption cover options (**Option B**: call from Off + auto-suggest Comp-Off; **Option C**: swap from a shift with surplus) without scrambling the rest of the month.
* **Plain-English Roster Check:** Explains any staffing or rest rule issues in simple language with **"Do Solution"** (1-tap fix or jump to day) and **"Ignore (Reviewed)"** controls.
* **Mobile-First + Full Sheet View:** Fast thumb-friendly **Daily View** and **Per-Nurse View** on Android, plus a zoomable **Full Sheet View** matching standard hospital paper layouts.
* **1-Tap Exports:** Downloads formatted **Excel (`.xlsx`)** and **A4 Landscape PDF / Print** sheets with customizable organization/unit headers and `Prepared By / Approved By` blocks.
* **100% Private & Offline-First:** All staff lists, rules, and rosters are stored locally on the user's device (`IndexedDB` + `localStorage` redundancy) with manual **JSON Backup & Restore**.

---

## Tech Stack

* **Frontend:** React, TypeScript, Vite, Tailwind CSS, Lucide Icons
* **Typography:** `Outfit` (headings), `IBM Plex Sans` (UI), `IBM Plex Mono` (dates & shift codes)
* **Exports & PWA:** `exceljs`, `vite-plugin-pwa` (Workbox offline caching)
* **Testing:** `vitest`

---

## Local Development & Testing

```bash
cd app
npm install
npx vitest run    # Run unit & integration tests
npm run dev       # Start local dev server (use --host for mobile testing on LAN)
npm run build     # Build production PWA into app/dist
```

---

## Hosting

Nura is a static PWA with zero backend requirements. You can host it for free on:
* **GitHub Pages** (workflow included at `.github/workflows/deploy.yml`)
* **Cloudflare Pages** (see `CLOUDFLARE_PAGES_GUIDE.md`)
