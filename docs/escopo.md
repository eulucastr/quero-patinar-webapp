# Quero Patinar: project scope

Last updated: 2026-12-28 (web version)

## Problem

Brazilian roller skaters have a hard time finding other people to skate with.

## Product

A free social network for skaters, with a map as its main feature. The whole interface is in Brazilian Portuguese.

- **Skates:** inline and quad.
- **Modalities:** all, including passeio/urbano, street, park, freestyle slalom, velocidade, downhill, dança, artístico, hockey, roller derby and "outra". A person can pick several, and can filter places, events and skaters by them. The list lives in the database (`public.modalities`) and superadmins edit it in the app (see the team section).
- **Region:** the map covers all of Brazil. The first places, events and tests are in Rio de Janeiro. Nothing is locked to Rio.
- **Platforms:** web (mobile-first, works on desktop). The Expo app in `app-patins` uses the same Supabase backend.

## Visitors (not signed in)

The app is open for browsing without an account, read-only:

- **Open:** the map and its pins, the Lugares, Comunidade and Eventos tabs (without the personal filters: Favoritos, Meus grupos, Eu vou), and the pages of places, groups, events and people (profiles without WhatsApp).
- **Asks to sign in:** anything that acts: favouriting, joining a group, "Eu vou", creating (buttons, the map's hold/right-click/Criar), plus Avisos, Perfil, the forms and moderation. Acting shows a short "Entre para continuar" dialog saying what the person was trying to do; "Entrar ou criar conta" goes to sign-in and, afterwards, back to the same page. The sign-in page has "Explorar sem entrar".
- **In the database:** visitors (`anon`) can only read the public content (places, groups, events, who participates/attends/favourited, public profile fields, modalities), never rejected items, and can't write anything. Birth dates, CEPs, home points, WhatsApp numbers, notifications and the moderation team stay closed; a database test pins the exact list.

## Groups (Comunidade)

Skater groups form around cities. A group has a name, logo, city, description and participants, and organizes events.

- Any user can create a group and join any other group, with no approval.
- Each group has a pin on the map, at a public meeting place. Groups are found on the Mapa tab and in Comunidade, which shows your groups or all groups, nearest first.
- The creator is the admin and can edit or delete the group.
- A group admin can link their events to the group; they then appear on the group page.
- Needed before public launch: reporting groups and removing members.

## People (profiles)

Every person has a profile others can open at `/perfil/:username` (the link people share). There is no people directory yet: profiles are reached from the participants of a group, who's going to an event, who favourited a place, or a shared link. Visitors who aren't signed in can open profiles too (without the WhatsApp button); signing in from there returns to the same profile.

- A profile shows the photo (optional; initials without one), name, @username, bio, level, skates, city and modalities, and a block with tabs for the person's groups, events (going and went) and places (favourited or added), with the count of each.
- Age and gender are never shown to anyone (the birth date is only used for the 18+ rule), and neither are the CEP and home point. The app no longer asks for gender (saving a profile clears any left from before) and the "show my age/gender" switches are gone; the columns stay only because the older mobile app still writes them.
- **WhatsApp (optional):** the number is private unless the person turns on "Mostrar meu WhatsApp no perfil"; then signed-in people see a "Conversar no WhatsApp" button (wa.me link). The number is only handed out by a database function that checks the switch and that the caller is signed in.
- Your own Perfil tab is the same view (how others see you) plus Editar perfil, theme and Sair, and a "Compartilhar perfil" button.

## Places (Lugares)

Places to skate (formerly called "picos"; "lugares" is the more accessible name). A place has a name, point on the map, modalities, an optional photo and description. In the code and database they keep the English name `spot` (table `spots`, bucket `spot-photos`).

- Any user can add a place, on the map or in the Lugares tab. Only admins edit places (the creator is notified).
- A place needs only a name and a location. Photo, modalities, attributes and description are optional (profiles and events still need at least one modality).
- **Attributes:** besides modalities, a place can have attributes, all optional. The person creating the place picks them, and admins can change them later.
  - **Starting attributes:**
    - lists: Tipo de piso, Inclinação, Iluminação;
    - yes/no: Bebedouro, Banheiro, Estacionamento.
  - **Yes/no attributes** show only when the place has them.
  - **Lists** allow more than one option.
  - **Admins manage the attributes** in Moderação → Atributos dos lugares:
    - add an attribute (yes/no, or a list with options);
    - rename, reorder and remove attributes;
    - add, rename, reorder and remove a list's options (a list always keeps at least one).
  - **Removing** takes the attribute off every place; there's no undo.
  - **Where they show:** on the place page, as tags next to the modalities.
- The Lugares tab opens on all places, with your favourites on top and then nearest first (a Favoritos chip shows only those), with a distance filter. Each place has its own page (`/lugar/$id`): map, photo, description, modalities, distance, directions, "Ver no mapa" and the favourite button.
- Anyone can favourite a place (on the list, the place page or the map panel). Favourites are visible to signed-in people: the place page shows "N pessoas favoritaram" (tapping opens the list of those people) and each profile lists the person's places. A rejected place can't be favourited, and existing favourites of it disappear until it's restored.
- The profile's "Lugares" number counts the places a person favourited or added (not rejected), each place once.

## Events

- Any user can create an event: name, day, start time, optional end time (3 hours if not set; an end time before the start means past midnight), meeting point on the map, city, modalities and description.
- Only the admin of a group (its creator) can link an event to that group. The form lists only the person's own groups, and the database enforces the rule.
- The creator is automatically going, and is the only one who can edit or delete the event. Anyone can confirm ("Eu vou") or withdraw until the event ends.
- Events appear in the Eventos tab (grouped by day, with an "Eu vou" filter), on the map (Eventos filter, modality filter) and on the group page. If the group is deleted, the event stays, without a group.

## Location and distances

- **CEP is required** when completing the profile. The city is filled in from the CEP and can't be typed by hand. Profiles created before this rule are sent to complete the profile again.
- The CEP and its approximate point (rounded to about 100 m) are private: only the person can read them.
- Comunidade and Eventos show each item's distance and can filter by radius ("Até 2/5/10/25/50 km"). Distances always use the device's current location. If the person doesn't allow it, or it fails, they use the CEP's point, and the page says which one is in use.
- The current location is used only on screen and is never sent to the server.

## Moderation

New groups, places and events are visible right away. An admin approves or rejects them in the Moderação tab. Pending status is never shown to regular users: there is no "em análise" label anywhere outside Moderação. Rejected items are hidden from everyone except their creator and admins, and can be restored. Editing an approved item sends it back to the queue.

Admins can also edit any group, place or event ("Editar como moderação" on the page, in the map panel or in the review screen). Only admins edit places.

Content created by an admin is approved automatically. The map opens at the person's current location, or Rio de Janeiro if unavailable.

Admins can also delete any place, group or event ("Apagar", with confirmation, on the edit screens and in the review screen). The images go too.

Images: admins can add, replace, re-crop and remove place photos and group logos (the file goes to the creator's folder, so the creator can still replace it later). Profile photos are the person's own: admins can only remove them ("Remover foto" on the profile, with confirmation), and the person gets a notice.

**Team roles.** There are two roles:
- **admin** moderates.
- **superadmin** also manages the team in Moderação → Equipe. A superadmin adds a person by e-mail (the account must already exist; they join as admin), removes them, promotes an admin to superadmin (with a confirmation dialog) and turns a superadmin back into an admin.
- **superadmin** also edits the list of modalities in Moderação → Modalidades: add, rename, reorder (up/down) and archive or restore. Archiving removes a modality from every choice and filter, but profiles, places and events that already have it keep it (it still shows with its name, and saving them again works); at least one must stay active. What's stored on items is a fixed value (`danca`), so renaming never touches them. Only database functions that check for superadmin change the list; a trigger makes sure items only get modalities from it.

Nobody can change their own role or remove themselves, so the team can never lose its last superadmin by mistake. The migration makes the longest-serving admin the first superadmin. Everything goes through database functions that check the caller; the app can't write to the admins table directly.

## Notifications (Avisos tab)

- **About what you created:** you're notified only when an admin rejects, edits or deletes it (a deletion notice has no link, since the item no longer exists). Approvals don't notify. Several admin edits in a row become a single notification until it's read, and undoing a rejection removes its unread notification.
- **Your profile photo:** when an admin removes it, you're told so, with a link to Editar perfil.
- **Events of your groups:** a new event linked to a group you're in notifies every member except the creator. It's on by default and can be turned off.
- **Events near you:** optional, "Até 2/5/10/25/50 km". Because the current location is never stored, the distance is measured from the CEP's point.
- Each event notifies a person once, even if they're both in the group and nearby. If the event is rejected or deleted, its notifications disappear.
- Notifications are created only by the database (triggers); the app reads them, marks them read and deletes them. The tab shows an unread count. Opening the tab marks everything as read. The app doesn't poll. It checks the unread count when it opens, on every switch between tabs and when the browser tab regains focus. The list loads when Avisos opens (no push yet).

## Features by phase

Places and events come first because they stay useful while there are few users.

### 1. First release (MVP)

- Sign-up and profile (skates, modalities, skill level, CEP and city)
- Groups: create, join, leave (Comunidade tab)
- Map with skating places
- Adding places with photos
- Events with "Eu vou" (RSVP) and a share link
- Report, block and account deletion

### 2. Connection

- Skaters on the map
- "Estou patinando agora" check-in that expires
- Connection requests
- 1:1 chat
- Push notifications

### 3. Community

- Photo feed, likes and comments
- Place ratings
- Group chats
- Group moderation

## Safety and privacy rules

- Never show anyone's exact or home position.
- Visibility on the map is opt-in and shows an approximate area.
- Follow the LGPD (Brazil's data protection law).
- Users can report and block, and can delete their account.

## Technologies

| Part | Choice |
|---|---|
| App | React 19 + TypeScript, Vite, React Compiler |
| Styling | Tailwind CSS v4 (tokens in `src/index.css`) |
| Routing / data | TanStack Router (file routes) and TanStack Query |
| Backend | Supabase: Auth, Postgres, Storage (same project and migrations as the Expo app) |
| Map | MapLibre GL via `react-map-gl`, OpenFreeMap tiles (free, no key) |
| Geocoding | Nominatim (OpenStreetMap); replace with a paid provider if traffic grows |
| Local development | Postgres + `local-supabase` (see README) |

## Costs

The app is free to users, so running costs fall on the project:

- Supabase paid plan at launch (the free plan has limited storage and pauses inactive projects)
- Static hosting for the web app (free tiers are usually enough at first)
- A domain
- App store costs (Apple, Google Play, EAS) apply only to the Expo app

## Open points

- Minimum age for users
- Whether "Quero Patinar" is free in the app stores, as a domain and as a trademark
