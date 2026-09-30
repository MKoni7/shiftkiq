# Public Static Assets

Static files served as-is by the dev server and production build.

## Purpose

Non-processed assets that don't go through the Vite build pipeline.

## What Lives Here

- Favicon and browser icons
- PWA manifest (`manifest.json`)
- Images and other static resources

## How It Connects

- Files referenced with absolute paths from the app root (e.g., `/favicon.ico`).
- PWA manifest referenced in `index.html`.
- Served directly by Vite dev server and nginx in production.

## Conventions & Gotchas

- Don't import these files from JavaScript/TypeScript (use `src/` assets instead).
- Changes to public files don't trigger hot module replacement.
