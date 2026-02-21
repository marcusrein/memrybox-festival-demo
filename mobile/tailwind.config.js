/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    screens: {
      'xs': '400px',  // Small phones like iPhone SE need icons only below this
      'sm': '640px',
      'md': '768px',
      'lg': '1024px',
      'xl': '1280px',
      '2xl': '1536px',
    },
    extend: {
      colors: {
        // Primary - Vibrant Orange (Blue Nile inspired)
        primary: {
          50: '#FFF4F0',
          100: '#FFE8DE',
          200: '#FFCFBC',
          300: '#FFAB8A',
          400: '#FF8658',
          500: '#FF6B35',  // Main brand - vibrant orange
          600: '#F05A24',
          700: '#CC4A1C',
          800: '#A63D18',
          900: '#863314',
        },
        // Accent - Deep Navy (for contrast and elegance)
        accent: {
          50: '#F4F6F9',
          100: '#E9ECF2',
          200: '#D3D9E5',
          300: '#B1BCD0',
          400: '#8A99B5',
          500: '#6B7B9A',
          600: '#566380',
          700: '#475169',
          800: '#3D4558',
          900: '#1A1F2E',  // Deep navy
        },
        // Warm Cream Neutrals (elegant backgrounds)
        warm: {
          50: '#FFFFFE',   // Pure cream white
          100: '#FBF9F7',  // Soft cream
          200: '#F5F1ED',  // Light warm gray
          300: '#EBE5DE',  // Warm gray
          400: '#D9D0C5',  // Medium warm
          500: '#A89E92',  // Muted brown
          600: '#7A7068',  // Dark warm
          700: '#5A524A',  // Darker
          800: '#3D3835',  // Near black warm
          900: '#1F1D1B',  // Rich black
        },
        // Sepia (nostalgic accents)
        sepia: {
          50: '#FCF9F5',
          100: '#F7F0E6',
          200: '#EDE0CE',
          300: '#DCC9AD',
          400: '#C4A882',
          500: '#A68A5B',
          600: '#8A6F45',
          700: '#6B5536',
          800: '#4F3F2A',
          900: '#362C1E',
        },
        // Keep gray for compatibility
        gray: {
          50: '#f9fafb',
          100: '#f3f4f6',
          200: '#e5e7eb',
          300: '#d1d5db',
          400: '#9ca3af',
          500: '#6b7280',
          600: '#4b5563',
          700: '#374151',
          800: '#1f2937',
          900: '#111827',
        },
        // Mode-aware background gradients
        'create-bg': {
          start: '#F8F6FF',   // Cool violet tint
          mid: '#FAFAFF',     // Lighter violet
        },
        'explore-bg': {
          start: '#FFF8F3',   // Warm orange tint
          mid: '#FFFAF7',     // Lighter warm
        },
        // Functional colors
        success: '#059669',
        error: '#DC2626',
        warning: '#D97706',
        info: '#0891B2',
      },
      spacing: {
        'safe-top': 'env(safe-area-inset-top)',
        'safe-bottom': 'env(safe-area-inset-bottom)',
        'safe-left': 'env(safe-area-inset-left)',
        'safe-right': 'env(safe-area-inset-right)',
      },
      fontFamily: {
        // Source Sans 3 - humanist sans-serif for body/UI text
        sans: [
          '"Source Sans 3"',
          '-apple-system',
          'BlinkMacSystemFont',
          'Segoe UI',
          'Roboto',
          'sans-serif'
        ],
        // Source Serif 4 - warm serif for headers and special text
        serif: [
          '"Source Serif 4"',
          'Georgia',
          'Cambria',
          'Times New Roman',
          'serif'
        ],
      },
      boxShadow: {
        // Modern, more prominent shadows for button depth
        'subtle': '0 1px 2px rgba(31, 29, 27, 0.05)',
        'soft': '0 2px 8px rgba(31, 29, 27, 0.08)',
        'medium': '0 4px 12px rgba(31, 29, 27, 0.12)',
        'elevated': '0 8px 24px rgba(31, 29, 27, 0.15)',
        'large': '0 12px 32px rgba(31, 29, 27, 0.18)',
        'overlay': '0 20px 48px rgba(31, 29, 27, 0.20)',
        // Button-specific shadows
        'btn': '0 4px 14px rgba(255, 107, 53, 0.4)',
        'btn-hover': '0 6px 20px rgba(255, 107, 53, 0.5)',
        'btn-secondary': '0 4px 14px rgba(31, 29, 27, 0.12)',
      },
      animation: {
        'fade-in': 'fadeIn 0.3s ease-out',
        'slide-up': 'slideUp 0.4s cubic-bezier(0.16, 1, 0.3, 1)',
        'scale-in': 'scaleIn 0.25s ease-out',
        'bounce-in': 'bounceIn 0.4s cubic-bezier(0.34, 1.56, 0.64, 1)',
        'pulse-soft': 'pulseSoft 3s ease-in-out infinite',
      },
      keyframes: {
        fadeIn: {
          '0%': { opacity: '0' },
          '100%': { opacity: '1' },
        },
        slideUp: {
          '0%': { transform: 'translateY(16px)', opacity: '0' },
          '100%': { transform: 'translateY(0)', opacity: '1' },
        },
        scaleIn: {
          '0%': { transform: 'scale(0.95)', opacity: '0' },
          '100%': { transform: 'scale(1)', opacity: '1' },
        },
        bounceIn: {
          '0%': { transform: 'scale(0)', opacity: '0' },
          '50%': { transform: 'scale(1.1)' },
          '100%': { transform: 'scale(1)', opacity: '1' },
        },
        pulseSoft: {
          '0%, 100%': { opacity: '1' },
          '50%': { opacity: '0.8' },
        },
      },
    },
  },
  plugins: [],
}
