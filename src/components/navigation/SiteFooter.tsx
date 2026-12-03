'use client';

import React from 'react';

/**
* Cierre sobrio del catálogo. La ubicación y las redes viven ahora en
* la franja secundaria de la cabecera para tenerlas siempre a mano.
*/
export default function SiteFooter() {
return (
<footer className="mx-auto mt-12 w-full max-w-[1240px] border-t border-line/80 px-4 pb-6 pt-8 md:px-6 md:pt-10">
<div className="flex flex-col gap-6 md:flex-row md:items-start md:justify-between">
<div className="max-w-[300px]">
<p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-ink-subtle">
Mundo Medics
</p>
<p className="mt-2 text-[13px] leading-relaxed text-ink-secondary">
Indumentaria médica seleccionada. Atención personalizada por WhatsApp.
</p>
</div>

<p className="max-w-[300px] text-[10px] leading-relaxed text-ink-subtle md:text-right">
Catálogo informativo. Tallas y disponibilidad se confirman por WhatsApp.
</p>
</div>
</footer>
);
}
