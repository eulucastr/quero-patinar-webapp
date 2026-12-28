# Quero Patinar (web): design rules

Same look as the Expo app: white and near-black, with colour coming from the map, photos and three highlights. The values live in `src/index.css` as Tailwind v4 tokens.

## Colours

| Token (Tailwind) | Value | Use |
|---|---|---|
| `spot` / `on-spot` | `#0A9396` / near-black | Spots |
| `group` / `on-group` | `#EE9B00` / near-black | Groups |
| `event` / `on-event` | `#AE2012` / white | Events |
| `primary` / `on-primary` | near-black (inverted in dark mode) | General actions and the tab bar |
| `accent` / `on-accent` | light grey | Secondary actions, filled inputs |
| `fg`, `muted`, `background`, `surface`, `border`, `danger`, `success` | light and dark values | Text and surfaces |

- Highlights mark what something is: pins, chips, buttons and tags. Never for general actions.
- Use highlights as fills or rings, not as text colour: orange on white is unreadable.
- Never rely on colour alone: each type also has its icon or label.
- Red is also the colour of events, so errors and destructive actions need clear wording.
- Dark mode uses the `.dark` class on `<html>`. People choose Claro, Escuro or Sistema (default) in Perfil.

## Rules

- **Font:** Inter (`@fontsource-variable/inter`). Text styles are `text-title`, `text-subtitle`, `text-body` and `text-label`; they already set the weight.
- **Logo:** `<Logo />`, a skate wheel whose rim is split into the spot, group and event colours (vector; the hub follows the text colour). Where the logo appears, don't add the three brand dots next to it: the wheel already carries the colours.
- **Icons:** Ionicons only, through `<Icon icon={…} />` with icons imported from `ionicons/icons`.
- **Shapes:** very rounded (`rounded-md` 16px, `rounded-lg` 28px, `rounded-full`), `shadow-float` on anything floating. Spacing uses the Tailwind scale (1 = 4px, 2 = 8px, 4 = 16px, 6 = 24px, 8 = 32px).
- **Components:** use `src/components/ui` before creating new ones. For links that look like buttons, use `buttonClass()`.
- **Navigation:** `AppNav`. On phones, the floating tab bar with a **+** button (only on tab pages, like the app). From `lg` (1024px), a floating dark side rail with labels and a **Criar** button, on every page; content is offset with `lg:pl-sidebar`. Tab pages use `TabPage` (leaves room for the bar with `pb-tab`, big left-aligned title on desktop), stacked pages use `StackPage` (back button on top).
- **Map:** full screen. On phones, search and filters on top and details sliding up from the bottom; on desktop, all of them in a panel next to the rail, plus zoom buttons (mouse only). When something is chosen, the map moves only if the pin would be hidden behind a panel. Controls floating over the map use `elevated` chips and, in dark mode, the lighter `accent` surface with a faint ring.
- **Filters with many options** (modality, distance) are a `ChipSelect`: a chip that opens a floating card on tablet and desktop, or a bottom sheet on phones, with radio pills. The selected chip takes the colour of the section (spot, group or event).
- **Pins and groups of pins:** each pin has a small distance label under its tip (from the current location, or the CEP), outside the layout so the tip stays on the exact point. From zoom 12 outwards, nearby pins merge into a round bubble with the count and a ring split into the spot, group and event colours in proportion (like the logo wheel). Tapping it zooms in until it splits. The selected pin is never grouped. Items at the same point (within about 1 m) can't be split by zooming, so they show as the same bubble at any zoom. Tapping it opens a list ("N itens neste lugar") to pick one.
- **Avisos:** a bell tab with a red count badge (the event colour). Each notification is a card with an icon in the colour of what it's about, the text, the time ("há 5 min") and a button to delete it. Unread ones have a red dot during the visit in which they're first seen.
- **Map headers:** profile (the city), group and event pages open with a still map (`MapHeader`), with the avatar, logo or date overlapping it. The map credits stay behind an ⓘ in the top right, as on the main map; the drawing itself is hidden from screen readers.
- **Map filter chips** wrap onto a second line when they don't fit; a chip is never cut off.
- **Location picker:** the pin stays in the centre while the map is dragged. The top card also searches by address or CEP. It searches only on Enter or the button (Nominatim doesn't allow search-as-you-type). One result moves the map straight there; several show a list to choose from.
- **Lists and forms:** types are marked with `Tag` (icon + label); inputs are filled with `accent`; buttons that delete use the `danger` variant with an icon and a clear label.
- **Width:** mobile first. Forms and reading stay narrow (`width="narrow"`, `max-w-xl`); lists use a grid (`width="wide"`); the map stays full-bleed.
- **Dialogs:** `Dialog` (bottom sheet on phones, centred on wide screens) and `useDialogs()` for alerts and confirmations, never `window.alert`.

## Feedback and states

- **Toasts** (`useToast`) confirm what happened after saving, joining, deleting or moderating, and carry **Desfazer** when an action can be undone. Errors that don't need a decision are toasts too; `useDialogs()` is for confirmations and explanations.
- **Status is always visible:** pending items show an **Em análise** tag; rejected ones say who can still see them.
- **Loading:** lists and pages show skeletons (`Skeleton`, `CardListSkeleton`) with the shape of the content, not just a spinner.
- **Empty states** point to the next step (e.g. "Encontrar no mapa"); the map offers **Ver o mais próximo** when nothing is in view.

## Accessibility and devices

- Touch targets are at least 44px on touch screens (`pointer-coarse:` variants).
- Text inputs use 16px on phones: smaller text makes iPhone Safari zoom into the page.
- Everything works with the keyboard: map pins are buttons, search is a combobox (arrows, Enter, Esc), Esc closes the map details.
- Hover states only where a mouse exists (Tailwind's `hover:` already checks that); `prefers-reduced-motion` turns animations off.
- The app can be installed on the home screen (`manifest.webmanifest`, icons in `public/`).

