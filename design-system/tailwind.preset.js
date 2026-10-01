/**
 * Shiftkiq Tailwind preset.
 * Every colour is a CSS variable from src/styles/tokens.css, so light/dark is switched by
 * setting data-theme="dark" on any ancestor. Use semantic names (bg-surface, text-ink-muted,
 * bg-primary) — never raw slate/indigo utilities in product code.
 *
 * Use in another Tailwind 3 project:
 *   presets: [require('../design-system/tailwind.preset.js')]   // or import
 */
const v = (name) => `var(--${name})`

const semantic = [
  'canvas', 'surface', 'surface-subtle', 'surface-inverse',
  'border', 'border-strong',
  'ink', 'ink-muted', 'ink-subtle', 'ink-inverse',
  'primary', 'primary-hover', 'on-primary', 'primary-soft', 'primary-soft-ink', 'focus-ring',
  'success', 'success-soft', 'success-border',
  'warning', 'warning-soft', 'warning-border',
  'danger', 'danger-soft', 'danger-border', 'danger-solid', 'on-danger',
  'info', 'info-soft', 'info-border',
  'overlay',
]
const roles = ['indigo', 'teal', 'amber', 'rose', 'sky', 'violet', 'lime', 'orange']

const colors = Object.fromEntries(semantic.map((n) => [n, v(n)]))
colors.role = Object.fromEntries(roles.map((r) => [r, v(`role-${r}`)]))
colors.brand = Object.fromEntries([50, 100, 200, 300, 400, 500, 600, 700, 800, 900].map((s) => [s, v(`brand-${s}`)]))

/** @type {import('tailwindcss').Config} */
export default {
  theme: {
    extend: {
      colors,
      fontFamily: {
        sans: ['Geist', 'ui-sans-serif', 'system-ui', '-apple-system', '"Segoe UI"', 'sans-serif'],
        mono: ['"Geist Mono"', 'ui-monospace', 'SFMono-Regular', 'Menlo', 'monospace'],
      },
      fontSize: {
        // [size, { lineHeight, letterSpacing, fontWeight }] — names match tokens.json type styles
        display: ['40px', { lineHeight: '44px', letterSpacing: '-0.025em', fontWeight: '700' }],
        'page-title': ['24px', { lineHeight: '32px', letterSpacing: '-0.015em', fontWeight: '650' }],
        'section-title': ['18px', { lineHeight: '26px', letterSpacing: '-0.01em', fontWeight: '600' }],
        'card-title': ['15px', { lineHeight: '22px', fontWeight: '600' }],
        body: ['14px', { lineHeight: '20px' }],
        small: ['13px', { lineHeight: '18px' }],
        caption: ['12px', { lineHeight: '16px', fontWeight: '500' }],
        overline: ['11px', { lineHeight: '16px', letterSpacing: '0.06em', fontWeight: '600' }],
        stat: ['28px', { lineHeight: '32px', letterSpacing: '-0.02em', fontWeight: '650' }],
        time: ['13px', { lineHeight: '16px', fontWeight: '500' }],
      },
      borderRadius: {
        sm: v('radius-sm'),
        md: v('radius-md'),
        lg: v('radius-lg'),
        xl: v('radius-xl'),
      },
      boxShadow: {
        sm: v('shadow-sm'),
        md: v('shadow-md'),
        lg: v('shadow-lg'),
      },
      height: {
        'control-sm': v('control-sm'),
        'control-md': v('control-md'),
        'control-lg': v('control-lg'),
        topbar: v('topbar-height'),
      },
      width: { sidebar: v('sidebar-width') },
      fontWeight: { 650: '650' },
    },
  },
}
