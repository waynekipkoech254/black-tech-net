// BLACK TECH NET - complete list of the 54 internationally recognized African countries.
// code = ISO 3166-1 alpha-2 (lowercase), region = African sub-region.

export const REGIONS = ['Northern Africa', 'Western Africa', 'Central Africa', 'Eastern Africa', 'Southern Africa'];

export const COUNTRIES = [
  // --- Northern Africa (6) ---
  { code: 'dz', name: 'Algeria', emoji: '🇩🇿', region: 'Northern Africa' },
  { code: 'eg', name: 'Egypt', emoji: '🇪🇬', region: 'Northern Africa' },
  { code: 'ly', name: 'Libya', emoji: '🇱🇾', region: 'Northern Africa' },
  { code: 'ma', name: 'Morocco', emoji: '🇲🇦', region: 'Northern Africa' },
  { code: 'sd', name: 'Sudan', emoji: '🇸🇩', region: 'Northern Africa' },
  { code: 'tn', name: 'Tunisia', emoji: '🇹🇳', region: 'Northern Africa' },

  // --- Western Africa (16) ---
  { code: 'bj', name: 'Benin', emoji: '🇧🇯', region: 'Western Africa' },
  { code: 'bf', name: 'Burkina Faso', emoji: '🇧🇫', region: 'Western Africa' },
  { code: 'cv', name: 'Cabo Verde', emoji: '🇨🇻', region: 'Western Africa' },
  { code: 'ci', name: 'Côte d’Ivoire', emoji: '🇨🇮', region: 'Western Africa' },
  { code: 'gm', name: 'Gambia', emoji: '🇬🇲', region: 'Western Africa' },
  { code: 'gh', name: 'Ghana', emoji: '🇬🇭', region: 'Western Africa' },
  { code: 'gn', name: 'Guinea', emoji: '🇬🇳', region: 'Western Africa' },
  { code: 'gw', name: 'Guinea-Bissau', emoji: '🇬🇼', region: 'Western Africa' },
  { code: 'lr', name: 'Liberia', emoji: '🇱🇷', region: 'Western Africa' },
  { code: 'ml', name: 'Mali', emoji: '🇲🇱', region: 'Western Africa' },
  { code: 'mr', name: 'Mauritania', emoji: '🇲🇷', region: 'Western Africa' },
  { code: 'ne', name: 'Niger', emoji: '🇳🇪', region: 'Western Africa' },
  { code: 'ng', name: 'Nigeria', emoji: '🇳🇬', region: 'Western Africa' },
  { code: 'sn', name: 'Senegal', emoji: '🇸🇳', region: 'Western Africa' },
  { code: 'sl', name: 'Sierra Leone', emoji: '🇸🇱', region: 'Western Africa' },
  { code: 'tg', name: 'Togo', emoji: '🇹🇬', region: 'Western Africa' },

  // --- Central Africa (8) ---
  { code: 'cm', name: 'Cameroon', emoji: '🇨🇲', region: 'Central Africa' },
  { code: 'cf', name: 'Central African Republic', emoji: '🇨🇫', region: 'Central Africa' },
  { code: 'td', name: 'Chad', emoji: '🇹🇩', region: 'Central Africa' },
  { code: 'cg', name: 'Congo', emoji: '🇨🇬', region: 'Central Africa' },
  { code: 'cd', name: 'DR Congo', emoji: '🇨🇩', region: 'Central Africa' },
  { code: 'gq', name: 'Equatorial Guinea', emoji: '🇬🇶', region: 'Central Africa' },
  { code: 'ga', name: 'Gabon', emoji: '🇬🇦', region: 'Central Africa' },
  { code: 'st', name: 'São Tomé & Príncipe', emoji: '🇸🇹', region: 'Central Africa' },

  // --- Eastern Africa (18) ---
  { code: 'bi', name: 'Burundi', emoji: '🇧🇮', region: 'Eastern Africa' },
  { code: 'km', name: 'Comoros', emoji: '🇰🇲', region: 'Eastern Africa' },
  { code: 'dj', name: 'Djibouti', emoji: '🇩🇯', region: 'Eastern Africa' },
  { code: 'er', name: 'Eritrea', emoji: '🇪🇷', region: 'Eastern Africa' },
  { code: 'et', name: 'Ethiopia', emoji: '🇪🇹', region: 'Eastern Africa' },
  { code: 'ke', name: 'Kenya', emoji: '🇰🇪', region: 'Eastern Africa' },
  { code: 'mg', name: 'Madagascar', emoji: '🇲🇬', region: 'Eastern Africa' },
  { code: 'mw', name: 'Malawi', emoji: '🇲🇼', region: 'Eastern Africa' },
  { code: 'mu', name: 'Mauritius', emoji: '🇲🇺', region: 'Eastern Africa' },
  { code: 'mz', name: 'Mozambique', emoji: '🇲🇿', region: 'Eastern Africa' },
  { code: 'rw', name: 'Rwanda', emoji: '🇷🇼', region: 'Eastern Africa' },
  { code: 'sc', name: 'Seychelles', emoji: '🇸🇨', region: 'Eastern Africa' },
  { code: 'so', name: 'Somalia', emoji: '🇸🇴', region: 'Eastern Africa' },
  { code: 'ss', name: 'South Sudan', emoji: '🇸🇸', region: 'Eastern Africa' },
  { code: 'tz', name: 'Tanzania', emoji: '🇹🇿', region: 'Eastern Africa' },
  { code: 'ug', name: 'Uganda', emoji: '🇺🇬', region: 'Eastern Africa' },
  { code: 'zm', name: 'Zambia', emoji: '🇿🇲', region: 'Eastern Africa' },
  { code: 'zw', name: 'Zimbabwe', emoji: '🇿🇼', region: 'Eastern Africa' },

  // --- Southern Africa (6) ---
  { code: 'ao', name: 'Angola', emoji: '🇦🇴', region: 'Southern Africa' },
  { code: 'bw', name: 'Botswana', emoji: '🇧🇼', region: 'Southern Africa' },
  { code: 'sz', name: 'Eswatini', emoji: '🇸🇿', region: 'Southern Africa' },
  { code: 'ls', name: 'Lesotho', emoji: '🇱🇸', region: 'Southern Africa' },
  { code: 'na', name: 'Namibia', emoji: '🇳🇦', region: 'Southern Africa' },
  { code: 'za', name: 'South Africa', emoji: '🇿🇦', region: 'Southern Africa' }
];

export const COUNTRY_BY_CODE = Object.fromEntries(COUNTRIES.map((c) => [c.code, c]));

export function countryName(code) {
  return COUNTRY_BY_CODE[code]?.name || String(code).toUpperCase();
}

export function countryEmoji(code) {
  return COUNTRY_BY_CODE[code]?.emoji || '🏳️';
}
