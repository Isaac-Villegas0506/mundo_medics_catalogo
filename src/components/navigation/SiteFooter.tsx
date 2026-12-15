'use client';

import React from 'react';

/**
* Cierre sobrio del catálogo. La ubicación y las redes viven ahora en
* la franja secundaria de la cabecera para tenerlas siempre a mano.
*/
export default function SiteFooter() {
return (
<footer className="mx-auto mt-16 w-full max-w-[1240px] border-t border-line px-4 pb-8 pt-8 md:px-6 md:pt-10">
<div className="flex flex-col gap-5 md:flex-row md:items-start md:justify-between">
<div className="max-w-[420px]">
<p className="text-sm font-semibold text-ink">
Mundo Medics
</p>
<p className="mt-2 text-sm leading-relaxed text-ink-secondary">
Indumentaria médica seleccionada. Atención personalizada por WhatsApp.
</p>
</div>

<p className="max-w-[360px] text-xs leading-relaxed text-ink-muted md:text-right">
Catálogo informativo. Tallas y disponibilidad se confirman por WhatsApp.
</p>
</div>
</footer>
);
}
