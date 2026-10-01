import preset from '../design-system/tailwind.preset.js'

/** @type {import('tailwindcss').Config} */
export default {
  // Colours (incl. brand-*), Geist font, type scale, radii, shadows and control heights come from the preset.
  presets: [preset],
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  plugins: [],
}
