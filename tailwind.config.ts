import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  darkMode: "class",
  theme: {
    extend: {
      colors: {
        "tertiary-container": "#002455",
        "secondary-container": "#d7e2ff",
        "on-secondary-fixed": "#101b30",
        "tertiary": "#00102d",
        "primary": "#240900",
        "surface-container-high": "#e4e8ef",
        "inverse-primary": "#ffb693",
        "outline": "#75777d",
        "secondary-fixed": "#d7e2ff",
        "surface-variant": "#dee3e9",
        "on-tertiary": "#ffffff",
        "on-error": "#ffffff",
        "surface": "#f7f9ff",
        "on-primary-fixed": "#351000",
        "on-error-container": "#93000a",
        "on-tertiary-fixed-variant": "#004493",
        "on-primary": "#ffffff",
        "inverse-on-surface": "#edf1f8",
        "surface-bright": "#f7f9ff",
        "on-secondary-container": "#5a647c",
        "tertiary-fixed": "#d8e2ff",
        "tertiary-fixed-dim": "#adc6ff",
        "surface-dim": "#d6dae1",
        "on-primary-container": "#ec6200",
        "secondary": "#545e76",
        "error": "#ba1a1a",
        "on-background": "#171c21",
        "surface-tint": "#a04100",
        "secondary-fixed-dim": "#bbc6e2",
        "on-primary-fixed-variant": "#7a3000",
        "inverse-surface": "#2c3136",
        "on-tertiary-container": "#428aff",
        "primary-fixed-dim": "#ffb693",
        "on-secondary": "#ffffff",
        "surface-container-lowest": "#ffffff",
        "on-surface-variant": "#45474d",
        "surface-container-highest": "#dee3e9",
        "primary-container": "#461800",
        "outline-variant": "#c5c6cd",
        "on-secondary-fixed-variant": "#3c475d",
        "surface-container-low": "#f0f4fb",
        "error-container": "#ffdad6",
        "on-tertiary-fixed": "#001a41",
        "on-surface": "#171c21",
        "primary-fixed": "#ffdbcc",
        "background": "#f7f9ff",
        "surface-container": "#eaeef5"
      },
      fontFamily: {
        "headline": ["var(--font-inter)"],
        "body": ["var(--font-inter)"],
        "label": ["var(--font-inter)"]
      },
      borderRadius: {
        "DEFAULT": "0.125rem", "lg": "0.25rem", "xl": "0.5rem", "full": "0.75rem"
      },
    },
  },
  plugins: [],
};
export default config;
