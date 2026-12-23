'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Zap, Droplets, Lock, ArrowRight, Building2, Home, Smartphone } from 'lucide-react';

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState('gestor@consumos.pt');
  const [password, setPassword] = useState('Consumos2026!');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const submitLogin = async (targetEmail: string, targetPassword: string) => {
    setError(null);
    setLoading(true);
    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: targetEmail, password: targetPassword }),
      });
      const out = await res.json();
      if (!res.ok) {
        setError(out.error || 'Erro ao entrar.');
      } else {
        router.push(out.redirectTo || '/gestao');
      }
    } catch {
      setError('Falha de comunicação com o servidor.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col justify-center items-center p-4">
      <div className="w-full max-w-4xl grid grid-cols-1 lg:grid-cols-2 gap-6 items-stretch">
        {/* Painel informativo */}
        <div className="bg-gradient-to-br from-slate-900 via-slate-900 to-blue-950/60 border border-slate-800 rounded-3xl p-7 flex flex-col justify-between space-y-6">
          <div className="space-y-4">
            <div className="inline-flex items-center gap-2 bg-amber-500/10 border border-amber-500/30 text-amber-300 text-xs font-bold px-3 py-1.5 rounded-full">
              <Zap className="w-3.5 h-3.5" />
              <Droplets className="w-3.5 h-3.5 text-cyan-400" />
              Consumos &amp; Contadores · PT-PT
            </div>
            <h1 className="text-3xl font-extrabold text-white leading-tight">
              Gestão Simples de Eletricidade e Água para Armazéns e Casas
            </h1>
            <p className="text-sm text-slate-400 leading-relaxed">
              Aloque cada contador físico de <strong className="text-amber-300">Eletricidade (kWh)</strong> e{' '}
              <strong className="text-cyan-300">Água (m³)</strong> à respetiva unidade. Registe leituras num minuto,
              emita notas de cobrança em PDF e controle os pagamentos — mantendo sempre as contagens contínuas mesmo
              quando muda o inquilino.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
            <div className="bg-slate-950/70 border border-slate-800 rounded-2xl p-3">
              <Building2 className="w-4 h-4 text-blue-400 mb-1.5" />
              <div className="font-bold text-white">Armazéns &amp; Casas</div>
              <div className="text-[11px] text-slate-400 mt-0.5">Contadores fixos à unidade</div>
            </div>
            <div className="bg-slate-950/70 border border-slate-800 rounded-2xl p-3">
              <Home className="w-4 h-4 text-emerald-400 mb-1.5" />
              <div className="font-bold text-white">Troca de Inquilino</div>
              <div className="text-[11px] text-slate-400 mt-0.5">Histórico contínuo sem perder kWh/m³</div>
            </div>
            <div className="bg-slate-950/70 border border-slate-800 rounded-2xl p-3">
              <Smartphone className="w-4 h-4 text-cyan-400 mb-1.5" />
              <div className="font-bold text-white">Portal Mobile</div>
              <div className="text-[11px] text-slate-400 mt-0.5">Inquilino envia foto + vê PDF</div>
            </div>
          </div>
        </div>

        {/* Formulário de Login */}
        <div className="bg-slate-900 border border-slate-800 rounded-3xl p-7 flex flex-col justify-between space-y-5">
          <div>
            <h2 className="text-lg font-bold text-white flex items-center gap-2">
              <Lock className="w-4 h-4 text-blue-400" /> Entrar na Plataforma
            </h2>
            <p className="text-xs text-slate-400 mt-1">
              Use a sua conta de Gestor ou o acesso Mobile do Inquilino.
            </p>
          </div>

          {error && (
            <div className="bg-rose-500/15 border border-rose-500/30 text-rose-200 text-xs px-3.5 py-2.5 rounded-xl">
              ⚠️ {error}
            </div>
          )}

          <form
            onSubmit={(e) => {
              e.preventDefault();
              submitLogin(email, password);
            }}
            className="space-y-3.5 text-xs"
          >
            <div>
              <label className="block text-slate-400 mb-1 font-semibold">Email</label>
              <input
                required
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full bg-slate-950 border border-slate-700 focus:border-blue-500 outline-none rounded-xl px-3.5 py-2.5 text-white text-sm"
              />
            </div>
            <div>
              <label className="block text-slate-400 mb-1 font-semibold">Palavra-passe</label>
              <input
                required
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full bg-slate-950 border border-slate-700 focus:border-blue-500 outline-none rounded-xl px-3.5 py-2.5 text-white text-sm"
              />
            </div>
            <button
              disabled={loading}
              type="submit"
              className="w-full bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-white font-bold py-3 rounded-xl flex items-center justify-center gap-2 text-sm transition"
            >
              {loading ? 'A entrar...' : 'Entrar'} <ArrowRight className="w-4 h-4" />
            </button>
          </form>

          {/* Acessos Rápidos de Demonstração */}
          <div className="pt-4 border-t border-slate-800 space-y-2">
            <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
              Acessos Rápidos (Demonstração)
            </div>
            <div className="grid grid-cols-1 gap-2 text-xs">
              <button
                type="button"
                disabled={loading}
                onClick={() => submitLogin('gestor@consumos.pt', 'Consumos2026!')}
                className="text-left bg-slate-950 hover:bg-slate-800 border border-slate-800 hover:border-blue-500/40 rounded-xl px-3.5 py-2.5 flex items-center justify-between transition"
              >
                <div>
                  <div className="font-bold text-white">Gestor — Backoffice Completo</div>
                  <div className="text-[11px] font-mono text-slate-400">gestor@consumos.pt</div>
                </div>
                <span className="text-[10px] font-bold bg-blue-500/15 text-blue-300 px-2 py-0.5 rounded-full">
                  GESTOR
                </span>
              </button>
              <button
                type="button"
                disabled={loading}
                onClick={() => submitLogin('silva@transportes.pt', 'Consumos2026!')}
                className="text-left bg-slate-950 hover:bg-slate-800 border border-slate-800 hover:border-cyan-500/40 rounded-xl px-3.5 py-2.5 flex items-center justify-between transition"
              >
                <div>
                  <div className="font-bold text-white">Inquilino Armazém (ARM-01)</div>
                  <div className="text-[11px] font-mono text-slate-400">silva@transportes.pt</div>
                </div>
                <span className="text-[10px] font-bold bg-cyan-500/15 text-cyan-300 px-2 py-0.5 rounded-full">
                  PORTAL
                </span>
              </button>
              <button
                type="button"
                disabled={loading}
                onClick={() => submitLogin('maria.santos@email.pt', 'Consumos2026!')}
                className="text-left bg-slate-950 hover:bg-slate-800 border border-slate-800 hover:border-emerald-500/40 rounded-xl px-3.5 py-2.5 flex items-center justify-between transition"
              >
                <div>
                  <div className="font-bold text-white">Inquilina Moradia (CASA-01)</div>
                  <div className="text-[11px] font-mono text-slate-400">maria.santos@email.pt</div>
                </div>
                <span className="text-[10px] font-bold bg-emerald-500/15 text-emerald-300 px-2 py-0.5 rounded-full">
                  PORTAL
                </span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
