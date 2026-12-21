import { CountryCode, parsePhoneNumberFromString } from 'libphonenumber-js';

export interface CountryOption {
  iso: CountryCode;
  name: string;
  dial: string;
  flag: string;
  currency: string;
  example: string;
}

export const COUNTRIES: CountryOption[] = [
  { iso: 'BD', name: 'Bangladesh', dial: '+880', flag: '🇧🇩', currency: 'BDT', example: '1712 345678' },
  { iso: 'US', name: 'United States', dial: '+1', flag: '🇺🇸', currency: 'USD', example: '201 555 0123' },
  { iso: 'GB', name: 'United Kingdom', dial: '+44', flag: '🇬🇧', currency: 'GBP', example: '7400 123456' },
  { iso: 'CA', name: 'Canada', dial: '+1', flag: '🇨🇦', currency: 'CAD', example: '416 555 0199' },
  { iso: 'IN', name: 'India', dial: '+91', flag: '🇮🇳', currency: 'INR', example: '98765 43210' },
  { iso: 'AU', name: 'Australia', dial: '+61', flag: '🇦🇺', currency: 'AUD', example: '412 345 678' },
  { iso: 'DE', name: 'Germany', dial: '+49', flag: '🇩🇪', currency: 'EUR', example: '151 23456789' },
  { iso: 'FR', name: 'France', dial: '+33', flag: '🇫🇷', currency: 'EUR', example: '6 12 34 56 78' },
  { iso: 'AE', name: 'United Arab Emirates', dial: '+971', flag: '🇦🇪', currency: 'AED', example: '50 123 4567' },
  { iso: 'SA', name: 'Saudi Arabia', dial: '+966', flag: '🇸🇦', currency: 'SAR', example: '51 234 5678' },
  { iso: 'SG', name: 'Singapore', dial: '+65', flag: '🇸🇬', currency: 'SGD', example: '8123 4567' },
  { iso: 'MY', name: 'Malaysia', dial: '+60', flag: '🇲🇾', currency: 'MYR', example: '12 345 6789' },
  { iso: 'JP', name: 'Japan', dial: '+81', flag: '🇯🇵', currency: 'JPY', example: '90 1234 5678' },
  { iso: 'KR', name: 'South Korea', dial: '+82', flag: '🇰🇷', currency: 'KRW', example: '10 1234 5678' },
  { iso: 'PK', name: 'Pakistan', dial: '+92', flag: '🇵🇰', currency: 'PKR', example: '301 2345678' },
  { iso: 'NP', name: 'Nepal', dial: '+977', flag: '🇳🇵', currency: 'NPR', example: '984 1234567' },
  { iso: 'LK', name: 'Sri Lanka', dial: '+94', flag: '🇱🇰', currency: 'LKR', example: '71 234 5678' },
  { iso: 'ID', name: 'Indonesia', dial: '+62', flag: '🇮🇩', currency: 'IDR', example: '812 3456 7890' },
  { iso: 'PH', name: 'Philippines', dial: '+63', flag: '🇵🇭', currency: 'PHP', example: '917 123 4567' },
  { iso: 'TH', name: 'Thailand', dial: '+66', flag: '🇹🇭', currency: 'THB', example: '81 234 5678' },
  { iso: 'VN', name: 'Vietnam', dial: '+84', flag: '🇻🇳', currency: 'VND', example: '91 234 56 78' },
  { iso: 'CN', name: 'China', dial: '+86', flag: '🇨🇳', currency: 'CNY', example: '138 0013 8000' },
  { iso: 'HK', name: 'Hong Kong', dial: '+852', flag: '🇭🇰', currency: 'HKD', example: '5123 4567' },
  { iso: 'TW', name: 'Taiwan', dial: '+886', flag: '🇹🇼', currency: 'TWD', example: '912 345 678' },
  { iso: 'NZ', name: 'New Zealand', dial: '+64', flag: '🇳🇿', currency: 'NZD', example: '21 123 4567' },
  { iso: 'QA', name: 'Qatar', dial: '+974', flag: '🇶🇦', currency: 'QAR', example: '3312 3456' },
  { iso: 'KW', name: 'Kuwait', dial: '+965', flag: '🇰🇼', currency: 'KWD', example: '5012 3456' },
  { iso: 'OM', name: 'Oman', dial: '+968', flag: '🇴🇲', currency: 'OMR', example: '9212 3456' },
  { iso: 'BH', name: 'Bahrain', dial: '+973', flag: '🇧🇭', currency: 'BHD', example: '3600 1234' },
  { iso: 'TR', name: 'Turkey', dial: '+90', flag: '🇹🇷', currency: 'TRY', example: '501 234 56 78' },
  { iso: 'EG', name: 'Egypt', dial: '+20', flag: '🇪🇬', currency: 'EGP', example: '10 0123 4567' },
  { iso: 'NG', name: 'Nigeria', dial: '+234', flag: '🇳🇬', currency: 'NGN', example: '802 123 4567' },
  { iso: 'ZA', name: 'South Africa', dial: '+27', flag: '🇿🇦', currency: 'ZAR', example: '71 123 4567' },
  { iso: 'KE', name: 'Kenya', dial: '+254', flag: '🇰🇪', currency: 'KES', example: '712 345678' },
  { iso: 'GH', name: 'Ghana', dial: '+233', flag: '🇬🇭', currency: 'GHS', example: '24 123 4567' },
  { iso: 'MA', name: 'Morocco', dial: '+212', flag: '🇲🇦', currency: 'MAD', example: '650 123456' },
  { iso: 'IT', name: 'Italy', dial: '+39', flag: '🇮🇹', currency: 'EUR', example: '312 345 6789' },
  { iso: 'ES', name: 'Spain', dial: '+34', flag: '🇪🇸', currency: 'EUR', example: '612 34 56 78' },
  { iso: 'NL', name: 'Netherlands', dial: '+31', flag: '🇳🇱', currency: 'EUR', example: '6 12345678' },
  { iso: 'BE', name: 'Belgium', dial: '+32', flag: '🇧🇪', currency: 'EUR', example: '470 12 34 56' },
  { iso: 'CH', name: 'Switzerland', dial: '+41', flag: '🇨🇭', currency: 'CHF', example: '78 123 45 67' },
  { iso: 'AT', name: 'Austria', dial: '+43', flag: '🇦🇹', currency: 'EUR', example: '664 123456' },
  { iso: 'SE', name: 'Sweden', dial: '+46', flag: '🇸🇪', currency: 'SEK', example: '70 123 45 67' },
  { iso: 'NO', name: 'Norway', dial: '+47', flag: '🇳🇴', currency: 'NOK', example: '406 12 345' },
  { iso: 'DK', name: 'Denmark', dial: '+45', flag: '🇩🇰', currency: 'DKK', example: '32 12 34 56' },
  { iso: 'FI', name: 'Finland', dial: '+358', flag: '🇫🇮', currency: 'EUR', example: '41 2345678' },
  { iso: 'IE', name: 'Ireland', dial: '+353', flag: '🇮🇪', currency: 'EUR', example: '85 012 3456' },
  { iso: 'PT', name: 'Portugal', dial: '+351', flag: '🇵🇹', currency: 'EUR', example: '912 345 678' },
  { iso: 'PL', name: 'Poland', dial: '+48', flag: '🇵🇱', currency: 'PLN', example: '512 345 678' },
  { iso: 'CZ', name: 'Czechia', dial: '+420', flag: '🇨🇿', currency: 'CZK', example: '601 123 456' },
  { iso: 'GR', name: 'Greece', dial: '+30', flag: '🇬🇷', currency: 'EUR', example: '691 234 5678' },
  { iso: 'RO', name: 'Romania', dial: '+40', flag: '🇷🇴', currency: 'RON', example: '712 034 567' },
  { iso: 'HU', name: 'Hungary', dial: '+36', flag: '🇭🇺', currency: 'HUF', example: '20 123 4567' },
  { iso: 'UA', name: 'Ukraine', dial: '+380', flag: '🇺🇦', currency: 'UAH', example: '50 123 4567' },
  { iso: 'BR', name: 'Brazil', dial: '+55', flag: '🇧🇷', currency: 'BRL', example: '11 96123 4567' },
  { iso: 'MX', name: 'Mexico', dial: '+52', flag: '🇲🇽', currency: 'MXN', example: '55 1234 5678' },
  { iso: 'AR', name: 'Argentina', dial: '+54', flag: '🇦🇷', currency: 'ARS', example: '9 11 2345 6789' },
  { iso: 'CL', name: 'Chile', dial: '+56', flag: '🇨🇱', currency: 'CLP', example: '9 6123 4567' },
  { iso: 'CO', name: 'Colombia', dial: '+57', flag: '🇨🇴', currency: 'COP', example: '321 1234567' },
  { iso: 'PE', name: 'Peru', dial: '+51', flag: '🇵🇪', currency: 'PEN', example: '912 345 678' },
  { iso: 'JO', name: 'Jordan', dial: '+962', flag: '🇯🇴', currency: 'JOD', example: '7 9012 3456' },
  { iso: 'LB', name: 'Lebanon', dial: '+961', flag: '🇱🇧', currency: 'USD', example: '71 123 456' },
  { iso: 'MV', name: 'Maldives', dial: '+960', flag: '🇲🇻', currency: 'MVR', example: '771 2345' },
  { iso: 'BT', name: 'Bhutan', dial: '+975', flag: '🇧🇹', currency: 'BTN', example: '17 12 34 56' },
  { iso: 'MM', name: 'Myanmar', dial: '+95', flag: '🇲🇲', currency: 'MMK', example: '9 212 3456' },
  { iso: 'KH', name: 'Cambodia', dial: '+855', flag: '🇰🇭', currency: 'KHR', example: '91 234 567' },
  { iso: 'IL', name: 'Israel', dial: '+972', flag: '🇮🇱', currency: 'ILS', example: '50 234 5678' },
  { iso: 'RU', name: 'Russia', dial: '+7', flag: '🇷🇺', currency: 'RUB', example: '912 345 67 89' },
  { iso: 'KZ', name: 'Kazakhstan', dial: '+7', flag: '🇰🇿', currency: 'KZT', example: '771 000 9998' },
  { iso: 'UZ', name: 'Uzbekistan', dial: '+998', flag: 'UZ', currency: 'UZS', example: '91 234 56 78' },
  { iso: 'ET', name: 'Ethiopia', dial: '+251', flag: '🇪🇹', currency: 'ETB', example: '91 123 4567' },
  { iso: 'TZ', name: 'Tanzania', dial: '+255', flag: '🇹🇿', currency: 'TZS', example: '621 234 567' },
  { iso: 'UG', name: 'Uganda', dial: '+256', flag: '🇺🇬', currency: 'UGX', example: '712 345678' },
  { iso: 'DZ', name: 'Algeria', dial: '+213', flag: '🇩🇿', currency: 'DZD', example: '551 23 45 67' },
  { iso: 'TN', name: 'Tunisia', dial: '+216', flag: '🇹🇳', currency: 'TND', example: '20 123 456' },
  { iso: 'SN', name: 'Senegal', dial: '+221', flag: '🇸🇳', currency: 'XOF', example: '70 123 45 67' },
  { iso: 'CM', name: 'Cameroon', dial: '+237', flag: 'CM', currency: 'XAF', example: '6 71 23 45 67' },
  { iso: 'BG', name: 'Bulgaria', dial: '+359', flag: '🇧🇬', currency: 'BGN', example: '48 123 456' },
  { iso: 'HR', name: 'Croatia', dial: '+385', flag: '🇭🇷', currency: 'EUR', example: '92 123 4567' },
  { iso: 'SK', name: 'Slovakia', dial: '+421', flag: '🇸🇰', currency: 'EUR', example: '912 123 456' },
  { iso: 'SI', name: 'Slovenia', dial: '+386', flag: '🇸🇮', currency: 'EUR', example: '31 234 567' },
  { iso: 'LT', name: 'Lithuania', dial: '+370', flag: '🇱🇹', currency: 'EUR', example: '612 34567' },
  { iso: 'LV', name: 'Latvia', dial: '+371', flag: '🇱🇻', currency: 'EUR', example: '21 234 567' },
  { iso: 'EE', name: 'Estonia', dial: '+372', flag: '🇪🇪', currency: 'EUR', example: '5123 4567' },
  { iso: 'IS', name: 'Iceland', dial: '+354', flag: '🇮🇸', currency: 'ISK', example: '611 1234' },
  { iso: 'LU', name: 'Luxembourg', dial: '+352', flag: '🇱🇺', currency: 'EUR', example: '628 123 456' },
  { iso: 'MT', name: 'Malta', dial: '+356', flag: '🇲🇹', currency: 'EUR', example: '9696 1234' },
  { iso: 'CY', name: 'Cyprus', dial: '+357', flag: '🇨🇾', currency: 'EUR', example: '96 123456' },
  { iso: 'RS', name: 'Serbia', dial: '+381', flag: '🇷🇸', currency: 'RSD', example: '60 1234567' },
  { iso: 'GE', name: 'Georgia', dial: '+995', flag: '🇬🇪', currency: 'GEL', example: '555 12 34 56' },
  { iso: 'AM', name: 'Armenia', dial: '+374', flag: '🇦🇲', currency: 'AMD', example: '77 123456' },
  { iso: 'AZ', name: 'Azerbaijan', dial: '+994', flag: '🇦🇿', currency: 'AZN', example: '40 123 45 67' },
  { iso: 'IQ', name: 'Iraq', dial: '+964', flag: '🇮🇶', currency: 'IQD', example: '791 234 5678' },
  { iso: 'AF', name: 'Afghanistan', dial: '+93', flag: '🇦🇫', currency: 'AFN', example: '70 123 4567' },
  { iso: 'EC', name: 'Ecuador', dial: '+593', flag: '🇪🇨', currency: 'USD', example: '99 123 4567' },
  { iso: 'UY', name: 'Uruguay', dial: '+598', flag: '🇺🇾', currency: 'UYU', example: '94 231 234' },
  { iso: 'CR', name: 'Costa Rica', dial: '+506', flag: '🇨🇷', currency: 'CRC', example: '8312 3456' },
  { iso: 'PA', name: 'Panama', dial: '+507', flag: '🇵🇦', currency: 'USD', example: '6123 4567' },
  { iso: 'DO', name: 'Dominican Republic', dial: '+1', flag: '🇩🇴', currency: 'DOP', example: '809 234 5678' },
  { iso: 'JM', name: 'Jamaica', dial: '+1', flag: '🇯🇲', currency: 'JMD', example: '876 210 1234' },
].map((c) => ({
  ...c,
  iso: c.iso as CountryCode,
  flag:
    c.flag.length === 2
      ? String.fromCodePoint(...c.iso.split('').map((ch) => 127397 + ch.charCodeAt(0)))
      : c.flag,
}));

