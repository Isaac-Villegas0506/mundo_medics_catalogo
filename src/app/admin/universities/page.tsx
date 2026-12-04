'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Image from 'next/image';
import { supabase } from '@/utils/supabase/client';
import { uploadToImageKit } from '@/utils/imageUploadClient';
import { validateImageFile } from '@/utils/imageUpload';
import { revalidateCatalog } from '@/app/admin/actions';
import AdminDialog from '@/components/admin/AdminDialog';

interface University {
  id: string;
  name: string;
  short_name: string | null;
  logo_url: string | null;
  description: string | null;
  is_active: boolean;
  order_index: number;
}

interface Career {
  id: string;
  name: string;
  university_id: string | null;
  is_active: boolean;
  order_index: number;
}

/**
 * Administración de universidades y carreras.
 *
 * Una universidad puede tener logo, descripción y estado activo. Una carrera
 * puede colgar de una universidad o quedar suelta (carrera genérica para
 * productos de uso general), tal como pide la Fase 3.3.
 *
 * No se inventan logos: el administrador los sube.
 */
export default function UniversitiesPage() {
  const [universities, setUniversities] = useState<University[]>([]);
  const [careers, setCareers] = useState<Career[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploadingLogo, setUploadingLogo] = useState(false);

  const [selectedUniversity, setSelectedUniversity] = useState<string | null>(null);
  const [newUniversityName, setNewUniversityName] = useState('');
  const [newUniversityShort, setNewUniversityShort] = useState('');
  const [newCareerName, setNewCareerName] = useState('');

  const [dialog, setDialog] = useState<{
    variant: 'success' | 'error';
    title: string;
    body: string;
  } | null>(null);

  const load = useCallback(async () => {
    const [uniRes, careerRes] = await Promise.all([
      supabase.from('universities').select('*').order('order_index'),
      supabase.from('careers').select('*').order('order_index'),
    ]);

    if (uniRes.error || careerRes.error) {
      setDialog({
        variant: 'error',
        title: 'No se pudo cargar',
        body:
          'Revisa que la migración 011_rosedu_mejoras.sql esté aplicada en Supabase. ' +
          (uniRes.error?.message || careerRes.error?.message || ''),
      });
    } else {
      setUniversities((uniRes.data as University[]) || []);
      setCareers((careerRes.data as Career[]) || []);
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const addUniversity = async () => {
    const name = newUniversityName.trim();
    if (!name) return;
    setSaving(true);
    const { error } = await supabase.from('universities').insert([
      {
        name,
        short_name: newUniversityShort.trim() || null,
        order_index: universities.length + 1,
      },
    ]);
    setSaving(false);
    if (error) {
      setDialog({ variant: 'error', title: 'No se pudo crear', body: error.message });
      return;
    }
    setNewUniversityName('');
    setNewUniversityShort('');
    await load();
    await revalidateCatalog();
  };

  const addCareer = async () => {
    const name = newCareerName.trim();
    if (!name) return;
    setSaving(true);
    const { error } = await supabase.from('careers').insert([
      {
        name,
        university_id: selectedUniversity,
        order_index: careers.filter((c) => c.university_id === selectedUniversity).length + 1,
      },
    ]);
    setSaving(false);
    if (error) {
      setDialog({ variant: 'error', title: 'No se pudo crear', body: error.message });
      return;
    }
    setNewCareerName('');
    await load();
    await revalidateCatalog();
  };

  const toggleUniversityActive = async (uni: University) => {
    const { error } = await supabase
      .from('universities')
      .update({ is_active: !uni.is_active })
      .eq('id', uni.id);
    if (error) {
      setDialog({ variant: 'error', title: 'No se pudo actualizar', body: error.message });
      return;
    }
    await load();
    await revalidateCatalog();
  };

  const uploadLogo = async (uni: University, file: File) => {
    const validationError = validateImageFile(file);
    if (validationError) {
      setDialog({ variant: 'error', title: 'Imagen no válida', body: validationError });
      return;
    }
    setUploadingLogo(true);
    try {
      const url = await uploadToImageKit(file);
      const { error } = await supabase
        .from('universities')
        .update({ logo_url: url })
        .eq('id', uni.id);
      if (error) throw new Error(error.message);
      await load();
      await revalidateCatalog();
    } catch (err) {
      setDialog({
        variant: 'error',
        title: 'No se pudo subir el logo',
        body: err instanceof Error ? err.message : 'Inténtalo de nuevo.',
      });
    } finally {
      setUploadingLogo(false);
    }
  };

  const deleteCareer = async (career: Career) => {
    const { error } = await supabase.from('careers').delete().eq('id', career.id);
    if (error) {
      setDialog({ variant: 'error', title: 'No se pudo eliminar', body: error.message });
      return;
    }
    await load();
    await revalidateCatalog();
  };

  const visibleCareers = careers.filter((c) =>
    selectedUniversity === null ? c.university_id === null : c.university_id === selectedUniversity
  );

  if (loading) {
    return (
      <div className="flex items-center justify-center py-24">
        <span className="text-sm text-[#6b6b6b]">Cargando universidades…</span>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-5xl px-4 py-6 md:px-8 md:py-10">
      <header className="mb-6">
        <h1 className="text-2xl font-semibold text-[#1a1a1a]">Universidades y carreras</h1>
        <p className="mt-1 text-sm text-[#6b6b6b]">
          Organiza el catálogo por universidad y por carrera. Los productos generales
          pueden quedarse sin universidad.
        </p>
      </header>

      <div className="grid gap-6 md:grid-cols-2">
        {/* ── Universidades ─────────────────────────────────────────────── */}
        <section className="rounded-3xl border border-black/5 bg-white p-6 shadow-[0_2px_12px_rgba(0,0,0,0.03)]">
          <h2 className="mb-4 font-semibold text-[#1a1a1a]">Universidades</h2>

          <div className="mb-4 flex flex-col gap-2 sm:flex-row">
            <input
              type="text"
              value={newUniversityName}
              onChange={(e) => setNewUniversityName(e.target.value)}
              placeholder="Nombre completo"
              className="min-w-0 flex-1 rounded-xl border border-transparent bg-[#f8f8f6] px-4 py-2.5 text-sm outline-none transition-all focus:border-black/10 focus:bg-white"
            />
            <input
              type="text"
              value={newUniversityShort}
              onChange={(e) => setNewUniversityShort(e.target.value)}
              placeholder="Siglas"
              className="w-full rounded-xl border border-transparent bg-[#f8f8f6] px-4 py-2.5 text-sm outline-none transition-all focus:border-black/10 focus:bg-white sm:w-24"
            />
            <button
              type="button"
              onClick={addUniversity}
              disabled={saving || !newUniversityName.trim()}
              className="rounded-xl bg-[#1a1a1a] px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#333] disabled:opacity-40"
            >
              Añadir
            </button>
          </div>

          <ul className="flex flex-col gap-2">
            {universities.map((uni) => (
              <li
                key={uni.id}
                className={`rounded-2xl border p-3 transition-colors ${
                  selectedUniversity === uni.id
                    ? 'border-[#1a1a1a] bg-[#f8f8f6]'
                    : 'border-black/5 bg-white'
                }`}
              >
                <div className="flex items-center gap-3">
                  <div className="relative size-10 shrink-0 overflow-hidden rounded-lg border border-black/5 bg-[#f4f2f0]">
                    {uni.logo_url ? (
                      <Image src={uni.logo_url} alt={`Logo ${uni.name}`} fill sizes="40px" className="object-contain" />
                    ) : (
                      <span className="flex size-full items-center justify-center text-[9px] text-[#aaa]">
                        Sin logo
                      </span>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() => setSelectedUniversity(uni.id)}
                    className="min-w-0 flex-1 text-left"
                  >
                    <p className="truncate text-sm font-semibold text-[#1a1a1a]">
                      {uni.short_name || uni.name}
                    </p>
                    <p className="truncate text-[11px] text-[#6b6b6b]">{uni.name}</p>
                  </button>

                  <label className="cursor-pointer rounded-lg bg-[#f4f2f0] px-2 py-1 text-[10px] font-semibold text-[#555] hover:bg-[#eceae6]">
                    {uploadingLogo ? '…' : 'Logo'}
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) void uploadLogo(uni, f);
                        e.target.value = '';
                      }}
                    />
                  </label>

                  <button
                    type="button"
                    onClick={() => toggleUniversityActive(uni)}
                    className={`rounded-lg px-2 py-1 text-[10px] font-semibold ${
                      uni.is_active
                        ? 'bg-emerald-50 text-emerald-700'
                        : 'bg-[#f4f2f0] text-[#888]'
                    }`}
                  >
                    {uni.is_active ? 'Activa' : 'Inactiva'}
                  </button>
                </div>
              </li>
            ))}

            {universities.length === 0 && (
              <li className="rounded-2xl border border-dashed border-[#ece9e2] p-6 text-center text-xs text-[#888]">
                Todavía no hay universidades.
              </li>
            )}
          </ul>
        </section>

        {/* ── Carreras ──────────────────────────────────────────────────── */}
        <section className="rounded-3xl border border-black/5 bg-white p-6 shadow-[0_2px_12px_rgba(0,0,0,0.03)]">
          <div className="mb-4 flex items-center justify-between gap-2">
            <h2 className="font-semibold text-[#1a1a1a]">Carreras</h2>
            <select
              value={selectedUniversity ?? ''}
              onChange={(e) => setSelectedUniversity(e.target.value || null)}
              className="rounded-xl border border-transparent bg-[#f8f8f6] px-3 py-2 text-xs outline-none focus:border-black/10 focus:bg-white"
            >
              <option value="">Sin universidad (general)</option>
              {universities.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.short_name || u.name}
                </option>
              ))}
            </select>
          </div>

          <div className="mb-4 flex gap-2">
            <input
              type="text"
              value={newCareerName}
              onChange={(e) => setNewCareerName(e.target.value)}
              placeholder="Nombre de la carrera"
              className="min-w-0 flex-1 rounded-xl border border-transparent bg-[#f8f8f6] px-4 py-2.5 text-sm outline-none transition-all focus:border-black/10 focus:bg-white"
            />
            <button
              type="button"
              onClick={addCareer}
              disabled={saving || !newCareerName.trim()}
              className="rounded-xl bg-[#1a1a1a] px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#333] disabled:opacity-40"
            >
              Añadir
            </button>
          </div>

          <ul className="flex flex-col gap-1.5">
            {visibleCareers.map((career) => (
              <li
                key={career.id}
                className="flex items-center justify-between gap-2 rounded-xl border border-black/5 px-3 py-2"
              >
                <span className="min-w-0 flex-1 truncate text-sm text-[#1a1a1a]">
                  {career.name}
                </span>
                <button
                  type="button"
                  onClick={() => deleteCareer(career)}
                  aria-label={`Eliminar ${career.name}`}
                  className="shrink-0 rounded-lg px-2 py-1 text-[10px] font-semibold text-[#c62828] hover:bg-[#fdeaea]"
                >
                  Eliminar
                </button>
              </li>
            ))}

            {visibleCareers.length === 0 && (
              <li className="rounded-2xl border border-dashed border-[#ece9e2] p-6 text-center text-xs text-[#888]">
                Sin carreras en esta selección.
              </li>
            )}
          </ul>
        </section>
      </div>

      {dialog && (
        <AdminDialog
          open
          variant={dialog.variant}
          title={dialog.title}
          confirmLabel="Entendido"
          onConfirm={() => setDialog(null)}
          onCancel={() => setDialog(null)}
        >
          <p className="text-sm text-[#6b6b6b]">{dialog.body}</p>
        </AdminDialog>
      )}
    </div>
  );
}
