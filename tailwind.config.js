/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ["./*.html", "./partials/**/*.html", "./site.js"],
  safelist: ["bg-amber-400/20", "border-amber-400/60", "border-dashed"],
  theme: {
    extend: {
      colors: {
        ink: "#0f0f0f",
        accent: "#ffcb47",
      },
    },
  },
  plugins: [require("@tailwindcss/typography")],
};
