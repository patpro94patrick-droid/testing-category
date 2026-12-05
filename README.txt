CAREER GUIDANCE SEARCH — LIVE FIREBASE VERSION

This version has demo/sample mode removed. It does not generate fake contestants or sample scores. The public leaderboard reads live Firebase data. Judges and the administrator sign in through Firebase Email/Password Authentication.

FILES
- index.html: app page and Firebase SDKs
- app.js: live Firebase app logic, login, judge scoring, admin controls
- styles.css / animations.css: visual styling and animations
- database.rules.json: role-based Realtime Database rules
- FIREBASE-ROLE-SETUP.txt: required account-role and launch instructions
- firebase-config.example.js: configuration template only

IMPORTANT: Keep your own already-completed firebase-config.js. This update package intentionally does not include a replacement firebase-config.js, so you do not accidentally overwrite your real Firebase Web App settings with placeholders. Keep firebase-config.js beside index.html in your GitHub repository.

DEPLOY
1. Keep your existing firebase-config.js containing your actual Firebase Web App config.
2. Upload/replace index.html, app.js, styles.css, animations.css, database.rules.json, and the setup/readme files in the ROOT of your GitHub repository.
3. In Firebase Authentication, confirm Email/Password is enabled and the admin + four judge users exist.
4. Follow FIREBASE-ROLE-SETUP.txt to add /roles/{UID} records for all five accounts.
5. Publish database.rules.json in Realtime Database > Rules.
6. Open your GitHub Pages URL. Test the public leaderboard, then sign in separately as admin and each judge.

ROUTES
- Public: #/
- Judge sign-in: #/judge
- Admin sign-in: #/admin

The app is not ready for event use until the five role records are created, the database rules are published, and sign-in/scoring has been tested with each account.
