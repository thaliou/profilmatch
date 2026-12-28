import daisyui from "daisyui"
import type { Config } from "tailwindcss"

const config: Config = {
  content: ["./app/**/*.{ts,tsx}", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {},
  },
  plugins: [daisyui],
  // Même thème que le portfolio ; seul ce thème est inclus dans le CSS final.
  daisyui: {
    themes: ["dracula"],
    logs: false,
  },
} as Config

export default config
