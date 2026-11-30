/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: {
        wa: {
          header: '#075E54',
          teal: '#008069',
          accent: '#00A884',
          panel: '#F0F2F5',
          icon: '#54656F',
          line: '#E9EDEF',
          pill: '#D9FDD3',
          green: '#25D366',
          chat: '#EFEAE2',
          me: '#D9FDD3',
          notice: '#FFF5C4',
          ink: '#111B21',
          muted: '#667781',
        },
      },
      fontFamily: {
        sans: ['system-ui', '-apple-system', 'Segoe UI', 'Roboto', 'Helvetica', 'Arial', 'sans-serif'],
      },
    },
  },
  plugins: [],
};
