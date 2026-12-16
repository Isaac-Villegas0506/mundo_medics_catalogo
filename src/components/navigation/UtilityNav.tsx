'use client';

import React from 'react';

interface UtilityNavProps {
settings: Record<string, string>;
onOpenLocation?: () => void;
}

/**
* Accesos de ubicación y redes, justo debajo de la cabecera.
* Mantiene el lenguaje de píldoras suaves del diseño anterior.
*/
export default function UtilityNav({ settings, onOpenLocation }: UtilityNavProps) {
const directionsUrl = settings.map_directions_url || '';
const showInstagram = settings.show_instagram !== 'false';
const showTiktok = settings.show_tiktok !== 'false';
const showFacebook = settings.show_facebook !== 'false';

const pillPrimary =
'flex min-h-10 shrink-0 items-center gap-2 rounded-lg bg-accent px-3.5 py-1.5 text-sm font-semibold text-white transition-colors hover:bg-accent/90 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2460DB]';
const pillSecondary =
'flex min-h-10 shrink-0 items-center gap-2 rounded-lg border border-line bg-surface px-3 py-1.5 text-sm font-medium text-ink-secondary transition-colors hover:border-line-strong hover:bg-surface-subtle focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2460DB] dark:border-white/10 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800';

return (
<nav
aria-label="Ubicación y redes sociales"
className="no-scrollbar mx-auto w-full max-w-[1240px] overflow-x-auto px-4 pb-1 pt-3 md:px-6 md:pt-3.5"
>
<div className="mx-auto flex w-max gap-2">
{onOpenLocation ? (
<button type="button" onClick={onOpenLocation} className={pillPrimary}>
<span className="material-symbols-outlined text-[16px]" aria-hidden="true">
location_on
</span>
Dirección
</button>
) : (
<a
href={directionsUrl || 'https://maps.app.goo.gl/ay9nCUgq9SYtcxGA7'}
target="_blank"
rel="noopener noreferrer"
className={pillPrimary}
>
<span className="material-symbols-outlined text-[16px]" aria-hidden="true">
location_on
</span>
Dirección
</a>
)}

{showTiktok && (
<a
href={settings.tiktok_url || 'https://tiktok.com'}
target="_blank"
rel="noopener noreferrer"
className={pillSecondary}
>
<svg className="h-4 w-4 fill-current" viewBox="0 0 24 24" aria-hidden="true">
<path d="M12.525.02c1.31-.02 2.61-.01 3.91-.02.08 1.53.63 3.09 1.75 4.17 1.12 1.11 2.7 1.62 4.24 1.79v4.03c-1.44-.05-2.89-.35-4.2-.97-.57-.26-1.1-.59-1.62-.93-.01 2.92.01 5.84-.02 8.75-.08 1.4-.54 2.79-1.35 3.94-1.31 1.92-3.58 3.17-5.91 3.21-1.43.08-2.86-.31-4.08-1.03-2.02-1.19-3.44-3.37-3.65-5.71-.02-.5-.03-1-.01-1.49.18-1.9 1.12-3.72 2.58-4.96 1.66-1.44 3.98-2.13 6.15-1.72.02 1.48-.04 2.96-.04 4.44-.99-.32-2.15-.23-3.02.37-.63.41-1.11 1.04-1.36 1.75-.21.51-.15 1.07-.14 1.61.24 1.64 1.82 3.02 3.5 2.87 1.12-.01 2.19-.66 2.77-1.61.19-.33.4-.67.41-1.06.1-1.79.06-3.57.07-5.36.01-4.03-.01-8.05.02-12.07z" />
</svg>
TikTok
</a>
)}

{showInstagram && (
<a
href={settings.instagram_url || 'https://instagram.com'}
target="_blank"
rel="noopener noreferrer"
className={pillSecondary}
>
<svg className="h-4 w-4 fill-current" viewBox="0 0 24 24" aria-hidden="true">
<path d="M12 2.163c3.204 0 3.584.012 4.85.07 3.252.148 4.771 1.691 4.919 4.919.058 1.265.069 1.645.069 4.849 0 3.205-.012 3.584-.069 4.849-.149 3.225-1.664 4.771-4.919 4.919-1.266.058-1.644.07-4.85.07-3.204 0-3.584-.012-4.849-.07-3.26-.149-4.771-1.699-4.919-4.92-.058-1.265-.07-1.644-.07-4.849 0-3.204.013-3.583.07-4.849.149-3.227 1.664-4.771 4.919-4.919 1.266-.057 1.645-.069 4.849-.069zM12 0C8.741 0 8.333.014 7.053.072 2.695.272.273 2.69.073 7.052.014 8.333 0 8.741 0 12c0 3.259.014 3.668.072 4.948.2 4.358 2.618 6.78 6.98 6.98C8.333 23.986 8.741 24 12 24c3.259 0 3.668-.014 4.948-.072 4.354-.2 6.782-2.618 6.979-6.98.059-1.28.073-1.689.073-4.948 0-3.259-.014-3.667-.072-4.947-.196-4.354-2.617-6.78-6.979-6.98C15.668.014 15.259 0 12 0zm0 5.838a6.162 6.162 0 100 12.324 6.162 6.162 0 000-12.324zM12 16a4 4 0 110-8 4 4 0 010 8zm6.406-11.845a1.44 1.44 0 100 2.881 1.44 1.44 0 000-2.881z" />
</svg>
Instagram
</a>
)}

{showFacebook && (
<a
href={settings.facebook_url || 'https://facebook.com'}
target="_blank"
rel="noopener noreferrer"
className={pillSecondary}
>
<svg className="h-4 w-4 fill-current" viewBox="0 0 24 24" aria-hidden="true">
<path d="M9 8h-3v4h3v12h5v-12h3.642l.358-4h-4v-1.667c0-.955.192-1.333 1.115-1.333h2.885v-5h-3.808c-3.596 0-5.192 1.583-5.192 4.615v3.385z" />
</svg>
Facebook
</a>
)}
</div>
</nav>
);
}
