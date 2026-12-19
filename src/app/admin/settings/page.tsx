'use client';

import React, { useState, useEffect } from 'react';
import { supabase } from '@/utils/supabase/client';
import { validateImageFile } from '@/utils/imageUpload';
import { sanitizeMapEmbedUrl } from '@/utils/mapUrl';
import { uploadToImageKit } from '@/utils/imageUploadClient';
import { invalidateSettingsCache } from '@/utils/settingsCache';
import { revalidateCatalog } from '@/app/admin/actions';
import AdminDialog from '@/components/admin/AdminDialog';
import { AdminPageHeader, AdminButton } from '@/components/admin/ui';
import { parseMaterialOptions } from '@/utils/materials';

const INITIAL_SETTINGS = {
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
  embroidery_price: '5.00',
  /* Fase 51: lista de calidades de tela ofrecidas en el editor de productos. */
  material_options: 'Antifluido, Drill, Tafeta',
  banner_enabled: 'false',
  banner_text: '',
  /* SEO y datos comerciales (Google / Google Maps). Editables desde aquí
     para no tener que tocar código. */
  seo_home_title: '',
  seo_home_description: '',
  business_description: '',
  business_phone: '',
  business_street: '',
  business_hours: '',
};

export default function AdminSettingsPage() {
  const [settings, setSettings] = useState(INITIAL_SETTINGS);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [saveMessage, setSaveMessage] = useState('');
  /* Fase 17: modal de resultado (éxito o error), cerrable por el usuario. */
  const [dialog, setDialog] = useState<{
    variant: 'success' | 'error';
    title: string;
    body: string;
  } | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const { data, error } = await supabase.from('settings').select('*');
        if (!cancelled && !error && data) {
          const loadedSettings = { ...INITIAL_SETTINGS };
          data.forEach((item) => {
            if (item.key in loadedSettings) {
              loadedSettings[item.key as keyof typeof INITIAL_SETTINGS] = item.value;
            }
          });
          setSettings(loadedSettings);
        }
      } catch {
        console.log('Settings table might not exist yet.');
      }
      if (!cancelled) setIsLoading(false);
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const handleChange = (key: string, value: string) => {
    // Fase 1: NO sanear el map_iframe_url al escribir para no destruir el input;
    // se valida y normaliza al perder el foco (onBlur) y al guardar.
    setSettings(prev => ({ ...prev, [key]: value }));
  };

  const handleMapBlur = () => {
    const raw = settings.map_iframe_url || '';
    if (raw.trim()) {
      const sanitized = sanitizeMapEmbedUrl(raw);
      setSettings(prev => ({ ...prev, map_iframe_url: sanitized }));
    }
  };

  const handleSave = async () => {
    setIsSaving(true);
    setSaveMessage('');

    try {
      // Fase 1: normalizar map_iframe_url antes de guardar (segunda línea de defensa)
      const toSave = { ...settings };
      if (toSave.map_iframe_url) {
        toSave.map_iframe_url = sanitizeMapEmbedUrl(toSave.map_iframe_url);
      }
      const updates = Object.entries(toSave).map(([key, value]) => ({ key, value }));
      const { error } = await supabase.from('settings').upsert(updates, { onConflict: 'key' });

      if (error) throw error;

      // Invalidar la caché de ajustes para que la tienda pública vea el cambio.
      invalidateSettingsCache();

      // Fase 7 (1.5): la portada pública también cachea los ajustes
      // (WhatsApp, redes, mapa), así que hay que revalidarla en el servidor.
      await revalidateCatalog();

      // Dispatch an event so the client app can update dynamically
      window.dispatchEvent(new Event('settingsUpdated'));

      /* Fase 17: modal de éxito en vez de un texto que desaparecía solo. */
      setDialog({ variant: 'success', title: 'Configuración guardada', body: 'Los cambios ya están visibles en la tienda pública.' });
    } catch {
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
    <main className="mm-admin-main mm-admin-main--narrow">
      <AdminPageHeader
        title="Ajustes generales"
        subtitle="Información de contacto, bordado, banner, redes y mapa."
        actions={
          <AdminButton onClick={handleSave} disabled={isSaving}>
            {isSaving ? 'Guardando...' : 'Guardar cambios'}
          </AdminButton>
        }
      />

      {/* Fase 17: los avisos de validación siguen inline (son de campo);
          el resultado de guardar se muestra en un modal cerrable. */}
      {saveMessage && (
        <div className="bg-[#FFF8E6] border border-[#D99A26]/30 text-[#B07A1E] p-3 rounded-xl text-sm font-medium">
          {saveMessage}
        </div>
      )}

      {isLoading ? (
        /* Fase 13: esqueleto de los paneles de ajustes. */
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-start" aria-hidden="true">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="w-full bg-white rounded-2xl p-6 border border-[#E5EAF5]">
              <div className="h-5 w-36 rounded skeleton-shimmer mb-5" />
              <div className="h-11 w-full rounded-xl skeleton-shimmer mb-3" />
              <div className="h-11 w-full rounded-xl skeleton-shimmer mb-3" />
              <div className="h-11 w-2/3 rounded-xl skeleton-shimmer" />
            </div>
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-start">
          {/* Bordado personalizado */}
          <div className="mm-panel mm-panel-pad flex w-full flex-col gap-4">
            <div>
              <h3 className="font-semibold text-lg text-[#10244D]">Bordado personalizado</h3>
              <p className="mt-1 text-xs text-[#7B879B]">
                Se cobra por CADA ubicación de bordado que elija el cliente (pecho +
                espalda = 2 × precio). Cambiar este valor actualiza la ficha y el
                mensaje de WhatsApp.
              </p>
            </div>
            <div>
              <label className="mm-label">
                Precio por ubicación (S/)
              </label>
              <input
                type="number"
                min="0"
                step="0.50"
                value={settings.embroidery_price}
                onChange={e => handleChange('embroidery_price', e.target.value)}
                className="mm-input"
                placeholder="5.00"
              />
            </div>
          </div>

          {/* Fase 51 — Calidades de tela disponibles en el editor de productos */}
          <div className="mm-panel mm-panel-pad flex w-full flex-col gap-4">
            <div>
              <h3 className="font-semibold text-lg text-[#10244D]">Calidades de tela</h3>
              <p className="mt-1 text-xs text-[#7B879B]">
                Lista de materiales que se ofrecen al crear o editar un producto.
                Sepáralos con comas. Cada producto puede tener varias calidades.
              </p>
            </div>
            <div>
              <label className="mm-label">Materiales (separados por comas)</label>
              <input
                type="text"
                value={settings.material_options}
                onChange={(e) => handleChange('material_options', e.target.value)}
                className="mm-input"
                placeholder="Antifluido, Drill, Tafeta"
              />
              <div className="mt-2 flex flex-wrap gap-1.5">
                {parseMaterialOptions(settings.material_options).map((m) => (
                  <span
                    key={m}
                    className="rounded-full border border-[#E5EAF5] bg-white px-2.5 py-1 text-[11px] font-semibold text-[#465775]"
                  >
                    {m}
                  </span>
                ))}
              </div>
            </div>
          </div>

          {/* Banner superior */}
          <div className="mm-panel mm-panel-pad flex w-full flex-col gap-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="font-semibold text-lg text-[#10244D]">Banner superior</h3>
                <p className="mt-1 text-xs text-[#7B879B]">
                  Franja informativa encima de la cabecera. Si se deja vacía, no se
                  muestra aunque esté activada.
                </p>
              </div>
              <label className="flex shrink-0 items-center gap-2 cursor-pointer">
                <span className="text-xs font-medium text-[#465775]">Mostrar</span>
                <input
                  type="checkbox"
                  checked={settings.banner_enabled === 'true'}
                  onChange={e => handleChange('banner_enabled', e.target.checked ? 'true' : 'false')}
                  className="w-4 h-4 text-[#10244D] rounded focus:ring-[#10244D] border-gray-300"
                />
              </label>
            </div>
            <div>
              <label className="mm-label">
                Texto del banner
              </label>
              <input
                type="text"
                value={settings.banner_text}
                onChange={e => handleChange('banner_text', e.target.value)}
                className="mm-input"
                placeholder="Ej. Atención por WhatsApp de lunes a sábado"
              />
            </div>
          </div>

          {/* Contacto */}
          <div className="mm-panel mm-panel-pad flex w-full flex-col gap-4">
            <h3 className="font-semibold text-lg text-[#10244D] mb-2">Contacto General</h3>
            <div>
              <label className="mm-label">Número de WhatsApp</label>
              <input
                type="text"
                value={settings.whatsapp_number}
                onChange={e => handleChange('whatsapp_number', e.target.value)}
                className="mm-input"
                placeholder="Ej. +51987654321"
              />
            </div>
          </div>

          {/* Redes Sociales */}
          <div className="mm-panel mm-panel-pad flex w-full flex-col gap-4">
            <h3 className="font-semibold text-lg text-[#10244D] mb-2">Redes Sociales</h3>
            <div>
              <div className="flex items-center justify-between mb-2">
                <label className="mm-label">Instagram</label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <span className="text-xs font-medium text-[#465775]">Mostrar</span>
                  <input 
                    type="checkbox" 
                    checked={settings.show_instagram !== 'false'} 
                    onChange={e => handleChange('show_instagram', e.target.checked ? 'true' : 'false')}
                    className="w-4 h-4 text-[#10244D] rounded focus:ring-[#10244D] border-gray-300"
                  />
                </label>
              </div>
              <input
                type="text"
                value={settings.instagram_url}
                onChange={e => handleChange('instagram_url', e.target.value)}
                className="mm-input"
                placeholder="https://instagram.com/tu_usuario"
              />
            </div>
            <div>
              <div className="flex items-center justify-between mb-2">
                <label className="mm-label">TikTok</label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <span className="text-xs font-medium text-[#465775]">Mostrar</span>
                  <input 
                    type="checkbox" 
                    checked={settings.show_tiktok !== 'false'} 
                    onChange={e => handleChange('show_tiktok', e.target.checked ? 'true' : 'false')}
                    className="w-4 h-4 text-[#10244D] rounded focus:ring-[#10244D] border-gray-300"
                  />
                </label>
              </div>
              <input
                type="text"
                value={settings.tiktok_url}
                onChange={e => handleChange('tiktok_url', e.target.value)}
                className="mm-input"
                placeholder="https://tiktok.com/@tu_usuario"
              />
            </div>
            <div>
              <div className="flex items-center justify-between mb-2">
                <label className="mm-label">Facebook</label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <span className="text-xs font-medium text-[#465775]">Mostrar</span>
                  <input 
                    type="checkbox" 
                    checked={settings.show_facebook !== 'false'} 
                    onChange={e => handleChange('show_facebook', e.target.checked ? 'true' : 'false')}
                    className="w-4 h-4 text-[#10244D] rounded focus:ring-[#10244D] border-gray-300"
                  />
                </label>
              </div>
              <input
                type="text"
                value={settings.facebook_url}
                onChange={e => handleChange('facebook_url', e.target.value)}
                className="mm-input"
                placeholder="https://facebook.com/tu_pagina"
              />
            </div>
          </div>

          {/* SEO y datos comerciales */}
          <div className="w-full md:col-span-2 bg-white rounded-2xl p-6 shadow-[0_4px_18px_rgba(24,55,110,0.045)] border border-[#E5EAF5] flex flex-col gap-4">
            <div>
              <h3 className="font-semibold text-lg text-[#10244D]">SEO y datos comerciales</h3>
              <p className="mt-1 text-xs text-[#7B879B]">
                Título y descripción con los que apareces en Google, y los datos del negocio que
                se publican en los datos estructurados (deben coincidir con tu perfil de Google
                Maps). Deja un campo vacío para usar el valor por defecto.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="md:col-span-2">
                <label className="mm-label">Título SEO de la página principal</label>
                <input
                  type="text"
                  value={settings.seo_home_title}
                  onChange={e => handleChange('seo_home_title', e.target.value)}
                  className="mm-input"
                  maxLength={70}
                  placeholder="Uniformes médicos en Chiclayo | Mundo Medic's"
                />
                <p className="mt-1 text-[11px] text-[#AAB3C2]">
                  Idealmente entre 50 y 60 caracteres. {settings.seo_home_title.length}/70
                </p>
              </div>

              <div className="md:col-span-2">
                <label className="mm-label">Meta descripción de la página principal</label>
                <textarea
                  rows={3}
                  value={settings.seo_home_description}
                  onChange={e => handleChange('seo_home_description', e.target.value)}
                  className="mm-input resize-none"
                  maxLength={160}
                  placeholder="Tienda de uniformes médicos en Chiclayo: scrubs médicos, uniformes de enfermería y de psicología…"
                />
                <p className="mt-1 text-[11px] text-[#AAB3C2]">
                  Idealmente hasta 155 caracteres. {settings.seo_home_description.length}/160
                </p>
              </div>

              <div className="md:col-span-2">
                <label className="mm-label">Descripción comercial del negocio</label>
                <textarea
                  rows={3}
                  value={settings.business_description}
                  onChange={e => handleChange('business_description', e.target.value)}
                  className="mm-input resize-none"
                  placeholder="Mundo Medic's es una tienda de uniformes médicos en Chiclayo…"
                />
              </div>

              <div>
                <label className="mm-label">Dirección (calle y número)</label>
                <input
                  type="text"
                  value={settings.business_street}
                  onChange={e => handleChange('business_street', e.target.value)}
                  className="mm-input"
                  placeholder="Vicente de la Vega 667"
                />
              </div>

              <div>
                <label className="mm-label">Teléfono (formato internacional)</label>
                <input
                  type="text"
                  value={settings.business_phone}
                  onChange={e => handleChange('business_phone', e.target.value)}
                  className="mm-input"
                  placeholder="+51972991420"
                />
              </div>

              <div className="md:col-span-2">
                <label className="mm-label">Horario de atención</label>
                <input
                  type="text"
                  value={settings.business_hours}
                  onChange={e => handleChange('business_hours', e.target.value)}
                  className="mm-input"
                  placeholder="Lunes a sábado, 9:00 a.m. – 8:00 p.m. · Domingo cerrado"
                />
              </div>
            </div>
          </div>

          {/* Ubicación y Mapa */}
          <div className="w-full md:col-span-2 bg-white rounded-2xl p-6 shadow-[0_4px_18px_rgba(24,55,110,0.045)] border border-[#E5EAF5] flex flex-col gap-4">
            <h3 className="font-semibold text-lg text-[#10244D] mb-2">Ubicación y Mapa</h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="mm-label">URL del Iframe (Google Maps Embed)</label>
                <textarea
                  rows={3}
                  value={settings.map_iframe_url}
                  onChange={e => handleChange('map_iframe_url', e.target.value)}
                  onBlur={handleMapBlur}
                  className="mm-input resize-none"
                  placeholder='Copia aquí solo el enlace (src="https://...") del iframe'
                />
              </div>
              <div className="flex flex-col gap-4">
                <div>
                  <div className="flex justify-between items-center mb-2">
                    <label className="mm-label">URL de la Foto del Local</label>
                    <label className={`cursor-pointer text-[10px] font-semibold bg-[#F0F4FC] hover:bg-[#E8ECF4] px-2 py-1 rounded transition-colors flex items-center gap-1 ${isUploading ? 'text-[#AAB3C2]' : 'text-[#10244D]'}`}>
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
                    className="mm-input"
                    placeholder="Enlace a una imagen (Ej. Unsplash o tu bucket)"
                  />
                </div>
                <div>
                  <label className="mm-label">Enlace de «Ver Ruta» (Google Maps Compartir)</label>
                  <input
                    type="text"
                    value={settings.map_directions_url}
                    onChange={e => handleChange('map_directions_url', e.target.value)}
                    className="mm-input"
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