export function detectDefaultCountry(): CountryOption {
  try {
    const lang = navigator.language || '';
    const parts = lang.split('-');
    if (parts.length >= 2) {
      const region = parts[parts.length - 1].toUpperCase();
      const found = COUNTRIES.find((c) => c.iso === region);
      if (found) return found;
    }
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || '';
    if (tz.includes('Dhaka')) return COUNTRIES[0];
    if (tz.includes('America/New_York') || tz.includes('America/Los_Angeles') || tz.includes('America/Chicago')) {
      return COUNTRIES.find((c) => c.iso === 'US') || COUNTRIES[0];
    }
    if (tz.includes('Europe/London')) return COUNTRIES.find((c) => c.iso === 'GB') || COUNTRIES[0];
    if (tz.includes('Kolkata')) return COUNTRIES.find((c) => c.iso === 'IN') || COUNTRIES[0];
    if (tz.includes('Dubai')) return COUNTRIES.find((c) => c.iso === 'AE') || COUNTRIES[0];
    if (tz.includes('Singapore')) return COUNTRIES.find((c) => c.iso === 'SG') || COUNTRIES[0];
    if (tz.includes('Sydney')) return COUNTRIES.find((c) => c.iso === 'AU') || COUNTRIES[0];
  } catch {
    // default fallback
  }
  return COUNTRIES[0];
}

