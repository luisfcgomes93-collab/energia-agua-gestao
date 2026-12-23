'use client';

import { useEffect, useState, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import {
  Zap,
  Droplets,
  Camera,
  FileText,
  Download,
  LogOut,
  Copy,
  Check,
  Home,
  Receipt,
} from 'lucide-react';
import { formatCurrency, formatDatePT, formatNumber } from '@/src/lib/format';

interface PortalMeter {
  id: string;
  serialNumber: string;
  label: string;
  utilityType: 'ELECTRICITY' | 'WATER';
  unitCode: string;
  unitName: string;
  tariffStructure: 'SIMPLE' | 'BI_HORARIA';
  tariffName: string;
  lastReadingTotal: string;
  lastReadingVazio: string;
  lastReadingForaVazio: string;
  lastReadingDate: string | null;
}

interface PortalData {
  company: { name: string; iban: string; phone: string; email: string };
  tenant: { name: string; nif: string; email: string };
  currentBalance: number;
  units: Array<{ id: string; code: string; name: string; unitType: string }>;
  meters: PortalMeter[];
  readings: Array<{
    id: string;
    billingPeriod: string;
    readingDate: string;
    unitCode: string;
    meterSerial: string;
    utilityType: string;
    prevTotal: string;
    currTotal: string;
    consumptionTotal: string;
    totalGross: string;
    status: string;
  }>;
  notes: Array<{
    id: string;
    noteNumber: string;
    unitCodeSnapshot: string;
    billingPeriod: string;
    dueDate: string;
    totalGross: string;
    paidAmount: string;
    status: string;
  }>;
  payments: Array<{
    id: string;
    receiptNumber: string;
    paymentDate: string;
    amount: string;
    method: string;
  }>;
}

export default function TenantPortalPage() {
  const router = useRouter();
  const [tab, setTab] = useState<'INICIO' | 'LEITURA' | 'NOTAS'>('INICIO');
  const [data, setData] = useState<PortalData | null>(null);
  const [selectedMeterId, setSelectedMeterId] = useState('');
  const [currTotal, setCurrTotal] = useState('');
  const [currVazio, setCurrVazio] = useState('');
  const [currForaVazio, setCurrForaVazio] = useState('');
  const [photoDataUrl, setPhotoDataUrl] = useState('');
  const [notesText, setNotesText] = useState('');
  const [feedback, setFeedback] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [copiedIban, setCopiedIban] = useState(false);

  const load = useCallback(async () => {
    const res = await fetch('/api/portal', { cache: 'no-store' });
    if (res.status === 401) {
      router.push('/');
      return;
    }
    const d = (await res.json()) as PortalData;
    setData(d);
    if (d.meters?.length > 0) {
      setSelectedMeterId((prev) => prev || d.meters[0].id);
    }
  }, [router]);

  useEffect(() => {
    load();
  }, [load]);

  const handlePhoto = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') setPhotoDataUrl(reader.result);
    };
    reader.readAsDataURL(file);
  };

  const handleSubmitReading = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    setSubmitting(true);
    try {
      const res = await fetch('/api/portal', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          meterId: selectedMeterId,
          currTotal,
          currVazio,
          currForaVazio,
          photoDataUrl,
          notes: notesText,
        }),
      });
      const out = await res.json();
      if (!res.ok) {
        setFeedback(`⚠️ ${out.error}`);
      } else {
        setFeedback(
          `✅ Leitura enviada! Consumo calculado: ${formatNumber(out.calculation.consumptionTotal, 2)} ${out.calculation.unitLabel} (${formatCurrency(out.calculation.totalGross)} c/ IVA).`
        );
        setCurrTotal('');
        setCurrVazio('');
        setCurrForaVazio('');
        setPhotoDataUrl('');
        setNotesText('');
        await load();
        setTab('INICIO');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleLogout = async () => {
    await fetch('/api/auth/logout', { method: 'POST' });
    router.push('/');
  };

  if (!data) {
    return (
      <div className="min-h-screen bg-slate-950 text-slate-400 flex items-center justify-center text-sm">
        A carregar a sua área de consumos...
      </div>
    );
  }

  const activeMeter = data.meters.find((m) => m.id === selectedMeterId) ?? data.meters[0];

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 pb-24">
      <header className="sticky top-0 z-20 bg-slate-900/95 backdrop-blur border-b border-slate-800 px-4 py-3.5">
        <div className="max-w-2xl mx-auto flex items-center justify-between">
          <div>
            <div className="text-[10px] font-bold uppercase tracking-widest text-cyan-400">
              {data.company.name}
            </div>
            <h1 className="text-base font-bold text-white leading-tight">{data.tenant.name}</h1>
          </div>
          <button
            onClick={handleLogout}
            className="p-2 rounded-xl bg-slate-800 text-slate-300 hover:text-rose-400"
            title="Sair"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </header>

      <main className="max-w-2xl mx-auto p-4 space-y-4">
        {feedback && (
          <div
            className={`text-xs p-3.5 rounded-2xl border ${
              feedback.startsWith('⚠️')
                ? 'bg-rose-500/15 border-rose-500/30 text-rose-200'
                : 'bg-emerald-500/15 border-emerald-500/30 text-emerald-200'
            }`}
          >
            {feedback}
          </div>
        )}

        {tab === 'INICIO' && (
          <div className="space-y-4">
            {/* Cartões Resumo */}
            <div className="grid grid-cols-2 gap-3">
              <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4">
                <div className="text-[11px] text-slate-400 font-semibold">Saldo por Pagar</div>
                <div
                  className={`text-xl font-extrabold font-mono mt-1 ${
                    data.currentBalance > 0 ? 'text-amber-400' : 'text-emerald-400'
                  }`}
                >
                  {formatCurrency(data.currentBalance)}
                </div>
                <div className="text-[10px] text-slate-500 mt-0.5">
                  {data.units.map((u) => u.code).join(' · ') || 'Sem unidade'}
                </div>
              </div>

              <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4">
                <div className="text-[11px] text-slate-400 font-semibold">Os Meus Contadores</div>
                <div className="text-xl font-extrabold text-white font-mono mt-1">{data.meters.length}</div>
                <div className="text-[10px] text-cyan-400 mt-0.5">Luz (kWh) &amp; Água (m³)</div>
              </div>
            </div>

            {/* Botão Principal */}
            <button
              onClick={() => setTab('LEITURA')}
              className="w-full bg-gradient-to-r from-blue-600 to-cyan-600 hover:from-blue-500 hover:to-cyan-500 text-white font-bold py-4 rounded-2xl shadow-lg shadow-blue-600/20 flex items-center justify-center gap-2 text-sm transition"
            >
              <Camera className="w-5 h-5" />
              Enviar Nova Contagem (Luz / Água)
            </button>

            {/* IBAN para Pagamento */}
            {data.company.iban && (
              <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-[10px] uppercase font-bold text-slate-400">IBAN para Transferência</div>
                  <div className="font-mono text-xs font-bold text-cyan-300 mt-0.5 truncate">{data.company.iban}</div>
                </div>
                <button
                  onClick={() => {
                    navigator.clipboard.writeText(data.company.iban.replace(/\s+/g, ''));
                    setCopiedIban(true);
                    setTimeout(() => setCopiedIban(false), 1800);
                  }}
                  className="bg-slate-800 hover:bg-slate-700 text-xs font-bold px-3 py-2 rounded-xl flex items-center gap-1 shrink-0"
                >
                  {copiedIban ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                  {copiedIban ? 'Copiado' : 'Copiar'}
                </button>
              </div>
            )}

            {/* Contadores Atuais */}
            <div className="space-y-2">
              <h2 className="text-xs font-bold uppercase tracking-wider text-slate-400">Últimas Contagens</h2>
              {data.meters.map((m) => (
                <div
                  key={m.id}
                  className="bg-slate-900 border border-slate-800 rounded-2xl p-3.5 flex items-center justify-between gap-3 text-xs"
                >
                  <div className="flex items-center gap-3">
                    <div
                      className={`p-2 rounded-xl ${
                        m.utilityType === 'WATER' ? 'bg-cyan-500/15 text-cyan-400' : 'bg-amber-500/15 text-amber-400'
                      }`}
                    >
                      {m.utilityType === 'WATER' ? <Droplets className="w-4 h-4" /> : <Zap className="w-4 h-4" />}
                    </div>
                    <div>
                      <div className="font-bold text-white">
                        {m.unitCode} — {m.label}
                      </div>
                      <div className="text-[11px] font-mono text-slate-400">
                        N.º {m.serialNumber} · {formatDatePT(m.lastReadingDate)}
                      </div>
                    </div>
                  </div>
                  <div className="text-right font-mono">
                    <div className="font-bold text-white">
                      {formatNumber(m.lastReadingTotal, m.utilityType === 'WATER' ? 2 : 0)}{' '}
                      {m.utilityType === 'WATER' ? 'm³' : 'kWh'}
                    </div>
                    <button
                      onClick={() => {
                        setSelectedMeterId(m.id);
                        setTab('LEITURA');
                      }}
                      className="text-[10px] text-blue-400 hover:underline font-sans font-semibold"
                    >
                      Enviar leitura →
                    </button>
                  </div>
                </div>
              ))}
            </div>

            {/* Últimas Leituras Enviadas */}
            {data.readings.length > 0 && (
              <div className="space-y-2">
                <h2 className="text-xs font-bold uppercase tracking-wider text-slate-400">Histórico de Leituras</h2>
                <div className="bg-slate-900 border border-slate-800 rounded-2xl divide-y divide-slate-800">
                  {data.readings.slice(0, 8).map((r) => (
                    <div key={r.id} className="p-3 flex items-center justify-between text-xs">
                      <div>
                        <div className="font-semibold text-white">
                          {r.unitCode} · {r.utilityType === 'WATER' ? 'Água' : 'Luz'} ({r.billingPeriod})
                        </div>
                        <div className="text-[10px] font-mono text-slate-400">
                          {formatNumber(r.prevTotal, 1)} → {formatNumber(r.currTotal, 1)} (
                          {formatNumber(r.consumptionTotal, 1)} {r.utilityType === 'WATER' ? 'm³' : 'kWh'})
                        </div>
                      </div>
                      <div className="text-right">
                        <div className="font-mono font-bold text-white">{formatCurrency(r.totalGross)}</div>
                        <span
                          className={`text-[10px] font-bold uppercase ${
                            r.status === 'pendente'
                              ? 'text-amber-400'
                              : r.status === 'rejeitada'
                                ? 'text-rose-400'
                                : 'text-emerald-400'
                          }`}
                        >
                          {r.status}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {tab === 'LEITURA' && (
          <form onSubmit={handleSubmitReading} className="bg-slate-900 border border-slate-800 rounded-2xl p-5 space-y-4">
            <h2 className="text-sm font-bold text-white flex items-center gap-2">
              <Camera className="w-4 h-4 text-cyan-400" /> Submeter Contagem Atual
            </h2>

            <div className="text-xs">
              <label className="block text-slate-400 mb-1 font-semibold">Escolha o Contador</label>
              <select
                value={selectedMeterId}
                onChange={(e) => setSelectedMeterId(e.target.value)}
                className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3.5 py-2.5 text-white"
              >
                {data.meters.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.unitCode} — {m.label} ({m.utilityType === 'WATER' ? 'Água m³' : 'Luz kWh'})
                  </option>
                ))}
              </select>
            </div>

            {activeMeter && (
              <div className="bg-slate-950 border border-slate-800 rounded-xl p-3 text-xs flex justify-between">
                <span className="text-slate-400">Última leitura validada:</span>
                <span className="font-mono font-bold text-cyan-300">
                  {activeMeter.tariffStructure === 'BI_HORARIA'
                    ? `Vazio: ${activeMeter.lastReadingVazio} | F.Vazio: ${activeMeter.lastReadingForaVazio} kWh`
                    : `${activeMeter.lastReadingTotal} ${activeMeter.utilityType === 'WATER' ? 'm³' : 'kWh'}`}
                </span>
              </div>
            )}

            {activeMeter?.tariffStructure === 'BI_HORARIA' && activeMeter.utilityType === 'ELECTRICITY' ? (
              <div className="grid grid-cols-2 gap-3 text-xs">
                <div>
                  <label className="block text-slate-400 mb-1">Leitura Vazio (kWh)</label>
                  <input
                    required
                    type="number"
                    step="0.01"
                    placeholder={`> ${activeMeter.lastReadingVazio}`}
                    value={currVazio}
                    onChange={(e) => setCurrVazio(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2.5 text-white font-mono text-base"
                  />
                </div>
                <div>
                  <label className="block text-slate-400 mb-1">Leitura Fora de Vazio (kWh)</label>
                  <input
                    required
                    type="number"
                    step="0.01"
                    placeholder={`> ${activeMeter.lastReadingForaVazio}`}
                    value={currForaVazio}
                    onChange={(e) => setCurrForaVazio(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2.5 text-white font-mono text-base"
                  />
                </div>
              </div>
            ) : (
              <div className="text-xs">
                <label className="block text-slate-400 mb-1">
                  Contagem Atual ({activeMeter?.utilityType === 'WATER' ? 'm³' : 'kWh'})
                </label>
                <input
                  required
                  type="number"
                  step="0.01"
                  placeholder={`Superior a ${activeMeter?.lastReadingTotal || '0'}`}
                  value={currTotal}
                  onChange={(e) => setCurrTotal(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3.5 py-3 text-white font-mono text-lg"
                />
              </div>
            )}

            <div className="text-xs space-y-2">
              <label className="block text-slate-300 font-semibold">Fotografia do Contador (recomendado)</label>
              <label className="flex flex-col items-center justify-center gap-1.5 border-2 border-dashed border-slate-700 hover:border-cyan-500 rounded-2xl p-4 bg-slate-950 cursor-pointer">
                <Camera className="w-6 h-6 text-cyan-400" />
                <span className="text-slate-300 font-semibold">
                  {photoDataUrl ? 'Fotografia anexada (toque para alterar)' : 'Tirar foto / Escolher imagem'}
                </span>
                <input type="file" accept="image/*" capture="environment" onChange={handlePhoto} className="hidden" />
              </label>
              {photoDataUrl && (
                <img
                  src={photoDataUrl}
                  alt="Contador"
                  className="w-full max-h-44 object-cover rounded-xl border border-slate-700"
                />
              )}
            </div>

            <input
              placeholder="Observações (opcional)"
              value={notesText}
              onChange={(e) => setNotesText(e.target.value)}
              className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3.5 py-2.5 text-xs text-white"
            />

            <button
              type="submit"
              disabled={submitting}
              className="w-full bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-white font-bold py-3.5 rounded-xl text-sm"
            >
              {submitting ? 'A enviar...' : 'Submeter Leitura'}
            </button>
          </form>
        )}

        {tab === 'NOTAS' && (
          <div className="space-y-4">
            <h2 className="text-sm font-bold text-white">As Minhas Notas de Cobrança (PDF)</h2>
            {data.notes.length === 0 ? (
              <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 text-center text-xs text-slate-500">
                Ainda não tem notas de cobrança emitidas.
              </div>
            ) : (
              data.notes.map((n) => (
                <div
                  key={n.id}
                  className="bg-slate-900 border border-slate-800 rounded-2xl p-4 flex items-center justify-between gap-3"
                >
                  <div>
                    <a
                      href={`/api/notes/${n.id}/pdf`}
                      target="_blank"
                      rel="noreferrer"
                      className="font-mono font-bold text-sm text-blue-400 hover:underline"
                    >
                      {n.noteNumber}
                    </a>
                    <div className="text-xs text-slate-400">
                      {n.unitCodeSnapshot} · {n.billingPeriod} · Vence {formatDatePT(n.dueDate)}
                    </div>
                    <div className="text-xs font-mono font-bold text-white mt-1">
                      {formatCurrency(n.totalGross)}{' '}
                      <span
                        className={`text-[10px] uppercase ml-1 ${
                          n.status === 'paga' ? 'text-emerald-400' : 'text-amber-400'
                        }`}
                      >
                        ({n.status})
                      </span>
                    </div>
                  </div>
                  <a
                    href={`/api/notes/${n.id}/pdf`}
                    target="_blank"
                    rel="noreferrer"
                    className="bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold px-3.5 py-2.5 rounded-xl flex items-center gap-1.5"
                  >
                    <Download className="w-4 h-4" /> PDF
                  </a>
                </div>
              ))
            )}

            {data.payments.length > 0 && (
              <>
                <h2 className="text-sm font-bold text-white pt-2">Recibos de Pagamento</h2>
                <div className="bg-slate-900 border border-slate-800 rounded-2xl divide-y divide-slate-800">
                  {data.payments.map((p) => (
                    <div key={p.id} className="p-3.5 flex items-center justify-between text-xs">
                      <div>
                        <a
                          href={`/api/payments/${p.id}/pdf`}
                          target="_blank"
                          rel="noreferrer"
                          className="font-mono font-bold text-emerald-400 hover:underline flex items-center gap-1"
                        >
                          <Receipt className="w-3.5 h-3.5" /> {p.receiptNumber}
                        </a>
                        <div className="text-[10px] text-slate-500">
                          {formatDatePT(p.paymentDate)} · {p.method}
                        </div>
                      </div>
                      <div className="flex items-center gap-2.5">
                        <span className="font-mono font-bold text-white">{formatCurrency(p.amount)}</span>
                        <a
                          href={`/api/payments/${p.id}/pdf`}
                          target="_blank"
                          rel="noreferrer"
                          className="text-[11px] bg-slate-800 hover:bg-emerald-600 text-white px-2.5 py-1 rounded-lg font-semibold"
                        >
                          PDF
                        </a>
                      </div>
                    </div>
                  ))}
                </div>
              </>
            )}
          </div>
        )}
      </main>

      {/* Navegação Inferior Mobile */}
      <nav className="fixed bottom-0 inset-x-0 bg-slate-900/95 backdrop-blur border-t border-slate-800 px-2 py-2 z-30">
        <div className="max-w-2xl mx-auto grid grid-cols-3 gap-1">
          {[
            { id: 'INICIO', label: 'Início', icon: Home },
            { id: 'LEITURA', label: 'Enviar Leitura', icon: Camera },
            { id: 'NOTAS', label: 'Notas & Recibos', icon: FileText },
          ].map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => setTab(item.id as typeof tab)}
                className={`flex flex-col items-center justify-center py-1.5 rounded-xl text-[10px] font-bold transition ${
                  active ? 'text-cyan-400 bg-cyan-500/10' : 'text-slate-400'
                }`}
              >
                <Icon className="w-4 h-4 mb-0.5" />
                {item.label}
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
