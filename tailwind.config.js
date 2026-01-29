/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        'tv-bg': '#131722',
        'tv-pane': '#1e222d',
        'tv-border': '#2B2B43',
        'tv-hover': '#2a2e39',
        'tv-text': '#d1d4dc',
        'tv-text-secondary': '#787b86',
        'tv-green': '#26a69a',
        'tv-red': '#ef5350',
        'tv-blue': '#2962ff',
      },
    },
  },
  plugins: [],
}
