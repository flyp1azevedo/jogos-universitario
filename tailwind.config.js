/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        // as cores vêm do evento (painel > Evento) via variáveis CSS
        marca: 'rgb(var(--cor-primaria) / <alpha-value>)',
        marca2: 'rgb(var(--cor-destaque) / <alpha-value>)',
      },
      fontFamily: { titulo: ['var(--fonte-titulo)', '"Barlow Condensed"', 'sans-serif'], sans: ['var(--fonte-texto)', 'Inter', 'system-ui', 'sans-serif'] },
    },
  },
  plugins: [],
};
