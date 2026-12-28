import React from 'react';

type P = { size?: number; className?: string };
const base = (size: number) => ({
  width: size,
  height: size,
  viewBox: '0 0 24 24',
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 1.85,
  strokeLinecap: 'round' as const,
  strokeLinejoin: 'round' as const,
});

export const IconSparkles = ({ size = 18, className }: P) => (
  <svg {...base(size)} className={className}><path d="M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9L12 3z"/><path d="M19 3v4M21 5h-4M5 17v4M7 19H3"/></svg>
);
export const IconFilm = ({ size = 18, className }: P) => (
  <svg {...base(size)} className={className}><rect x="3" y="4" width="18" height="16" rx="2.5"/><path d="M7 4v16M17 4v16M3 9h4M3 15h4M17 9h4M17 15h4"/></svg>
);
export const IconSend = ({ size = 18, className }: P) => (
  <svg {...base(size)} className={className}><path d="M22 2L11 13"/><path d="M22 2l-7 20-4-9-9-4 20-7z"/></svg>
);
export const IconBulb = ({ size = 18, className }: P) => (
  <svg {...base(size)} className={className}><path d="M9 18h6M10 22h4M12 2a7 7 0 0 0-4 12.7c.6.5 1 1.2 1 2V17h6v-.3c0-.8.4-1.5 1-2A7 7 0 0 0 12 2z"/></svg>
);
export const IconChart = ({ size = 18, className }: P) => (
  <svg {...base(size)} className={className}><path d="M3 3v18h18"/><path d="M7 15l4-4 4 3 5-6"/></svg>
);
export const IconSliders = ({ size = 18, className }: P) => (
  <svg {...base(size)} className={className}><path d="M4 21v-7M4 10V3M12 21v-9M12 8V3M20 21v-5M20 12V3M1 14h6M9 8h6M17 16h6"/></svg>
);
export const IconMic = ({ size = 18, className }: P) => (
  <svg {...base(size)} className={className}><rect x="9" y="2" width="6" height="12" rx="3"/><path d="M5 10a7 7 0 0 0 14 0M12 19v3M8 22h8"/></svg>
);
export const IconPlay = ({ size = 16, className }: P) => (
  <svg {...base(size)} className={className}><polygon points="6 4 20 12 6 20 6 4" fill="currentColor" stroke="none"/></svg>
);
export const IconMegaphone = ({ size = 18, className }: P) => (
  <svg {...base(size)} className={className}><path d="M3 11l18-6v14L3 13v-2z"/><path d="M11.6 16.8a3 3 0 1 1-5.8-1.6"/></svg>
);
export const IconKey = ({ size = 18, className }: P) => (
  <svg {...base(size)} className={className}><circle cx="7.5" cy="15.5" r="4.5"/><path d="M21 2l-9.6 9.6M15.5 7.5l3 3"/></svg>
);
export const IconCheck = ({ size = 16, className }: P) => (
  <svg {...base(size)} className={className}><polyline points="20 6 9 17 4 12"/></svg>
);
export const IconShield = ({ size = 16, className }: P) => (
  <svg {...base(size)} className={className}><path d="M12 2l8 4v6c0 5-3.4 9.5-8 10-4.6-.5-8-5-8-10V6l8-4z"/></svg>
);
export const IconPlus = ({ size = 16, className }: P) => (
  <svg {...base(size)} className={className}><path d="M12 5v14M5 12h14"/></svg>
);
export const IconRefresh = ({ size = 15, className }: P) => (
  <svg {...base(size)} className={className}><path d="M21 2v6h-6M3 12a9 9 0 0 1 15.5-6.4L21 8M3 22v-6h6M21 12a9 9 0 0 1-15.5 6.4L3 16"/></svg>
);
export const IconDownload = ({ size = 15, className }: P) => (
  <svg {...base(size)} className={className}><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M7 10l5 5 5-5M12 15V3"/></svg>
);
export const IconScissors = ({ size = 17, className }: P) => (
  <svg {...base(size)} className={className}><circle cx="6" cy="6" r="3"/><circle cx="6" cy="18" r="3"/><path d="M20 4L8.12 15.88M14.47 14.48L20 20M8.12 8.12L12 12"/></svg>
);
