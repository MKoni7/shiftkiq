import preset from './tailwind.preset.js'

/** @type {import('tailwindcss').Config} */
export default {
  presets: [preset],
  content: ['./src/**/*.{ts,tsx,mdx}', './.storybook/**/*.{ts,tsx}'],
  // Foundations story builds text-<style> names dynamically.
  safelist: ['display', 'page-title', 'section-title', 'card-title', 'body', 'small', 'caption', 'overline', 'stat', 'time'].map((n) => `text-${n}`),
  plugins: [],
}
