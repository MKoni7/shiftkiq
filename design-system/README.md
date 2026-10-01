# Shiftkiq design system

Tokens, React + Tailwind components, and the key screens of the Shiftkiq redesign, in Storybook.
This package is self-contained: it does not touch `frontend/`. It is the reference that the app is
rebuilt from (see `IMPLEMENTATION.md`).

```bash
cd design-system
npm install
npm run storybook        # http://localhost:6006
npm run build-storybook  # static build in storybook-static/
npm run typecheck
```

Requires Node 18.18+ (Storybook 8.6, Vite 5, React 18, Tailwind 3.4, lucide-react 0.309 — the same
React/Tailwind/lucide majors as `frontend/`).

## What's inside

| Path | What |
|---|---|
| `src/styles/tokens.css` | Every token as a CSS variable. Light on `:root`, dark on `[data-theme="dark"]`. Geist @font-face. |
| `src/tokens.json` | The source tokens (same as the Shiftkiq design system artifact), with usage notes. |
| `tailwind.preset.js` | Maps tokens to Tailwind: `bg-surface`, `text-ink-muted`, `bg-primary`, `text-page-title`, `rounded-lg`, `shadow-md`, `h-control-md`… |
| `src/components/` | 21 presentational components, each with a `.stories.tsx`. No data fetching, no router. |
| `src/screens/` | Six key screens composed only from the components, with demo data. `Screens.stories.tsx`. |
| `src/data/demo.ts` | Fictional demo data, consistent across screens. |
| `src/fonts/` | Geist and Geist Mono variable fonts (SIL OFL 1.1). |

In Storybook, use the theme switch (paintbrush) for dark mode and the Accessibility tab on every story.
