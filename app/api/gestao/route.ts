import { and, desc, eq, inArray, isNull } from 'drizzle-orm';
import { NextResponse } from 'next/server';
import {
  getDb,
  settings,
  locations,
  units,
  tenants,
  users,
  unitOccupancies,
  tariffs,
  meters,
  readings,
  billingNotes,
  payments,
  type BillingNoteLine,
} from '@/src/db';
import { hashPassword, requireAuth } from '@/src/lib/auth';
import { calculateReading } from '@/src/services/calculator';
import { currentBillingPeriod, num, round2, toIsoDate } from '@/src/lib/format';

export async function GET(request: Request) {
  const auth = requireAuth(request, ['GESTOR']);
  if (!auth.ok) return auth.response;

  const db = getDb();
  const [
    settingsRows,
    locationsList,
    unitsList,
    tenantsList,
    usersList,
    occupanciesList,
    tariffsList,
    metersList,
    readingsList,
    notesList,
    paymentsList,
  ] = await Promise.all([
    db.select().from(settings).limit(1),
    db.select().from(locations).orderBy(locations.name),
    db.select().from(units).orderBy(units.code),
    db.select().from(tenants).orderBy(tenants.name),
    db.select().from(users),
    db.select().from(unitOccupancies).orderBy(desc(unitOccupancies.startDate)),
    db.select().from(tariffs).orderBy(tariffs.utilityType, tariffs.name),
    db.select().from(meters).orderBy(meters.isMaster, meters.serialNumber),
    db.select().from(readings).orderBy(desc(readings.readingDate), desc(readings.createdAt)),
    db.select().from(billingNotes).orderBy(desc(billingNotes.issueDate), desc(billingNotes.createdAt)),
    db.select().from(payments).orderBy(desc(payments.paymentDate), desc(payments.createdAt)),
  ]);

  const locMap = new Map(locationsList.map((l) => [l.id, l]));
  const tenantMap = new Map(tenantsList.map((t) => [t.id, t]));
  const unitMap = new Map(unitsList.map((u) => [u.id, u]));
  const tariffMap = new Map(tariffsList.map((t) => [t.id, t]));
  const meterMap = new Map(metersList.map((m) => [m.id, m]));
  const userByTenant = new Map(
    usersList.filter((u) => u.tenantId).map((u) => [u.tenantId!, u.email])
  );

  // Saldos por unidade e por inquilino
  const activeNotes = notesList.filter((n) => n.status !== 'anulada');
  const totalBilled = round2(activeNotes.reduce((a, n) => a + num(n.totalGross), 0));
  const totalPaid = round2(activeNotes.reduce((a, n) => a + num(n.paidAmount), 0));
  const totalOpen = round2(Math.max(0, totalBilled - totalPaid));

  const enrichedUnits = unitsList.map((u) => {
    const uMeters = metersList.filter((m) => m.unitId === u.id && m.active);
    const uNotes = activeNotes.filter((n) => n.unitId === u.id);
    const billed = round2(uNotes.reduce((a, n) => a + num(n.totalGross), 0));
    const paid = round2(uNotes.reduce((a, n) => a + num(n.paidAmount), 0));
    const history = occupanciesList
      .filter((o) => o.unitId === u.id)
      .map((o) => ({
        ...o,
        tenantName: tenantMap.get(o.tenantId)?.name ?? '—',
      }));
    return {
      ...u,
      locationName: locMap.get(u.locationId)?.name ?? '—',
      currentTenantName: u.currentTenantId ? tenantMap.get(u.currentTenantId)?.name ?? null : null,
      currentTenantPhone: u.currentTenantId ? tenantMap.get(u.currentTenantId)?.phone ?? '' : '',
      currentTenantEmail: u.currentTenantId ? tenantMap.get(u.currentTenantId)?.email ?? '' : '',
      metersCount: uMeters.length,
      meters: uMeters.map((m) => ({
        ...m,
        tariffName: m.tariffId ? tariffMap.get(m.tariffId)?.name ?? '—' : '—',
        tariffStructure: m.tariffId ? tariffMap.get(m.tariffId)?.structure ?? 'SIMPLE' : 'SIMPLE',
      })),
      balance: round2(Math.max(0, billed - paid)),
      occupancyHistory: history,
    };
  });

  const enrichedMeters = metersList.map((m) => {
    const unit = m.unitId ? unitMap.get(m.unitId) : null;
    const tariff = m.tariffId ? tariffMap.get(m.tariffId) : null;
    const tenant = unit?.currentTenantId ? tenantMap.get(unit.currentTenantId) : null;
    return {
      ...m,
      locationName: locMap.get(m.locationId)?.name ?? '—',
      unitCode: unit?.code ?? (m.isMaster ? 'GERAL' : 'Sem unidade'),
      unitName: unit?.name ?? (m.isMaster ? 'Contador Geral do Local' : '—'),
      tenantName: tenant?.name ?? '—',
      tariffName: tariff?.name ?? 'Sem tarifa',
      tariffStructure: tariff?.structure ?? 'SIMPLE',
      tariffPriceSimple: tariff?.priceSimple ?? '0',
      tariffPriceVazio: tariff?.priceVazio ?? '0',
      tariffPriceForaVazio: tariff?.priceForaVazio ?? '0',
    };
  });

  const enrichedReadings = readingsList.map((r) => {
    const m = meterMap.get(r.meterId);
    const u = r.unitId ? unitMap.get(r.unitId) : null;
    const t = r.tenantId ? tenantMap.get(r.tenantId) : null;
    return {
      ...r,
      meterSerial: m?.serialNumber ?? '—',
      meterLabel: m?.label ?? '—',
      utilityType: m?.utilityType ?? 'ELECTRICITY',
      isMaster: m?.isMaster ?? false,
      unitCode: u?.code ?? (m?.isMaster ? 'GERAL' : '—'),
      tenantName: t?.name ?? '—',
    };
  });

  // Reconciliação Contador Geral vs Sub-contadores (por local, utilidade e período)
  const masterReadings = enrichedReadings.filter((r) => r.isMaster && r.status !== 'rejeitada');
  const reconciliation = masterReadings.map((mr) => {
    const m = meterMap.get(mr.meterId);
    const locId = m?.locationId;
    const subSum = round2(
      enrichedReadings
        .filter(
          (r) =>
            !r.isMaster &&
            r.status !== 'rejeitada' &&
            r.billingPeriod === mr.billingPeriod &&
            r.utilityType === mr.utilityType &&
            meterMap.get(r.meterId)?.locationId === locId
        )
        .reduce((a, r) => a + num(r.consumptionTotal), 0)
    );
    const masterCons = num(mr.consumptionTotal);
    const diff = round2(masterCons - subSum);
    const diffPct = masterCons > 0 ? round2((diff / masterCons) * 100) : 0;
    return {
      id: mr.id,
      locationName: locId ? locMap.get(locId)?.name ?? '—' : '—',
      utilityType: mr.utilityType,
      billingPeriod: mr.billingPeriod,
      masterConsumption: masterCons,
      subMetersSum: subSum,
      difference: diff,
      differencePercent: diffPct,
    };
  });

  const enrichedTenants = tenantsList.map((t) => {
    const tNotes = activeNotes.filter((n) => n.tenantId === t.id);
    const billed = round2(tNotes.reduce((a, n) => a + num(n.totalGross), 0));
    const paid = round2(tNotes.reduce((a, n) => a + num(n.paidAmount), 0));
    const tUnits = unitsList.filter((u) => u.currentTenantId === t.id);
    return {
      ...t,
      portalEmail: userByTenant.get(t.id) ?? null,
      unitCodes: tUnits.map((u) => u.code),
      billed,
      paid,
      balance: round2(Math.max(0, billed - paid)),
    };
  });

  const enrichedNotes = notesList.map((n) => {
    const t = n.tenantId ? tenantMap.get(n.tenantId) : null;
    return {
      ...n,
      tenantPhone: t?.phone ?? '',
      tenantEmail: t?.email ?? '',
    };
  });

  const enrichedPayments = paymentsList.map((p) => {
    const note = notesList.find((n) => n.id === p.billingNoteId);
    return {
      ...p,
      noteNumber: note?.noteNumber ?? '—',
      unitCode: note?.unitCodeSnapshot ?? unitMap.get(p.unitId)?.code ?? '—',
      tenantName: note?.tenantNameSnapshot ?? (p.tenantId ? tenantMap.get(p.tenantId)?.name ?? '—' : '—'),
    };
  });

  const pendingReadingsCount = readingsList.filter((r) => r.status === 'pendente').length;
  const unbilledValidatedCount = readingsList.filter(
    (r) => r.status === 'validada' && !r.billingNoteId && !meterMap.get(r.meterId)?.isMaster
  ).length;
  const totalKwh = round2(
    enrichedReadings
      .filter((r) => !r.isMaster && r.utilityType === 'ELECTRICITY' && r.status !== 'rejeitada')
      .reduce((a, r) => a + num(r.consumptionTotal), 0)
  );
  const totalWaterM3 = round2(
    enrichedReadings
      .filter((r) => !r.isMaster && r.utilityType === 'WATER' && r.status !== 'rejeitada')
      .reduce((a, r) => a + num(r.consumptionTotal), 0)
  );

  return NextResponse.json({
    settings: settingsRows[0] ?? null,
    kpis: {
      totalUnits: unitsList.length,
      occupiedUnits: unitsList.filter((u) => u.status === 'ocupada').length,
      totalMeters: metersList.filter((m) => m.active).length,
      pendingReadingsCount,
      unbilledValidatedCount,
      totalKwh,
      totalWaterM3,
      totalBilled,
      totalPaid,
      totalOpen,
    },
    locations: locationsList,
    units: enrichedUnits,
    tenants: enrichedTenants,
    tariffs: tariffsList,
    meters: enrichedMeters,
    readings: enrichedReadings,
    billingNotes: enrichedNotes,
    payments: enrichedPayments,
    reconciliation,
  });
}

