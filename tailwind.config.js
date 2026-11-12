/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    container: { center: true, padding: { DEFAULT: '1rem', sm: '1.5rem', lg: '2rem' }, screens: { '2xl': '1320px' } },
    extend: {
      colors: {
        ink: { DEFAULT: '#14254F', 50: '#EEF1F8', 100: '#D9DFEE', 200: '#B2BEDC', 300: '#7F92C0', 400: '#4C649E', 500: '#2A417A', 600: '#1C3164', 700: '#14254F', 800: '#0E1A3A', 900: '#091127' },
        gold: { DEFAULT: '#B8976A', 50: '#FAF6EF', 100: '#F2E9DA', 200: '#E5D3B5', 300: '#D4B98D', 400: '#C6A77B', 500: '#B8976A', 600: '#9C7B4F', 700: '#7C613D', 800: '#5C482E', 900: '#3D301F' },
        cream: { DEFAULT: '#F6F1E8', 50: '#FDFBF7', 100: '#F9F5EE', 200: '#F6F1E8', 300: '#EDE5D6' },
        deal: { DEFAULT: '#D6402F', 50: '#FDF0EE', 100: '#FADCD7', 500: '#D6402F', 600: '#B83324', 700: '#932719' },
      },
      fontFamily: {
        sans: ['"Plus Jakarta Sans"', '"IBM Plex Sans Arabic"', 'system-ui', 'sans-serif'],
        display: ['Fraunces', '"IBM Plex Sans Arabic"', 'Georgia', 'serif'],
        arabic: ['"IBM Plex Sans Arabic"', '"Plus Jakarta Sans"', 'system-ui', 'sans-serif'],
      },
      boxShadow: {
        card: '0 1px 2px rgba(20,37,79,.04), 0 8px 24px -12px rgba(20,37,79,.12)',
        lift: '0 2px 4px rgba(20,37,79,.06), 0 18px 40px -16px rgba(20,37,79,.25)',
      },
      keyframes: {
        shimmer: { '100%': { transform: 'translateX(100%)' } },
        'fade-up': { from: { opacity: 0, transform: 'translateY(8px)' }, to: { opacity: 1, transform: 'none' } },
        marquee: { from: { transform: 'translateX(0)' }, to: { transform: 'translateX(-50%)' } },
      },
      animation: {
        shimmer: 'shimmer 1.6s infinite',
        'fade-up': 'fade-up .5s ease-out both',
        marquee: 'marquee 40s linear infinite',
      },
    },
  },
  plugins: [],
};
