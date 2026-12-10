import { definePreset } from '@primeuix/themes';
import Aura from '@primeuix/themes/aura';

/**
 * HMS hospital theme — navy primary (nav, buttons, links); green reserved for success states.
 *
 * Kept at its pre–board-2 values on purpose: PrimeNG emits these as `:root` CSS variables, which
 * cannot be re-scoped per page, and the login page must keep its original look. The board-2 look
 * (radii, 36px fields, focus ring, pills, …) is applied in `src/styles.css` under
 * `body:not(.hms-legacy-login)` instead.
 */
export const hmsAuraPreset = definePreset(Aura, {
  primitive: {
    blue: {
      50: '#f8fafc',
      100: '#f1f5f9',
      200: '#e2e8f0',
      300: '#cbd5e1',
      400: '#94a3b8',
      500: '#64748b',
      600: '#101828',
      700: '#1a2438',
      800: '#0c1220',
      900: '#080d18',
      950: '#050810',
    },
    green: {
      50: '#ecfdf5',
      100: '#d1fae5',
      200: '#a7f3d0',
      300: '#6ee7b7',
      400: '#34d399',
      500: '#059669',
      600: '#047857',
      700: '#065f46',
      800: '#064e3b',
      900: '#022c22',
      950: '#011f18',
    },
  },
  semantic: {
    primary: {
      50: '{blue.50}',
      100: '{blue.100}',
      200: '{blue.200}',
      300: '{blue.300}',
      400: '{blue.400}',
      500: '{blue.600}',
      600: '{blue.700}',
      700: '{blue.800}',
      800: '{blue.900}',
      900: '{blue.950}',
      950: '{blue.950}',
    },
  },
});
