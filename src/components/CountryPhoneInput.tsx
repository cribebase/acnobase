import { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronDown, Search } from 'lucide-react';
import { COUNTRIES, CountryOption, parseAndValidatePhone } from '../lib/countries';

interface CountryPhoneInputProps {
  country: CountryOption;
  onCountryChange: (c: CountryOption) => void;
  value: string;
  onChange: (val: string) => void;
  required?: boolean;
  label?: string;
  showValidation?: boolean;
}

export function CountryPhoneInput({
  country,
  onCountryChange,
  value,
  onChange,
  required = true,
  label = 'International phone number',
  showValidation = true,
}: CountryPhoneInputProps) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState('');
  const ref = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, []);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return COUNTRIES;
    return COUNTRIES.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        c.dial.includes(q) ||
        c.iso.toLowerCase().includes(q),
    );
  }, [search]);

  const check = value.trim() ? parseAndValidatePhone(value, country.iso) : null;

  return (
    <div ref={ref} className="relative space-y-1">
      {label && <label className="block text-xs font-medium text-slate-700">{label}</label>}
      <div className="flex items-stretch">
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          className="flex items-center gap-1.5 px-2.5 py-2 border border-r-0 border-slate-200 rounded-l-lg bg-slate-50 hover:bg-slate-100 text-xs text-slate-800 whitespace-nowrap shrink-0 cursor-pointer"
          aria-haspopup="listbox"
          aria-expanded={open}
        >
          <span aria-hidden="true">{country.flag}</span>
          <span className="font-mono">{country.dial}</span>
          <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
        </button>
        <input
          type="tel"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={country.example}
          required={required}
          className="flex-1 min-w-0 px-3 py-2 text-sm border border-slate-200 rounded-r-lg focus:outline-none focus:border-blue-500 font-mono"
        />
      </div>

      {open && (
        <div className="absolute left-0 top-full mt-1 w-full max-w-xs bg-white border border-slate-200 rounded-xl shadow-lg z-50 overflow-hidden">
          <div className="p-2 border-b border-slate-100 relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-4 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              autoFocus
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search country or code..."
              className="w-full pl-7 pr-2 py-1.5 text-xs border border-slate-200 rounded-md focus:outline-none focus:border-blue-500"
            />
          </div>
          <div className="max-h-56 overflow-y-auto divide-y divide-slate-50" role="listbox">
            {filtered.length === 0 ? (
              <div className="p-3 text-xs text-slate-500 text-center">No country matches "{search}"</div>
            ) : (
              filtered.map((c) => (
                <button
                  key={c.iso}
                  type="button"
                  onClick={() => {
                    onCountryChange(c);
                    setOpen(false);
                    setSearch('');
                  }}
                  className={`w-full px-3 py-2 text-left text-xs flex items-center justify-between gap-2 hover:bg-slate-50 cursor-pointer ${
                    c.iso === country.iso ? 'bg-blue-50 text-blue-800 font-medium' : 'text-slate-800'
                  }`}
                >
                  <span className="truncate flex items-center gap-2">
                    <span aria-hidden="true">{c.flag}</span>
                    <span className="truncate">{c.name}</span>
                  </span>
                  <span className="font-mono text-slate-500 shrink-0">{c.dial}</span>
                </button>
              ))
            )}
          </div>
        </div>
      )}

      {showValidation && check && (
        <p className={`text-[11px] font-mono ${check.valid ? 'text-emerald-700' : 'text-red-600'}`}>
          {check.valid ? `Valid E.164: ${check.e164}` : check.error}
        </p>
      )}
    </div>
  );
}
