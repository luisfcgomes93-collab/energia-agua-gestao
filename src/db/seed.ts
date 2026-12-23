import 'dotenv/config';
import { getDb, settings, users, locations, tenants, units, unitOccupancies, tariffs, meters, readings, billingNotes, payments } from './index';
import { hashPassword } from '../lib/auth';
import { count } from 'drizzle-orm';

async function seed() {
  const db = getDb();
  const [{ total }] = await db.select({ total: count() }).from(users);
  if (total > 0) {
    console.log('[seed] Base de dados energia_agua já contém dados. A ignorar.');
    return;
  }

  console.log('[seed] A criar dados iniciais realistas (Armazéns + Casas)...');

  // 1. Configurações
  await db.insert(settings).values({
    companyName: 'Gestão de Consumos — Armazéns & Casas',
    nif: '999999990',
    address: 'Zona Industrial de Loures, Lote 14, 2670-450 Loures',
    iban: 'PT50 0035 0123 0004 5678 9012 3',
    email: 'gestor@consumos.pt',
    phone: '+351 912 345 678',
    notePrefix: 'NC',
    autoApproveTenantReadings: false,
  });

  // 2. Locais (Armazéns + Casas)
  const [locLoures, locCasas] = await db
    .insert(locations)
    .values([
      {
        name: 'Armazéns Loures',
        address: 'Zona Industrial de Loures, Lote 14',
        notes: 'Nave industrial com sub-contadores de eletricidade e água por fração.',
      },
      {
        name: 'Casas & Apartamentos Odivelas',
        address: 'Rua da Liberdade 42, Odivelas',
        notes: 'Moradias e apartamentos com contadores individuais de luz e água.',
      },
    ])
    .returning();

  // 3. Tarifas (Eletricidade Simples, Bi-horária e Água m³)
  const [tarElecSimples, tarElecBi, tarAgua] = await db
    .insert(tariffs)
    .values([
      {
        code: 'EL-SIMPLES',
        name: 'Eletricidade Simples (kWh)',
        utilityType: 'ELECTRICITY',
        structure: 'SIMPLE',
        priceSimple: '0.2150',
        fixedFeeMonthly: '8.50',
        extraFeePercent: '0',
        vatPercent: '23',
        effectiveFrom: '2026-01-01',
      },
      {
        code: 'EL-BIHORARIA',
        name: 'Eletricidade Bi-Horária Industrial (kWh)',
        utilityType: 'ELECTRICITY',
        structure: 'BI_HORARIA',
        priceVazio: '0.1450',
        priceForaVazio: '0.2550',
        fixedFeeMonthly: '14.00',
        extraFeePercent: '2.50',
        vatPercent: '23',
        effectiveFrom: '2026-01-01',
      },
      {
        code: 'AGUA-STD',
        name: 'Água Potável (m³)',
        utilityType: 'WATER',
        structure: 'SIMPLE',
        priceSimple: '2.1500',
        fixedFeeMonthly: '4.50',
        extraFeePercent: '0',
        vatPercent: '6',
        effectiveFrom: '2026-01-01',
      },
    ])
    .returning();

  // 4. Inquilinos
  const [tSilva, tOldArm02, tOficina, tMaria, tPedro] = await db
    .insert(tenants)
    .values([
      {
        name: 'Transportes Silva & Filhos, Lda',
        nif: '509112233',
        email: 'silva@transportes.pt',
        phone: '+351 914 222 333',
        notes: 'Armazém de logística trifásico',
      },
      {
        name: 'Antigo Inquilino — Madeira Norte (Saído)',
        nif: '504998877',
        email: 'arquivo@madeiranorte.pt',
        phone: '+351 910 000 111',
        active: false,
        notes: 'Saiu em Outubro 2026; contador manteve a contagem contínua.',
      },
      {
        name: 'Auto-Mecânica Loures, Unipessoal',
        nif: '513445566',
        email: 'oficina@autoloures.pt',
        phone: '+351 965 333 444',
        notes: 'Entrou em Novembro 2026 no ARM-02.',
      },
      {
        name: 'Maria Clara Santos',
        nif: '215443322',
        email: 'maria.santos@email.pt',
        phone: '+351 938 111 222',
        notes: 'Inquilina da Moradia CASA-01',
      },
      {
        name: 'Pedro Miguel Ferreira',
        nif: '228776655',
        email: 'pedro.ferreira@email.pt',
        phone: '+351 919 888 777',
        notes: 'Inquilino do Apartamento APT-1D',
      },
    ])
    .returning();

  // 5. Utilizadores (1 Gestor + 2 Inquilinos Portal Mobile)
  const defaultPwd = hashPassword('Consumos2026!');
  await db.insert(users).values([
    {
      email: 'gestor@consumos.pt',
      passwordHash: defaultPwd,
      fullName: 'Luís Gomes (Gestor)',
      role: 'GESTOR',
      tenantId: null,
    },
    {
      email: 'silva@transportes.pt',
      passwordHash: defaultPwd,
      fullName: 'João Silva (ARM-01)',
      role: 'INQUILINO',
      tenantId: tSilva.id,
    },
    {
      email: 'maria.santos@email.pt',
      passwordHash: defaultPwd,
      fullName: 'Maria Clara Santos (CASA-01)',
      role: 'INQUILINO',
      tenantId: tMaria.id,
    },
  ]);

  // 6. Unidades (Armazéns + Casas)
  const [uArm01, uArm02, uArm03, uCasa01, uApt1D] = await db
    .insert(units)
    .values([
      {
        locationId: locLoures.id,
        code: 'ARM-01',
        name: 'Armazém Nave A1 — Logística',
        unitType: 'armazem',
        areaM2: '180',
        status: 'ocupada',
        currentTenantId: tSilva.id,
      },
      {
        locationId: locLoures.id,
        code: 'ARM-02',
        name: 'Armazém Nave A2 — Oficina',
        unitType: 'armazem',
        areaM2: '140',
        status: 'ocupada',
        currentTenantId: tOficina.id,
      },
      {
        locationId: locLoures.id,
        code: 'ARM-03',
        name: 'Armazém Nave A3 (Livre)',
        unitType: 'armazem',
        areaM2: '120',
        status: 'disponivel',
        currentTenantId: null,
      },
      {
        locationId: locCasas.id,
        code: 'CASA-01',
        name: 'Moradia T3 — Jardim Sul',
        unitType: 'casa',
        areaM2: '135',
        status: 'ocupada',
        currentTenantId: tMaria.id,
      },
      {
        locationId: locCasas.id,
        code: 'APT-1D',
        name: 'Apartamento 1.º Direito',
        unitType: 'apartamento',
        areaM2: '82',
        status: 'ocupada',
        currentTenantId: tPedro.id,
      },
    ])
    .returning();

  // Histórico de ocupações (mostrando troca de inquilino no ARM-02 mantendo o contador!)
  await db.insert(unitOccupancies).values([
    { unitId: uArm01.id, tenantId: tSilva.id, startDate: '2025-03-01', active: true },
    {
      unitId: uArm02.id,
      tenantId: tOldArm02.id,
      startDate: '2024-06-01',
      endDate: '2026-10-31',
      active: false,
      notes: 'Fim de contrato — leitura de saída fechada no contador EL-ARM02.',
    },
    {
      unitId: uArm02.id,
      tenantId: tOficina.id,
      startDate: '2026-11-01',
      active: true,
      notes: 'Novo inquilino — herdou contagem contínua do contador existente.',
    },
    { unitId: uCasa01.id, tenantId: tMaria.id, startDate: '2025-09-01', active: true },
    { unitId: uApt1D.id, tenantId: tPedro.id, startDate: '2026-01-15', active: true },
  ]);

  // 7. Contadores (Geral EDP/Águas + Sub-contadores alocados a cada unidade)
  const [mMasterElec, mArm01Elec, mArm01Agua, mArm02Elec, mCasa01Elec, mCasa01Agua, mApt1DElec] = await db
    .insert(meters)
    .values([
      {
        locationId: locLoures.id,
        unitId: null,
        utilityType: 'ELECTRICITY',
        serialNumber: 'EDP-GERAL-LOURES',
        label: 'Contador Geral EDP — Nave Loures',
        isMaster: true,
        tariffId: tarElecSimples.id,
        lastReadingTotal: '85420',
        lastReadingDate: '2026-11-30',
      },
      {
        locationId: locLoures.id,
        unitId: uArm01.id,
        utilityType: 'ELECTRICITY',
        serialNumber: 'EL-ARM01-BI',
        label: 'Eletricidade Trifásica ARM-01',
        isMaster: false,
        tariffId: tarElecBi.id,
        lastReadingTotal: '18920',
        lastReadingVazio: '7420',
        lastReadingForaVazio: '11500',
        lastReadingDate: '2026-11-30',
      },
      {
        locationId: locLoures.id,
        unitId: uArm01.id,
        utilityType: 'WATER',
        serialNumber: 'AG-ARM01',
        label: 'Água ARM-01',
        isMaster: false,
        tariffId: tarAgua.id,
        lastReadingTotal: '248.500',
        lastReadingDate: '2026-11-30',
      },
      {
        locationId: locLoures.id,
        unitId: uArm02.id,
        utilityType: 'ELECTRICITY',
        serialNumber: 'EL-ARM02-01',
        label: 'Eletricidade ARM-02',
        isMaster: false,
        tariffId: tarElecSimples.id,
        lastReadingTotal: '12640',
        lastReadingDate: '2026-11-30',
      },
      {
        locationId: locCasas.id,
        unitId: uCasa01.id,
        utilityType: 'ELECTRICITY',
        serialNumber: 'EL-CASA01',
        label: 'Eletricidade CASA-01',
        isMaster: false,
        tariffId: tarElecSimples.id,
        lastReadingTotal: '6410',
        lastReadingDate: '2026-11-30',
      },
      {
        locationId: locCasas.id,
        unitId: uCasa01.id,
        utilityType: 'WATER',
        serialNumber: 'AG-CASA01',
        label: 'Água CASA-01',
        isMaster: false,
        tariffId: tarAgua.id,
        lastReadingTotal: '182.000',
        lastReadingDate: '2026-11-30',
      },
      {
        locationId: locCasas.id,
        unitId: uApt1D.id,
        utilityType: 'ELECTRICITY',
        serialNumber: 'EL-APT1D',
        label: 'Eletricidade APT-1D',
        isMaster: false,
        tariffId: tarElecSimples.id,
        lastReadingTotal: '3280',
        lastReadingDate: '2026-11-30',
      },
    ])
    .returning();

  // 8. Notas de Cobrança de Novembro 2026
  const [noteArm01, noteArm02, noteCasa01] = await db
    .insert(billingNotes)
    .values([
      {
        noteNumber: 'NC-2026/001',
        unitId: uArm01.id,
        tenantId: tSilva.id,
        tenantNameSnapshot: tSilva.name,
        tenantNifSnapshot: tSilva.nif,
        unitCodeSnapshot: uArm01.code,
        billingPeriod: '2026-11',
        issueDate: '2026-12-01',
        dueDate: '2026-12-15',
        subtotalNet: '185.75',
        totalVat: '38.34',
        totalGross: '224.09',
        paidAmount: '224.09',
        status: 'paga',
        lines: [
          {
            meterId: mArm01Elec.id,
            meterSerial: mArm01Elec.serialNumber,
            utilityType: 'ELECTRICITY',
            description: 'Eletricidade Trifásica ARM-01 (2026-11)',
            detailText: 'Vazio: 7100 → 7420 (320 kWh) · Fora Vazio: 11080 → 11500 (420 kWh) + Termo Fixo',
            quantity: 740,
            unitLabel: 'kWh',
            unitPriceNet: 0.2185,
            vatPercent: 23,
            subtotalNet: 161.75,
            vatAmount: 37.2,
            totalGross: 198.95,
          },
          {
            meterId: mArm01Agua.id,
            meterSerial: mArm01Agua.serialNumber,
            utilityType: 'WATER',
            description: 'Água ARM-01 (2026-11)',
            detailText: 'Leitura: 239,40 → 248,50 m³ (9,10 m³) + Termo Fixo 4,50 €',
            quantity: 9.1,
            unitLabel: 'm³',
            unitPriceNet: 2.15,
            vatPercent: 6,
            subtotalNet: 24.0,
            vatAmount: 1.14,
            totalGross: 25.14,
          },
        ],
      },
      {
        noteNumber: 'NC-2026/002',
        unitId: uArm02.id,
        tenantId: tOficina.id,
        tenantNameSnapshot: tOficina.name,
        tenantNifSnapshot: tOficina.nif,
        unitCodeSnapshot: uArm02.code,
        billingPeriod: '2026-11',
        issueDate: '2026-12-01',
        dueDate: '2026-12-15',
        subtotalNet: '120.30',
        totalVat: '27.67',
        totalGross: '147.97',
        paidAmount: '80.00',
        status: 'parcialmente_paga',
        lines: [
          {
            meterId: mArm02Elec.id,
            meterSerial: mArm02Elec.serialNumber,
            utilityType: 'ELECTRICITY',
            description: 'Eletricidade ARM-02 (2026-11)',
            detailText: 'Leitura: 12120 → 12640 kWh (520 kWh × 0,2150 €) + Termo Fixo 8,50 €',
            quantity: 520,
            unitLabel: 'kWh',
            unitPriceNet: 0.215,
            vatPercent: 23,
            subtotalNet: 120.3,
            vatAmount: 27.67,
            totalGross: 147.97,
          },
        ],
      },
      {
        noteNumber: 'NC-2026/003',
        unitId: uCasa01.id,
        tenantId: tMaria.id,
        tenantNameSnapshot: tMaria.name,
        tenantNifSnapshot: tMaria.nif,
        unitCodeSnapshot: uCasa01.code,
        billingPeriod: '2026-11',
        issueDate: '2026-12-01',
        dueDate: '2026-12-20',
        subtotalNet: '108.50',
        totalVat: '19.72',
        totalGross: '128.22',
        paidAmount: '0.00',
        status: 'emitida',
        lines: [
          {
            meterId: mCasa01Elec.id,
            meterSerial: mCasa01Elec.serialNumber,
            utilityType: 'ELECTRICITY',
            description: 'Eletricidade CASA-01 (2026-11)',
            detailText: 'Leitura: 6080 → 6410 kWh (330 kWh × 0,2150 €) + Termo Fixo 8,50 €',
            quantity: 330,
            unitLabel: 'kWh',
            unitPriceNet: 0.215,
            vatPercent: 23,
            subtotalNet: 79.45,
            vatAmount: 18.27,
            totalGross: 97.72,
          },
          {
            meterId: mCasa01Agua.id,
            meterSerial: mCasa01Agua.serialNumber,
            utilityType: 'WATER',
            description: 'Água CASA-01 (2026-11)',
            detailText: 'Leitura: 170,50 → 182,00 m³ (11,50 m³ × 2,15 €) + Termo Fixo 4,50 €',
            quantity: 11.5,
            unitLabel: 'm³',
            unitPriceNet: 2.15,
            vatPercent: 6,
            subtotalNet: 29.05,
            vatAmount: 1.45,
            totalGross: 30.5,
          },
        ],
      },
    ])
    .returning();

  // 9. Leituras Históricas (Outubro + Novembro + 1 Auto-leitura pendente em Dezembro)
  await db.insert(readings).values([
    // Contador Geral EDP Novembro (1380 kWh vs 740 + 520 = 1260 kWh dos armazéns -> 120 kWh zonas comuns)
    {
      meterId: mMasterElec.id,
      unitId: null,
      tenantId: null,
      billingPeriod: '2026-11',
      readingDate: '2026-11-30',
      prevTotal: '84040',
      currTotal: '85420',
      consumptionTotal: '1380',
      subtotalNet: '296.70',
      vatAmount: '68.24',
      totalGross: '364.94',
      source: 'GESTOR',
      status: 'validada',
    },
    // ARM-01 Novembro (Cobrada)
    {
      meterId: mArm01Elec.id,
      unitId: uArm01.id,
      tenantId: tSilva.id,
      billingPeriod: '2026-11',
      readingDate: '2026-11-30',
      prevTotal: '18180',
      currTotal: '18920',
      prevVazio: '7100',
      currVazio: '7420',
      prevForaVazio: '11080',
      currForaVazio: '11500',
      consumptionTotal: '740',
      consumptionVazio: '320',
      consumptionForaVazio: '420',
      subtotalNet: '161.75',
      vatAmount: '37.20',
      totalGross: '198.95',
      source: 'GESTOR',
      status: 'cobrada',
      billingNoteId: noteArm01.id,
    },
    {
      meterId: mArm01Agua.id,
      unitId: uArm01.id,
      tenantId: tSilva.id,
      billingPeriod: '2026-11',
      readingDate: '2026-11-30',
      prevTotal: '239.400',
      currTotal: '248.500',
      consumptionTotal: '9.100',
      subtotalNet: '24.00',
      vatAmount: '1.14',
      totalGross: '25.14',
      source: 'GESTOR',
      status: 'cobrada',
      billingNoteId: noteArm01.id,
    },
    // ARM-02 Outubro (Inquilino antigo) + Novembro (Inquilino novo — contagem contínua!)
    {
      meterId: mArm02Elec.id,
      unitId: uArm02.id,
      tenantId: tOldArm02.id,
      billingPeriod: '2026-10',
      readingDate: '2026-10-31',
      prevTotal: '11710',
      currTotal: '12120',
      consumptionTotal: '410',
      subtotalNet: '96.65',
      vatAmount: '22.23',
      totalGross: '118.88',
      source: 'GESTOR',
      status: 'cobrada',
      notes: 'Leitura final de saída do inquilino anterior.',
    },
    {
      meterId: mArm02Elec.id,
      unitId: uArm02.id,
      tenantId: tOficina.id,
      billingPeriod: '2026-11',
      readingDate: '2026-11-30',
      prevTotal: '12120',
      currTotal: '12640',
      consumptionTotal: '520',
      subtotalNet: '120.30',
      vatAmount: '27.67',
      totalGross: '147.97',
      source: 'GESTOR',
      status: 'cobrada',
      billingNoteId: noteArm02.id,
    },
    // CASA-01 Novembro (Cobrada)
    {
      meterId: mCasa01Elec.id,
      unitId: uCasa01.id,
      tenantId: tMaria.id,
      billingPeriod: '2026-11',
      readingDate: '2026-11-30',
      prevTotal: '6080',
      currTotal: '6410',
      consumptionTotal: '330',
      subtotalNet: '79.45',
      vatAmount: '18.27',
      totalGross: '97.72',
      source: 'INQUILINO',
      status: 'cobrada',
      billingNoteId: noteCasa01.id,
    },
    {
      meterId: mCasa01Agua.id,
      unitId: uCasa01.id,
      tenantId: tMaria.id,
      billingPeriod: '2026-11',
      readingDate: '2026-11-30',
      prevTotal: '170.500',
      currTotal: '182.000',
      consumptionTotal: '11.500',
      subtotalNet: '29.05',
      vatAmount: '1.45',
      totalGross: '30.50',
      source: 'INQUILINO',
      status: 'cobrada',
      billingNoteId: noteCasa01.id,
    },
    // APT-1D Novembro (Validada por cobrar)
    {
      meterId: mApt1DElec.id,
      unitId: uApt1D.id,
      tenantId: tPedro.id,
      billingPeriod: '2026-11',
      readingDate: '2026-11-30',
      prevTotal: '3040',
      currTotal: '3280',
      consumptionTotal: '240',
      subtotalNet: '60.10',
      vatAmount: '13.82',
      totalGross: '73.92',
      source: 'GESTOR',
      status: 'validada',
    },
    // Auto-leitura pendente enviada por Maria (CASA-01) em Dezembro para demonstração de aprovação
    {
      meterId: mCasa01Elec.id,
      unitId: uCasa01.id,
      tenantId: tMaria.id,
      billingPeriod: '2026-12',
      readingDate: '2026-12-22',
      prevTotal: '6410',
      currTotal: '6795',
      consumptionTotal: '385',
      subtotalNet: '91.28',
      vatAmount: '20.99',
      totalGross: '112.27',
      source: 'INQUILINO',
      status: 'pendente',
      notes: 'Leitura enviada pelo telemóvel da inquilina.',
    },
  ]);

  // 10. Pagamentos & Recibos
  await db.insert(payments).values([
    {
      receiptNumber: 'REC-2026/001',
      billingNoteId: noteArm01.id,
      unitId: uArm01.id,
      tenantId: tSilva.id,
      paymentDate: '2026-12-06',
      amount: '224.09',
      method: 'TRANSFERENCIA',
      reference: 'TRF-SILVA-202611',
    },
    {
      receiptNumber: 'REC-2026/002',
      billingNoteId: noteArm02.id,
      unitId: uArm02.id,
      tenantId: tOficina.id,
      paymentDate: '2026-12-10',
      amount: '80.00',
      method: 'MBWAY',
      reference: 'MBWAY-PARCIAL-01',
      notes: 'Pagamento parcial — restante a regularizar.',
    },
  ]);

  console.log('[seed] Dados iniciais criados com sucesso!');
}

seed()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error('[seed] Erro:', err);
    process.exit(1);
  });
