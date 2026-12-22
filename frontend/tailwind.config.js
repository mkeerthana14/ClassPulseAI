/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  darkMode: 'class',
  theme: {
    extend: {
      colors: {
        navy: {
          DEFAULT: '#172554',
          50: '#eff6ff',
          900: '#172554',
          950: '#0f172a',
        },
        royal: {
          DEFAULT: '#2563EB',
          600: '#2563EB',
          700: '#1d4ed8',
        },
        pulse: {
          DEFAULT: '#8B5CF6',
          500: '#8B5CF6',
          600: '#7c3aed',
        },
        surface: '#F8FAFC',
        ink: '#1E293B',
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', '-apple-system', 'Segoe UI', 'Roboto', 'sans-serif'],
      },
      boxShadow: {
        card: '0 1px 3px rgba(15, 23, 42, 0.06), 0 1px 2px rgba(15, 23, 42, 0.04)',
        'card-hover': '0 10px 25px -5px rgba(23, 37, 84, 0.08), 0 4px 10px -2px rgba(23, 37, 84, 0.04)',
      },
    },
  },
  plugins: [],
}
