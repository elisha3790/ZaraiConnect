# UI redesign handover (UI only)

Date: 2026-11-28. Scope: restyle of the whole `mobile/` app. No behaviour, API call, route, role gating or backend change. Nothing is committed or deployed.

## What changed

The app was a stock green template (green bar, white cards, rainbow icon grid, yellow FAB, system fonts). It is now a "mandi rate board" look: warm paper, ink-green, one wheat-gold highlight, condensed painted-board numerals, and one signature element, the **Rate Ruler**. Full rationale, palette, type scale and rules: [docs/UI-DIRECTION.md](docs/UI-DIRECTION.md).

- **Rate Ruler** (`mobile/src/components/RateRuler.js`): shows the AI fair-price range as a band, the model price as a tick and the asking price or bid as a marker, with a plain verdict (below / fair / above range). It is on the listing card, listing detail, the bid box (live as the buyer types), the fair-price result and the new-listing suggestion. It only appears when the listing has an `aiPrice` (the ML service must have been running when the listing was created or seeded).
- **Theme and kit:** `mobile/src/theme.js` (tokens, fonts, type roles, legacy aliases kept), `mobile/src/components/ui.js` (Txt, Button, Input, Select, Chips, Segmented, Card, ListRow, Group, LedgerRow, Price, Badge, StatusBadge, Stamp, Stepper, Empty, SkeletonList, Reveal, Screen/useColumn, Icon), plus `RateRuler`, `CropTile`, `Mark` (logo and crop-rows SVG), `LangSwitch`, `PhotoSlot`, `nav.js` (header, bell, tab icons), `src/webStyles.js` (web selection, focus ring, scrollbars).
- **Every screen restyled:** welcome, login and registration, home (farmer, buyer, admin), market, my listings, listing detail and bidding, new listing, orders and bids, order detail (escrow slip, 4-step track, timeline, dispute), map/nearby list, weather and advisories, fair price, disease detection and history, KisaanAwaaz (mic in the header, sheet restyled), profile, notifications, admin dashboard, users, orders.
- **Wide screens (web, >= 900 px):** tabs become a left rail, content sits in a centred column (max 880), market is two columns.
- **Urdu/RTL:** Nastaliq for big titles, Naskh for body, rows reversed, chevrons flipped, Latin digits kept for prices and phone numbers, Latin letters inside Urdu fall back to Source Sans on web. Checked in a browser at 360, 390 and 430.
- **Icons and metadata:** new app icon, adaptive icon, favicon and splash icon drawn from the same mark (`mobile/assets/mark.svg` is the source); `app.json` theme colours updated.
- **Copy:** 11 new strings in `src/i18n.js` (EN and UR) for the ruler verdicts, escrow step names and "Search". Nothing else was reworded.

Header: `AppHeader` in `mobile/src/components/nav.js` is a custom header built on `Row`, so Urdu mirrors it (back arrow and title on the right, mic and bell on the left).

## Dependencies added (`mobile/package.json`)

`@expo-google-fonts/big-shoulders-display`, `@expo-google-fonts/source-sans-3`, `@expo-google-fonts/noto-naskh-arabic`, `@expo-google-fonts/noto-nastaliq-urdu` (fonts are bundled, no runtime download) and `react-native-svg` (installed with `expo install`). Run `npm install` in `mobile/`.

## How to run

```powershell
cd "D:\projectss\hamid fyp\mobile"
npm install
npx expo start --web
```

Backend: `cd backend; npm start` (in-memory MongoDB, demo logins in README). For the Rate Ruler and the price screen also start the ML service (`start-dev.bat` does all three). Demo logins unchanged (OTP shows on the login screen).

## Screenshots

`docs/ui-review/` (headless Chromium against the web build, real backend and ML service, demo bids and one escrow order created through the API):

- `contact-phone-en.png`, `contact-phone-ur.png`, `contact-wide-en.png`, `contact-states.png`: contact sheets of everything.
- `phone-390-en/`, `phone-390-ur/`, `wide-1280-en/`: every screen. `phone-360-en/`, `phone-430-en/`: key screens at the other phone widths.
- `states/`: bid with live ruler, select modal, voice sheet, price result, listing suggestion, registration form, keyboard focus ring.
- `before-sheet-phone-390.png`: the old UI for comparison.

## Checks run

- `npx expo lint` clean. Backend and ML tests not touched or re-run (no backend changes).
- Impeccable detector over `mobile/src`: no findings.
- audit-ai-design-slop pass on the rendered screens. Fixed: a duplicated Weather entry on home (the weather panel already links there), the crop name printed twice on the photo-less listing hero, the welcome sun hidden behind its panel, an RTL text-input overflow, weather range bars reversed in Urdu, small 11 px text.
- Automated overflow and console-error check on every screen at 360 px in English and Urdu: none.

The skills `design-taste-frontend` and `ui-ux-pro-max` were not used (the first is website-oriented; the direction here came from the product and the impeccable and audit skills). `critique-visual-hierarchy` was applied by inspecting the screenshots, not run as a separate pass.

## Open items

1. **Not verified on a real Android phone or emulator.** All evidence is the web build. Check on a low-end device: Nastaliq title line height (clipping), the `tabBarVariant: 'material'` left rail only applies on web widths, `react-native-maps` callout text, font load time on first launch.
2. **Voice button moved into the header** (next to the bell, every signed-in screen) so it can no longer sit on top of prices, rows or fields. The sheet and its behaviour are unchanged; `openVoice()` in `VoiceAssistant.js` opens it. The floating button is gone, so the bottom 120 px reserve on scrollable screens is now just breathing room.
3. **Disease result states** (verdict, confidence bar, treatment) were not captured because the disease model is not trained; the layout is reviewed from code only.
4. **Chips scroll left to right in Urdu** (same as before); full RTL chip order would need a different scroller.
5. `@expo-google-fonts/big-shoulders-display` prints a deprecation notice (the font moved to a newer package name). It works; switch to `@expo-google-fonts/big-shoulders` when convenient.
6. Native map pins and circle use the new green but the Google map style itself is untouched.
7. The web build on Vercel was redeployed on 29 Nov 2026 with this UI (https://zaraiconnect.vercel.app). It still needs the backend reachable through `start-share.bat`.
