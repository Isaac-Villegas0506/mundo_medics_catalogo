'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import { supabase } from '@/utils/supabase/client';

type Mode = 'login' | 'reset';

export default function LoginPage() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [resetSent, setResetSent] = useState(false);
  const [mode, setMode] = useState<Mode>('login');
  const router = useRouter();

  /** Mensajes de Supabase Auth traducidos a algo que el dueño entienda. */
  const translateError = (message: string) => {
    const m = message.toLowerCase();
    if (m.includes('invalid login credentials')) return 'Correo o contraseña incorrectos.';
    if (m.includes('email not confirmed')) return 'La cuenta aún no está confirmada.';
    if (m.includes('too many requests') || m.includes('rate limit'))
      return 'Demasiados intentos. Espera unos minutos e inténtalo de nuevo.';
    if (m.includes('network') || m.includes('fetch'))
      return 'No hay conexión. Revisa tu internet e inténtalo de nuevo.';
    return message;
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);

    const { error: authError } = await supabase.auth.signInWithPassword({ email, password });

    if (authError) {
      setError(translateError(authError.message));
      setLoading(false);
      return;
    }

    // Volver a la ruta que pidió autenticación (p.ej. /admin/products) si existe.
    const next = new URLSearchParams(window.location.search).get('next');
    router.replace(next && next.startsWith('/admin') ? next : '/admin');
    router.refresh();
  };

  const handleReset = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);

    const redirectTo =
      typeof window !== 'undefined'
        ? `${window.location.origin}/login`
        : undefined;

    const { error: resetError } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo,
    });

    setLoading(false);

    if (resetError) {
      setError(translateError(resetError.message));
      return;
    }
    // Por seguridad Supabase no revela si el correo existe: mismo mensaje siempre.
    setResetSent(true);
  };

  const switchMode = (next: Mode) => {
    setMode(next);
    setError(null);
    setResetSent(false);
  };

  return (
    <div className="relative flex min-h-screen flex-col items-center justify-center overflow-hidden bg-canvas p-6 font-sans text-ink antialiased">
      <div
        className="relative z-10 w-full max-w-[400px] rounded-[28px] border border-[#E5EAF5] bg-surface p-8 shadow-[0_8px_30px_rgba(0,0,0,0.04)] md:p-10"
      >
        {/* Brand Header Inside Card */}
        <div className="mb-6 flex w-full flex-col items-center">
          <div className="mb-3 flex h-12 w-12 rotate-3 items-center justify-center rounded-2xl bg-[#2460DB] shadow-md">
            <span className="material-symbols-outlined text-[24px] text-white" style={{ fontVariationSettings: "'wght' 300" }} aria-hidden="true">
              medical_services
            </span>
          </div>
          <h1 className="text-[22px] font-semibold tracking-tight text-ink">Mundo Medics</h1>
        </div>

        <div className="mb-8 text-center">
          <h2 className="mb-1 text-[22px] font-semibold tracking-tight text-ink md:text-[24px]">
            {mode === 'login' ? 'Bienvenido de nuevo' : 'Recuperar contraseña'}
          </h2>
          <p className="text-sm font-normal text-ink-muted">
            {mode === 'login'
              ? 'Ingresa a tu portal profesional.'
              : 'Te enviaremos un enlace para restablecerla.'}
          </p>
        </div>

        {/* Error visible y accesible */}
        {error && (
          <div
            role="alert"
            className="mb-5 flex items-start gap-2 rounded-2xl border border-danger-line bg-danger-soft px-4 py-3 text-sm text-danger"
          >
            <span className="material-symbols-outlined shrink-0 text-[18px]" aria-hidden="true">error</span>
            <span>{error}</span>
          </div>
        )}

        {resetSent ? (
          <div className="text-center">
            <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-success-soft">
              <span className="material-symbols-outlined text-[24px] text-success" aria-hidden="true">mark_email_read</span>
            </div>
            <p className="mb-6 text-sm text-ink-secondary">
              Si <strong className="font-semibold">{email}</strong> corresponde a una cuenta,
              recibirás un correo con el enlace para restablecer tu contraseña.
            </p>
            <button
              type="button"
              onClick={() => switchMode('login')}
              className="w-full rounded-2xl bg-[#2460DB] py-4 text-sm font-semibold text-white transition-colors hover:bg-[#1D4ED8]"
            >
              Volver a iniciar sesión
            </button>
          </div>
        ) : (
          <form className="space-y-5" onSubmit={mode === 'login' ? handleLogin : handleReset}>
            {/* Email */}
            <div>
              <label
                className="mb-2 block text-xs font-semibold text-ink-secondary"
                htmlFor="email"
              >
                Correo electrónico
              </label>
              <div className="relative flex items-center">
                <span
                  className="material-symbols-outlined pointer-events-none absolute left-4 text-[20px] text-ink-subtle"
                  style={{ fontVariationSettings: "'wght' 300" }}
                  aria-hidden="true"
                >
                  mail
                </span>
                <input
                  id="email"
                  type="email"
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full rounded-2xl border border-line-strong bg-surface py-3.5 pl-[44px] pr-4 text-sm text-ink shadow-[0_4px_18px_rgba(24,55,110,0.045)] outline-none transition-colors placeholder:text-ink-subtle focus:border-ink focus:ring-1 focus:ring-ink"
                  placeholder="tu@correo.com"
                  required
                />
              </div>
            </div>

            {/* Password (solo en modo login) */}
            {mode === 'login' && (
              <div>
                <div className="mb-2 flex items-center justify-between">
                  <label
                    className="block text-xs font-semibold text-ink-secondary"
                    htmlFor="password"
                  >
                    Contraseña
                  </label>
                  <button
                    type="button"
                    onClick={() => switchMode('reset')}
                    className="text-xs font-medium text-ink-muted underline underline-offset-2 transition-colors hover:text-ink"
                  >
                    ¿Olvidaste tu contraseña?
                  </button>
                </div>
                <div className="relative flex items-center">
                  <span
                    className="material-symbols-outlined pointer-events-none absolute left-4 text-[20px] text-ink-subtle"
                    style={{ fontVariationSettings: "'wght' 300" }}
                    aria-hidden="true"
                  >
                    lock
                  </span>
                  <input
                    id="password"
                    type="password"
                    autoComplete="current-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="w-full rounded-2xl border border-line-strong bg-surface py-3.5 pl-[44px] pr-4 text-sm text-ink shadow-[0_4px_18px_rgba(24,55,110,0.045)] outline-none transition-colors placeholder:text-ink-subtle focus:border-ink focus:ring-1 focus:ring-ink"
                    placeholder="••••••••"
                    required
                  />
                </div>
              </div>
            )}

            <p className="pt-1 text-xs leading-relaxed text-ink-muted">
              Tu sesión se mantiene mientras no cierres sesión.
            </p>

            {/* Submit */}
            <button
              disabled={loading}
              className={`mt-2 flex w-full items-center justify-center gap-2 rounded-2xl py-4 text-sm font-semibold shadow-[0_4px_20px_rgba(0,0,0,0.08)] transition-colors ${
                loading ? 'cursor-wait bg-ink-secondary text-white/80' : 'bg-[#2460DB] text-white hover:bg-[#1D4ED8]'
              }`}
              type="submit"
            >
              {loading
                ? mode === 'login' ? 'Iniciando sesión…' : 'Enviando…'
                : mode === 'login' ? 'Iniciar sesión' : 'Enviar enlace'}
              {!loading && (
                <span className="material-symbols-outlined text-[18px]" style={{ fontVariationSettings: "'wght' 300" }} aria-hidden="true">
                  {mode === 'login' ? 'login' : 'send'}
                </span>
              )}
            </button>

            {mode === 'reset' && (
              <button
                type="button"
                onClick={() => switchMode('login')}
                className="w-full text-center text-sm text-ink-muted transition-colors hover:text-ink"
              >
                Volver a iniciar sesión
              </button>
            )}
          </form>
        )}
      </div>
    </div>
  );
}
