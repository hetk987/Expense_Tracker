/** @type {import('tailwindcss').Config} */
const defaultTheme = require("tailwindcss/defaultTheme");

// Semantic tokens resolve to CSS variables declared in src/app/globals.css.
// Channel triplets (not hex) so Tailwind's `/<alpha-value>` modifiers work,
// e.g. bg-primary/10.
const token = (name) => `rgb(var(--${name}) / <alpha-value>)`;

module.exports = {
  content: [
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/hooks/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/lib/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        // --- Semantic layer. Reach for these first. ---
        canvas: token("canvas"),
        surface: {
          DEFAULT: token("surface"),
          sunken: token("surface-sunken"),
        },
        // `border-border` / `border-border-strong` / `border-border-input`
        border: {
          DEFAULT: token("border"),
          strong: token("border-strong"),
          input: token("border-input"),
        },
        ink: {
          DEFAULT: token("ink"),
          muted: token("ink-muted"),
          subtle: token("ink-subtle"),
        },

        // Each hue splits into a mid-tone `fill` (bars, chart series, accents)
        // and a darker `ink` that is safe for small text / white-on-color.
        // Using the fill value for text or button fills fails WCAG AA.
        primary: {
          DEFAULT: token("primary"),
          ink: token("primary-ink"),
          "ink-hover": token("primary-ink-hover"),
          tint: token("primary-tint"),
          50: "#FDF8EE",
          100: "#F7EBD2",
          200: "#EFD8AC",
          300: "#E2BC79",
          400: "#CE9B4B",
          500: "#B4762A",
          600: "#96601F",
          700: "#784C1A",
          800: "#5E3C18",
          900: "#4A3016",
        },
        positive: {
          DEFAULT: token("positive"),
          ink: token("positive-ink"),
          tint: token("positive-tint"),
        },
        negative: {
          DEFAULT: token("negative"),
          ink: token("negative-ink"),
          "ink-hover": token("negative-ink-hover"),
          tint: token("negative-tint"),
        },
        warning: {
          DEFAULT: token("warning"),
          ink: token("warning-ink"),
          tint: token("warning-tint"),
        },

        // --- Migration ramp. ---
        // Warm stone, overriding Tailwind's cool default gray so the ~800
        // pre-existing gray-* usages read warm until they are swept onto the
        // semantic tokens above. Each step maps to a semantic role:
        // 50=canvas 100=surface-sunken 200=border 300=border-strong
        // 500=ink-subtle 600=ink-muted 900=ink
        gray: {
          50: "#FAF7F0",
          100: "#F3EEE3",
          200: "#E8E0D2",
          300: "#D8CDB9",
          400: "#B3A896",
          500: "#938A7B",
          600: "#6E6558",
          700: "#544D43",
          800: "#3A352E",
          900: "#2A2621",
          950: "#1C1915",
        },
      },

      fontFamily: {
        display: [
          "var(--font-display)",
          "Georgia",
          ...defaultTheme.fontFamily.serif,
        ],
        sans: ["var(--font-sans)", ...defaultTheme.fontFamily.sans],
      },

      // Three radii carry the whole UI: lg=12 controls, 2xl=20 containers,
      // full pills. md=8 is for small tags only.
      borderRadius: {
        md: "0.5rem",
        lg: "0.75rem",
        xl: "1rem",
        "2xl": "1.25rem",
      },

      // Warm-tinted (brown, not black) so shadows read as part of the palette.
      boxShadow: {
        soft: "0 1px 2px rgb(66 52 32 / 0.04), 0 1px 3px rgb(66 52 32 / 0.03)",
        lift: "0 2px 4px rgb(66 52 32 / 0.04), 0 8px 16px -4px rgb(66 52 32 / 0.06)",
        float:
          "0 4px 8px rgb(66 52 32 / 0.04), 0 16px 32px -8px rgb(66 52 32 / 0.08)",
      },

      animation: {
        "fade-in": "fadeIn 0.4s ease-out",
        "slide-up": "slideUp 0.24s ease-out both",
      },
      keyframes: {
        fadeIn: {
          "0%": { opacity: "0" },
          "100%": { opacity: "1" },
        },
        slideUp: {
          "0%": { transform: "translateY(6px)", opacity: "0" },
          "100%": { transform: "translateY(0)", opacity: "1" },
        },
      },
    },
  },
  plugins: [require("tailwindcss-animate")],
};