export async function POST(request: Request) {
  const auth = requireAuth(request, ['GESTOR']);
  if (!auth.ok) return auth.response;

  try {
    const body = (await request.json()) as { action: string; payload: Record<string, unknown> };
    const { action, payload } = body;
    const db = getDb();

    if (action === 'create_location') {
      const name = String(payload.name || '').trim();
      if (!name) return NextResponse.json({ error: 'Nome do local obrigatório.' }, { status: 400 });
      const [created] = await db
        .insert(locations)
        .values({
          name,
          address: String(payload.address || '').trim(),
          notes: payload.notes ? String(payload.notes) : null,
        })
        .returning();
      return NextResponse.json({ success: true, location: created });
    }

    if (action === 'create_unit') {
      const code = String(payload.code || '').trim().toUpperCase();
      const name = String(payload.name || '').trim();
      const locationId = String(payload.locationId || '');
      if (!code || !name || !locationId) {
        return NextResponse.json({ error: 'Local, código e nome da unidade são obrigatórios.' }, { status: 400 });
      }
      const existing = await db.select().from(units).where(eq(units.code, code)).limit(1);
      if (existing.length > 0) {
        return NextResponse.json({ error: `Já existe uma unidade com o código ${code}.` }, { status: 409 });
      }
      const tenantId = payload.tenantId ? String(payload.tenantId) : null;
      const [unit] = await db
        .insert(units)
        .values({
          locationId,
          code,
          name,
          unitType: (payload.unitType as 'armazem' | 'casa' | 'apartamento' | 'garagem' | 'loja') || 'armazem',
          areaM2: String(num(payload.areaM2 as string, 0)),
          status: tenantId ? 'ocupada' : 'disponivel',
          currentTenantId: tenantId,
          notes: payload.notes ? String(payload.notes) : null,
        })
        .returning();

      if (tenantId) {
        await db.insert(unitOccupancies).values({
          unitId: unit.id,
          tenantId,
          startDate: toIsoDate(),
          active: true,
        });
      }
      return NextResponse.json({ success: true, unit });
    }

    if (action === 'create_tenant') {
      const name = String(payload.name || '').trim();
      const email = String(payload.email || '').trim().toLowerCase();
      const portalPassword = String(payload.portalPassword || '').trim();
      const unitId = payload.unitId ? String(payload.unitId) : null;
      if (!name) return NextResponse.json({ error: 'Nome do inquilino obrigatório.' }, { status: 400 });

      if (portalPassword && email) {
        const dup = await db.select().from(users).where(eq(users.email, email)).limit(1);
        if (dup.length > 0) {
          return NextResponse.json(
            { error: `Já existe um utilizador registado com o email ${email}.` },
            { status: 409 }
          );
        }
      }

      const [tenant] = await db
        .insert(tenants)
        .values({
          name,
          nif: String(payload.nif || '999999990').trim(),
          email,
          phone: String(payload.phone || '').trim(),
          notes: payload.notes ? String(payload.notes) : null,
          active: true,
        })
        .returning();

      if (portalPassword && email) {
        await db.insert(users).values({
          email,
          passwordHash: hashPassword(portalPassword),
          fullName: name,
          role: 'INQUILINO',
          tenantId: tenant.id,
          active: true,
        });
      }

      if (unitId) {
        await db
          .update(unitOccupancies)
          .set({ active: false, endDate: toIsoDate() })
          .where(and(eq(unitOccupancies.unitId, unitId), eq(unitOccupancies.active, true)));
        await db.insert(unitOccupancies).values({
          unitId,
          tenantId: tenant.id,
          startDate: toIsoDate(),
          active: true,
          notes: 'Associado na criação do inquilino (contadores mantidos continuamente).',
        });
        await db
          .update(units)
          .set({ currentTenantId: tenant.id, status: 'ocupada' })
          .where(eq(units.id, unitId));
      }

      return NextResponse.json({ success: true, tenant });
    }

    if (action === 'assign_tenant') {
      const unitId = String(payload.unitId || '');
      const newTenantId = payload.tenantId ? String(payload.tenantId) : null;
      const moveDate = String(payload.moveDate || toIsoDate());
      const notes = payload.notes ? String(payload.notes) : 'Troca de inquilino (contadores mantidos continuamente).';
      if (!unitId) return NextResponse.json({ error: 'Unidade obrigatória.' }, { status: 400 });

      await db
        .update(unitOccupancies)
        .set({ active: false, endDate: moveDate })
        .where(and(eq(unitOccupancies.unitId, unitId), eq(unitOccupancies.active, true)));

      if (newTenantId) {
        await db.insert(unitOccupancies).values({
          unitId,
          tenantId: newTenantId,
          startDate: moveDate,
          active: true,
          notes,
        });
        await db
          .update(units)
          .set({ currentTenantId: newTenantId, status: 'ocupada' })
          .where(eq(units.id, unitId));
      } else {
        await db
          .update(units)
          .set({ currentTenantId: null, status: 'disponivel' })
          .where(eq(units.id, unitId));
      }

      return NextResponse.json({ success: true });
    }

    if (action === 'create_meter') {
      const serialNumber = String(payload.serialNumber || '').trim().toUpperCase();
      const label = String(payload.label || '').trim();
      const locationId = String(payload.locationId || '');
      const isMaster = Boolean(payload.isMaster);
      const unitId = !isMaster && payload.unitId ? String(payload.unitId) : null;
      if (!serialNumber || !label || !locationId) {
        return NextResponse.json({ error: 'Local, n.º de série e designação são obrigatórios.' }, { status: 400 });
      }
      const dup = await db.select().from(meters).where(eq(meters.serialNumber, serialNumber)).limit(1);
      if (dup.length > 0) {
        return NextResponse.json({ error: `Já existe um contador com o n.º de série ${serialNumber}.` }, { status: 409 });
      }
      const initTotal = num(payload.initialReadingTotal as string, 0);
      const initVazio = num(payload.initialReadingVazio as string, 0);
      const initForaVazio = num(payload.initialReadingForaVazio as string, 0);

      const [meter] = await db
        .insert(meters)
        .values({
          locationId,
          unitId,
          utilityType: payload.utilityType === 'WATER' ? 'WATER' : 'ELECTRICITY',
          serialNumber,
          label,
          isMaster,
          tariffId: payload.tariffId ? String(payload.tariffId) : null,
          multiplier: String(num(payload.multiplier as string, 1)),
          lastReadingTotal: String(initTotal || initVazio + initForaVazio),
          lastReadingVazio: String(initVazio),
          lastReadingForaVazio: String(initForaVazio),
          lastReadingDate: toIsoDate(),
          active: true,
        })
        .returning();

      return NextResponse.json({ success: true, meter });
    }

    if (action === 'update_meter') {
      const meterId = String(payload.meterId || '');
      if (!meterId) return NextResponse.json({ error: 'Contador obrigatório.' }, { status: 400 });
      const isMaster = Boolean(payload.isMaster);
      await db
        .update(meters)
        .set({
          unitId: !isMaster && payload.unitId ? String(payload.unitId) : null,
          tariffId: payload.tariffId ? String(payload.tariffId) : null,
          label: payload.label ? String(payload.label).trim() : undefined,
          multiplier: payload.multiplier !== undefined ? String(num(payload.multiplier as string, 1)) : undefined,
        })
        .where(eq(meters.id, meterId));
      return NextResponse.json({ success: true });
    }

    if (action === 'create_tariff') {
      const name = String(payload.name || '').trim();
      const code = String(payload.code || `TAR-${Date.now().toString().slice(-4)}`).trim().toUpperCase();
      if (!name) return NextResponse.json({ error: 'Nome da tarifa obrigatório.' }, { status: 400 });
      const [created] = await db
        .insert(tariffs)
        .values({
          code,
          name,
          utilityType: payload.utilityType === 'WATER' ? 'WATER' : 'ELECTRICITY',
          structure: payload.structure === 'BI_HORARIA' ? 'BI_HORARIA' : 'SIMPLE',
          priceSimple: String(num(payload.priceSimple as string, 0)),
          priceVazio: String(num(payload.priceVazio as string, 0)),
          priceForaVazio: String(num(payload.priceForaVazio as string, 0)),
          fixedFeeMonthly: String(num(payload.fixedFeeMonthly as string, 0)),
          extraFeePercent: String(num(payload.extraFeePercent as string, 0)),
          vatPercent: String(num(payload.vatPercent as string, payload.utilityType === 'WATER' ? 6 : 23)),
          effectiveFrom: String(payload.effectiveFrom || toIsoDate()),
          active: true,
        })
        .returning();
      return NextResponse.json({ success: true, tariff: created });
    }

    if (action === 'update_tariff') {
      const tariffId = String(payload.tariffId || '');
      if (!tariffId) return NextResponse.json({ error: 'Tarifa obrigatória.' }, { status: 400 });
      await db
        .update(tariffs)
        .set({
          name: payload.name ? String(payload.name).trim() : undefined,
          priceSimple: payload.priceSimple !== undefined ? String(num(payload.priceSimple as string, 0)) : undefined,
          priceVazio: payload.priceVazio !== undefined ? String(num(payload.priceVazio as string, 0)) : undefined,
          priceForaVazio:
            payload.priceForaVazio !== undefined ? String(num(payload.priceForaVazio as string, 0)) : undefined,
          fixedFeeMonthly:
            payload.fixedFeeMonthly !== undefined ? String(num(payload.fixedFeeMonthly as string, 0)) : undefined,
          extraFeePercent:
            payload.extraFeePercent !== undefined ? String(num(payload.extraFeePercent as string, 0)) : undefined,
          vatPercent: payload.vatPercent !== undefined ? String(num(payload.vatPercent as string, 23)) : undefined,
          effectiveFrom: payload.effectiveFrom ? String(payload.effectiveFrom) : undefined,
        })
        .where(eq(tariffs.id, tariffId));
      return NextResponse.json({ success: true });
    }

    if (action === 'record_reading') {
      const meterId = String(payload.meterId || '');
      const billingPeriod = String(payload.billingPeriod || currentBillingPeriod());
      const readingDate = String(payload.readingDate || toIsoDate());
      const allowReset = Boolean(payload.allowReset);

      const [meter] = await db.select().from(meters).where(eq(meters.id, meterId)).limit(1);
      if (!meter) return NextResponse.json({ error: 'Contador não encontrado.' }, { status: 404 });

      const [unitRow, tariffRow, recent] = await Promise.all([
        meter.unitId ? db.select().from(units).where(eq(units.id, meter.unitId)).limit(1) : Promise.resolve([]),
        meter.tariffId ? db.select().from(tariffs).where(eq(tariffs.id, meter.tariffId)).limit(1) : Promise.resolve([]),
        db
          .select()
          .from(readings)
          .where(and(eq(readings.meterId, meter.id), eq(readings.status, 'cobrada')))
          .orderBy(desc(readings.readingDate))
          .limit(3),
      ]);

      const calc = calculateReading({
        meter,
        tariff: tariffRow[0] ?? null,
        currTotal: payload.currTotal as string | number | undefined,
        currVazio: payload.currVazio as string | number | undefined,
        currForaVazio: payload.currForaVazio as string | number | undefined,
        allowReset,
        recentConsumptions: recent.map((r) => num(r.consumptionTotal)),
      });

      const [inserted] = await db
        .insert(readings)
        .values({
          meterId: meter.id,
          unitId: meter.unitId,
          tenantId: unitRow[0]?.currentTenantId ?? null,
          billingPeriod,
          readingDate,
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
          source: 'GESTOR',
          status: 'validada',
          anomalyFlag: calc.anomalyFlag,
          anomalyNote: calc.anomalyNote,
          notes: payload.notes ? String(payload.notes) : null,
        })
        .returning();

      await db
        .update(meters)
        .set({
          lastReadingTotal: String(calc.currTotal),
          lastReadingVazio: String(calc.currVazio),
          lastReadingForaVazio: String(calc.currForaVazio),
          lastReadingDate: readingDate,
        })
        .where(eq(meters.id, meter.id));

      return NextResponse.json({ success: true, reading: inserted, calculation: calc });
    }

    if (action === 'review_reading') {
      const readingId = String(payload.readingId || '');
      const decision = String(payload.decision || 'approve'); // approve | reject
      const [reading] = await db.select().from(readings).where(eq(readings.id, readingId)).limit(1);
      if (!reading) return NextResponse.json({ error: 'Leitura não encontrada.' }, { status: 404 });

      if (decision === 'reject') {
        await db
          .update(readings)
          .set({
            status: 'rejeitada',
            notes: payload.reason ? `Rejeitada: ${String(payload.reason)}` : 'Rejeitada pelo gestor.',
          })
          .where(eq(readings.id, readingId));
        return NextResponse.json({ success: true });
      }

      const [meter] = await db.select().from(meters).where(eq(meters.id, reading.meterId)).limit(1);
      if (!meter) return NextResponse.json({ error: 'Contador não encontrado.' }, { status: 404 });
      const tariffRow = meter.tariffId
        ? await db.select().from(tariffs).where(eq(tariffs.id, meter.tariffId)).limit(1)
        : [];

      const currTotal = payload.currTotal !== undefined ? payload.currTotal : reading.currTotal;
      const currVazio = payload.currVazio !== undefined ? payload.currVazio : reading.currVazio;
      const currForaVazio = payload.currForaVazio !== undefined ? payload.currForaVazio : reading.currForaVazio;

      const calc = calculateReading({
        meter,
        tariff: tariffRow[0] ?? null,
        currTotal: currTotal as string | number,
        currVazio: currVazio as string | number,
        currForaVazio: currForaVazio as string | number,
      });

      await db
        .update(readings)
        .set({
          currTotal: String(calc.currTotal),
          currVazio: String(calc.currVazio),
          currForaVazio: String(calc.currForaVazio),
          consumptionTotal: String(calc.consumptionTotal),
          consumptionVazio: String(calc.consumptionVazio),
          consumptionForaVazio: String(calc.consumptionForaVazio),
          subtotalNet: String(calc.subtotalNet),
          vatAmount: String(calc.vatAmount),
          totalGross: String(calc.totalGross),
          status: 'validada',
        })
        .where(eq(readings.id, readingId));

      await db
        .update(meters)
        .set({
          lastReadingTotal: String(calc.currTotal),
          lastReadingVazio: String(calc.currVazio),
          lastReadingForaVazio: String(calc.currForaVazio),
          lastReadingDate: reading.readingDate,
        })
        .where(eq(meters.id, meter.id));

      return NextResponse.json({ success: true });
    }

    if (action === 'generate_notes') {
      const billingPeriod = String(payload.billingPeriod || currentBillingPeriod());
      const dueDate = String(payload.dueDate || toIsoDate(new Date(Date.now() + 10 * 86400000)));
      const [cfg] = await db.select().from(settings).limit(1);
      const prefix = cfg?.notePrefix || 'NC';

      // Leituras validadas ainda sem nota de cobrança
      const unbilled = await db
        .select()
        .from(readings)
        .where(
          and(
            eq(readings.status, 'validada'),
            isNull(readings.billingNoteId),
            eq(readings.billingPeriod, billingPeriod)
          )
        );

      const allMeters = await db.select().from(meters);
      const allTariffs = await db.select().from(tariffs);
      const allUnits = await db.select().from(units);
      const allTenants = await db.select().from(tenants);

      const meterMap = new Map(allMeters.map((m) => [m.id, m]));
      const tariffMap = new Map(allTariffs.map((t) => [t.id, t]));
      const unitMap = new Map(allUnits.map((u) => [u.id, u]));
      const tenantMap = new Map(allTenants.map((t) => [t.id, t]));

      // Agrupar por unidade (excluindo contadores gerais)
      const byUnit = new Map<string, typeof unbilled>();
      for (const r of unbilled) {
        const m = meterMap.get(r.meterId);
        if (!m || m.isMaster || !r.unitId) continue;
        const arr = byUnit.get(r.unitId) || [];
        arr.push(r);
        byUnit.set(r.unitId, arr);
      }

      if (byUnit.size === 0) {
        return NextResponse.json(
          { error: `Sem leituras validadas por cobrar no período ${billingPeriod}.` },
          { status: 400 }
        );
      }

      const existingCount = (await db.select().from(billingNotes)).length;
      const year = billingPeriod.slice(0, 4);
      let seq = existingCount + 1;
      const createdNotes = [];

      for (const [unitId, unitReadings] of byUnit.entries()) {
        const unit = unitMap.get(unitId);
        if (!unit) continue;
        const tenantId = unitReadings[0].tenantId ?? unit.currentTenantId;
        const tenant = tenantId ? tenantMap.get(tenantId) : null;

        const lines: BillingNoteLine[] = unitReadings.map((r) => {
          const m = meterMap.get(r.meterId)!;
          const t = m.tariffId ? tariffMap.get(m.tariffId) : null;
          const uLabel = m.utilityType === 'WATER' ? 'm³' : 'kWh';
          const vatPct = t ? num(t.vatPercent, m.utilityType === 'WATER' ? 6 : 23) : 23;
          const qty = num(r.consumptionTotal);
          const sub = num(r.subtotalNet);
          const vat = num(r.vatAmount);
          const gross = num(r.totalGross);
          const unitPrice = qty > 0 ? round2((sub / qty) * 100) / 100 : num(t?.priceSimple, 0);

          const detail =
            t?.structure === 'BI_HORARIA'
              ? `Vazio: ${num(r.prevVazio)} → ${num(r.currVazio)} (${num(r.consumptionVazio)} kWh) · Fora Vazio: ${num(r.prevForaVazio)} → ${num(r.currForaVazio)} (${num(r.consumptionForaVazio)} kWh)${num(t.fixedFeeMonthly) > 0 ? ` + Termo Fixo ${num(t.fixedFeeMonthly).toFixed(2)} €` : ''}`
              : `Leitura: ${num(r.prevTotal)} → ${num(r.currTotal)} ${uLabel} (${qty} ${uLabel})${t && num(t.fixedFeeMonthly) > 0 ? ` + Termo Fixo ${num(t.fixedFeeMonthly).toFixed(2)} €` : ''}`;

          return {
            meterId: m.id,
            meterSerial: m.serialNumber,
            utilityType: m.utilityType,
            description: `${m.label} (${billingPeriod})`,
            detailText: detail,
            quantity: qty,
            unitLabel: uLabel,
            unitPriceNet: t?.structure === 'SIMPLE' ? num(t.priceSimple, unitPrice) : unitPrice,
            vatPercent: vatPct,
            subtotalNet: sub,
            vatAmount: vat,
            totalGross: gross,
          };
        });

        const subtotalNet = round2(lines.reduce((a, l) => a + l.subtotalNet, 0));
        const totalVat = round2(lines.reduce((a, l) => a + l.vatAmount, 0));
        const totalGross = round2(lines.reduce((a, l) => a + l.totalGross, 0));
        const noteNumber = `${prefix}-${year}/${String(seq++).padStart(3, '0')}`;

        const [note] = await db
          .insert(billingNotes)
          .values({
            noteNumber,
            unitId: unit.id,
            tenantId: tenant?.id ?? null,
            tenantNameSnapshot: tenant?.name ?? `Ocupante ${unit.code}`,
            tenantNifSnapshot: tenant?.nif ?? '999999990',
            unitCodeSnapshot: unit.code,
            billingPeriod,
            issueDate: toIsoDate(),
            dueDate,
            subtotalNet: String(subtotalNet),
            totalVat: String(totalVat),
            totalGross: String(totalGross),
            paidAmount: '0.00',
            status: 'emitida',
            lines,
          })
          .returning();

        await db
          .update(readings)
          .set({ status: 'cobrada', billingNoteId: note.id })
          .where(inArray(readings.id, unitReadings.map((r) => r.id)));

        createdNotes.push(note);
      }

      return NextResponse.json({ success: true, count: createdNotes.length, notes: createdNotes });
    }

    if (action === 'record_payment') {
      const billingNoteId = String(payload.billingNoteId || '');
      const amount = round2(num(payload.amount as string, 0));
      if (!billingNoteId || amount <= 0) {
        return NextResponse.json({ error: 'Indique a nota de cobrança e um valor positivo.' }, { status: 400 });
      }
      const [note] = await db.select().from(billingNotes).where(eq(billingNotes.id, billingNoteId)).limit(1);
      if (!note) return NextResponse.json({ error: 'Nota de cobrança não encontrada.' }, { status: 404 });

      const existingPayCount = (await db.select().from(payments)).length;
      const year = toIsoDate().slice(0, 4);
      const receiptNumber = `REC-${year}/${String(existingPayCount + 1).padStart(3, '0')}`;

      const [payment] = await db
        .insert(payments)
        .values({
          receiptNumber,
          billingNoteId: note.id,
          unitId: note.unitId,
          tenantId: note.tenantId,
          paymentDate: String(payload.paymentDate || toIsoDate()),
          amount: String(amount),
          method:
            (payload.method as 'TRANSFERENCIA' | 'MBWAY' | 'MULTIBANCO' | 'NUMERARIO') || 'TRANSFERENCIA',
          reference: payload.reference ? String(payload.reference) : null,
          notes: payload.notes ? String(payload.notes) : null,
        })
        .returning();

      const newPaid = round2(num(note.paidAmount) + amount);
      const gross = num(note.totalGross);
      const newStatus = newPaid >= gross - 0.01 ? 'paga' : 'parcialmente_paga';

      await db
        .update(billingNotes)
        .set({ paidAmount: String(Math.min(newPaid, gross)), status: newStatus })
        .where(eq(billingNotes.id, note.id));

      return NextResponse.json({ success: true, payment, receiptNumber });
    }

    if (action === 'update_settings') {
      const [existing] = await db.select().from(settings).limit(1);
      const values = {
        companyName: String(payload.companyName || 'Gestão de Consumos').trim(),
        nif: String(payload.nif || '999999990').trim(),
        address: String(payload.address || '').trim(),
        iban: String(payload.iban || '').trim(),
        email: String(payload.email || '').trim(),
        phone: String(payload.phone || '').trim(),
        notePrefix: String(payload.notePrefix || 'NC').trim().toUpperCase(),
        autoApproveTenantReadings: Boolean(payload.autoApproveTenantReadings),
        updatedAt: new Date(),
      };
      if (existing) {
        await db.update(settings).set(values).where(eq(settings.id, existing.id));
      } else {
        await db.insert(settings).values(values);
      }
      return NextResponse.json({ success: true });
    }

    return NextResponse.json({ error: `Ação desconhecida: ${action}` }, { status: 400 });
  } catch (err) {
    console.error('[POST /api/gestao]', err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Erro ao executar operação.' },
      { status: 400 }
    );
  }
}
