/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        paper: 'rgb(var(--c-paper-rgb) / <alpha-value>)',
        surface: 'rgb(var(--c-surface-rgb) / <alpha-value>)',
        panel: 'rgb(var(--c-panel-rgb) / <alpha-value>)',
        ink: 'rgb(var(--c-ink-rgb) / <alpha-value>)',
        soft: 'rgb(var(--c-soft-rgb) / <alpha-value>)',
        muted: 'rgb(var(--c-muted-rgb) / <alpha-value>)',
        line: 'rgb(var(--c-line-rgb) / <alpha-value>)',
        accent: 'rgb(var(--c-accent-rgb) / <alpha-value>)',
        'accent-soft': 'rgb(var(--c-accent-soft-rgb) / <alpha-value>)',
        jade: 'rgb(var(--c-jade-rgb) / <alpha-value>)',
        'jade-soft': 'rgb(var(--c-jade-soft-rgb) / <alpha-value>)',
        gold: 'rgb(var(--c-gold-rgb) / <alpha-value>)',
      },
      fontFamily: {
        ui: ['Inter', '"Segoe UI"', '"PingFang SC"', '"Microsoft YaHei"', 'system-ui', 'sans-serif'],
        prose: ['var(--font-prose)'],
        mono: ['"JetBrains Mono"', '"Cascadia Mono"', 'Consolas', 'monospace'],
      },
      boxShadow: {
        hair: '0 0 0 1px var(--c-line)',
        card: '0 1px 2px rgba(62, 52, 43, 0.03), 0 10px 28px -20px rgba(62, 52, 43, 0.25)',
        float: '0 20px 48px -22px rgba(62, 52, 43, 0.28), 0 2px 6px rgba(62, 52, 43, 0.05)',
      },
      keyframes: {
        'fade-up': {
          from: { opacity: '0', transform: 'translateY(6px)' },
          to: { opacity: '1', transform: 'translateY(0)' },
        },
        'pulse-soft': {
          '0%, 100%': { opacity: '1' },
          '50%': { opacity: '0.45' },
        },
      },
      animation: {
        'fade-up': 'fade-up 180ms ease-out both',
        'pulse-soft': 'pulse-soft 1.6s ease-in-out infinite',
      },
    },
  },
  plugins: [],
}
