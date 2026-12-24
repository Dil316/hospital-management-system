/** @type {import('tailwindcss').Config} */
// HMS visual identity: calm clinical.
// "blue" is remapped to scrub teal and "slate" to a cool clinical grey, so every screen that uses
// those class names takes the new palette. Red, amber and green stay for status only (HMS-07 1.1).
// Greys and the three palest teals are CSS variables, so dark mode (class "dark" on <html>) can swap them
// for its own steps in index.css. Stronger teals stay fixed: they carry buttons with white text in both modes.
const v = (name) => `rgb(var(--${name}) / <alpha-value>)`;
const teal = {
  50: v('brand-50'), 100: v('brand-100'), 200: v('brand-200'), 300: '#74BEB7', 400: '#3F9F98',
  500: '#16877F', 600: '#0B7A75', 700: '#0A615D', 800: '#0C4E4B', 900: '#0D3F3D',
};
const clinicalGrey = Object.fromEntries([50, 100, 200, 300, 400, 500, 600, 700, 800, 900].map((k) => [k, v(`slate-${k}`)]));

export default {
  darkMode: 'class',
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: { blue: teal, brand: teal, slate: clinicalGrey },
      // Atkinson Hyperlegible: drawn by the Braille Institute so 1/l/I and 0/O never look alike,
      // which matters for patient IDs, doses and amounts read on any monitor.
      fontFamily: { sans: ['"Atkinson Hyperlegible"', 'ui-sans-serif', 'system-ui', 'sans-serif'] },
      boxShadow: { panel: '0 1px 2px rgba(16, 42, 46, 0.06)' },
    },
  },
  plugins: [],
};
