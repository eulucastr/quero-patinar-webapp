# Quero Patinar: project scope

Last updated: 2026-12-28 (web version)

## Problem

Brazilian roller skaters have a hard time finding other people to skate with.

## Product

A free social network for skaters, with a map as its main feature. The whole interface is in Brazilian Portuguese.

- **Skates:** inline and quad.
- **Modalities:** all, including passeio/urbano, street, park, freestyle slalom, velocidade, downhill, dança, artístico, hockey, roller derby and "outra". A person can pick several, and can filter spots, events and skaters by them.
- **Region:** the map covers all of Brazil. The first spots, events and tests are in Rio de Janeiro. Nothing is locked to Rio.
- **Platforms:** web (mobile-first, works on desktop). The Expo app in `app-patins` uses the same Supabase backend.

## Groups (Comunidade)

Skater groups form around cities. A group has a name, logo, city, description and participants, and organizes events.

- Any user can create a group and join any other group, with no approval.
- Each group has a pin on the map, at a public meeting place. Groups are found on the Mapa tab and in Comunidade, which shows your groups or all groups, nearest first.
- The creator is the admin and can edit or delete the group.
- A group admin can link their events to the group; they then appear on the group page.
- Needed before public launch: reporting groups and removing members.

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

New groups, spots and events are visible right away. An admin approves or rejects them in the Moderação tab. Pending status is never shown to regular users: there is no "em análise" label anywhere outside Moderação. Rejected items are hidden from everyone except their creator and admins, and can be restored. Editing an approved item sends it back to the queue.

Admins can also edit any group, spot or event ("Editar como moderação" on the page, in the map panel or in the review screen). Only admins edit spots.

Content created by an admin is approved automatically. The map opens at the person's current location, or Rio de Janeiro if unavailable.

Admins can also delete any spot, group or event ("Apagar", with confirmation, on the edit screens and in the review screen). The images go too.

**Team roles.** There are two roles:
- **admin** moderates.
- **superadmin** also manages the team in Moderação → Equipe. A superadmin adds a person by e-mail (the account must already exist; they join as admin), removes them, promotes an admin to superadmin (with a confirmation dialog) and turns a superadmin back into an admin.

Nobody can change their own role or remove themselves, so the team can never lose its last superadmin by mistake. The migration makes the longest-serving admin the first superadmin. Everything goes through database functions that check the caller; the app can't write to the admins table directly.

## Notifications (Avisos tab)

- **About what you created:** you're notified only when an admin rejects, edits or deletes it (a deletion notice has no link, since the item no longer exists). Approvals don't notify. Several admin edits in a row become a single notification until it's read, and undoing a rejection removes its unread notification.
- **Events of your groups:** a new event linked to a group you're in notifies every member except the creator. It's on by default and can be turned off.
- **Events near you:** optional, "Até 2/5/10/25/50 km". Because the current location is never stored, the distance is measured from the CEP's point.
- Each event notifies a person once, even if they're both in the group and nearby. If the event is rejected or deleted, its notifications disappear.
- Notifications are created only by the database (triggers); the app reads them, marks them read and deletes them. The tab shows an unread count. Opening the tab marks everything as read. The app checks for new notifications every minute and when the window regains focus (no push yet).

## Features by phase

Spots and events come first because they stay useful while there are few users.

### 1. First release (MVP)

- Sign-up and profile (skates, modalities, skill level, CEP and city)
- Groups: create, join, leave (Comunidade tab)
- Map with skating spots
- Adding spots with photos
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
- Spot ratings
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
