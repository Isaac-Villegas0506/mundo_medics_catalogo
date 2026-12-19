'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Image from 'next/image';
import { supabase } from '@/utils/supabase/client';
import { uploadToImageKit } from '@/utils/imageUploadClient';
import { validateImageFile } from '@/utils/imageUpload';
import { revalidateCatalog } from '@/app/admin/actions';
import { careerKey } from '@/utils/categoryCatalog';
import AdminDialog from '@/components/admin/AdminDialog';
import {
  AdminPageHeader,
  AdminCard,
  AdminButton,
  AdminInput,
  AdminStatusChip,
  AdminEmptyState,
} from '@/components/admin/ui';

interface University {
  id: string;
  name: string;
  short_name: string | null;
  logo_url: string | null;
  description: string | null;
  is_active: boolean;
  order_index: number;
  /** Fase 49: universidad o instituto. */
  kind: 'universidad' | 'instituto' | null;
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
 * Las carreras son GLOBALES: una sola «Enfermería» sirve para todas las
 * universidades. La universidad es un filtro aparte del producto, así que un
 * cliente que elige «Enfermería» ve las prendas de cualquier universidad.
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
  const [newUniversityKind, setNewUniversityKind] = useState<'universidad' | 'instituto'>('universidad');
  const [newCareerName, setNewCareerName] = useState('');

  const [dialog, setDialog] = useState<{
    variant: 'success' | 'error';
    title: string;
    body: string;
  } | null>(null);

  const fetchData = useCallback(async () => {
    const [uniRes, careerRes] = await Promise.all([
      supabase.from('universities').select('*').order('order_index'),
      supabase.from('careers').select('*').order('order_index'),
    ]);

    return {
      universities: (uniRes.data as University[] | null) ?? null,
      careers: (careerRes.data as Career[] | null) ?? null,
      errorMessage: uniRes.error?.message || careerRes.error?.message || null,
    };
  }, []);

  const applyData = useCallback(
    (result: Awaited<ReturnType<typeof fetchData>>) => {
      if (result.errorMessage) {
        setDialog({
          variant: 'error',
          title: 'No se pudo cargar',
          body:
            'Revisa que la migración 011_rosedu_mejoras.sql esté aplicada en Supabase. ' +
            result.errorMessage,
        });
      } else {
        setUniversities(result.universities || []);
        setCareers(result.careers || []);
      }
      setLoading(false);
    },
    []
  );

  const load = useCallback(async () => {
    applyData(await fetchData());
  }, [applyData, fetchData]);

  useEffect(() => {
    let active = true;
    fetchData().then((result) => {
      if (active) applyData(result);
    });
    return () => {
      active = false;
    };
  }, [applyData, fetchData]);

