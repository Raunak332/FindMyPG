# FindMyPG design system

The customer app uses one small, consistent set of tokens and components. Screens should compose these rather than style raw `Text`/`Pressable`.

## Direction

Calm, trustworthy, "home". A deep **pine green** carries the brand (deliberately not the purple/blue of generic SaaS), on white surfaces with warm neutrals. Colour is used sparingly: green for primary actions and brand moments, marigold only as a tiny accent on dark surfaces. Hierarchy comes from type weight and spacing, not from boxes and gradients.

## Tokens (`src/styles/theme.ts`)

| Token | Notes |
| --- | --- |
| `colors` | Semantic names (`primary`, `primaryDeep`, `primarySoft`, `text`, `textSecondary`, `border`, `success`, `danger` …). All text colours pass WCAG AA on white. |
| `typography` | Plus Jakarta Sans. `display 32`, `h1 26`, `h2 20`, `h3 17`, `body 15`, `label 14`, `small 13`, `caption 12`, `overline 11`, `price`, `priceLarge`. Weight is set through the font family, never `fontWeight` (keeps Android correct). |
| `space` | 4-pt scale: `space[1]=4 … space[16]=64`. |
| `radius` | `xs 6`, `sm 8`, `md 12` (inputs, buttons), `lg 16` (cards, images), `xl 20`, `full`. |
| `shadows` | `sm`, `md`, `lg`. Use rarely: search bar, floating buttons, desktop contact card. |
| `breakpoints` | `tablet 768`, `desktop 1024`, `wide 1280`. `useResponsive()` returns `isTablet`, `isDesktop`, `gutter` and `gridColumns` (1 → 4). |

## Components

- `ui/Text` (variant + tone), `ui/Icon` (Feather via `@expo/vector-icons`; no emoji icons)
- `ui/Button` (`primary`, `secondary`, `outline`, `ghost`, `text`, `destructive`, `inverse`; sizes `sm/md/lg`; icons; loading)
- `ui/IconButton`, `ui/Chip` (selectable filter pill), `ui/FilterChip` (removable applied filter), `ui/Badge`
- `ui/Input` (label, focus/error states, prefix like `+91`/`₹`), `ui/PhoneInput`, `ui/OTPInput` (single hidden input, SMS autofill + paste)
- `ui/Skeleton`, `ui/EmptyState` (icon, title, message, actions), `ui/ListRow` + `ListGroup`, `ui/Avatar`, `ui/PhotoPicker`, `ui/Toast` config
- `layout/ScreenContainer`, `ScreenHeader`, `AuthLayout` (shared sign-up/login/onboarding frame with step indicator and pinned CTA), `BrandMark`
- `pg/PGCard` (+ skeleton), `pg/PGGrid` (responsive results grid), `pg/amenities` (amenity → icon), `pg/contact` (call, WhatsApp, directions, share)
- `search/FilterSheet`, `search/SortSheet`

## Interaction rules

- Every pressable gets a pressed state; on web also hover and a visible focus ring (`ui/interaction.ts`).
- Loading uses skeletons shaped like the real content; empty and error states always offer a next step.
- Only show data the API actually returns (no fake ratings, gender or availability).
- Listing detail and photo viewer hide the tab bar; desktop swaps the bottom tab bar for a left rail.
