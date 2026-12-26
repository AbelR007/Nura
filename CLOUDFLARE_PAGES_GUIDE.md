# Hosting Nura on Cloudflare Pages (100% Free)

**Yes — Cloudflare Pages is 100% free** for this app, includes **unlimited bandwidth**, automatic **HTTPS** (required for Android PWA installation), and **works with Private GitHub repositories** (unlike GitHub Pages free tier, which requires a Public repo).

---

## Step 1: Prepare & Push to GitHub (Private Repo Recommended)

Our `.gitignore` already excludes:
* `app/src/data/dec2026Real.local.ts` (real nurse names, GL IDs, and Dec 2026 schedule)
* `IMG_*.jpg` / `IMG_*.jpeg` (your roster photos)
* `*.local.json` (any local backup files)

So even if you push to GitHub, **none of your mom's personal/hospital data is uploaded**.

```powershell
cd d:\Projects2\DutyRoster
git init
git add .
git commit -m "Nura Ward Roster PWA"
git branch -M main
git remote add origin https://github.com/<YOUR-USERNAME>/nura-roster.git
git push -u origin main
```

---

## Step 2: Deploy on Cloudflare Pages (Free Tier)

1. Sign up / log in at [dash.cloudflare.com](https://dash.cloudflare.com) (free account, no credit card required).
2. In the left sidebar, go to **Workers & Pages** → click **Create** → select the **Pages** tab → **Connect to Git**.
3. Authorize Cloudflare to access your GitHub account and pick your `nura-roster` repository.
4. Enter these exact build settings:
   * **Production branch:** `main`
   * **Framework preset:** `Vite`
   * **Build command:** `npm run build`
   * **Build output directory:** `dist`
   * **Root directory** (under *Build settings / Path*): `app`
5. Click **Save and Deploy**.
6. In ~1 minute, Cloudflare gives you a live HTTPS URL like:
   `https://nura-roster.pages.dev`

*(Every time you `git push` updates to `main`, Cloudflare Pages automatically rebuilds and updates the live site for free.)*

---

## Step 3: Set Up Your Mom's Android Phone (1-Time)

1. **Before switching:** On your current local app, tap **Staff & Rules** (gear icon) → **Backup & Sheet** → **Download Backup (.json)**.
2. **On her Android phone:** Open `https://nura-roster.pages.dev` in **Google Chrome**.
3. Tap **⋮ (menu)** → **Add to Home screen** → **Install** (puts the teal **Nura** icon on her home screen).
4. Open the installed app → tap **Staff & Rules** → **Backup & Sheet** → **Restore Backup**, and select the `.json` file you downloaded.
5. **Done!** Every nurse, GL ID, December 2026 schedule, rule, remark, and future month is now restored identically and saved permanently in her phone's memory.
