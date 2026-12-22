import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        canvas: "#FAF8F4",
        surface: "#FFFFFF",
        muted: "#F3EFE7",
        border: "#E6DFD3",
        "border-strong": "#D5CBB9",
        ink: "#1A1816",
        "ink-secondary": "#554F47",
        "ink-muted": "#7D756B",
        brand: {
          DEFAULT: "#FC5A1C",
          hover: "#E0490F",
          soft: "#FFF1EB",
          border: "#FCD5C5",
        },
        forest: {
          DEFAULT: "#1F6E4A",
          soft: "#ECF6F0",
          border: "#BFE0CE",
        },
        amber: {
          DEFAULT: "#B45309",
          soft: "#FEF6E7",
          border: "#F5D9A6",
        },
        crimson: {
          DEFAULT: "#B91C1C",
          soft: "#FDF0F0",
          border: "#F4C7C7",
        },
      },
      fontFamily: {
        sans: ["var(--font-plus-jakarta)", "system-ui", "sans-serif"],
        serif: ["var(--font-fraunces)", "Georgia", "serif"],
        mono: ["var(--font-jetbrains-mono)", "ui-monospace", "monospace"],
      },
      boxShadow: {
        card: "0 1px 2px rgba(26, 24, 22, 0.04), 0 4px 16px rgba(26, 24, 22, 0.04)",
        elevated: "0 8px 30px rgba(26, 24, 22, 0.08)",
      },
    },
  },
  plugins: [],
};

export default config;
