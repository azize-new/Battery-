Battery Lab 3D — Bug Fix Update
================================

This package preserves the existing Battery Lab 3D project and applies a
responsive header/navigation fix, advanced-suite live calculations and
validation, responsive canvas sizing, and safer PNG/CSV export handling.

DEPLOY
1. Back up the current repository/deployment.
2. Extract this ZIP.
3. Upload the CONTENTS of the Battery--main folder to the same deployment root
   used by the existing Cloudflare Pages/Workers project.
4. Keep the existing Cloudflare build/output settings; these pages are static
   HTML and do not require a package build step.
5. Wait for deployment, then test:
   - https://battery.batterylab.workers.dev/
   - https://battery.batterylab.workers.dev/advanced.html

TEST STATUS
- Homepage module and advanced-suite JavaScript passed Node syntax checks.
- Static HTML checks found no duplicate IDs and confirmed key files/handlers.
- No package.json, build script, or configured automated test suite exists.
- A post-patch browser run was blocked in the build environment. See
  UPDATE_NOTES.md for the exact scope and remaining manual tests.

IMPORTANT
- This ZIP does not itself update the live website.
- Saved projects remain in browser localStorage; there is no cloud sync.
- BMS, discharge, battery health, and oscilloscope tools are educational
  simulations, not hardware measurement or certified battery safety controls.
- Keep the existing Google verification file, AdSense metadata, privacy page,
  robots.txt, sitemap.xml, and favicon when deploying.


New module: Smart Battery Pack Designer 3D. See SMART_PACK_DESIGNER_NOTES.md for features, assumptions, limitations, tests, and deployment instructions. Open smart-pack-designer.html or use the new homepage sidebar link.


Final repair pass:
- Smart Pack Designer now renders on demand instead of continuously while idle.
- Local project save/load handles unavailable storage and malformed project data.
- Smart Pack Designer has a semantic H1 and completed social/crawler metadata.
- See REPAIR_REPORT.md for test evidence and browser-level verification limits.
