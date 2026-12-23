'use client';

import { useEffect, useState, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import {
  Zap,
  Droplets,
  Building2,
  Gauge,
  FileText,
  Wallet,
  Settings,
  Users,
  Plus,
  CheckCircle2,
  XCircle,
  Download,
  LogOut,
  RefreshCw,
  ArrowLeftRight,
  MessageCircle,
  Mail,
  AlertTriangle,
  Receipt,
  Save,
  X,
} from 'lucide-react';
import {
  currentBillingPeriod,
  formatCurrency,
  formatDatePT,
  formatNumber,
  num,
  toIsoDate,
  unitTypeLabel,
} from '@/src/lib/format';
import { downloadCsv } from '@/src/lib/csv';

interface GestaoData {
  settings: {
    companyName: string;
    nif: string;
    address: string;
    iban: string;
    email: string;
    phone: string;
    notePrefix: string;
    autoApproveTenantReadings: boolean;
  } | null;
  kpis: {
    totalUnits: number;
    occupiedUnits: number;
    totalMeters: number;
    pendingReadingsCount: number;
    unbilledValidatedCount: number;
    totalKwh: number;
    totalWaterM3: number;
    totalBilled: number;
    totalPaid: number;
    totalOpen: number;
  };
  locations: Array<{ id: string; name: string; address: string; notes: string | null }>;
  units: Array<{
    id: string;
    locationId: string;
    locationName: string;
    code: string;
    name: string;
    unitType: string;
    areaM2: string;
    status: string;
    currentTenantId: string | null;
    currentTenantName: string | null;
    metersCount: number;
    meters: Array<{
      id: string;
      serialNumber: string;
      label: string;
      utilityType: 'ELECTRICITY' | 'WATER';
      tariffName: string;
      tariffStructure: string;
      lastReadingTotal: string;
      lastReadingDate: string | null;
    }>;
    balance: number;
    occupancyHistory: Array<{
      id: string;
      tenantName: string;
      startDate: string;
      endDate: string | null;
      active: boolean;
      notes: string | null;
    }>;
  }>;
  tenants: Array<{
    id: string;
    name: string;
    nif: string;
    email: string;
    phone: string;
    active: boolean;
    portalEmail: string | null;
    unitCodes: string[];
    billed: number;
    paid: number;
    balance: number;
  }>;
  tariffs: Array<{
    id: string;
    code: string;
    name: string;
    utilityType: 'ELECTRICITY' | 'WATER';
    structure: 'SIMPLE' | 'BI_HORARIA';
    priceSimple: string;
    priceVazio: string;
    priceForaVazio: string;
    fixedFeeMonthly: string;
    extraFeePercent: string;
    vatPercent: string;
    effectiveFrom: string;
  }>;
  meters: Array<{
    id: string;
    locationId: string;
    locationName: string;
    unitId: string | null;
    unitCode: string;
    unitName: string;
    tenantName: string;
    utilityType: 'ELECTRICITY' | 'WATER';
    serialNumber: string;
    label: string;
    isMaster: boolean;
    tariffId: string | null;
    tariffName: string;
    tariffStructure: 'SIMPLE' | 'BI_HORARIA';
    multiplier: string;
    lastReadingTotal: string;
    lastReadingVazio: string;
    lastReadingForaVazio: string;
    lastReadingDate: string | null;
  }>;
  readings: Array<{
    id: string;
    meterId: string;
    meterSerial: string;
    meterLabel: string;
    utilityType: 'ELECTRICITY' | 'WATER';
    isMaster: boolean;
    unitCode: string;
    tenantName: string;
    billingPeriod: string;
    readingDate: string;
    prevTotal: string;
    currTotal: string;
    prevVazio: string;
    currVazio: string;
    prevForaVazio: string;
    currForaVazio: string;
    consumptionTotal: string;
    totalGross: string;
    source: string;
    status: string;
    anomalyFlag: boolean;
    anomalyNote: string | null;
    photoDataUrl: string | null;
    notes: string | null;
    billingNoteId: string | null;
  }>;
  billingNotes: Array<{
    id: string;
    noteNumber: string;
    unitCodeSnapshot: string;
    tenantNameSnapshot: string;
    tenantPhone: string;
    tenantEmail: string;
    billingPeriod: string;
    issueDate: string;
    dueDate: string;
    subtotalNet: string;
    totalVat: string;
    totalGross: string;
    paidAmount: string;
    status: string;
  }>;
  payments: Array<{
    id: string;
    receiptNumber: string;
    noteNumber: string;
    unitCode: string;
    tenantName: string;
    paymentDate: string;
    amount: string;
    method: string;
    reference: string | null;
  }>;
  reconciliation: Array<{
    id: string;
    locationName: string;
    utilityType: string;
    billingPeriod: string;
    masterConsumption: number;
    subMetersSum: number;
    difference: number;
    differencePercent: number;
  }>;
}

type TabKey = 'RESUMO' | 'LEITURAS' | 'UNIDADES' | 'NOTAS' | 'TARIFAS' | 'INQUILINOS';

export default function GestaoPage() {
  const router = useRouter();
  const [tab, setTab] = useState<TabKey>('RESUMO');
  const [data, setData] = useState<GestaoData | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // Período ativo para leituras e notas
  const [period, setPeriod] = useState(currentBillingPeriod());
  const [gridInputs, setGridInputs] = useState<
    Record<string, { currTotal?: string; currVazio?: string; currForaVazio?: string; allowReset?: boolean }>
  >({});

  // Formulários rápidos
  const [locForm, setLocForm] = useState({ name: '', address: '' });
  const [unitForm, setUnitForm] = useState({
    locationId: '',
    code: '',
    name: '',
    unitType: 'armazem',
    areaM2: '',
    tenantId: '',
  });
  const [meterForm, setMeterForm] = useState({
    locationId: '',
    unitId: '',
    isMaster: false,
    utilityType: 'ELECTRICITY',
    serialNumber: '',
    label: '',
    tariffId: '',
    multiplier: '1',
    initialReadingTotal: '0',
    initialReadingVazio: '0',
    initialReadingForaVazio: '0',
  });
  const [tenantForm, setTenantForm] = useState({
    name: '',
    nif: '999999990',
    email: '',
    phone: '',
    portalPassword: '',
    unitId: '',
  });
  const [tariffForm, setTariffForm] = useState({
    name: '',
    utilityType: 'ELECTRICITY',
    structure: 'SIMPLE',
    priceSimple: '0.2150',
    priceVazio: '0.1450',
    priceForaVazio: '0.2550',
    fixedFeeMonthly: '8.50',
    extraFeePercent: '0',
    vatPercent: '23',
  });
  const [editingTariffId, setEditingTariffId] = useState<string | null>(null);
  const [tariffEdit, setTariffEdit] = useState<Record<string, string>>({});

  // Modal de Troca de Inquilino
  const [swapUnitId, setSwapUnitId] = useState<string | null>(null);
  const [swapTenantId, setSwapTenantId] = useState('');
  const [swapDate, setSwapDate] = useState(toIsoDate());

  // Modal de Registo de Pagamento
  const [payNoteId, setPayNoteId] = useState<string | null>(null);
  const [payAmount, setPayAmount] = useState('');
  const [payMethod, setPayMethod] = useState('TRANSFERENCIA');
  const [payRef, setPayRef] = useState('');

  // Definições da entidade
  const [cfgForm, setCfgForm] = useState({
    companyName: '',
    nif: '',
    address: '',
    iban: '',
    email: '',
    phone: '',
    notePrefix: 'NC',
    autoApproveTenantReadings: false,
  });

  // Pré-visualização de foto de leitura
  const [photoPreview, setPhotoPreview] = useState<string | null>(null);

  const load = useCallback(async () => {
    const res = await fetch('/api/gestao', { cache: 'no-store' });
    if (res.status === 401 || res.status === 403) {
      router.push('/');
      return;
    }
    const d = (await res.json()) as GestaoData;
    setData(d);
    if (d.locations.length > 0) {
      setUnitForm((p) => ({ ...p, locationId: p.locationId || d.locations[0].id }));
      setMeterForm((p) => ({ ...p, locationId: p.locationId || d.locations[0].id }));
    }
    if (d.tariffs.length > 0) {
      setMeterForm((p) => ({ ...p, tariffId: p.tariffId || d.tariffs[0].id }));
    }
    if (d.settings) {
      setCfgForm({
        companyName: d.settings.companyName,
        nif: d.settings.nif,
        address: d.settings.address,
        iban: d.settings.iban,
        email: d.settings.email,
        phone: d.settings.phone,
        notePrefix: d.settings.notePrefix,
        autoApproveTenantReadings: d.settings.autoApproveTenantReadings,
      });
    }
  }, [router]);

  useEffect(() => {
    load();
  }, [load]);

  const act = async (action: string, payload: Record<string, unknown>, okMessage: string) => {
    setBusy(true);
    setFeedback(null);
    try {
      const res = await fetch('/api/gestao', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action, payload }),
      });
      const out = await res.json();
      if (!res.ok) {
        setFeedback(`⚠️ ${out.error || 'Erro ao executar operação.'}`);
        return null;
      }
      setFeedback(`✅ ${okMessage}`);
      await load();
      return out;
    } finally {
      setBusy(false);
    }
  };

  const handleLogout = async () => {
    await fetch('/api/auth/logout', { method: 'POST' });
    router.push('/');
  };

  if (!data) {
    return (
      <div className="min-h-screen bg-slate-950 text-slate-400 flex items-center justify-center text-sm">
        A carregar painel de Eletricidade &amp; Água...
      </div>
    );
  }

  const pendingReadings = data.readings.filter((r) => r.status === 'pendente');
  const swapUnit = data.units.find((u) => u.id === swapUnitId) || null;
  const payNote = data.billingNotes.find((n) => n.id === payNoteId) || null;

  const shareWhatsApp = (n: GestaoData['billingNotes'][number]) => {
    const cleanPhone = (n.tenantPhone || '').replace(/\D/g, '');
    const remaining = Math.max(0, num(n.totalGross) - num(n.paidAmount));
    const url = `${window.location.origin}/api/notes/${n.id}/pdf`;
    const msg = `Olá ${n.tenantNameSnapshot}, segue o aviso da Nota de Cobrança de Eletricidade/Água ${n.noteNumber} (${n.unitCodeSnapshot}, período ${n.billingPeriod}) no valor de ${formatCurrency(remaining)} (vencimento ${formatDatePT(n.dueDate)}). IBAN: ${data.settings?.iban || '—'}. Link PDF: ${url}`;
    window.open(`https://wa.me/${cleanPhone}?text=${encodeURIComponent(msg)}`, '_blank');
  };

  const shareEmail = (n: GestaoData['billingNotes'][number]) => {
    const remaining = Math.max(0, num(n.totalGross) - num(n.paidAmount));
    const subject = `Nota de Cobrança Consumos ${n.noteNumber} — ${n.unitCodeSnapshot} (${n.billingPeriod})`;
    const body = `Exmo(a). ${n.tenantNameSnapshot},\n\nEncontra-se emitida a Nota de Cobrança ${n.noteNumber} referente aos consumos de eletricidade/água da unidade ${n.unitCodeSnapshot} (${n.billingPeriod}).\n\nValor a liquidar: ${formatCurrency(remaining)}\nData limite: ${formatDatePT(n.dueDate)}\nIBAN: ${data.settings?.iban || '—'}\n\nCom os melhores cumprimentos,\n${data.settings?.companyName || ''}`;
    window.open(
      `mailto:${encodeURIComponent(n.tenantEmail || '')}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`
    );
  };

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100">
      {/* Barra Superior */}
      <header className="sticky top-0 z-30 bg-slate-900/95 backdrop-blur border-b border-slate-800">
        <div className="max-w-7xl mx-auto px-4 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-amber-500 to-cyan-500 flex items-center justify-center text-slate-950 font-black">
              <Zap className="w-5 h-5" />
            </div>
            <div>
              <div className="text-sm font-extrabold text-white leading-tight">
                {data.settings?.companyName || 'Consumos & Contadores'}
              </div>
              <div className="text-[11px] text-slate-400">
                Eletricidade (kWh) &amp; Água (m³) · Armazéns e Casas
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={() => load()}
              className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300"
              title="Atualizar dados"
            >
              <RefreshCw className="w-4 h-4" />
            </button>
            <button
              onClick={handleLogout}
              className="inline-flex items-center gap-1.5 bg-slate-800 hover:bg-rose-600/90 text-slate-200 text-xs font-semibold px-3 py-2 rounded-xl transition"
            >
              <LogOut className="w-3.5 h-3.5" /> Sair
            </button>
          </div>
        </div>

        {/* Separadores Principais */}
        <div className="max-w-7xl mx-auto px-4 pb-2 flex items-center gap-1.5 overflow-x-auto">
          {(
            [
              { id: 'RESUMO', label: 'Resumo', icon: Gauge },
              {
                id: 'LEITURAS',
                label: 'Leituras',
                icon: Zap,
                badge: data.kpis.pendingReadingsCount || undefined,
              },
              { id: 'UNIDADES', label: 'Unidades & Contadores', icon: Building2 },
              {
                id: 'NOTAS',
                label: 'Notas & Conta Corrente',
                icon: FileText,
                badge: data.kpis.unbilledValidatedCount || undefined,
              },
              { id: 'TARIFAS', label: 'Preços / Tarifas', icon: Wallet },
              { id: 'INQUILINOS', label: 'Inquilinos & Definições', icon: Users },
            ] as const
          ).map((t) => {
            const Icon = t.icon;
            const active = tab === t.id;
            return (
              <button
                key={t.id}
                onClick={() => setTab(t.id)}
                className={`px-3.5 py-2 rounded-xl text-xs font-bold whitespace-nowrap flex items-center gap-1.5 transition ${
                  active
                    ? 'bg-blue-600 text-white shadow shadow-blue-600/20'
                    : 'text-slate-400 hover:text-white hover:bg-slate-800/70'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {t.label}
                {'badge' in t && t.badge ? (
                  <span className="ml-1 bg-amber-400 text-slate-950 text-[10px] font-black px-1.5 py-0.2 rounded-full">
                    {t.badge}
                  </span>
                ) : null}
              </button>
            );
          })}
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 py-6 space-y-6">
        {feedback && (
          <div
            className={`text-xs px-4 py-3 rounded-xl border flex items-center justify-between ${
              feedback.startsWith('⚠️')
                ? 'bg-rose-500/15 border-rose-500/30 text-rose-200'
                : 'bg-emerald-500/15 border-emerald-500/30 text-emerald-200'
            }`}
          >
            <span>{feedback}</span>
            <button onClick={() => setFeedback(null)} className="opacity-70 hover:opacity-100">
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* ==================== TAB 1: RESUMO ==================== */}
        {tab === 'RESUMO' && (
          <div className="space-y-6">
            <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
              <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4">
                <div className="text-[11px] text-slate-400">Unidades</div>
                <div className="text-2xl font-extrabold text-white mt-1">
                  {data.kpis.occupiedUnits}/{data.kpis.totalUnits}
                </div>
                <div className="text-[10px] text-slate-500">Armazéns &amp; Casas</div>
              </div>
              <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4">
                <div className="text-[11px] text-slate-400">Contadores Ativos</div>
                <div className="text-2xl font-extrabold text-cyan-400 mt-1">{data.kpis.totalMeters}</div>
                <div className="text-[10px] text-slate-500">Luz + Água + Gerais</div>
              </div>
              <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4">
                <div className="text-[11px] text-slate-400">Eletricidade</div>
                <div className="text-xl font-extrabold text-amber-400 font-mono mt-1">
                  {formatNumber(data.kpis.totalKwh, 0)} kWh
                </div>
                <div className="text-[10px] text-slate-500">Total sub-contadores</div>
              </div>
              <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4">
                <div className="text-[11px] text-slate-400">Água</div>
                <div className="text-xl font-extrabold text-cyan-300 font-mono mt-1">
                  {formatNumber(data.kpis.totalWaterM3, 1)} m³
                </div>
                <div className="text-[10px] text-slate-500">Total sub-contadores</div>
              </div>
              <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4">
                <div className="text-[11px] text-slate-400">Recebido</div>
                <div className="text-xl font-extrabold text-emerald-400 font-mono mt-1">
                  {formatCurrency(data.kpis.totalPaid)}
                </div>
                <div className="text-[10px] text-slate-500">de {formatCurrency(data.kpis.totalBilled)}</div>
              </div>
              <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4">
                <div className="text-[11px] text-slate-400">Por Receber</div>
                <div className="text-xl font-extrabold text-rose-400 font-mono mt-1">
                  {formatCurrency(data.kpis.totalOpen)}
                </div>
                <div className="text-[10px] text-slate-500">{data.kpis.pendingReadingsCount} leitura(s) pendente(s)</div>
              </div>
            </div>

            {/* Ações Rápidas */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <button
                onClick={() => setTab('LEITURAS')}
                className="bg-slate-900 hover:bg-slate-800 border border-slate-800 hover:border-amber-500/40 rounded-2xl p-4 text-left transition"
              >
                <div className="font-bold text-amber-300 text-sm flex items-center gap-2">
                  <Zap className="w-4 h-4" /> Lançar Leituras do Mês →
                </div>
                <p className="text-xs text-slate-400 mt-1">
                  Inserir contagens de luz (kWh) e água (m³) na grelha rápida ou aprovar fotos dos inquilinos.
                </p>
              </button>
              <button
                onClick={() => setTab('NOTAS')}
                className="bg-slate-900 hover:bg-slate-800 border border-slate-800 hover:border-blue-500/40 rounded-2xl p-4 text-left transition"
              >
                <div className="font-bold text-blue-300 text-sm flex items-center gap-2">
                  <FileText className="w-4 h-4" /> Emitir Notas de Cobrança PDF →
                </div>
                <p className="text-xs text-slate-400 mt-1">
                  Gerar automaticamente documentos de cobrança a partir das leituras e enviar por WhatsApp/Email.
                </p>
              </button>
              <button
                onClick={() => setTab('UNIDADES')}
                className="bg-slate-900 hover:bg-slate-800 border border-slate-800 hover:border-emerald-500/40 rounded-2xl p-4 text-left transition"
              >
                <div className="font-bold text-emerald-300 text-sm flex items-center gap-2">
                  <Building2 className="w-4 h-4" /> Gerir Unidades &amp; Contadores →
                </div>
                <p className="text-xs text-slate-400 mt-1">
                  Criar armazéns/casas, alocar contadores ou trocar inquilinos sem perder as contagens.
                </p>
              </button>
            </div>

            {/* Comparação Contador Geral vs Sub-Contadores */}
            <div className="bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden">
              <div className="px-5 py-3.5 border-b border-slate-800 flex items-center justify-between">
                <h2 className="text-sm font-bold text-white flex items-center gap-2">
                  <Gauge className="w-4 h-4 text-amber-400" />
                  Comparação: Contador Geral (EDP / Águas) vs. Soma das Unidades
                </h2>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-950 text-slate-400 uppercase text-[10px]">
                    <tr>
                      <th className="py-3 px-4">Local</th>
                      <th className="py-3 px-4">Tipo</th>
                      <th className="py-3 px-4">Período</th>
                      <th className="py-3 px-4 text-right">Contador Geral</th>
                      <th className="py-3 px-4 text-right">Soma Unidades</th>
                      <th className="py-3 px-4 text-right">Desvio / Comuns</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/70">
                    {data.reconciliation.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="py-6 text-center text-slate-500">
                          Registe uma leitura num Contador Geral para ver a comparação automática com os sub-contadores.
                        </td>
                      </tr>
                    ) : (
                      data.reconciliation.map((rec) => {
                        const unit = rec.utilityType === 'WATER' ? 'm³' : 'kWh';
                        return (
                          <tr key={rec.id}>
                            <td className="py-3 px-4 font-bold text-white">{rec.locationName}</td>
                            <td className="py-3 px-4">{rec.utilityType === 'WATER' ? 'Água' : 'Eletricidade'}</td>
                            <td className="py-3 px-4 font-mono">{rec.billingPeriod}</td>
                            <td className="py-3 px-4 text-right font-mono">
                              {formatNumber(rec.masterConsumption, 1)} {unit}
                            </td>
                            <td className="py-3 px-4 text-right font-mono text-blue-300">
                              {formatNumber(rec.subMetersSum, 1)} {unit}
                            </td>
                            <td className="py-3 px-4 text-right font-mono font-bold text-amber-400">
                              {formatNumber(rec.difference, 1)} {unit} ({formatNumber(rec.differencePercent, 1)}%)
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* ==================== TAB 2: LEITURAS ==================== */}
        {tab === 'LEITURAS' && (
          <div className="space-y-6">
            {/* Auto-leituras Pendentes de Validação */}
            {pendingReadings.length > 0 && (
              <div className="bg-amber-500/10 border border-amber-500/30 rounded-2xl p-5 space-y-3">
                <h2 className="text-sm font-bold text-amber-300 flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4" />
                  Leituras Enviadas por Inquilinos Aguardando Validação ({pendingReadings.length})
                </h2>
                <div className="space-y-2.5">
                  {pendingReadings.map((r) => {
                    const uLabel = r.utilityType === 'WATER' ? 'm³' : 'kWh';
                    return (
                      <div
                        key={r.id}
                        className="bg-slate-950 border border-slate-800 rounded-xl p-3.5 flex flex-col md:flex-row md:items-center justify-between gap-3 text-xs"
                      >
                        <div className="space-y-1">
                          <div className="font-bold text-white">
                            {r.unitCode} — {r.meterLabel} ({r.tenantName})
                          </div>
                          <div className="font-mono text-cyan-300">
                            {formatNumber(r.prevTotal, 1)} → {formatNumber(r.currTotal, 1)} {uLabel} (Consumo:{' '}
                            <strong>
                              {formatNumber(r.consumptionTotal, 1)} {uLabel}
                            </strong>{' '}
                            · Est. {formatCurrency(r.totalGross)})
                          </div>
                          {r.anomalyFlag && (
                            <div className="text-amber-400 font-semibold">⚠️ {r.anomalyNote}</div>
                          )}
                          {r.notes && <div className="text-slate-400">{r.notes}</div>}
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          {r.photoDataUrl && (
                            <button
                              onClick={() => setPhotoPreview(r.photoDataUrl)}
                              className="bg-slate-800 hover:bg-slate-700 text-slate-200 px-3 py-1.5 rounded-lg font-semibold"
                            >
                              Ver Foto
                            </button>
                          )}
                          <button
                            disabled={busy}
                            onClick={() =>
                              act('review_reading', { readingId: r.id, decision: 'approve' }, 'Leitura aprovada!')
                            }
                            className="bg-emerald-600 hover:bg-emerald-500 text-white font-bold px-3 py-1.5 rounded-lg inline-flex items-center gap-1"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" /> Aprovar
                          </button>
                          <button
                            disabled={busy}
                            onClick={() =>
                              act('review_reading', { readingId: r.id, decision: 'reject' }, 'Leitura rejeitada.')
                            }
                            className="bg-rose-600/20 hover:bg-rose-600 text-rose-300 hover:text-white font-bold px-3 py-1.5 rounded-lg inline-flex items-center gap-1"
                          >
                            <XCircle className="w-3.5 h-3.5" /> Rejeitar
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Grelha Rápida de Entrada de Leituras */}
            <div className="bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden">
              <div className="px-5 py-4 border-b border-slate-800 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-sm font-bold text-white">Grelha Rápida de Leituras Mensais</h2>
                  <p className="text-[11px] text-slate-400">
                    Introduza a contagem atual de cada contador — o sistema calcula consumo e valor em tempo real.
                  </p>
                </div>
                <div className="flex items-center gap-2 text-xs">
                  <label className="text-slate-400">Período:</label>
                  <input
                    type="month"
                    value={period}
                    onChange={(e) => setPeriod(e.target.value)}
                    className="bg-slate-950 border border-slate-700 rounded-xl px-3 py-1.5 font-mono text-white"
                  />
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-950 text-slate-400 uppercase text-[10px]">
                    <tr>
                      <th className="py-3 px-4">Unidade &amp; Contador</th>
                      <th className="py-3 px-4">Inquilino</th>
                      <th className="py-3 px-4 text-right">Leitura Anterior</th>
                      <th className="py-3 px-4">Nova Contagem</th>
                      <th className="py-3 px-4 text-right">Ação</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/70">
                    {data.meters.map((m) => {
                      const inp = gridInputs[m.id] || {};
                      const isBi = m.tariffStructure === 'BI_HORARIA' && m.utilityType === 'ELECTRICITY';
                      const uLabel = m.utilityType === 'WATER' ? 'm³' : 'kWh';
                      return (
                        <tr key={m.id} className="hover:bg-slate-800/30">
                          <td className="py-3 px-4">
                            <div className="flex items-center gap-2">
                              {m.utilityType === 'WATER' ? (
                                <Droplets className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
                              ) : (
                                <Zap className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                              )}
                              <div>
                                <div className="font-bold text-white">
                                  {m.unitCode} · {m.label}
                                </div>
                                <div className="text-[10px] font-mono text-slate-500">
                                  {m.serialNumber} · {m.tariffName}
                                </div>
                              </div>
                            </div>
                          </td>
                          <td className="py-3 px-4 text-slate-300">{m.tenantName}</td>
                          <td className="py-3 px-4 text-right font-mono text-slate-300">
                            {isBi ? (
                              <div>
                                <div>V: {formatNumber(m.lastReadingVazio, 1)}</div>
                                <div>FV: {formatNumber(m.lastReadingForaVazio, 1)}</div>
                              </div>
                            ) : (
                              `${formatNumber(m.lastReadingTotal, m.utilityType === 'WATER' ? 2 : 1)} ${uLabel}`
                            )}
                            <div className="text-[10px] text-slate-500">{formatDatePT(m.lastReadingDate)}</div>
                          </td>
                          <td className="py-3 px-4">
                            {isBi ? (
                              <div className="flex gap-2">
                                <input
                                  type="number"
                                  step="0.01"
                                  placeholder={`Vazio > ${m.lastReadingVazio}`}
                                  value={inp.currVazio ?? ''}
                                  onChange={(e) =>
                                    setGridInputs({
                                      ...gridInputs,
                                      [m.id]: { ...inp, currVazio: e.target.value },
                                    })
                                  }
                                  className="w-28 bg-slate-950 border border-slate-700 rounded-lg px-2 py-1.5 font-mono text-white"
                                />
                                <input
                                  type="number"
                                  step="0.01"
                                  placeholder={`F.Vazio > ${m.lastReadingForaVazio}`}
                                  value={inp.currForaVazio ?? ''}
                                  onChange={(e) =>
                                    setGridInputs({
                                      ...gridInputs,
                                      [m.id]: { ...inp, currForaVazio: e.target.value },
                                    })
                                  }
                                  className="w-28 bg-slate-950 border border-slate-700 rounded-lg px-2 py-1.5 font-mono text-white"
                                />
                              </div>
                            ) : (
                              <input
                                type="number"
                                step="0.01"
                                placeholder={`> ${m.lastReadingTotal} ${uLabel}`}
                                value={inp.currTotal ?? ''}
                                onChange={(e) =>
                                  setGridInputs({
                                    ...gridInputs,
                                    [m.id]: { ...inp, currTotal: e.target.value },
                                  })
                                }
                                className="w-36 bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-1.5 font-mono text-white"
                              />
                            )}
                          </td>
                          <td className="py-3 px-4 text-right">
                            <button
                              disabled={busy || (isBi ? !inp.currVazio || !inp.currForaVazio : !inp.currTotal)}
                              onClick={async () => {
                                const res = await act(
                                  'record_reading',
                                  {
                                    meterId: m.id,
                                    billingPeriod: period,
                                    currTotal: inp.currTotal,
                                    currVazio: inp.currVazio,
                                    currForaVazio: inp.currForaVazio,
                                  },
                                  `Leitura registada para ${m.unitCode} (${m.label})!`
                                );
                                if (res) {
                                  setGridInputs((prev) => ({ ...prev, [m.id]: {} }));
                                }
                              }}
                              className="bg-blue-600 hover:bg-blue-500 disabled:bg-slate-800 disabled:text-slate-600 text-white font-bold px-3 py-1.5 rounded-lg transition"
                            >
                              Registar
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Histórico de Leituras */}
            <div className="bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden">
              <div className="px-5 py-3.5 border-b border-slate-800 flex items-center justify-between">
                <h2 className="text-sm font-bold text-white">Histórico de Leituras ({data.readings.length})</h2>
                <button
                  onClick={() =>
                    downloadCsv(
                      `leituras-${period}.csv`,
                      ['Data', 'Período', 'Unidade', 'Contador', 'Inquilino', 'Anterior', 'Atual', 'Consumo', 'Total (€)', 'Estado'],
                      data.readings.map((r) => [
                        formatDatePT(r.readingDate),
                        r.billingPeriod,
                        r.unitCode,
                        r.meterSerial,
                        r.tenantName,
                        r.prevTotal,
                        r.currTotal,
                        r.consumptionTotal,
                        r.totalGross,
                        r.status,
                      ])
                    )
                  }
                  className="text-xs text-emerald-400 hover:underline font-semibold inline-flex items-center gap-1"
                >
                  <Download className="w-3.5 h-3.5" /> Exportar CSV
                </button>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-950 text-slate-400 uppercase text-[10px]">
                    <tr>
                      <th className="py-2.5 px-4">Data / Período</th>
                      <th className="py-2.5 px-4">Unidade &amp; Contador</th>
                      <th className="py-2.5 px-4">Inquilino</th>
                      <th className="py-2.5 px-4 text-right">Leituras</th>
                      <th className="py-2.5 px-4 text-right">Consumo</th>
                      <th className="py-2.5 px-4 text-right">Valor c/ IVA</th>
                      <th className="py-2.5 px-4 text-right">Estado</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/70">
                    {data.readings.slice(0, 40).map((r) => {
                      const uLabel = r.utilityType === 'WATER' ? 'm³' : 'kWh';
                      return (
                        <tr key={r.id}>
                          <td className="py-2.5 px-4 font-mono text-slate-400">
                            {formatDatePT(r.readingDate)} · {r.billingPeriod}
                          </td>
                          <td className="py-2.5 px-4">
                            <span className="font-bold text-white">{r.unitCode}</span>{' '}
                            <span className="text-slate-400">({r.meterSerial})</span>
                          </td>
                          <td className="py-2.5 px-4 text-slate-300">{r.tenantName}</td>
                          <td className="py-2.5 px-4 text-right font-mono text-slate-400">
                            {formatNumber(r.prevTotal, 1)} → {formatNumber(r.currTotal, 1)}
                          </td>
                          <td className="py-2.5 px-4 text-right font-mono font-bold text-white">
                            {formatNumber(r.consumptionTotal, 1)} {uLabel}
                          </td>
                          <td className="py-2.5 px-4 text-right font-mono font-bold text-emerald-400">
                            {formatCurrency(r.totalGross)}
                          </td>
                          <td className="py-2.5 px-4 text-right">
                            {r.billingNoteId ? (
                              <a
                                href={`/api/notes/${r.billingNoteId}/pdf`}
                                target="_blank"
                                rel="noreferrer"
                                className="text-[10px] font-bold uppercase bg-blue-500/15 text-blue-300 hover:underline px-2 py-0.5 rounded-full"
                              >
                                cobrada (PDF)
                              </a>
                            ) : (
                              <span
                                className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded-full ${
                                  r.status === 'pendente'
                                    ? 'bg-amber-500/15 text-amber-300'
                                    : r.status === 'rejeitada'
                                      ? 'bg-rose-500/15 text-rose-400'
                                      : 'bg-emerald-500/15 text-emerald-300'
                                }`}
                              >
                                {r.status}
                              </span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* ==================== TAB 3: UNIDADES & CONTADORES ==================== */}
        {tab === 'UNIDADES' && (
          <div className="space-y-6">
            {/* Formulários rápidos: Nova Unidade + Novo Contador */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  const ok = await act('create_unit', unitForm, `Unidade ${unitForm.code.toUpperCase()} criada!`);
                  if (ok) setUnitForm({ ...unitForm, code: '', name: '', areaM2: '', tenantId: '' });
                }}
                className="bg-slate-900 border border-slate-800 rounded-2xl p-5 space-y-3 text-xs"
              >
                <h2 className="text-sm font-bold text-white flex items-center gap-2">
                  <Plus className="w-4 h-4 text-blue-400" /> Nova Unidade (Armazém, Casa ou Apartamento)
                </h2>
                <div className="grid grid-cols-2 gap-2.5">
                  <select
                    value={unitForm.locationId}
                    onChange={(e) => setUnitForm({ ...unitForm, locationId: e.target.value })}
                    className="bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white"
                  >
                    {data.locations.map((l) => (
                      <option key={l.id} value={l.id}>
                        {l.name}
                      </option>
                    ))}
                  </select>
                  <select
                    value={unitForm.unitType}
                    onChange={(e) => setUnitForm({ ...unitForm, unitType: e.target.value })}
                    className="bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white"
                  >
                    <option value="armazem">Armazém</option>
                    <option value="casa">Casa / Moradia</option>
                    <option value="apartamento">Apartamento</option>
                    <option value="garagem">Garagem</option>
                    <option value="loja">Loja / Escritório</option>
                  </select>
                  <input
                    required
                    placeholder="Código (ex: ARM-04 ou CASA-02)"
                    value={unitForm.code}
                    onChange={(e) => setUnitForm({ ...unitForm, code: e.target.value })}
                    className="bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white font-mono"
                  />
                  <input
                    required
                    placeholder="Nome / Descrição"
                    value={unitForm.name}
                    onChange={(e) => setUnitForm({ ...unitForm, name: e.target.value })}
                    className="bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white"
                  />
                  <select
                    value={unitForm.tenantId}
                    onChange={(e) => setUnitForm({ ...unitForm, tenantId: e.target.value })}
                    className="col-span-2 bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white"
                  >
                    <option value="">Sem inquilino (Disponível)</option>
                    {data.tenants
                      .filter((t) => t.active)
                      .map((t) => (
                        <option key={t.id} value={t.id}>
                          Inquilino: {t.name}
                        </option>
                      ))}
                  </select>
                </div>
                <button
                  disabled={busy}
                  type="submit"
                  className="w-full bg-blue-600 hover:bg-blue-500 text-white font-bold py-2.5 rounded-xl"
                >
                  Criar Unidade
                </button>
              </form>

              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  const ok = await act(
                    'create_meter',
                    meterForm,
                    `Contador ${meterForm.serialNumber.toUpperCase()} criado e alocado!`
                  );
                  if (ok)
                    setMeterForm({
                      ...meterForm,
                      serialNumber: '',
                      label: '',
                      initialReadingTotal: '0',
                    });
                }}
                className="bg-slate-900 border border-slate-800 rounded-2xl p-5 space-y-3 text-xs"
              >
                <h2 className="text-sm font-bold text-white flex items-center gap-2">
                  <Gauge className="w-4 h-4 text-amber-400" /> Alocar Novo Contador (Eletricidade ou Água)
                </h2>
                <div className="grid grid-cols-2 gap-2.5">
                  <select
                    value={meterForm.utilityType}
                    onChange={(e) => setMeterForm({ ...meterForm, utilityType: e.target.value })}
                    className="bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white"
                  >
                    <option value="ELECTRICITY">⚡ Eletricidade (kWh)</option>
                    <option value="WATER">💧 Água (m³)</option>
                  </select>
                  <select
                    value={meterForm.tariffId}
                    onChange={(e) => setMeterForm({ ...meterForm, tariffId: e.target.value })}
                    className="bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white"
                  >
                    {data.tariffs.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.name}
                      </option>
                    ))}
                  </select>
                  <input
                    required
                    placeholder="N.º de Série (ex: EL-ARM04)"
                    value={meterForm.serialNumber}
                    onChange={(e) => setMeterForm({ ...meterForm, serialNumber: e.target.value })}
                    className="bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white font-mono"
                  />
                  <input
                    required
                    placeholder="Designação (ex: Luz ARM-04)"
                    value={meterForm.label}
                    onChange={(e) => setMeterForm({ ...meterForm, label: e.target.value })}
                    className="bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white"
                  />
                  <select
                    disabled={meterForm.isMaster}
                    value={meterForm.unitId}
                    onChange={(e) => {
                      const u = data.units.find((x) => x.id === e.target.value);
                      setMeterForm({
                        ...meterForm,
                        unitId: e.target.value,
                        locationId: u ? u.locationId : meterForm.locationId,
                      });
                    }}
                    className="bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white disabled:opacity-50"
                  >
                    <option value="">Selecionar Unidade...</option>
                    {data.units.map((u) => (
                      <option key={u.id} value={u.id}>
                        {u.code} — {u.name}
                      </option>
                    ))}
                  </select>
                  <input
                    type="number"
                    step="0.01"
                    placeholder="Contagem inicial (ex: 1250)"
                    value={meterForm.initialReadingTotal}
                    onChange={(e) => setMeterForm({ ...meterForm, initialReadingTotal: e.target.value })}
                    className="bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white font-mono"
                  />
                </div>
                <label className="flex items-center gap-2 text-slate-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={meterForm.isMaster}
                    onChange={(e) => setMeterForm({ ...meterForm, isMaster: e.target.checked })}
                  />
                  É Contador Geral do Local (EDP / Águas) para reconciliação
                </label>
                <button
                  disabled={busy}
                  type="submit"
                  className="w-full bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold py-2.5 rounded-xl"
                >
                  Adicionar Contador
                </button>
              </form>
            </div>

            {/* Novo Local */}
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                const ok = await act('create_location', locForm, `Local "${locForm.name}" criado!`);
                if (ok) setLocForm({ name: '', address: '' });
              }}
              className="bg-slate-900 border border-slate-800 rounded-2xl p-4 flex flex-wrap items-center gap-3 text-xs"
            >
              <span className="font-bold text-slate-300">Novo Local / Prédio:</span>
              <input
                required
                placeholder="Ex: Moradias Sintra"
                value={locForm.name}
                onChange={(e) => setLocForm({ ...locForm, name: e.target.value })}
                className="flex-1 min-w-44 bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white"
              />
              <input
                placeholder="Morada (opcional)"
                value={locForm.address}
                onChange={(e) => setLocForm({ ...locForm, address: e.target.value })}
                className="flex-1 min-w-44 bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white"
              />
              <button
                disabled={busy}
                type="submit"
                className="bg-slate-800 hover:bg-slate-700 text-white font-bold px-4 py-2 rounded-xl"
              >
                + Adicionar Local
              </button>
            </form>

            {/* Listagem de Unidades com Contadores e Troca de Inquilino */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {data.units.map((u) => (
                <div key={u.id} className="bg-slate-900 border border-slate-800 rounded-2xl p-5 space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-mono font-extrabold text-sm text-blue-400">{u.code}</span>
                        <span className="text-[10px] uppercase font-bold bg-slate-800 text-slate-300 px-2 py-0.5 rounded-full">
                          {unitTypeLabel(u.unitType)}
                        </span>
                        <span
                          className={`text-[10px] uppercase font-bold px-2 py-0.5 rounded-full ${
                            u.status === 'ocupada'
                              ? 'bg-emerald-500/15 text-emerald-400'
                              : 'bg-slate-700 text-slate-300'
                          }`}
                        >
                          {u.status}
                        </span>
                      </div>
                      <div className="text-sm font-bold text-white mt-1">{u.name}</div>
                      <div className="text-[11px] text-slate-400">{u.locationName}</div>
                    </div>
                    <button
                      onClick={() => {
                        setSwapUnitId(u.id);
                        setSwapTenantId(u.currentTenantId || '');
                        setSwapDate(toIsoDate());
                      }}
                      className="text-[11px] bg-slate-800 hover:bg-blue-600 text-slate-200 hover:text-white font-semibold px-2.5 py-1.5 rounded-xl inline-flex items-center gap-1 transition"
                    >
                      <ArrowLeftRight className="w-3.5 h-3.5" /> Trocar Inquilino
                    </button>
                  </div>

                  <div className="bg-slate-950 border border-slate-800 rounded-xl p-3 text-xs flex items-center justify-between">
                    <div>
                      <span className="text-slate-500">Inquilino Atual: </span>
                      <span className="font-bold text-white">{u.currentTenantName || 'Livre (sem inquilino)'}</span>
                    </div>
                    <span
                      className={`font-mono font-bold ${u.balance > 0 ? 'text-rose-400' : 'text-emerald-400'}`}
                    >
                      Saldo: {formatCurrency(u.balance)}
                    </span>
                  </div>

                  {/* Contadores alocados */}
                  <div className="space-y-1.5">
                    <div className="text-[10px] font-bold uppercase text-slate-500">
                      Contadores Alocados ({u.meters.length})
                    </div>
                    {u.meters.length === 0 ? (
                      <div className="text-xs text-slate-500">Sem contadores alocados a esta unidade.</div>
                    ) : (
                      u.meters.map((m) => (
                        <div
                          key={m.id}
                          className="bg-slate-950/70 border border-slate-800/80 rounded-xl px-3 py-2 flex items-center justify-between text-xs"
                        >
                          <div className="flex items-center gap-2">
                            {m.utilityType === 'WATER' ? (
                              <Droplets className="w-3.5 h-3.5 text-cyan-400" />
                            ) : (
                              <Zap className="w-3.5 h-3.5 text-amber-400" />
                            )}
                            <div>
                              <span className="font-semibold text-white">{m.label}</span>
                              <span className="text-[10px] font-mono text-slate-500 ml-1.5">({m.serialNumber})</span>
                            </div>
                          </div>
                          <div className="font-mono font-bold text-cyan-300">
                            {formatNumber(m.lastReadingTotal, m.utilityType === 'WATER' ? 2 : 0)}{' '}
                            {m.utilityType === 'WATER' ? 'm³' : 'kWh'}
                          </div>
                        </div>
                      ))
                    )}
                  </div>

                  {u.occupancyHistory.length > 1 && (
                    <div className="text-[11px] text-slate-400 pt-1 border-t border-slate-800/70">
                      <span className="font-semibold text-slate-300">Histórico de Inquilinos: </span>
                      {u.occupancyHistory
                        .map(
                          (h) =>
                            `${h.tenantName} (${formatDatePT(h.startDate)}${h.endDate ? ` – ${formatDatePT(h.endDate)}` : ' – atual'})`
                        )
                        .join(' · ')}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}

        {/* ==================== TAB 4: NOTAS & CONTA CORRENTE ==================== */}
        {tab === 'NOTAS' && (
          <div className="space-y-6">
            {/* Emissão em Lote */}
            <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 flex flex-wrap items-center justify-between gap-4">
              <div>
                <h2 className="text-sm font-bold text-white">Emitir Notas de Cobrança de Eletricidade &amp; Água</h2>
                <p className="text-xs text-slate-400 mt-0.5">
                  Agrupa todas as leituras validadas por cobrar de cada unidade num documento PDF pronto a enviar.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <input
                  type="month"
                  value={period}
                  onChange={(e) => setPeriod(e.target.value)}
                  className="bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-xs font-mono text-white"
                />
                <button
                  disabled={busy}
                  onClick={() =>
                    act(
                      'generate_notes',
                      { billingPeriod: period },
                      `Notas de cobrança geradas para o período ${period}!`
                    )
                  }
                  className="bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold px-4 py-2.5 rounded-xl"
                >
                  Gerar Notas do Mês
                </button>
              </div>
            </div>

            {/* Listagem de Notas de Cobrança (TODAS CLICÁVEIS!) */}
            <div className="bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden">
              <div className="px-5 py-3.5 border-b border-slate-800 flex items-center justify-between">
                <h2 className="text-sm font-bold text-white">Notas de Cobrança Emitidas</h2>
                <button
                  onClick={() =>
                    downloadCsv(
                      'notas-cobranca-consumos.csv',
                      ['Número', 'Período', 'Unidade', 'Inquilino', 'Vencimento', 'Total (€)', 'Pago (€)', 'Estado'],
                      data.billingNotes.map((n) => [
                        n.noteNumber,
                        n.billingPeriod,
                        n.unitCodeSnapshot,
                        n.tenantNameSnapshot,
                        formatDatePT(n.dueDate),
                        n.totalGross,
                        n.paidAmount,
                        n.status,
                      ])
                    )
                  }
                  className="text-xs text-emerald-400 hover:underline font-semibold inline-flex items-center gap-1"
                >
                  <Download className="w-3.5 h-3.5" /> CSV
                </button>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-950 text-slate-400 uppercase text-[10px]">
                    <tr>
                      <th className="py-3 px-4">Nota PDF</th>
                      <th className="py-3 px-4">Unidade &amp; Inquilino</th>
                      <th className="py-3 px-4 text-right">Total c/ IVA</th>
                      <th className="py-3 px-4 text-right">Pago / Falta</th>
                      <th className="py-3 px-4">Estado</th>
                      <th className="py-3 px-4 text-right">Ações</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/70">
                    {data.billingNotes.map((n) => {
                      const remaining = Math.max(0, num(n.totalGross) - num(n.paidAmount));
                      return (
                        <tr key={n.id} className="hover:bg-slate-800/30">
                          <td className="py-3 px-4">
                            <a
                              href={`/api/notes/${n.id}/pdf`}
                              target="_blank"
                              rel="noreferrer"
                              className="font-mono font-extrabold text-blue-400 hover:text-blue-300 hover:underline inline-flex items-center gap-1"
                            >
                              <FileText className="w-3.5 h-3.5" /> {n.noteNumber}
                            </a>
                            <div className="text-[10px] text-slate-500">
                              {n.billingPeriod} · Vence {formatDatePT(n.dueDate)}
                            </div>
                          </td>
                          <td className="py-3 px-4">
                            <div className="font-bold text-white">{n.tenantNameSnapshot}</div>
                            <div className="text-[10px] font-mono text-slate-400">{n.unitCodeSnapshot}</div>
                          </td>
                          <td className="py-3 px-4 text-right font-mono font-bold text-white">
                            {formatCurrency(n.totalGross)}
                          </td>
                          <td className="py-3 px-4 text-right font-mono">
                            <div className="text-emerald-400">{formatCurrency(n.paidAmount)}</div>
                            {remaining > 0.01 && (
                              <div className="text-[10px] text-rose-400">Falta {formatCurrency(remaining)}</div>
                            )}
                          </td>
                          <td className="py-3 px-4">
                            <span
                              className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded-full ${
                                n.status === 'paga'
                                  ? 'bg-emerald-500/15 text-emerald-400'
                                  : n.status === 'parcialmente_paga'
                                    ? 'bg-amber-500/15 text-amber-300'
                                    : 'bg-blue-500/15 text-blue-300'
                              }`}
                            >
                              {n.status}
                            </span>
                          </td>
                          <td className="py-3 px-4 text-right">
                            <div className="inline-flex items-center gap-1.5">
                              <a
                                href={`/api/notes/${n.id}/pdf`}
                                target="_blank"
                                rel="noreferrer"
                                className="bg-slate-800 hover:bg-blue-600 text-white px-2.5 py-1 rounded-lg font-semibold"
                              >
                                PDF
                              </a>
                              <button
                                onClick={() => shareWhatsApp(n)}
                                className="bg-emerald-600/20 hover:bg-emerald-600 text-emerald-300 hover:text-white p-1.5 rounded-lg transition"
                                title="Enviar por WhatsApp"
                              >
                                <MessageCircle className="w-3.5 h-3.5" />
                              </button>
                              <button
                                onClick={() => shareEmail(n)}
                                className="bg-slate-800 hover:bg-slate-700 text-slate-300 p-1.5 rounded-lg transition"
                                title="Enviar por Email"
                              >
                                <Mail className="w-3.5 h-3.5" />
                              </button>
                              {remaining > 0.01 && (
                                <button
                                  onClick={() => {
                                    setPayNoteId(n.id);
                                    setPayAmount(remaining.toFixed(2));
                                    setPayRef('');
                                  }}
                                  className="bg-emerald-600 hover:bg-emerald-500 text-white font-bold px-2.5 py-1 rounded-lg"
                                >
                                  Registar Pagamento
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Conta Corrente por Inquilino + Recibos Emitidos */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <div className="bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden">
                <div className="px-5 py-3.5 border-b border-slate-800 text-sm font-bold text-white">
                  Conta Corrente por Inquilino
                </div>
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-950 text-slate-400 uppercase text-[10px]">
                    <tr>
                      <th className="py-2.5 px-4">Inquilino</th>
                      <th className="py-2.5 px-4 text-right">Cobrado</th>
                      <th className="py-2.5 px-4 text-right">Pago</th>
                      <th className="py-2.5 px-4 text-right">Saldo</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/70">
                    {data.tenants.map((t) => (
                      <tr key={t.id}>
                        <td className="py-2.5 px-4">
                          <div className="font-semibold text-white">{t.name}</div>
                          <div className="text-[10px] font-mono text-slate-500">{t.unitCodes.join(', ') || '—'}</div>
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono">{formatCurrency(t.billed)}</td>
                        <td className="py-2.5 px-4 text-right font-mono text-emerald-400">{formatCurrency(t.paid)}</td>
                        <td
                          className={`py-2.5 px-4 text-right font-mono font-bold ${
                            t.balance > 0 ? 'text-rose-400' : 'text-emerald-400'
                          }`}
                        >
                          {formatCurrency(t.balance)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden">
                <div className="px-5 py-3.5 border-b border-slate-800 text-sm font-bold text-white">
                  Recibos Emitidos (PDF)
                </div>
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-950 text-slate-400 uppercase text-[10px]">
                    <tr>
                      <th className="py-2.5 px-4">Recibo</th>
                      <th className="py-2.5 px-4">Inquilino / Nota</th>
                      <th className="py-2.5 px-4 text-right">Valor</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/70">
                    {data.payments.map((p) => (
                      <tr key={p.id}>
                        <td className="py-2.5 px-4">
                          <a
                            href={`/api/payments/${p.id}/pdf`}
                            target="_blank"
                            rel="noreferrer"
                            className="font-mono font-bold text-emerald-400 hover:underline inline-flex items-center gap-1"
                          >
                            <Receipt className="w-3.5 h-3.5" /> {p.receiptNumber}
                          </a>
                          <div className="text-[10px] text-slate-500">
                            {formatDatePT(p.paymentDate)} · {p.method}
                          </div>
                        </td>
                        <td className="py-2.5 px-4">
                          <div className="text-white font-semibold">{p.tenantName}</div>
                          <div className="text-[10px] font-mono text-slate-400">
                            {p.noteNumber} · {p.unitCode}
                          </div>
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono font-bold text-white">
                          {formatCurrency(p.amount)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* ==================== TAB 5: TARIFAS & PREÇOS ==================== */}
        {tab === 'TARIFAS' && (
          <div className="space-y-6">
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                const ok = await act('create_tariff', tariffForm, `Tarifa "${tariffForm.name}" criada!`);
                if (ok) setTariffForm({ ...tariffForm, name: '' });
              }}
              className="bg-slate-900 border border-slate-800 rounded-2xl p-5 space-y-3 text-xs"
            >
              <h2 className="text-sm font-bold text-white">Criar Novo Tarifário (Eletricidade ou Água)</h2>
              <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                <input
                  required
                  placeholder="Nome (ex: Eletricidade 2027)"
                  value={tariffForm.name}
                  onChange={(e) => setTariffForm({ ...tariffForm, name: e.target.value })}
                  className="col-span-2 bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white"
                />
                <select
                  value={tariffForm.utilityType}
                  onChange={(e) =>
                    setTariffForm({
                      ...tariffForm,
                      utilityType: e.target.value,
                      vatPercent: e.target.value === 'WATER' ? '6' : '23',
                      structure: e.target.value === 'WATER' ? 'SIMPLE' : tariffForm.structure,
                    })
                  }
                  className="bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white"
                >
                  <option value="ELECTRICITY">⚡ Eletricidade (kWh)</option>
                  <option value="WATER">💧 Água (m³)</option>
                </select>
                <select
                  disabled={tariffForm.utilityType === 'WATER'}
                  value={tariffForm.structure}
                  onChange={(e) => setTariffForm({ ...tariffForm, structure: e.target.value })}
                  className="bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white disabled:opacity-50"
                >
                  <option value="SIMPLE">Tarifa Simples</option>
                  <option value="BI_HORARIA">Bi-Horária (Vazio / Fora Vazio)</option>
                </select>

                {tariffForm.structure === 'BI_HORARIA' && tariffForm.utilityType === 'ELECTRICITY' ? (
                  <>
                    <div>
                      <label className="text-[10px] text-slate-400">Preço Vazio (€/kWh)</label>
                      <input
                        type="number"
                        step="0.0001"
                        value={tariffForm.priceVazio}
                        onChange={(e) => setTariffForm({ ...tariffForm, priceVazio: e.target.value })}
                        className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 font-mono text-white"
                      />
                    </div>
                    <div>
                      <label className="text-[10px] text-slate-400">Preço Fora Vazio (€/kWh)</label>
                      <input
                        type="number"
                        step="0.0001"
                        value={tariffForm.priceForaVazio}
                        onChange={(e) => setTariffForm({ ...tariffForm, priceForaVazio: e.target.value })}
                        className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 font-mono text-white"
                      />
                    </div>
                  </>
                ) : (
                  <div>
                    <label className="text-[10px] text-slate-400">
                      Preço Unitário (€/{tariffForm.utilityType === 'WATER' ? 'm³' : 'kWh'})
                    </label>
                    <input
                      type="number"
                      step="0.0001"
                      value={tariffForm.priceSimple}
                      onChange={(e) => setTariffForm({ ...tariffForm, priceSimple: e.target.value })}
                      className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 font-mono text-white"
                    />
                  </div>
                )}

                <div>
                  <label className="text-[10px] text-slate-400">Termo Fixo (€/mês)</label>
                  <input
                    type="number"
                    step="0.01"
                    value={tariffForm.fixedFeeMonthly}
                    onChange={(e) => setTariffForm({ ...tariffForm, fixedFeeMonthly: e.target.value })}
                    className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 font-mono text-white"
                  />
                </div>
                <div>
                  <label className="text-[10px] text-slate-400">IVA (%)</label>
                  <input
                    type="number"
                    step="1"
                    value={tariffForm.vatPercent}
                    onChange={(e) => setTariffForm({ ...tariffForm, vatPercent: e.target.value })}
                    className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 font-mono text-white"
                  />
                </div>
              </div>
              <button
                disabled={busy}
                type="submit"
                className="bg-blue-600 hover:bg-blue-500 text-white font-bold px-5 py-2.5 rounded-xl"
              >
                Criar Tarifário
              </button>
            </form>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {data.tariffs.map((t) => {
                const isEditing = editingTariffId === t.id;
                return (
                  <div key={t.id} className="bg-slate-900 border border-slate-800 rounded-2xl p-5 space-y-3 text-xs">
                    <div className="flex items-start justify-between">
                      <div>
                        <span className="font-mono text-[10px] text-slate-400">{t.code}</span>
                        <h3 className="text-sm font-bold text-white">{t.name}</h3>
                      </div>
                      <span className="text-[10px] font-bold bg-slate-800 text-cyan-300 px-2 py-0.5 rounded-full">
                        IVA {num(t.vatPercent)}%
                      </span>
                    </div>

                    {isEditing ? (
                      <div className="space-y-2">
                        {t.structure === 'BI_HORARIA' ? (
                          <div className="grid grid-cols-2 gap-2">
                            <div>
                              <label className="text-[10px] text-slate-400">Vazio €/kWh</label>
                              <input
                                type="number"
                                step="0.0001"
                                value={tariffEdit.priceVazio ?? t.priceVazio}
                                onChange={(e) => setTariffEdit({ ...tariffEdit, priceVazio: e.target.value })}
                                className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2 py-1.5 font-mono text-white"
                              />
                            </div>
                            <div>
                              <label className="text-[10px] text-slate-400">Fora Vazio €/kWh</label>
                              <input
                                type="number"
                                step="0.0001"
                                value={tariffEdit.priceForaVazio ?? t.priceForaVazio}
                                onChange={(e) => setTariffEdit({ ...tariffEdit, priceForaVazio: e.target.value })}
                                className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2 py-1.5 font-mono text-white"
                              />
                            </div>
                          </div>
                        ) : (
                          <div>
                            <label className="text-[10px] text-slate-400">Preço Unitário</label>
                            <input
                              type="number"
                              step="0.0001"
                              value={tariffEdit.priceSimple ?? t.priceSimple}
                              onChange={(e) => setTariffEdit({ ...tariffEdit, priceSimple: e.target.value })}
                              className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2 py-1.5 font-mono text-white"
                            />
                          </div>
                        )}
                        <div className="grid grid-cols-2 gap-2">
                          <div>
                            <label className="text-[10px] text-slate-400">Termo Fixo €/mês</label>
                            <input
                              type="number"
                              step="0.01"
                              value={tariffEdit.fixedFeeMonthly ?? t.fixedFeeMonthly}
                              onChange={(e) => setTariffEdit({ ...tariffEdit, fixedFeeMonthly: e.target.value })}
                              className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2 py-1.5 font-mono text-white"
                            />
                          </div>
                          <div>
                            <label className="text-[10px] text-slate-400">IVA %</label>
                            <input
                              type="number"
                              step="1"
                              value={tariffEdit.vatPercent ?? t.vatPercent}
                              onChange={(e) => setTariffEdit({ ...tariffEdit, vatPercent: e.target.value })}
                              className="w-full bg-slate-950 border border-slate-700 rounded-lg px-2 py-1.5 font-mono text-white"
                            />
                          </div>
                        </div>
                        <div className="flex gap-2">
                          <button
                            disabled={busy}
                            onClick={async () => {
                              await act('update_tariff', { tariffId: t.id, ...tariffEdit }, `Tarifa ${t.name} atualizada!`);
                              setEditingTariffId(null);
                              setTariffEdit({});
                            }}
                            className="flex-1 bg-emerald-600 text-white font-bold py-1.5 rounded-lg"
                          >
                            Guardar
                          </button>
                          <button
                            onClick={() => setEditingTariffId(null)}
                            className="bg-slate-800 text-slate-300 px-3 py-1.5 rounded-lg"
                          >
                            Cancelar
                          </button>
                        </div>
                      </div>
                    ) : (
                      <>
                        <div className="bg-slate-950 border border-slate-800 rounded-xl p-3 font-mono space-y-1">
                          {t.structure === 'BI_HORARIA' ? (
                            <>
                              <div>Vazio: {formatNumber(t.priceVazio, 4)} €/kWh</div>
                              <div>Fora Vazio: {formatNumber(t.priceForaVazio, 4)} €/kWh</div>
                            </>
                          ) : (
                            <div className="text-base font-bold text-amber-300">
                              {formatNumber(t.priceSimple, 4)} €/{t.utilityType === 'WATER' ? 'm³' : 'kWh'}
                            </div>
                          )}
                          <div className="text-slate-400">Termo Fixo: {formatCurrency(t.fixedFeeMonthly)}/mês</div>
                        </div>
                        <button
                          onClick={() => {
                            setEditingTariffId(t.id);
                            setTariffEdit({
                              priceSimple: t.priceSimple,
                              priceVazio: t.priceVazio,
                              priceForaVazio: t.priceForaVazio,
                              fixedFeeMonthly: t.fixedFeeMonthly,
                              vatPercent: t.vatPercent,
                            });
                          }}
                          className="w-full bg-slate-800 hover:bg-slate-700 text-white font-semibold py-2 rounded-xl"
                        >
                          Alterar Preços
                        </button>
                      </>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* ==================== TAB 6: INQUILINOS & DEFINIÇÕES ==================== */}
        {tab === 'INQUILINOS' && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="space-y-4">
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  const ok = await act('create_tenant', tenantForm, `Inquilino ${tenantForm.name} criado!`);
                  if (ok)
                    setTenantForm({
                      name: '',
                      nif: '999999990',
                      email: '',
                      phone: '',
                      portalPassword: '',
                      unitId: '',
                    });
                }}
                className="bg-slate-900 border border-slate-800 rounded-2xl p-5 space-y-3 text-xs"
              >
                <h2 className="text-sm font-bold text-white flex items-center gap-2">
                  <Plus className="w-4 h-4 text-emerald-400" /> Novo Inquilino + Acesso Mobile + Unidade
                </h2>
                <div className="grid grid-cols-2 gap-2.5">
                  <input
                    required
                    placeholder="Nome / Empresa *"
                    value={tenantForm.name}
                    onChange={(e) => setTenantForm({ ...tenantForm, name: e.target.value })}
                    className="col-span-2 bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white"
                  />
                  <input
                    placeholder="NIF"
                    value={tenantForm.nif}
                    onChange={(e) => setTenantForm({ ...tenantForm, nif: e.target.value })}
                    className="bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white font-mono"
                  />
                  <input
                    placeholder="Telemóvel / WhatsApp"
                    value={tenantForm.phone}
                    onChange={(e) => setTenantForm({ ...tenantForm, phone: e.target.value })}
                    className="bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white"
                  />
                  <input
                    type="email"
                    placeholder="Email (também serve para login)"
                    value={tenantForm.email}
                    onChange={(e) => setTenantForm({ ...tenantForm, email: e.target.value })}
                    className="bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white"
                  />
                  <input
                    type="password"
                    placeholder="Password Portal (opcional)"
                    value={tenantForm.portalPassword}
                    onChange={(e) => setTenantForm({ ...tenantForm, portalPassword: e.target.value })}
                    className="bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white"
                  />
                  <select
                    value={tenantForm.unitId}
                    onChange={(e) => setTenantForm({ ...tenantForm, unitId: e.target.value })}
                    className="col-span-2 bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white"
                  >
                    <option value="">Associar já a uma unidade (opcional)</option>
                    {data.units.map((u) => (
                      <option key={u.id} value={u.id}>
                        {u.code} — {u.name} ({u.currentTenantName ? `Atual: ${u.currentTenantName}` : 'Livre'})
                      </option>
                    ))}
                  </select>
                </div>
                <button
                  disabled={busy}
                  type="submit"
                  className="w-full bg-emerald-600 hover:bg-emerald-500 text-white font-bold py-2.5 rounded-xl"
                >
                  Criar Inquilino
                </button>
              </form>

              <div className="bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden">
                <div className="px-5 py-3 border-b border-slate-800 text-sm font-bold text-white">
                  Lista de Inquilinos ({data.tenants.length})
                </div>
                <div className="divide-y divide-slate-800 text-xs">
                  {data.tenants.map((t) => (
                    <div key={t.id} className="p-3.5 flex items-center justify-between gap-2">
                      <div>
                        <div className="font-bold text-white">{t.name}</div>
                        <div className="text-[11px] text-slate-400">
                          NIF {t.nif} · {t.phone || 'Sem telefone'} · {t.unitCodes.join(', ') || 'Sem unidade'}
                        </div>
                      </div>
                      {t.portalEmail ? (
                        <span className="text-[10px] font-bold bg-cyan-500/15 text-cyan-300 px-2 py-0.5 rounded-full">
                          Portal Ativo
                        </span>
                      ) : (
                        <span className="text-[10px] text-slate-500">Sem login</span>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* Definições da Entidade */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                act('update_settings', cfgForm, 'Definições da entidade guardadas!');
              }}
              className="bg-slate-900 border border-slate-800 rounded-2xl p-5 space-y-3 text-xs self-start"
            >
              <h2 className="text-sm font-bold text-white flex items-center gap-2">
                <Settings className="w-4 h-4 text-blue-400" /> Dados do Emitente (Cabeçalho dos PDFs &amp; IBAN)
              </h2>
              <div>
                <label className="block text-slate-400 mb-1">Nome / Empresa</label>
                <input
                  value={cfgForm.companyName}
                  onChange={(e) => setCfgForm({ ...cfgForm, companyName: e.target.value })}
                  className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-400 mb-1">NIF</label>
                  <input
                    value={cfgForm.nif}
                    onChange={(e) => setCfgForm({ ...cfgForm, nif: e.target.value })}
                    className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white font-mono"
                  />
                </div>
                <div>
                  <label className="block text-slate-400 mb-1">Prefixo das Notas</label>
                  <input
                    value={cfgForm.notePrefix}
                    onChange={(e) => setCfgForm({ ...cfgForm, notePrefix: e.target.value })}
                    className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white font-mono"
                  />
                </div>
              </div>
              <div>
                <label className="block text-slate-400 mb-1">Morada</label>
                <input
                  value={cfgForm.address}
                  onChange={(e) => setCfgForm({ ...cfgForm, address: e.target.value })}
                  className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white"
                />
              </div>
              <div>
                <label className="block text-slate-400 mb-1">IBAN para Recebimentos</label>
                <input
                  value={cfgForm.iban}
                  onChange={(e) => setCfgForm({ ...cfgForm, iban: e.target.value })}
                  className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white font-mono"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-400 mb-1">Email</label>
                  <input
                    value={cfgForm.email}
                    onChange={(e) => setCfgForm({ ...cfgForm, email: e.target.value })}
                    className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white"
                  />
                </div>
                <div>
                  <label className="block text-slate-400 mb-1">Telefone / WhatsApp</label>
                  <input
                    value={cfgForm.phone}
                    onChange={(e) => setCfgForm({ ...cfgForm, phone: e.target.value })}
                    className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white"
                  />
                </div>
              </div>
              <label className="flex items-center gap-2 pt-2 text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={cfgForm.autoApproveTenantReadings}
                  onChange={(e) => setCfgForm({ ...cfgForm, autoApproveTenantReadings: e.target.checked })}
                />
                Aprovar automaticamente leituras enviadas pelos inquilinos (quando sem anomalia)
              </label>
              <button
                disabled={busy}
                type="submit"
                className="w-full bg-blue-600 hover:bg-blue-500 text-white font-bold py-2.5 rounded-xl inline-flex items-center justify-center gap-1.5"
              >
                <Save className="w-4 h-4" /> Guardar Definições
              </button>
            </form>
          </div>
        )}
      </main>

      {/* MODAL: Trocar Inquilino da Unidade (mantendo contadores!) */}
      {swapUnit && (
        <div className="fixed inset-0 bg-black/75 z-50 flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-slate-700 rounded-2xl w-full max-w-md p-5 space-y-4 text-xs">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-white">
                Trocar Inquilino — {swapUnit.code} ({swapUnit.name})
              </h3>
              <button onClick={() => setSwapUnitId(null)} className="text-slate-400 hover:text-white">
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-slate-400">
              Os contadores físicos desta unidade mantêm-se inalterados com a última contagem contínua. Apenas o
              ocupante responsável muda a partir da data escolhida.
            </p>
            <div>
              <label className="block text-slate-400 mb-1">Novo Inquilino</label>
              <select
                value={swapTenantId}
                onChange={(e) => setSwapTenantId(e.target.value)}
                className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white"
              >
                <option value="">Deixar unidade livre (sem inquilino)</option>
                {data.tenants
                  .filter((t) => t.active)
                  .map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name} (NIF {t.nif})
                    </option>
                  ))}
              </select>
            </div>
            <div>
              <label className="block text-slate-400 mb-1">Data de Troca / Entrada</label>
              <input
                type="date"
                value={swapDate}
                onChange={(e) => setSwapDate(e.target.value)}
                className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white font-mono"
              />
            </div>
            <div className="flex gap-2">
              <button
                disabled={busy}
                onClick={async () => {
                  await act(
                    'assign_tenant',
                    { unitId: swapUnit.id, tenantId: swapTenantId || null, moveDate: swapDate },
                    `Ocupante da unidade ${swapUnit.code} atualizado (contadores preservados)!`
                  );
                  setSwapUnitId(null);
                }}
                className="flex-1 bg-blue-600 hover:bg-blue-500 text-white font-bold py-2.5 rounded-xl"
              >
                Confirmar Troca
              </button>
              <button
                onClick={() => setSwapUnitId(null)}
                className="bg-slate-800 text-slate-300 px-4 py-2.5 rounded-xl"
              >
                Cancelar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: Registar Pagamento */}
      {payNote && (
        <div className="fixed inset-0 bg-black/75 z-50 flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-slate-700 rounded-2xl w-full max-w-md p-5 space-y-4 text-xs">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-white">
                Registar Pagamento — {payNote.noteNumber}
              </h3>
              <button onClick={() => setPayNoteId(null)} className="text-slate-400 hover:text-white">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="bg-slate-950 border border-slate-800 rounded-xl p-3">
              <div className="font-bold text-white">{payNote.tenantNameSnapshot}</div>
              <div className="text-slate-400">
                Unidade {payNote.unitCodeSnapshot} · Total {formatCurrency(payNote.totalGross)} · Já pago{' '}
                {formatCurrency(payNote.paidAmount)}
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-slate-400 mb-1">Valor Recebido (€)</label>
                <input
                  type="number"
                  step="0.01"
                  value={payAmount}
                  onChange={(e) => setPayAmount(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white font-mono"
                />
              </div>
              <div>
                <label className="block text-slate-400 mb-1">Meio</label>
                <select
                  value={payMethod}
                  onChange={(e) => setPayMethod(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white"
                >
                  <option value="TRANSFERENCIA">Transferência</option>
                  <option value="MBWAY">MB WAY</option>
                  <option value="MULTIBANCO">Multibanco</option>
                  <option value="NUMERARIO">Numerário</option>
                </select>
              </div>
            </div>
            <input
              placeholder="Referência bancária (opcional)"
              value={payRef}
              onChange={(e) => setPayRef(e.target.value)}
              className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-white"
            />
            <button
              disabled={busy}
              onClick={async () => {
                const res = await act(
                  'record_payment',
                  { billingNoteId: payNote.id, amount: payAmount, method: payMethod, reference: payRef },
                  `Pagamento registado e Recibo PDF emitido!`
                );
                if (res) setPayNoteId(null);
              }}
              className="w-full bg-emerald-600 hover:bg-emerald-500 text-white font-bold py-2.5 rounded-xl"
            >
              Confirmar Pagamento &amp; Emitir Recibo PDF
            </button>
          </div>
        </div>
      )}

      {/* MODAL: Pré-visualização de Foto da Leitura */}
      {photoPreview && (
        <div
          onClick={() => setPhotoPreview(null)}
          className="fixed inset-0 bg-black/85 z-50 flex items-center justify-center p-4 cursor-pointer"
        >
          <img
            src={photoPreview}
            alt="Foto do contador"
            className="max-w-full max-h-[85vh] rounded-2xl border border-slate-700"
          />
        </div>
      )}
    </div>
  );
}
