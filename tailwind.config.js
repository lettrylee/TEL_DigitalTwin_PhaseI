/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        telGreen: '#78BE20',
        telCyan: '#00A9E0',
        telBlack: '#2D2D2D',
        telGray1: '#53565A',
        telGray2: '#A7A8AA',
        telGray3: '#D9D9D6',
        telTurquoise: '#00B2A9',
        telYellow: '#EEDC00',
        telOrange: '#FF6A13',
        telMagenta: '#DA1884',
        telPurple: '#8031A7',
      }
    },
  },
  plugins: [],
}
