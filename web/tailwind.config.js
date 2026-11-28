/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: {
        wa: {
          header: '#075E54',
          teal: '#128C7E',
          green: '#25D366',
          chat: '#ECE5DD',
          me: '#DCF8C6',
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