  const addUniversity = async () => {
    const name = newUniversityName.trim();
    if (!name) return;
    setSaving(true);
    const { error } = await supabase.from('universities').insert([
      {
        name,
        short_name: newUniversityShort.trim() || null,
        kind: newUniversityKind,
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

    /* Las carreras son globales: se crean sin universidad. Si ya existe una
       con el mismo nombre (sin importar tildes ni mayúsculas), no se duplica. */
    const key = careerKey(name);
    const existing = careers.find((c) => careerKey(c.name) === key);
    if (existing) {
      setDialog({
        variant: 'error',
        title: 'La carrera ya existe',
        body: `«${existing.name}» ya está en la lista. Las carreras son globales y sirven para todas las universidades.`,
      });
      return;
    }

    setSaving(true);
    const { error } = await supabase.from('careers').insert([
      {
        name,
        university_id: null,
        order_index: careers.length + 1,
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

  /* Todas las carreras son globales: se listan de una sola vez, sin filtro por
     universidad. Se ordenan por nombre y se ocultan duplicados por nombre. */
  const visibleCareers = (() => {
    const seen = new Set<string>();
    return [...careers]
      .sort((a, b) => a.name.localeCompare(b.name, 'es', { sensitivity: 'base' }))
      .filter((career) => {
        const key = careerKey(career.name);
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
      });
  })();

  if (loading) {
    return (
      <div className="flex items-center justify-center py-24">
        <span className="text-sm text-[#7B879B]">Cargando universidades…</span>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-5xl px-4 py-6 md:px-8 md:py-10">
      <AdminPageHeader
        title="Universidades e institutos"
        subtitle="Organiza el catálogo por universidad o instituto y por carrera. Los productos generales pueden quedarse sin institución."
      />

      <div className="grid gap-6 md:grid-cols-2">
        {/* ── Universidades ─────────────────────────────────────────────── */}
        <AdminCard title="Universidades e institutos">

          <div className="mb-4 flex flex-col gap-2 sm:flex-row">
            <AdminInput
              value={newUniversityName}
              onChange={(e) => setNewUniversityName(e.target.value)}
              placeholder="Nombre completo"
              className="min-w-0 flex-1"
            />
            <AdminInput
              value={newUniversityShort}
              onChange={(e) => setNewUniversityShort(e.target.value)}
              placeholder="Siglas"
              className="w-full sm:w-24"
            />
            <select
              value={newUniversityKind}
              onChange={(e) => setNewUniversityKind(e.target.value as 'universidad' | 'instituto')}
              aria-label="Tipo de institución"
              className="min-h-11 rounded-xl border border-[#E5EAF5] bg-white px-3 text-sm text-[#10244D] focus:border-[#2460DB] focus:outline-none"
            >
              <option value="universidad">Universidad</option>
              <option value="instituto">Instituto</option>
            </select>
            <AdminButton onClick={addUniversity} disabled={saving || !newUniversityName.trim()}>
              Añadir
            </AdminButton>
          </div>

          <ul className="flex flex-col gap-2">
            {universities.map((uni) => (
              <li
                key={uni.id}
                className={`rounded-2xl border p-3 transition-colors ${
                  selectedUniversity === uni.id
                    ? 'border-[#10244D] bg-[#F5F7FC]'
                    : 'border-[#E5EAF5] bg-white'
                }`}
              >
                <div className="flex items-center gap-3">
                  <div className="relative size-10 shrink-0 overflow-hidden rounded-lg border border-[#E5EAF5] bg-[#F0F4FC]">
                    {uni.logo_url ? (
                      <Image src={uni.logo_url} alt={`Logo ${uni.name}`} fill sizes="40px" className="object-contain" />
                    ) : (
                      <span className="flex size-full items-center justify-center text-[9px] text-[#AAB3C2]">
                        Sin logo
                      </span>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() => setSelectedUniversity(uni.id)}
                    className="min-w-0 flex-1 text-left"
                  >
                    <p className="truncate text-sm font-semibold text-[#10244D]">
                      {uni.short_name || uni.name}
                      <span
                        className={`ml-2 rounded-full px-1.5 py-0.5 text-[9px] font-semibold uppercase tracking-wide ${
                          uni.kind === 'instituto'
                            ? 'bg-[#EAF0FF] text-[#245ED6]'
                            : 'bg-[#F0F4FC] text-[#7B879B]'
                        }`}
                      >
                        {uni.kind === 'instituto' ? 'Instituto' : 'Universidad'}
                      </span>
                    </p>
                    <p className="truncate text-[11px] text-[#7B879B]">{uni.name}</p>
                  </button>

                  <label className="cursor-pointer rounded-lg bg-[#F0F4FC] px-2 py-1 text-[10px] font-semibold text-[#465775] hover:bg-[#E8ECF4]">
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
                    className="shrink-0"
                    aria-label={uni.is_active ? `Desactivar ${uni.name}` : `Activar ${uni.name}`}
                  >
                    <AdminStatusChip status={uni.is_active ? 'Activa' : 'Inactiva'} />
                  </button>
                </div>
              </li>
            ))}

            {universities.length === 0 && (
              <li>
                <AdminEmptyState
                  icon="school"
                  title="Todavía no hay universidades ni institutos"
                  description="Agrega el primero con el formulario de arriba."
                />
              </li>
            )}
          </ul>
        </AdminCard>

        {/* ── Carreras ──────────────────────────────────────────────────── */}
        <AdminCard>
          <div className="mb-1 flex items-center justify-between gap-2">
            <h2 className="font-semibold text-[#10244D]">Carreras</h2>
          </div>
          <p className="mb-4 text-[11px] leading-relaxed text-[#7B879B]">
            Las carreras son globales: una sola «Enfermería» sirve para todas las
            universidades e institutos. La institución se elige en cada producto.
          </p>

          <div className="mb-4 flex gap-2">
            <AdminInput
              value={newCareerName}
              onChange={(e) => setNewCareerName(e.target.value)}
              placeholder="Nombre de la carrera"
              className="min-w-0 flex-1"
            />
            <AdminButton
              onClick={addCareer}
              disabled={saving || !newCareerName.trim()}
            >
              Añadir
            </AdminButton>
          </div>

          <ul className="flex flex-col gap-1.5">
            {visibleCareers.map((career) => (
              <li
                key={career.id}
                className="flex items-center justify-between gap-2 rounded-xl border border-[#E5EAF5] px-3 py-2"
              >
                <span className="min-w-0 flex-1 truncate text-sm text-[#10244D]">
                  {career.name}
                </span>
                <button
                  type="button"
                  onClick={() => deleteCareer(career)}
                  aria-label={`Eliminar ${career.name}`}
                  className="shrink-0 rounded-lg px-2 py-1 text-[10px] font-semibold text-[#DC4B55] hover:bg-[#fdeaea]"
                >
                  Eliminar
                </button>
              </li>
            ))}

            {visibleCareers.length === 0 && (
              <li>
                <AdminEmptyState
                  icon="school"
                  title="Sin carreras en esta selección"
                  description="Agrega una con el formulario de arriba."
                />
              </li>
            )}
          </ul>
        </AdminCard>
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
          <p className="text-sm text-[#7B879B]">{dialog.body}</p>
        </AdminDialog>
      )}
    </div>
  );
}
