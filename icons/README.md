# Icons & Branding Assets

Platform-specific icon and branding assets for the WorkSync application.

## Purpose

Provide consistent branding across web, iOS, and Android platforms.

## What Lives Here

| Folder | Description |
|--------|-------------|
| [`web/`](web/README.md) | PWA icons (favicon, 192x192, 512x512) |
| [`ios/`](ios/README.md) | iOS app icon sources for Assets.xcassets |
| [`android/`](android/README.md) | Android/Play Store icon assets |

## How It Connects

- Web icons referenced in `frontend/public/` and `manifest.json`.
- iOS icons imported into `InfinerayScheduler/Assets.xcassets/AppIcon.appiconset/`.
- Android icons used for Play Store listing and app resources.

## Conventions & Gotchas

- Update all platform formats when rebranding.
- Web: see `web/README.txt` for HTML `<head>` and `manifest.json` integration.
- iOS: import sources to `Assets.xcassets/AppIcon.appiconset/`.
- Android: use `play_store_512.png` for store listing; assets in `res/`.
