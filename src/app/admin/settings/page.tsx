'use client';

import React, { useState, useEffect } from 'react';
import { supabase } from '@/utils/supabase/client';
import { validateImageFile } from '@/utils/imageUpload';
import { sanitizeMapEmbedUrl } from '@/utils/mapUrl';
import { uploadToImageKit } from '@/utils/imageUploadClient';
import { invalidateSettingsCache } from '@/utils/settingsCache';
import { revalidateCatalog } from '@/app/admin/actions';
import AdminDialog from '@/components/admin/AdminDialog';
import { logActivity } from '@/utils/activityLog';

export default function AdminSettingsPage() {
  const [settings, setSettings] = useState({
    whatsapp_number: '',
    instagram_url: '',
    tiktok_url: '',
    facebook_url: '',
    show_instagram: 'true',
    show_tiktok: 'true',
    show_facebook: 'true',
    map_iframe_url: '',
    map_photo_url: '',
    map_directions_url: '',
  });
  const [isLoading, setIsLoading] = useState(true);
  /* Fase 34: si la carga falla, NO se permite guardar. Antes se mostraban los
     campos vacíos y al pulsar «Guardar» se sobrescribían los ajustes reales
     con cadenas vacías. */
  const [loadError, setLoadError] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [saveMessage, setSaveMessage] = useState('');
  /* Fase 17: modal de resultado (éxito o error), cerrable por el usuario. */
  const [dialog, setDialog] = useState<{
    variant: 'success' | 'error';
    title: string;
    body: string;
  } | null>(null);

  const fetchSettings = async (showSpinner = true) => {
    /* Fase 11: `isLoading` arranca en true, así que el primer render no necesita
       volver a activarlo (evita setState síncrono dentro del efecto). */
    if (showSpinner) setIsLoading(true);
    setLoadError(false);
    try {
      const { data, error } = await supabase.from('settings').select('*');
      if (error || !data) {
        console.error('Error cargando ajustes:', error);
        setLoadError(true);
      } else {
        const loadedSettings = { ...settings };
        data.forEach(item => {
          if (item.key in loadedSettings) {
            loadedSettings[item.key as keyof typeof settings] = item.value;
          }
        });
        setSettings(loadedSettings);
      }
    } catch (e) {
      console.error('Error cargando ajustes:', e);
      setLoadError(true);
    }
    setIsLoading(false);
  };

  /* Fase 11: efecto después de la función que usa (evita el error de acceso
     antes de la declaración). */
  useEffect(() => {
    fetchSettings(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleChange = (key: string, value: string) => {
    let finalValue = value;

    // Si el usuario pega el HTML del iframe, extraemos y validamos solo el enlace.
    if (key === 'map_iframe_url') {
      finalValue = sanitizeMapEmbedUrl(value);
    }

    setSettings(prev => ({ ...prev, [key]: finalValue }));
  };

  const handleSave = async () => {
    if (loadError || isLoading) return;
    setIsSaving(true);
    setSaveMessage('');

    try {
      const updates = Object.entries(settings).map(([key, value]) => ({ key, value }));
      const { error } = await supabase.from('settings').upsert(updates, { onConflict: 'key' });

      if (error) throw error;

      // Invalidar la caché de ajustes para que la tienda pública vea el cambio.
      invalidateSettingsCache();

      // Fase 7 (1.5): la portada pública también cachea los ajustes
      // (WhatsApp, redes, mapa), así que hay que revalidarla en el servidor.
      await revalidateCatalog();

      // Dispatch an event so the client app can update dynamically
      window.dispatchEvent(new Event('settingsUpdated'));

      logActivity({ action: 'update', entity: 'settings', entityName: 'Ajustes generales' });

      /* Fase 17: modal de éxito en vez de un texto que desaparecía solo. */
      setDialog({ variant: 'success', title: 'Configuración guardada', body: 'Los cambios ya están visibles en la tienda pública.' });
    } catch (e) {
      setDialog({
        variant: 'error',
        title: 'No se pudo guardar',
        body: 'Revisa tu conexión e inténtalo de nuevo. Si el problema continúa, la tabla de ajustes podría no existir.',
      });
    }
    
    setIsSaving(false);
  };

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const validationError = validateImageFile(file);
    if (validationError) {
      // Fase 7 (1.10): aviso en la interfaz, sin alert() bloqueante.
      setSaveMessage(validationError);
      setTimeout(() => setSaveMessage(''), 4000);
      e.target.value = '';
      return;
    }

    setIsUploading(true);
    try {
      const secureUrl = await uploadToImageKit(file);
      handleChange('map_photo_url', secureUrl);
    } catch (e) {
      console.error(e);
      setSaveMessage('Error al subir la imagen. Intenta de nuevo.');
      setTimeout(() => setSaveMessage(''), 4000);
    } finally {
      setIsUploading(false);
      e.target.value = '';
    }
  };

  return (
    <main className="flex-1 p-4 md:p-8 w-full max-w-4xl mx-auto flex flex-col gap-6 pb-[100px] md:pb-8">
      
      {/* Cabecera. Fase 34: misma escala y offset que el resto del panel
          (el header del shell mide 56px en móvil y 64px en escritorio). */}
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 bg-white/80 backdrop-blur-md p-4 md:px-6 md:py-4 rounded-3xl md:sticky md:top-[72px] z-30 shadow-sm border border-black/5">
        <div>
          <h2 className="text-[24px] md:text-[30px] font-semibold tracking-tight text-[#1a1a1a] leading-tight">
            Ajustes Generales
          </h2>
          <p className="text-[13px] md:text-sm text-[#888] mt-1">
            Información, redes y mapa
          </p>
        </div>
        <div className="flex gap-3">
          <button
            onClick={handleSave}
            disabled={isSaving || isLoading || loadError}
            title={loadError ? 'Primero hay que cargar los ajustes' : undefined}
            className="bg-[#1a1a1a] text-white font-semibold text-sm px-6 py-2.5 rounded-xl hover:bg-[#333] transition-colors shadow-md disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {isSaving ? 'Guardando...' : 'Guardar Cambios'}
          </button>
        </div>
      </div>

      {/* Fase 34: error de carga visible y sin permitir sobrescribir con vacíos. */}
      {loadError && !isLoading && (
        <div role="alert" className="flex flex-col gap-3 rounded-2xl border border-[#f0c0c0] bg-[#fdf3f3] p-4 text-sm text-[#a33] sm:flex-row sm:items-center sm:justify-between">
          <span className="flex items-start gap-2">
            <span className="material-symbols-outlined text-[18px] shrink-0">error</span>
            No se pudieron cargar los ajustes. Guardar está desactivado para no borrar la configuración actual.
          </span>
          <button
            onClick={() => fetchSettings()}
            className="shrink-0 self-start rounded-xl bg-white px-4 py-2 text-xs font-semibold text-[#a33] ring-1 ring-[#f0c0c0] hover:bg-[#fff] sm:self-auto"
          >
            Reintentar
          </button>
        </div>
      )}
      
      {/* Fase 17: los avisos de validación siguen inline (son de campo);
          el resultado de guardar se muestra en un modal cerrable. */}
      {saveMessage && (
        <div className="bg-[#fff8e1] border border-[#f57f17]/30 text-[#8a5a00] p-3 rounded-xl text-sm font-medium">
          {saveMessage}
        </div>
      )}

      {isLoading ? (
        /* Fase 13: esqueleto de los paneles de ajustes. */
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-start" aria-hidden="true">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="w-full bg-white rounded-3xl p-6 border border-black/5">
              <div className="h-5 w-36 rounded skeleton-shimmer mb-5" />
              <div className="h-11 w-full rounded-xl skeleton-shimmer mb-3" />
              <div className="h-11 w-full rounded-xl skeleton-shimmer mb-3" />
              <div className="h-11 w-2/3 rounded-xl skeleton-shimmer" />
            </div>
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-start">
          {/* Contacto */}
          <div className="w-full bg-white rounded-3xl p-6 shadow-[0_2px_12px_rgba(0,0,0,0.03)] border border-black/5 flex flex-col gap-4">
            <h3 className="font-semibold text-lg text-[#1a1a1a] mb-2">Contacto General</h3>
            <div>
              <label className="block text-[11px] font-semibold text-[#aaa] uppercase tracking-wider mb-2">Número de WhatsApp</label>
              <input
                type="text"
                value={settings.whatsapp_number}
                onChange={e => handleChange('whatsapp_number', e.target.value)}
                className="w-full bg-[#f8f8f6] border border-transparent focus:border-black/10 outline-none rounded-xl px-4 py-3 text-sm text-[#1a1a1a] transition-all focus:bg-white"
                placeholder="Ej. +51987654321"
              />
            </div>
          </div>

          {/* Redes Sociales */}
          <div className="w-full bg-white rounded-3xl p-6 shadow-[0_2px_12px_rgba(0,0,0,0.03)] border border-black/5 flex flex-col gap-4">
            <h3 className="font-semibold text-lg text-[#1a1a1a] mb-2">Redes Sociales</h3>
            <div>
              <div className="flex items-center justify-between mb-2">
                <label className="text-[11px] font-semibold text-[#aaa] uppercase tracking-wider">Instagram</label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <span className="text-xs font-medium text-[#555]">Mostrar</span>
                  <input 
                    type="checkbox" 
                    checked={settings.show_instagram !== 'false'} 
                    onChange={e => handleChange('show_instagram', e.target.checked ? 'true' : 'false')}
                    className="w-4 h-4 text-[#1a1a1a] rounded focus:ring-[#1a1a1a] border-gray-300"
                  />
                </label>
              </div>
              <input
                type="text"
                value={settings.instagram_url}
                onChange={e => handleChange('instagram_url', e.target.value)}
                className="w-full bg-[#f8f8f6] border border-transparent focus:border-black/10 outline-none rounded-xl px-4 py-3 text-sm text-[#1a1a1a] transition-all focus:bg-white"
                placeholder="https://instagram.com/tu_usuario"
              />
            </div>
            <div>
              <div className="flex items-center justify-between mb-2">
                <label className="text-[11px] font-semibold text-[#aaa] uppercase tracking-wider">TikTok</label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <span className="text-xs font-medium text-[#555]">Mostrar</span>
                  <input 
                    type="checkbox" 
                    checked={settings.show_tiktok !== 'false'} 
                    onChange={e => handleChange('show_tiktok', e.target.checked ? 'true' : 'false')}
                    className="w-4 h-4 text-[#1a1a1a] rounded focus:ring-[#1a1a1a] border-gray-300"
                  />
                </label>
              </div>
              <input
                type="text"
                value={settings.tiktok_url}
                onChange={e => handleChange('tiktok_url', e.target.value)}
                className="w-full bg-[#f8f8f6] border border-transparent focus:border-black/10 outline-none rounded-xl px-4 py-3 text-sm text-[#1a1a1a] transition-all focus:bg-white"
                placeholder="https://tiktok.com/@tu_usuario"
              />
            </div>
            <div>
              <div className="flex items-center justify-between mb-2">
                <label className="text-[11px] font-semibold text-[#aaa] uppercase tracking-wider">Facebook</label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <span className="text-xs font-medium text-[#555]">Mostrar</span>
                  <input 
                    type="checkbox" 
                    checked={settings.show_facebook !== 'false'} 
                    onChange={e => handleChange('show_facebook', e.target.checked ? 'true' : 'false')}
                    className="w-4 h-4 text-[#1a1a1a] rounded focus:ring-[#1a1a1a] border-gray-300"
                  />
                </label>
              </div>
              <input
                type="text"
                value={settings.facebook_url}
                onChange={e => handleChange('facebook_url', e.target.value)}
                className="w-full bg-[#f8f8f6] border border-transparent focus:border-black/10 outline-none rounded-xl px-4 py-3 text-sm text-[#1a1a1a] transition-all focus:bg-white"
                placeholder="https://facebook.com/tu_pagina"
              />
            </div>
          </div>

          {/* Ubicación y Mapa */}
          <div className="w-full md:col-span-2 bg-white rounded-3xl p-6 shadow-[0_2px_12px_rgba(0,0,0,0.03)] border border-black/5 flex flex-col gap-4">
            <h3 className="font-semibold text-lg text-[#1a1a1a] mb-2">Ubicación y Mapa</h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-[11px] font-semibold text-[#aaa] uppercase tracking-wider mb-2">URL del Iframe (Google Maps Embed)</label>
                <textarea
                  rows={3}
                  value={settings.map_iframe_url}
                  onChange={e => handleChange('map_iframe_url', e.target.value)}
                  className="w-full bg-[#f8f8f6] border border-transparent focus:border-black/10 outline-none rounded-xl px-4 py-3 text-sm text-[#1a1a1a] transition-all focus:bg-white resize-none"
                  placeholder='Copia aquí solo el enlace (src="https://...") del iframe'
                />
              </div>
              <div className="flex flex-col gap-4">
                <div>
                  <div className="flex justify-between items-center mb-2">
                    <label className="block text-[11px] font-semibold text-[#aaa] uppercase tracking-wider">URL de la Foto del Local</label>
                    <label className={`cursor-pointer text-[10px] font-semibold bg-[#f4f2f0] hover:bg-[#eceae6] px-2 py-1 rounded transition-colors flex items-center gap-1 ${isUploading ? 'text-[#aaa]' : 'text-[#1a1a1a]'}`}>
                      {isUploading ? 'Subiendo...' : (
                        <>
                          <span className="material-symbols-outlined text-[12px]">upload</span>
                          Subir Foto
                        </>
                      )}
                      <input type="file" accept="image/*" className="hidden" onChange={handleImageUpload} disabled={isUploading} />
                    </label>
                  </div>
                  <input
                    type="text"
                    value={settings.map_photo_url}
                    onChange={e => handleChange('map_photo_url', e.target.value)}
                    className="w-full bg-[#f8f8f6] border border-transparent focus:border-black/10 outline-none rounded-xl px-4 py-3 text-sm text-[#1a1a1a] transition-all focus:bg-white"
                    placeholder="Enlace a una imagen (Ej. Unsplash o tu bucket)"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-[#aaa] uppercase tracking-wider mb-2">Enlace de «Ver Ruta» (Google Maps Compartir)</label>
                  <input
                    type="text"
                    value={settings.map_directions_url}
                    onChange={e => handleChange('map_directions_url', e.target.value)}
                    className="w-full bg-[#f8f8f6] border border-transparent focus:border-black/10 outline-none rounded-xl px-4 py-3 text-sm text-[#1a1a1a] transition-all focus:bg-white"
                    placeholder="https://maps.app.goo.gl/..."
                  />
                </div>
              </div>
            </div>
          </div>

        </div>
      )}

      {/* Fase 17: modal de resultado, cerrable con ✕, Escape o el botón. */}
      <AdminDialog
        open={!!dialog}
        variant={dialog?.variant ?? 'success'}
        title={dialog?.title ?? ''}
        confirmLabel="Entendido"
        onConfirm={() => setDialog(null)}
        onCancel={() => setDialog(null)}
      >
        {dialog?.body}
      </AdminDialog>
    </main>
  );
}
