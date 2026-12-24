# Phase 4: status (24 December 2026)

## Built
App layout and sidebar, Go to screen (Ctrl+K), first-run setup, start-up password enforced in the main process,
recovery code, change password, settings, backups (manual, daily, on close, two folders, rotation, restore with
safety copy, integrity check).

## Differs from the roadmap
- Plain Tailwind components; shadcn/ui, a router and TanStack Query are not added yet (needed from Phase 5).
- Backups use VACUUM INTO (a consistent snapshot) rather than the online backup API, so backup-on-close is synchronous.
- One backup file per day: a later backup on the same day replaces the earlier one.
- Safety copies made before a restore are in the app data folder under `safety/` and are not rotated.

## Still to check on Windows
Installer on a clean PC, a real OneDrive folder and USB drive, minimise and window switching.

## Still unconfirmed from Phase 3
- Purchase void follows the sale rule (returns first, then refund or advance).
- Voiding a sale return also voids its cash refund.
