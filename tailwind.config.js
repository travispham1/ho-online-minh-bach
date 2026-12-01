export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  darkMode: 'class',
  theme: {
    extend: {
      colors: {
        teal: { 600: '#27725d', 700: '#1c604e', 800: '#174e41', 900: '#123e37' },
      },
      fontFamily: {
        sans: ['"DM Sans Variable"', 'Arial', 'sans-serif'],
      },
    },
  },
};
