import { and, desc, eq, inArray } from 'drizzle-orm';
import { NextResponse } from 'next/server';
import {
  getDb,
  tenants,
  units,
  meters,
  tariffs,
  readings,
  billingNotes,
  payments,
  settings,
} from '@/src/db';
import { requireAuth } from '@/src/lib/auth';
import { calculateReading } from '@/src/services/calculator';
import { currentBillingPeriod, num, round2, toIsoDate } from '@/src/lib/format';

export async function GET(request: Request) {
  const auth = requireAuth(request, ['INQUILINO', 'GESTOR']);
  if (!auth.ok) return auth.response;

  const db = getDb();
  let tenantId = auth.session.tenantId;
  if (!tenantId) {
    const [firstTenant] = await db.select().from(tenants).where(eq(tenants.active, true)).limit(1);
    tenantId = firstTenant?.id ?? null;
  }
  if (!tenantId) return NextResponse.json({ error: 'Sem ficha de inquilino associada.' }, { status: 404 });

  const [[tenant], myUnits, allTariffs, [cfg]] = await Promise.all([
    db.select().from(tenants).where(eq(tenants.id, tenantId)).limit(1),
    db.select().from(units).where(eq(units.currentTenantId, tenantId)),
    db.select().from(tariffs),
    db.select().from(settings).limit(1),
  ]);

  const unitIds = myUnits.map((u) => u.id);
  const [myMeters, myReadings, myNotes, myPayments] = await Promise.all([
    unitIds.length
      ? db.select().from(meters).where(and(inArray(meters.unitId, unitIds), eq(meters.active, true)))
      : Promise.resolve([]),
    db.select().from(readings).where(eq(readings.tenantId, tenantId)).orderBy(desc(readings.readingDate)),
    db.select().from(billingNotes).where(eq(billingNotes.tenantId, tenantId)).orderBy(desc(billingNotes.issueDate)),
    db.select().from(payments).where(eq(payments.tenantId, tenantId)).orderBy(desc(payments.paymentDate)),
  ]);

  const tariffMap = new Map(allTariffs.map((t) => [t.id, t]));
  const unitMap = new Map(myUnits.map((u) => [u.id, u]));

  const totalBilled = round2(
    myNotes.filter((n) => n.status !== 'anulada').reduce((a, n) => a + num(n.totalGross), 0)
  );
  const totalPaid = round2(
    myNotes.filter((n) => n.status !== 'anulada').reduce((a, n) => a + num(n.paidAmount), 0)
  );
  const currentBalance = round2(Math.max(0, totalBilled - totalPaid));

  return NextResponse.json({
    company: {
      name: cfg?.companyName || 'Consumos & Contadores',
      iban: cfg?.iban || '',
      phone: cfg?.phone || '',
      email: cfg?.email || '',
    },
    tenant,
    currentBalance,
    units: myUnits,
    meters: myMeters.map((m) => ({
      ...m,
      unitCode: m.unitId ? unitMap.get(m.unitId)?.code ?? '—' : '—',
      unitName: m.unitId ? unitMap.get(m.unitId)?.name ?? '—' : '—',
      tariffStructure: m.tariffId ? tariffMap.get(m.tariffId)?.structure ?? 'SIMPLE' : 'SIMPLE',
      tariffName: m.tariffId ? tariffMap.get(m.tariffId)?.name ?? '—' : '—',
    })),
    readings: myReadings.map((r) => {
      const m = myMeters.find((x) => x.id === r.meterId);
      return {
        ...r,
        meterSerial: m?.serialNumber ?? '—',
        utilityType: m?.utilityType ?? 'ELECTRICITY',
        unitCode: r.unitId ? unitMap.get(r.unitId)?.code ?? '—' : '—',
      };
    }),
    notes: myNotes,
    payments: myPayments,
  });
}

export async function POST(request: Request) {
  const auth = requireAuth(request, ['INQUILINO', 'GESTOR']);
  if (!auth.ok) return auth.response;

  try {
    const body = (await request.json()) as {
      meterId: string;
      currTotal?: string | number;
      currVazio?: string | number;
      currForaVazio?: string | number;
      photoDataUrl?: string;
      notes?: string;
    };

    const db = getDb();
    const [meter] = await db.select().from(meters).where(eq(meters.id, body.meterId)).limit(1);
    if (!meter || !meter.unitId) {
      return NextResponse.json({ error: 'Contador não encontrado.' }, { status: 404 });
    }

    const [unit] = await db.select().from(units).where(eq(units.id, meter.unitId)).limit(1);
    if (!unit) return NextResponse.json({ error: 'Unidade não encontrada.' }, { status: 404 });
    if (auth.session.role === 'INQUILINO' && unit.currentTenantId !== auth.session.tenantId) {
      return NextResponse.json({ error: 'Este contador não pertence à sua unidade.' }, { status: 403 });
    }

    const [tariffRow, recent, [cfg]] = await Promise.all([
      meter.tariffId ? db.select().from(tariffs).where(eq(tariffs.id, meter.tariffId)).limit(1) : Promise.resolve([]),
      db
        .select()
        .from(readings)
        .where(and(eq(readings.meterId, meter.id), eq(readings.status, 'cobrada')))
        .orderBy(desc(readings.readingDate))
        .limit(3),
      db.select().from(settings).limit(1),
    ]);

    const calc = calculateReading({
      meter,
      tariff: tariffRow[0] ?? null,
      currTotal: body.currTotal,
      currVazio: body.currVazio,
      currForaVazio: body.currForaVazio,
      recentConsumptions: recent.map((r) => num(r.consumptionTotal)),
    });

    const autoApprove = Boolean(cfg?.autoApproveTenantReadings) && !calc.anomalyFlag;
    const today = toIsoDate();

    const [inserted] = await db
      .insert(readings)
      .values({
        meterId: meter.id,
        unitId: unit.id,
        tenantId: unit.currentTenantId,
        billingPeriod: currentBillingPeriod(),
        readingDate: today,
        prevTotal: String(calc.prevTotal),
        currTotal: String(calc.currTotal),
        prevVazio: String(calc.prevVazio),
        currVazio: String(calc.currVazio),
        prevForaVazio: String(calc.prevForaVazio),
        currForaVazio: String(calc.currForaVazio),
        consumptionTotal: String(calc.consumptionTotal),
        consumptionVazio: String(calc.consumptionVazio),
        consumptionForaVazio: String(calc.consumptionForaVazio),
        subtotalNet: String(calc.subtotalNet),
        vatAmount: String(calc.vatAmount),
        totalGross: String(calc.totalGross),
        source: 'INQUILINO',
        status: autoApprove ? 'validada' : 'pendente',
        anomalyFlag: calc.anomalyFlag,
        anomalyNote: calc.anomalyNote,
        photoDataUrl: body.photoDataUrl || null,
        notes: body.notes || null,
      })
      .returning();

    if (autoApprove) {
      await db
        .update(meters)
        .set({
          lastReadingTotal: String(calc.currTotal),
          lastReadingVazio: String(calc.currVazio),
          lastReadingForaVazio: String(calc.currForaVazio),
          lastReadingDate: today,
        })
        .where(eq(meters.id, meter.id));
    }

    return NextResponse.json({ success: true, reading: inserted, calculation: calc, autoApproved: autoApprove });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Erro ao submeter leitura.' },
      { status: 400 }
    );
  }
}
