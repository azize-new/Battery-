# Battery Lab 3D — Bug Fix Update

## Source inspected
The update was applied to the supplied `Battery-Lab-3D-Advanced-Updated.zip` project. The existing homepage, advanced suite, privacy page, sitemap, robots file, Google Search Console verification file, and existing image asset were retained.

## Bugs found and fixes
- **Mobile header overflow:** The live site was checked at 320px and 390px. The header action row exceeded the available width; at 320px the measured body scroll width was 448px, and at 390px the language selector was clipped. The header now uses a compact two-row mobile layout, icon-only action buttons, narrower language control, and mobile breakpoints for 320–767px.
- **Mobile navigation accessibility:** Added `aria-controls`, `aria-expanded`, stateful open/close labels, Escape-to-close, and outside-click closing. Switching to a navigation section also resets the menu's expanded state.
- **Advanced calculations not updating while typing:** Discharge, battery health, oscilloscope, and engineering calculator inputs now update their results on input/change events. Manual update buttons remain available.
- **Advanced input validation:** Added visible status messages for invalid ranges and invalid CSV export inputs.
- **Responsive graphs:** Canvas drawing now sizes to the rendered canvas width and device pixel ratio; active charts redraw after tab changes and window resizing.
- **CSV export lifecycle:** Export validates inputs and delays object-URL revocation until after the download is triggered.
- **PNG export failure handling:** Added readiness checks and error feedback rather than allowing an uncaught canvas/renderer error.
- **Accessibility/SEO:** Added label associations and live status regions in the advanced suite, plus canonical and Open Graph metadata for the advanced page.

## Validation performed
- `node --check` passed for the homepage JavaScript module and the advanced suite JavaScript.
- Static HTML checks found no duplicate element IDs on either page.
- Static checks confirmed the advanced page link, mobile-menu accessibility attributes, mobile breakpoints, Escape close handler, PNG error handling, live input bindings, CSV validation, print styles, simulation disclaimer, privacy page, robots file, sitemap, and Google verification file.
- The supplied project has no `package.json`, build script, Playwright/Vitest/Jest configuration, or existing test suite; therefore there is no project build/test command to run.
- The live deployed page was inspected before patching and the 320px/390px clipping issue was reproduced. A post-patch local browser run was blocked by the execution environment (`ERR_BLOCKED_BY_ADMINISTRATOR`), so the updated files have **not** received a full post-patch browser/interaction test at all eight requested widths.

## Not verified / remaining checks
- Re-test the patched homepage and `/advanced.html` after deployment at 320, 360, 390, 430, 768, 1024, 1366, and 1920px.
- Verify 3D drag/wire interactions, circuit solver readings, local project save/load, print dialog, CSV download, and PNG export in a normal browser.
- Confirm there are no runtime console errors with the actual deployment/CDN environment.
- This patch does not add a backend or cloud project synchronization. Projects remain stored in browser localStorage.
- BMS, discharge, health, and oscilloscope values remain educational simulations, not real measurements or certified safety controls.

## Deployment
1. Keep a backup of the currently deployed project.
2. Extract the ZIP and open the `Battery--main` folder.
3. Upload/commit the **contents** of `Battery--main` to the same repository/deployment root used by the current Cloudflare Pages/Workers deployment. Do not upload an extra nested `Battery--main/Battery--main` folder.
4. Preserve the existing Cloudflare build/output settings; no build step is required for these static HTML files.
5. Wait for the deployment to finish, then test the homepage and `https://battery.batterylab.workers.dev/advanced.html`.
6. Confirm the Google verification file, privacy page, `robots.txt`, `sitemap.xml`, and favicon still load.

The live website has not been modified by this ZIP creation. You must deploy this package for the fixes to appear publicly.
