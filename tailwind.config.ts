import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./components/**/*.{js,ts,jsx,tsx,mdx}",
    "./app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        // Backgrounds
        "bg-base": "#0a0e14",
        "bg-panel": "#11161d",
        "bg-panel-hover": "#161c25",
        "bg-input": "#0d1218",
        // Borders
        "border-subtle": "#1f2937",
        "border-strong": "#374151",
        // Accents
        "accent-cyan": "#22d3ee",
        "accent-green": "#10b981",
        "accent-amber": "#fbbf24",
        "accent-red": "#ef4444",
        "accent-purple": "#a78bfa",
        "accent-orange": "#fb923c",
        "accent-blue": "#60a5fa",
      },
      fontFamily: {
        mono: ["var(--font-jetbrains-mono)", "JetBrains Mono", "Fira Code", "monospace"],
        sans: ["var(--font-inter)", "Inter", "system-ui", "sans-serif"],
      },
      fontSize: {
        "2xs": ["0.625rem", { lineHeight: "0.875rem" }],
      },
      borderRadius: {
        DEFAULT: "2px",
        sm: "2px",
        md: "3px",
        lg: "4px",
      },
    },
  },
  plugins: [],
};
export default config;