export function getUserLocaleMeta(country?: CountryOption): {
  countryCode: string;
  locale: string;
  timezone: string;
  preferredCurrency: string;
} {
  let locale = 'en-US';
  let timezone = 'UTC';
  try {
    locale = navigator.language || 'en-US';
    timezone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  } catch {
    // ignore
  }
  return {
    countryCode: country?.iso || 'BD',
    locale,
    timezone,
    preferredCurrency: country?.currency || 'BDT',
  };
}

export function parseAndValidatePhone(
  rawInput: string,
  defaultCountryIso: CountryCode = 'BD',
): { valid: boolean; e164: string; international: string; country?: CountryCode; error?: string } {
  const trimmed = rawInput.trim();
  if (!trimmed) {
    return { valid: false, e164: '', international: '', error: 'Enter a phone number.' };
  }
  const parsed = parsePhoneNumberFromString(trimmed, defaultCountryIso);
  if (!parsed || !parsed.isValid()) {
    return {
      valid: false,
      e164: '',
      international: '',
      error: `Enter a valid phone number for ${defaultCountryIso} or include your country code (e.g., +447400123456).`,
    };
  }
  return {
    valid: true,
    e164: parsed.number,
    international: parsed.formatInternational(),
    country: parsed.country,
  };
}

export function maskE164Phone(e164: string): string {
  if (!e164 || e164.length < 6) return '****';
  return `${e164.slice(0, 4)}****${e164.slice(-3)}`;
}
