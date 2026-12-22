/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html", // If using Vite
    "./src/**/*.{js,ts,jsx,tsx}", // Common pattern for source files
  ],
  theme: {
    extend: {
      fontFamily: {
        logo: ['"Cinzel"', 'ui-serif', 'Georgia', 'Cambria', '"Times New Roman"', 'Times', 'serif'],
        serif: ['"Cinzel"', 'ui-serif', 'Georgia', 'Cambria', '"Times New Roman"', 'Times', 'serif'],
        heading: ['"Plus Jakarta Sans"', 'ui-sans-serif', 'system-ui', 'sans-serif'],
        sans: ['"Source Sans 3"', 'ui-sans-serif', 'system-ui', 'sans-serif'],
      },
    },
  },
  plugins: [],
}
