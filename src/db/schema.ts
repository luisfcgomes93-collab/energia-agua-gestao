import {
  pgSchema,
  uuid,
  text,
  numeric,
  boolean,
  date,
  timestamp,
  jsonb,
} from 'drizzle-orm/pg-core';

export const eaSchema = pgSchema('energia_agua');

export const userRoleEnum = eaSchema.enum('user_role', ['GESTOR', 'INQUILINO']);
export const unitTypeEnum = eaSchema.enum('unit_type', [
  'armazem',
  'casa',
  'apartamento',
  'garagem',
  'loja',
]);
export const unitStatusEnum = eaSchema.enum('unit_status', [
  'ocupada',
  'disponivel',
  'manutencao',
]);
export const utilityTypeEnum = eaSchema.enum('utility_type', ['ELECTRICITY', 'WATER']);
export const tariffStructureEnum = eaSchema.enum('tariff_structure', ['SIMPLE', 'BI_HORARIA']);
export const readingSourceEnum = eaSchema.enum('reading_source', ['GESTOR', 'INQUILINO']);
export const readingStatusEnum = eaSchema.enum('reading_status', [
  'pendente',
  'validada',
  'rejeitada',
  'cobrada',
]);
export const noteStatusEnum = eaSchema.enum('note_status', [
  'rascunho',
  'emitida',
  'parcialmente_paga',
  'paga',
  'anulada',
]);
export const paymentMethodEnum = eaSchema.enum('payment_method', [
  'TRANSFERENCIA',
  'MBWAY',
  'MULTIBANCO',
  'NUMERARIO',
]);

export interface BillingNoteLine {
  meterId?: string | null;
  meterSerial?: string | null;
  utilityType: 'ELECTRICITY' | 'WATER' | 'EXTRA';
  description: string;
  detailText?: string | null;
  quantity: number;
  unitLabel: string;
  unitPriceNet: number;
  vatPercent: number;
  subtotalNet: number;
  vatAmount: number;
  totalGross: number;
}

