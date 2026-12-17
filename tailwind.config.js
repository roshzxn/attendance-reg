/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        brand: {
          50: '#f0f7ff',
          100: '#e0effe',
          200: '#bae0fd',
          300: '#7cc7fb',
          400: '#38a9f6',
          500: '#0e8ce4',
          600: '#026fc7',
          700: '#0358a1',
          800: '#074b85',
          900: '#0c3f6e',
          950: '#082849',
        },
      },
      boxShadow: {
        '2xs': '0 1px 1px 0 rgb(15 23 42 / 0.03)',
        xs: '0 1px 2px 0 rgb(15 23 42 / 0.05)',
        glass: '0 8px 30px -8px rgb(15 23 42 / 0.08), 0 1px 3px 0 rgb(15 23 42 / 0.04)',
      },
      backdropBlur: {
        xs: '2px',
      },
      scale: {
        98: '0.98',
        102: '1.02',
      },
      spacing: {
        0.2: '0.0625rem',
      },
    },
  },
  plugins: [],
};
