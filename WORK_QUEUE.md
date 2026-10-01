# Work queue

Open items, newest last. Remove an item when its fix lands.

## Bugs

### Menu button unreachable on phones while impersonating
- **Reported:** 2026-10-01, iPhone portrait, `/manager/employees` while an admin is viewing as an owner.
- **Symptom:** the hamburger menu in the top bar can't be tapped.
- **Cause:** `ImpersonationBanner` (`frontend/src/components/common/ImpersonationBanner.tsx`) is `fixed top-0 z-[100]`,
  and `App.tsx` offsets the page with a hard-coded `pt-10` (40px). On narrow screens the banner wraps to ~3 lines
  (~120px), so it covers the `TopBar` and its menu button.
- **Fix:** take the banner out of `fixed` positioning and put it in the normal flow above the layout (make the layouts
  `h-dvh`/flex-fill the remaining height instead of `h-screen`), or measure the banner's height and offset by that.
  Also shorten the copy on phones (name + "Exit"), restyle with `bg-warning-soft`/`Callout` tokens in Phase 2, and
  check with the iOS Safari bottom toolbar visible.