export const settings = eaSchema.table('settings', {
  id: uuid('id').defaultRandom().primaryKey(),
  companyName: text('company_name').notNull(),
  nif: text('nif').notNull().default('999999990'),
  address: text('address').notNull().default(''),
  iban: text('iban').notNull().default(''),
  email: text('email').notNull().default(''),
  phone: text('phone').notNull().default(''),
  notePrefix: text('note_prefix').notNull().default('NC'),
  autoApproveTenantReadings: boolean('auto_approve_tenant_readings').notNull().default(false),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const locations = eaSchema.table('locations', {
  id: uuid('id').defaultRandom().primaryKey(),
  name: text('name').notNull(),
  address: text('address').notNull().default(''),
  notes: text('notes'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const tenants = eaSchema.table('tenants', {
  id: uuid('id').defaultRandom().primaryKey(),
  name: text('name').notNull(),
  nif: text('nif').notNull().default('999999990'),
  email: text('email').notNull().default(''),
  phone: text('phone').notNull().default(''),
  notes: text('notes'),
  active: boolean('active').notNull().default(true),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const users = eaSchema.table('users', {
  id: uuid('id').defaultRandom().primaryKey(),
  email: text('email').notNull().unique(),
  passwordHash: text('password_hash').notNull(),
  fullName: text('full_name').notNull(),
  role: userRoleEnum('role').notNull().default('INQUILINO'),
  tenantId: uuid('tenant_id').references(() => tenants.id, { onDelete: 'set null' }),
  active: boolean('active').notNull().default(true),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const units = eaSchema.table('units', {
  id: uuid('id').defaultRandom().primaryKey(),
  locationId: uuid('location_id')
    .notNull()
    .references(() => locations.id, { onDelete: 'cascade' }),
  code: text('code').notNull().unique(),
  name: text('name').notNull(),
  unitType: unitTypeEnum('unit_type').notNull().default('armazem'),
  areaM2: numeric('area_m2', { precision: 10, scale: 2 }).default('0'),
  status: unitStatusEnum('status').notNull().default('disponivel'),
  currentTenantId: uuid('current_tenant_id').references(() => tenants.id, { onDelete: 'set null' }),
  notes: text('notes'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const unitOccupancies = eaSchema.table('unit_occupancies', {
  id: uuid('id').defaultRandom().primaryKey(),
  unitId: uuid('unit_id')
    .notNull()
    .references(() => units.id, { onDelete: 'cascade' }),
  tenantId: uuid('tenant_id')
    .notNull()
    .references(() => tenants.id, { onDelete: 'cascade' }),
  startDate: date('start_date').notNull(),
  endDate: date('end_date'),
  active: boolean('active').notNull().default(true),
  notes: text('notes'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const tariffs = eaSchema.table('tariffs', {
  id: uuid('id').defaultRandom().primaryKey(),
  code: text('code').notNull().unique(),
  name: text('name').notNull(),
  utilityType: utilityTypeEnum('utility_type').notNull(),
  structure: tariffStructureEnum('structure').notNull().default('SIMPLE'),
  priceSimple: numeric('price_simple', { precision: 10, scale: 4 }).notNull().default('0'),
  priceVazio: numeric('price_vazio', { precision: 10, scale: 4 }).notNull().default('0'),
  priceForaVazio: numeric('price_fora_vazio', { precision: 10, scale: 4 }).notNull().default('0'),
  fixedFeeMonthly: numeric('fixed_fee_monthly', { precision: 10, scale: 2 }).notNull().default('0'),
  extraFeePercent: numeric('extra_fee_percent', { precision: 6, scale: 2 }).notNull().default('0'),
  vatPercent: numeric('vat_percent', { precision: 5, scale: 2 }).notNull().default('23'),
  effectiveFrom: date('effective_from').notNull(),
  active: boolean('active').notNull().default(true),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const meters = eaSchema.table('meters', {
  id: uuid('id').defaultRandom().primaryKey(),
  locationId: uuid('location_id')
    .notNull()
    .references(() => locations.id, { onDelete: 'cascade' }),
  unitId: uuid('unit_id').references(() => units.id, { onDelete: 'set null' }),
  utilityType: utilityTypeEnum('utility_type').notNull(),
  serialNumber: text('serial_number').notNull().unique(),
  label: text('label').notNull(),
  isMaster: boolean('is_master').notNull().default(false),
  tariffId: uuid('tariff_id').references(() => tariffs.id, { onDelete: 'set null' }),
  multiplier: numeric('multiplier', { precision: 10, scale: 3 }).notNull().default('1'),
  lastReadingTotal: numeric('last_reading_total', { precision: 12, scale: 3 }).notNull().default('0'),
  lastReadingVazio: numeric('last_reading_vazio', { precision: 12, scale: 3 }).notNull().default('0'),
  lastReadingForaVazio: numeric('last_reading_fora_vazio', { precision: 12, scale: 3 })
    .notNull()
    .default('0'),
  lastReadingDate: date('last_reading_date'),
  active: boolean('active').notNull().default(true),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const billingNotes = eaSchema.table('billing_notes', {
  id: uuid('id').defaultRandom().primaryKey(),
  noteNumber: text('note_number').notNull().unique(),
  unitId: uuid('unit_id')
    .notNull()
    .references(() => units.id, { onDelete: 'cascade' }),
  tenantId: uuid('tenant_id').references(() => tenants.id, { onDelete: 'set null' }),
  tenantNameSnapshot: text('tenant_name_snapshot').notNull(),
  tenantNifSnapshot: text('tenant_nif_snapshot').notNull().default('999999990'),
  unitCodeSnapshot: text('unit_code_snapshot').notNull(),
  billingPeriod: text('billing_period').notNull(),
  issueDate: date('issue_date').notNull(),
  dueDate: date('due_date').notNull(),
  subtotalNet: numeric('subtotal_net', { precision: 12, scale: 2 }).notNull().default('0'),
  totalVat: numeric('total_vat', { precision: 12, scale: 2 }).notNull().default('0'),
  totalGross: numeric('total_gross', { precision: 12, scale: 2 }).notNull().default('0'),
  paidAmount: numeric('paid_amount', { precision: 12, scale: 2 }).notNull().default('0'),
  status: noteStatusEnum('status').notNull().default('emitida'),
  lines: jsonb('lines').$type<BillingNoteLine[]>().notNull().default([]),
  notes: text('notes'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const readings = eaSchema.table('readings', {
  id: uuid('id').defaultRandom().primaryKey(),
  meterId: uuid('meter_id')
    .notNull()
    .references(() => meters.id, { onDelete: 'cascade' }),
  unitId: uuid('unit_id').references(() => units.id, { onDelete: 'set null' }),
  tenantId: uuid('tenant_id').references(() => tenants.id, { onDelete: 'set null' }),
  billingPeriod: text('billing_period').notNull(),
  readingDate: date('reading_date').notNull(),
  prevTotal: numeric('prev_total', { precision: 12, scale: 3 }).notNull().default('0'),
  currTotal: numeric('curr_total', { precision: 12, scale: 3 }).notNull().default('0'),
  prevVazio: numeric('prev_vazio', { precision: 12, scale: 3 }).notNull().default('0'),
  currVazio: numeric('curr_vazio', { precision: 12, scale: 3 }).notNull().default('0'),
  prevForaVazio: numeric('prev_fora_vazio', { precision: 12, scale: 3 }).notNull().default('0'),
  currForaVazio: numeric('curr_fora_vazio', { precision: 12, scale: 3 }).notNull().default('0'),
  consumptionTotal: numeric('consumption_total', { precision: 12, scale: 3 }).notNull().default('0'),
  consumptionVazio: numeric('consumption_vazio', { precision: 12, scale: 3 }).notNull().default('0'),
  consumptionForaVazio: numeric('consumption_fora_vazio', { precision: 12, scale: 3 })
    .notNull()
    .default('0'),
  subtotalNet: numeric('subtotal_net', { precision: 12, scale: 2 }).notNull().default('0'),
  vatAmount: numeric('vat_amount', { precision: 12, scale: 2 }).notNull().default('0'),
  totalGross: numeric('total_gross', { precision: 12, scale: 2 }).notNull().default('0'),
  source: readingSourceEnum('source').notNull().default('GESTOR'),
  status: readingStatusEnum('status').notNull().default('validada'),
  anomalyFlag: boolean('anomaly_flag').notNull().default(false),
  anomalyNote: text('anomaly_note'),
  photoDataUrl: text('photo_data_url'),
  notes: text('notes'),
  billingNoteId: uuid('billing_note_id').references(() => billingNotes.id, { onDelete: 'set null' }),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const payments = eaSchema.table('payments', {
  id: uuid('id').defaultRandom().primaryKey(),
  receiptNumber: text('receipt_number').notNull().unique(),
  billingNoteId: uuid('billing_note_id')
    .notNull()
    .references(() => billingNotes.id, { onDelete: 'cascade' }),
  unitId: uuid('unit_id')
    .notNull()
    .references(() => units.id, { onDelete: 'cascade' }),
  tenantId: uuid('tenant_id').references(() => tenants.id, { onDelete: 'set null' }),
  paymentDate: date('payment_date').notNull(),
  amount: numeric('amount', { precision: 12, scale: 2 }).notNull(),
  method: paymentMethodEnum('method').notNull().default('TRANSFERENCIA'),
  reference: text('reference'),
  notes: text('notes'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});
