'use client';

import React from 'react';
import { usePathname } from 'next/navigation';
import PushInviteModal from '@/components/PushInviteModal';

/**
 * Fase 54 — Monta la invitación a notificaciones push solo en la tienda
 * pública. En el panel de administración no aparece nunca.
 */
export default function PushNotificationsRoot() {
  const pathname = usePathname() || '/';
  if (pathname.startsWith('/admin')) return null;
  return <PushInviteModal />;
}
