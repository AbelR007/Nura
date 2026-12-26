# PICU Nurses Duty Roster — Hosting & Mom's Daily Phone Guide

This guide explains how to host the app **100% free on GitHub Pages**, what it looks like live, and how your mom can use it every day on her **Android phone**.

---

## 1. How to Host Live on GitHub Pages (100% Free)

We already configured `base: './'` in `app/vite.config.ts` and added an automatic GitHub Actions workflow at `.github/workflows/deploy.yml`.

### Steps:
1. **Create a GitHub repository** (e.g., `picu-duty-roster`) on [github.com](https://github.com) (can be **Public** for free GitHub Pages, or Private if you have GitHub Pro).
   > **Note on Privacy:** Even if the repository is Public, **none of your mom's future edits or saved rosters are uploaded to GitHub**. Only the app code lives on GitHub; all roster data stays **inside her phone's memory**. (If you want the repo completely private and still free, you can use **Cloudflare Pages** or **Vercel** free tier with a private GitHub repo!)
2. **Push this folder (`d:\Projects2\DutyRoster`) to GitHub**:
   ```powershell
   cd d:\Projects2\DutyRoster
   git init
   git add .
   git commit -m "Initial PICU Duty Roster PWA"
   git branch -M main
   git remote add origin https://github.com/<YOUR-USERNAME>/picu-duty-roster.git
   git push -u origin main
   ```
3. **Enable GitHub Pages**:
   * Open your repo on GitHub → **Settings** → **Pages**.
   * Under **Build and deployment → Source**, select **GitHub Actions**.
4. Wait ~1 minute for the **Deploy PICU Duty Roster to GitHub Pages** action to finish.
5. Your live URL will be:
   `https://<YOUR-USERNAME>.github.io/picu-duty-roster/`

---

## 2. What It Looks Like on GitHub Pages & on Her Android Phone

### Installing on Her Android Phone (1-Time Setup)
1. Open the live URL in **Google Chrome** on her Android phone.
2. Tap the **⋮ (3 dots)** menu in the top-right → tap **Add to Home screen** → **Install**.
3. A teal **PICU Roster** icon appears on her home screen—just like a normal app from the Play Store, with no browser address bar!

### Daily Experience for Her (Designed for a 56-Year-Old User)
* **Persistent Phone Memory:** Every tap saves automatically to her phone's `IndexedDB` (with `navigator.storage.persist()` enabled) + `localStorage` backup. Closing the app, restarting the phone, or losing internet **will not erase her data**.
* **Works Offline:** Once opened once, the PWA works even in hospital areas with weak signal.
* **Three Simple Tabs at the Bottom:**
  1. **Daily View (Default):** Shows one day at a time (`Morning`, `Evening`, `Night`, `Gen`, `Off`, `Leave` counts at the top) with large, easy-to-tap nurse rows.
  2. **Per Nurse:** Pick a nurse to see her whole 31-day calendar, monthly totals (`M/E/N/G/Off/Sun O`), and edit `Remarks`.
  3. **Full Sheet:** The exact **Fortis Escorts HEART INSTITUTE — NURSES DUTY ROSTER** table matching her paper sheet.

---

## 3. Her Monthly & Daily Workflow

### Making January 2027 (or Any New Month)
1. Tap **`>`** next to `December - 2026` at the top to switch to **`January - 2027`**.
2. Tap **Holidays** → tap **`+ Day 1 (New Year's Day)`** and **`+ Day 26 (Republic Day)`** (or add any custom holiday day).
3. Tap **Make Roster** (amber button).
   * The app automatically checks **December 27–31** so nurses like **Ramdimpuii** (who ended December on 5 Night shifts) start January 1 with **Off (`O`)**, and nurses with ongoing Night blocks finish them cleanly before getting their **Off**.
4. Tap **Check** (top right) to see any plain-English warnings with **"How to fix?"** and 1-tap **Fix** buttons.

### Handling Sudden Leave Mid-Month
1. In **Daily View**, tap the nurse who called in sick.
2. Tap **Sudden Leave?** at the bottom.
3. Choose `SL` (or `A` / `PL`), and the app suggests **Option B** (call someone from `O` + auto-suggest a `CO` Comp-Off day) or **Option C** (swap from a shift with extra staff). Tap **Apply**.

### Exporting Excel & PDF on Her Phone
* **Excel (`.xlsx`):** Tap **Excel** at the top → downloads `Fortis_PICU_DutyRoster_2027_01.xlsx` to her phone's Downloads folder, ready to open in Excel/Sheets or share on WhatsApp.
* **PDF / Print:** Tap **PDF / Print** → switches to the exact Fortis Escorts A4 Landscape sheet and opens Android's Print dialog where she can choose **Save as PDF** (for WhatsApp) or print directly.

### Backing Up to Google Drive (Optional Safety Net)
* Tap **Staff & Rules** (gear icon) → **Backup & Sheet** → **Download Backup (.json)** and save it to her Google Drive once a month.
