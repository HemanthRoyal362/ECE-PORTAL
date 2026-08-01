export const ALUMNI_THEME = {
  pageBg: '#ffffff',
  accent: '#8b0000',
  accentMuted: '#b56a47',
  title: '#5f2314',
  subtitle: '#60708a',
  cardBorder: '#eddcd1',
  softBorder: '#f0dfd5',
  shellShadow: '0 18px 42px rgba(91, 32, 21, 0.08)',
  strongShadow: '0 20px 48px rgba(91, 32, 21, 0.08)',
  shellSurface:
    'linear-gradient(135deg, rgba(255,255,255,0.98) 0%, rgba(255,249,245,0.97) 60%, rgba(252,243,238,0.98) 100%)',
  headerSurface:
    'linear-gradient(135deg, rgba(181,106,71,0.08) 0%, rgba(139,0,0,0.05) 55%, rgba(201,128,94,0.10) 100%)',
  panelSurface: 'linear-gradient(135deg, rgba(181,106,71,0.05) 0%, rgba(139,0,0,0.03) 100%)',
} as const;

export const alumniFieldLabelClass =
  'text-[11px] font-semibold uppercase tracking-[0.18em] text-[#8a523e]';

export const alumniInputClass =
  'h-11 rounded-xl border-[#dcc0b3] bg-[#fffaf6] text-[#351b12] placeholder:text-[#9c7d70] focus-visible:border-[#b56a47] focus-visible:ring-[#8b0000]/10';

export const alumniTextareaClass =
  'rounded-xl border-[#dcc0b3] bg-[#fffaf6] text-[#351b12] placeholder:text-[#9c7d70] focus-visible:border-[#b56a47] focus-visible:ring-[#8b0000]/10';

export const alumniSelectTriggerClass =
  'h-11 rounded-xl border-[#dcc0b3] bg-[#fffaf6] text-[#351b12] focus:ring-[#8b0000]/10';

export const alumniToggleRowClass =
  'flex flex-col gap-3 rounded-[1.25rem] border border-[#edd9d2] bg-[#fffaf7] p-4 shadow-[0_10px_24px_rgba(91,32,21,0.04)] sm:flex-row sm:items-center sm:justify-between';

export const alumniPageClass = 'space-y-6 px-4 py-6 sm:px-6 md:px-0';
