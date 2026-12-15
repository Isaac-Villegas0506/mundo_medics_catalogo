'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { supabase } from '@/utils/supabase/client';

type Status = 'checking' | 'ready' | 'invalid';

/**
 * Fase 34 — Página para escribir la contraseña nueva.
 *
 * El correo de «Recuperar contraseña» de Supabase abre esta página. Según la
 * configuración del proyecto el enlace puede traer:
 *   - `?code=...` (flujo PKCE): hay que canjearlo por una sesión.
 *   - `?token_hash=...&type=recovery`: se verifica el código de un solo uso.
 *   - `#access_token=...` (flujo implícito): el cliente de Supabase lo lee solo.
 * Sólo con una sesión de recuperación válida se permite cambiar la contraseña.
 */
export default function ResetPasswordPage() {
  const router = useRouter();
  const [status, setStatus] = useState<Status>('checking');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  useEffect(() => {
    let active = true;

    const check = async () => {
      try {
        const url = new URL(window.location.href);
        const code = url.searchParams.get('code');
        const tokenHash = url.searchParams.get('token_hash');
        const type = url.searchParams.get('type');

        if (code) {
          const { error: exchangeError } = await supabase.auth.exchangeCodeForSession(code);
          if (active) setStatus(exchangeError ? 'invalid' : 'ready');
          return;
        }

        if (tokenHash && type === 'recovery') {
          const { error: otpError } = await supabase.auth.verifyOtp({
            token_hash: tokenHash,
            type: 'recovery',
          });
          if (active) setStatus(otpError ? 'invalid' : 'ready');
          return;
        }

        // Flujo implícito (#access_token=...&type=recovery): el cliente lo
        // procesa al iniciar; se espera un instante antes de comprobar sesión.
        if (window.location.hash.includes('access_token')) {
          await new Promise((r) => setTimeout(r, 700));
        }

        const { data } = await supabase.auth.getSession();
        if (active) setStatus(data.session ? 'ready' : 'invalid');
      } catch {
        if (active) setStatus('invalid');
      }
    };

    void check();

    const { data: sub } = supabase.auth.onAuthStateChange((event) => {
      if (event === 'PASSWORD_RECOVERY' && active) setStatus('ready');
    });

    return () => {
      active = false;
      sub.subscription.unsubscribe();
    };
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (password.length < 8) {
      setError('La contraseña debe tener al menos 8 caracteres.');
      return;
    }
    if (password !== confirm) {
      setError('Las dos contraseñas no coinciden.');
      return;
    }

    setSaving(true);
    const { error: updateError } = await supabase.auth.updateUser({ password });
    setSaving(false);

    if (updateError) {
      const m = updateError.message.toLowerCase();
      if (m.includes('should be different') || m.includes('same as')) {
        setError('La contraseña nueva debe ser distinta de la anterior.');
      } else if (m.includes('too many') || m.includes('rate limit')) {
        setError('Demasiados intentos. Espera unos minutos e inténtalo de nuevo.');
      } else if (m.includes('weak') || m.includes('password')) {
        setError('La contraseña no es segura. Usa al menos 8 caracteres con letras y números.');
      } else {
        setError('No se pudo cambiar la contraseña. El enlace puede haber caducado; pide otro.');
      }
      return;
    }

    // Se cierra la sesión de recuperación: entra de nuevo con la contraseña nueva.
    await supabase.auth.signOut();
    setDone(true);
    setTimeout(() => router.replace('/login'), 1800);
  };

  return (
    <div className="min-h-screen bg-[#f8f8f6] font-sans antialiased text-[#1a1a1a] flex flex-col items-center justify-center p-6">
      <div className="w-full max-w-[400px] bg-white rounded-[28px] p-8 md:p-10 shadow-[0_8px_30px_rgba(0,0,0,0.04)] border border-black/5">
        <div className="flex flex-col items-center w-full mb-6">
          <div className="w-12 h-12 bg-[#1a1a1a] rounded-2xl flex items-center justify-center shadow-md mb-3 transform rotate-3">
            <span className="material-symbols-outlined text-white text-[24px]" style={{ fontVariationSettings: "'wght' 300" }}>
              lock
            </span>
          </div>
          <h1 className="text-[22px] font-semibold tracking-tight text-[#1a1a1a]">Mundo Medics</h1>
        </div>

        <div className="mb-7 text-center">
          <h2 className="text-[22px] md:text-[24px] font-semibold tracking-tight text-[#1a1a1a] mb-1">
            Nueva contraseña
          </h2>
          <p className="text-sm font-normal text-[#888]">
            Escribe y confirma tu nueva contraseña.
          </p>
        </div>

        {status === 'checking' && (
          <div className="flex flex-col items-center gap-3 py-8 text-sm text-[#888]">
            <span className="size-6 animate-spin rounded-full border-2 border-[#ddd] border-t-[#1a1a1a]" />
            Comprobando el enlace…
          </div>
        )}

        {status === 'invalid' && (
          <div className="text-center">
            <div role="alert" className="mb-5 rounded-2xl border border-[#f0c0c0] bg-[#fdf3f3] px-4 py-3 text-sm text-[#a33]">
              El enlace no es válido o ya caducó.
            </div>
            <Link
              href="/login"
              className="block w-full py-4 rounded-2xl text-sm font-semibold bg-[#1a1a1a] text-white hover:bg-[#333] transition-colors"
            >
              Pedir otro enlace
            </Link>
          </div>
        )}

        {status === 'ready' && done && (
          <div className="text-center">
            <div className="mx-auto mb-4 w-12 h-12 rounded-full bg-[#eef7ee] flex items-center justify-center">
              <span className="material-symbols-outlined text-[#2e7d32] text-[24px]">check_circle</span>
            </div>
            <p className="text-sm text-[#555] mb-6">
              Contraseña actualizada. Te llevamos a la pantalla de inicio de sesión…
            </p>
            <Link
              href="/login"
              className="block w-full py-4 rounded-2xl text-sm font-semibold bg-[#1a1a1a] text-white hover:bg-[#333] transition-colors"
            >
              Iniciar sesión
            </Link>
          </div>
        )}

        {status === 'ready' && !done && (
          <form className="space-y-5" onSubmit={handleSubmit}>
            {error && (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-2xl border border-[#f0c0c0] bg-[#fdf3f3] px-4 py-3 text-sm text-[#a33]"
              >
                <span className="material-symbols-outlined text-[18px] shrink-0">error</span>
                <span>{error}</span>
              </div>
            )}

            <div>
              <label htmlFor="new-password" className="block text-xs font-semibold uppercase tracking-widest text-[#aaa] mb-2">
                Contraseña nueva
              </label>
              <input
                id="new-password"
                type="password"
                autoComplete="new-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                minLength={8}
                required
                className="w-full px-4 py-3.5 bg-white border border-[#e0e0e0] rounded-2xl text-sm text-[#1a1a1a] placeholder:text-[#ccc] outline-none focus:border-[#1a1a1a] focus:ring-1 focus:ring-[#1a1a1a] transition-all"
                placeholder="Mínimo 8 caracteres"
              />
            </div>

            <div>
              <label htmlFor="confirm-password" className="block text-xs font-semibold uppercase tracking-widest text-[#aaa] mb-2">
                Repite la contraseña
              </label>
              <input
                id="confirm-password"
                type="password"
                autoComplete="new-password"
                value={confirm}
                onChange={(e) => setConfirm(e.target.value)}
                minLength={8}
                required
                className="w-full px-4 py-3.5 bg-white border border-[#e0e0e0] rounded-2xl text-sm text-[#1a1a1a] placeholder:text-[#ccc] outline-none focus:border-[#1a1a1a] focus:ring-1 focus:ring-[#1a1a1a] transition-all"
                placeholder="••••••••"
              />
            </div>

            <button
              type="submit"
              disabled={saving}
              className={`w-full py-4 rounded-2xl text-sm font-semibold transition-colors ${saving ? 'bg-[#555] text-white/70 cursor-wait' : 'bg-[#1a1a1a] text-white hover:bg-[#333]'}`}
            >
              {saving ? 'Guardando…' : 'Guardar contraseña'}
            </button>

            <Link href="/login" className="block text-center text-sm text-[#888] hover:text-[#1a1a1a] transition-colors">
              Volver a iniciar sesión
            </Link>
          </form>
        )}
      </div>
    </div>
  );
}
