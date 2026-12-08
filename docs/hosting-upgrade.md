# Hosting upgrade checklist (before the first paying institute)

Today Notenix runs on free tiers: Render web service `notenix-eu` (free plan, `backend/render.yaml`),
a Neon Postgres database (free), Vercel for the frontend, and a GitHub Action
(`.github/workflows/keep-warm.yml`) pinging `/health` every 10 minutes so Render doesn't put the backend to sleep.

That's fine for Beyond Tutors' own students. It isn't safe for an institute that puts 30 students
into a mock at 9:00 on a Saturday. Do these in order. Check each provider's pricing page for the current
price; plans change.

## 1. Render backend: move off the free plan (most important)
- [ ] Render dashboard → `notenix-eu` → Settings → Instance type → the first paid plan (Starter) or above.
      A paid service doesn't sleep, so there's no 30–60 s cold start on the first request and no monthly hours cap.
- [ ] Change `plan: free` to the same plan in `backend/render.yaml` so the file matches the dashboard.
- [ ] Keep it at **one instance**. Don't turn on autoscaling or extra uvicorn workers yet. The backend runs
      its email and clean-up loops inside the web process (`main.py` → `lifespan`), and the sign-in lock
      (`services/login_guard.py`) is held in memory. With two copies, parents would get every
      KS3/SAT/exam email twice and the lock would be split between them. Move both out first if you ever need to scale.
- [ ] Afterwards, disable the keep-warm workflow (GitHub → Actions → "Keep backend warm" → Disable).
      Leave the file in place in case you ever drop back to free.

## 2. Neon database: paid plan + backups
- [ ] Neon console → Billing → the first paid plan (Launch). The free plan's monthly compute allowance ran out
      before (see the keep-warm comment); with institutes using it during the day it will run out again, and then
      the database stops.
- [ ] Turn on point-in-time restore at the longest history the plan allows (at least 7 days). This is your
      backup: an institute deleted by mistake (`DELETE /platform/orgs/{id}`) can only come back this way.
- [ ] Choose the region closest to the Render region (both EU) if it isn't already. Every request crosses
      that gap, and `database.py` deliberately avoids extra round trips.
- [ ] Optional: leave "suspend compute after 5 min idle" on. `database.py` recycles connections every
      4 minutes for exactly this, and it saves money overnight.
- [ ] Do one practice restore to a new branch so you know the steps before you need them.

## 3. Vercel frontend
- [ ] The Hobby (free) plan is for non-commercial use only. Once institutes pay, move the project to Pro.
- [ ] Check `BACKEND_URL` still points at the Render service after any rename.

## 4. Know when it breaks
- [ ] Add an uptime monitor (e.g. UptimeRobot or Better Stack, free tiers are enough) on
      `https://notenix-eu.onrender.com/ping`: `/ping` touches the database, so it catches a Neon outage
      that `/health` would miss. Check every 5 minutes; with Neon paid, the extra wake-ups are fine.
      Alerts to your phone and the support inbox.
- [ ] Render → service → Notifications: email on failed deploys.

## 5. Secrets and access (one-off check)
- [ ] `SECRET_KEY` on Render is long and random (not the `dev-secret-change-me` default in `config.py`).
      Changing it signs everyone out, so do it once, at a quiet time, if it's weak.
- [ ] `SUPER_ADMIN_EMAILS` is set to your owner account only, and that account has a strong unique password.
- [ ] Two-factor login is on for Render, Neon, Vercel, GitHub and the email provider (Resend/Brevo).
- [ ] Is the GitHub repo public? The keep-warm comment says so. The code has no secrets in it (payment details
      come from Render settings), but an institute's IT person may ask. Consider making it private now that
      it's a B2B product. Then disabling the keep-warm workflow (step 1) also stops it using Actions minutes.

## 6. Email volume
- [ ] Check the Resend/Brevo plan's daily send limit against: (students across all institutes) × (welcome +
      weekly progress + marking notices). Adding a 200-student institute in one CSV upload sends a burst.

## After the upgrade
- [ ] Sign in as an institute student, start and submit a test, and confirm the first request is quick with no cold start.
- [ ] Note the monthly total of all four bills. That's the floor for what an institute plan must cover.
