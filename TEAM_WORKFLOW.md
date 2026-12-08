# Team Git Workflow (2–3 Developers Parallel Work)

Repository: `https://github.com/Aadarsh2021/Gifting-app`

## 1. Branch Structure (Important!)
- **`main`** — Production / Sir Demo ready code (Direct push BLOCKED via Branch Protection).
- **`dev`** — Team integration branch (saare features pehle `dev` mein merge honge).
- **`feat/<name>-<feature>`** — Har developer apna alag feature branch banayega:
  - Dev 1: `feat/livekit-voice-room` (Voice seats, LiveKit audio, 3-strike moderation)
  - Dev 2: `feat/gifts-pk-minigame` (GiftTray, Lottie/SVGA animations, 1v1 PK, Greedy game)
  - Dev 3: `feat/wallet-upi-auth` (Auth OTP, Wallet, 75% Split, Instant UPI, VIP/Levels)

---

## 2. Daily Workflow for Every Team Member

### First-Time Setup
```bash
git clone https://github.com/Aadarsh2021/Gifting-app.git
cd Gifting-app
git checkout dev
```

### Starting a New Feature
```bash
git checkout dev
git pull origin dev
git checkout -b feat/yourname-feature-name
```

### Saving & Pushing Your Work
```bash
git add .
git commit -m "feat: add gift combo animation queue"
git push -u origin feat/yourname-feature-name
```
Uske baad GitHub par **Pull Request (PR)** open karein: `feat/yourname-feature-name` -> `dev`.

---

## 3. GitHub Settings (Admin Ko Ek Baar Karna Hai)
1. **Settings -> Collaborators:** Apne 2–3 team members ko invite karein.
2. **Settings -> Branches -> Add branch protection rule:**
   - Branch name pattern: `main` (aur ek rule `dev` ke liye)
   - Tick **"Require a pull request before merging"** (1 approval)
   - Tick **"Require status checks to pass before merging"** (`mobile-typecheck`, `backend-build`)
   - Isse koi bhi galti se `main` ya `dev` par broken code push nahi kar payega!
