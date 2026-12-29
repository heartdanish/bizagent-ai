/** @type {import('tailwindcss').Config} */
export default {
  darkMode: 'class',
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: { extend: {
    fontFamily: { sans: ['Inter','system-ui','sans-serif'] },
    colors: { ink:'#1C2321', paper:'#FAFAF8', accent:{DEFAULT:'#0F766E',dark:'#115E59',soft:'#E6F2F0'} },
    borderRadius: { DEFAULT:'6px', sm:'4px', md:'6px', lg:'6px' },
  }},
  plugins: [],
};
