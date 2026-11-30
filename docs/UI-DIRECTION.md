# ZaraiConnect UI direction

Mode: **Operate** (an app people use to get a job done, outdoors, on cheap phones). Product context was not captured in an interview (this pass was delegated). It is inferred from the brief and HANDOVER.md: farmers (Urdu first, some low literacy, direct sun, low-end Android, slow data), buyers (traders and mills, often on desktop web), one admin.

## What was wrong

The app was a template: one saturated green bar, white rounded cards, a 3x2 grid of rainbow circle icons, a yellow FAB, system fonts, and no sign that it is about grain or Pakistan. Nothing made the product's real promise (a fair, visible price) the centre of the screen.

## The world: the mandi rate board

Pakistani grain markets run on a painted price board and a hand-written arhti slip (parchi). Prices are what everyone reads first, in big condensed numerals, on paper that is a bit warm. We borrow that, not truck-art costume.

| Role | Token | Value | Why |
|---|---|---|---|
| Page | `paper` | `#F4F0E4` | warm bahi-khata paper, softer than white in sun |
| Surface | `slip` | `#FCFAF3` | a lighter slip on the paper; separated by a 1px rule, no shadows |
| Rule | `rule` | `#DDD5BF` | hairline |
| Ink | `ink` | `#14241A` | green-black text and dark panels (contrast on paper 14:1) |
| Muted ink | `inkSoft` | `#4F5B50` | secondary text (contrast on paper 6.3:1) |
| Field green | `field` | `#1D6A3A` | primary actions (white on it 6.4:1) |
| Canal | `canal` | `#0E2E1C` | dark hero panels, nav accents |
| Wheat | `wheat` | `#E3A71F` | the single highlight: prices on dark, the ruler marker, focus; text on it is always ink |
| Kashi blue | `kashi` | `#1F4E9E` | escrow, info, links (Multan tile blue) |
| Chilli | `chilli` | `#B3392B` | danger, disputes |
| Amber | `amber` | `#8F5600` | warnings, pending |

Only green, wheat and ink carry the brand. Blue and chilli appear only as status. No gradients, no glow, no gradient text.

## Type

- **Prices, numerals, screen titles (Latin): Big Shoulders Display** (condensed, painted-board character). Tabular by nature at display sizes.
- **Latin body and controls: Source Sans 3** (humanist, readable in sun, has tabular figures).
- **Urdu: Noto Nastaliq Urdu** for titles and the logotype, **Noto Naskh Arabic** for body and controls, because Nastaliq at 13 to 15 sp is tiring on low density screens and its tall line box clips in small controls. Urdu line height is 1.75x. Prices and phone numbers always use Latin digits in the display face.
- Scale (sp): 12 label, 14 small, 16 body, 18 title-small, 22 title, 28 headline, 40+ price display. Body never below 14. All text uses `sp` (RN default) so it follows the phone's font-size setting; no fixed-height text boxes.

## Space, shape, depth

- 4 pt grid: 4, 8, 12, 16, 20, 24, 32, 48. Screen gutter 16 (20 on wide). More space above a heading than below.
- Radius: controls 12, slips 14, chips are pills (small controls only). No other radii.
- Depth is one thing: a 1px `rule` border on `slip`. No shadows anywhere (cheaper on low-end Android, and no ghost cards). Dark panels (`canal`) are the only strong contrast surfaces.
- Touch targets 48 x 48 minimum, 8 apart. Visible focus ring (web) in kashi blue, 2px, 2px offset.

## Signature idea: the Rate Ruler

Every listing carries one question: is this price fair? A **Rate Ruler** is a horizontal rule with the AI fair range as a green band, a tick for the model's price, and a flag for the asking price (or the buyer's bid). It reads in one glance without words, and a plain-language verdict sits next to it ("Below fair range", "Fair", "Above range"). It appears on the listing card (compact), the listing detail (full), the price check result (hero) and the new-listing suggestion. The marker eases into place once (the one authored moment). It is real data from `aiPrice` and `askingPrice`, not decoration, and it is the thing nobody else in this category shows.

Supporting motifs, all geometry:
- **Crop tile**: a listing with no photo gets a crop-coloured tile with the crop name set in the display face like a sack stencil, instead of a generic leaf icon.
- **Rows to the horizon**: the welcome screen and the home panel use SVG crop rows converging on a low gold sun. It is the logo's own geometry, used once large and once as a quiet band.
- **Slip**: orders and the escrow receipt use a ledger layout (label left, tabular amount right, dashed rule) and a four-step escrow track (awaiting payment, funded, delivered, released).
- Admin dashboard is a **ledger**, not a wall of metric cards: grouped rows, tabular figures right-aligned, a held-vs-paid bar for money.

## Components (shared, in `mobile/src/components/ui.js` and siblings)

Txt, Button (filled, tonal, outline, text, danger; 52 min height), Input and Select (boxed field, 1.5px rule, focus ring), Chips (filter chips with a check mark when selected), Card, ListRow, SectionTitle, StatusPill (dot plus label, never colour alone), Badge, Stepper, RateRuler, CropTile, Icon (MaterialCommunityIcons outline set, one stroke weight, agri-specific glyphs), Screen (centres content to a readable column on wide screens), Empty and Loading and ErrorBox states.

## Motion

One authored moment: the Rate Ruler marker and band ease out into place on first show (exponential ease-out, 450 ms). Press feedback is an opacity and 0.98 scale change. Everything uses the native driver (transform and opacity only) and is skipped when the system "reduce motion" setting is on. No scroll-linked effects, blur or shadows.

## Urdu, RTL, low-end Android, wide screens

- Urdu is the default language and is checked as a full pass, not an afterthought: `Row` reverses for Urdu, icon chevrons flip, text aligns right, no fixed-width English labels.
- Fonts are bundled (no runtime download), only the weights used are loaded. No images are required for the UI to look finished (demo listings have none).
- Lists stay virtualised; no heavy per-row animation (only the first screenful fades in).
- Phone: bottom tabs. Wide web (>= 900 px): the same tabs become a left rail and content sits in a centred column up to 880 px, listings become a two-column grid.

## Out of scope

Behaviour, API calls, routes, role gating, strings meaning, and the demo seed are unchanged. New copy is limited to the ruler verdict labels (EN and UR).
