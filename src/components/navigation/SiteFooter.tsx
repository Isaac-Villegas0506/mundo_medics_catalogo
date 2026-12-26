'use client';

import React from 'react';
import { BUSINESS, BUSINESS_ADDRESS_LINE, resolveSeo } from '@/utils/businessInfo';
import PushFooterControl from '@/components/PushFooterControl';

/**
* Cierre sobrio del catálogo. La ubicación y las redes viven ahora en
* la franja secundaria de la cabecera para tenerlas siempre a mano.
*
* Incluye el NAP real (nombre, dirección y teléfono) idéntico al perfil de
* Google Maps: Google lo usa para confirmar que la web y la ficha son el
* mismo negocio. Los datos salen de `settings` si el admin los editó.
*/
export default function SiteFooter({ settings }: { settings?: Record<string, string> }) {
const seo = resolveSeo(settings);
const phoneDigits = seo.businessPhone.replace(/[^\d]/g, '');

return (
<footer className="mx-auto mt-16 w-full max-w-[1240px] border-t border-line px-4 pb-8 pt-8 md:px-6 md:pt-10">
<div className="flex flex-col gap-5 md:flex-row md:items-start md:justify-between">
<div className="max-w-[460px]">
<p className="text-sm font-semibold text-ink">
{BUSINESS.fullName}
</p>
<p className="mt-2 text-sm leading-relaxed text-ink-secondary">
{seo.businessDescription}
</p>
</div>

<div className="text-xs leading-relaxed text-ink-muted md:text-right">
<p className="font-medium text-ink-secondary">
{seo.businessStreet}, {BUSINESS.district} {BUSINESS.postalCode}
</p>
<p className="mt-1">
Teléfono / WhatsApp:{' '}
<a
href={`https://wa.me/${phoneDigits}`}
target="_blank"
rel="noopener noreferrer"
className="text-ink-secondary underline underline-offset-2 hover:text-ink"
>
{BUSINESS.phoneDisplay}
</a>
</p>
<p className="mt-1">{seo.businessHours}</p>
<p className="mt-2">
Catálogo informativo. Tallas y disponibilidad se confirman por WhatsApp.
</p>
<PushFooterControl />
</div>
</div>
</footer>
);
}
