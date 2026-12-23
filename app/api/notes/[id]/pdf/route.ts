import { eq } from 'drizzle-orm';
import { NextResponse } from 'next/server';
import { getDb, billingNotes, units, settings } from '@/src/db';
import { requireAuth } from '@/src/lib/auth';
import { generateBillingNotePdf } from '@/src/services/pdf';

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = requireAuth(request);
  if (!auth.ok) return auth.response;

  try {
    const { id } = await context.params;
    const db = getDb();
    const [note] = await db.select().from(billingNotes).where(eq(billingNotes.id, id)).limit(1);
    if (!note) return NextResponse.json({ error: 'Nota de cobrança não encontrada.' }, { status: 404 });

    if (auth.session.role === 'INQUILINO' && note.tenantId !== auth.session.tenantId) {
      return NextResponse.json({ error: 'Sem permissão para este documento.' }, { status: 403 });
    }

    const [[unit], [cfg]] = await Promise.all([
      db.select().from(units).where(eq(units.id, note.unitId)).limit(1),
      db.select().from(settings).limit(1),
    ]);

    const pdf = await generateBillingNotePdf({
      companyName: cfg?.companyName || 'Gestão de Consumos',
      companyNif: cfg?.nif || '999999990',
      companyAddress: cfg?.address || '',
      companyIban: cfg?.iban || '',
      companyPhone: cfg?.phone || '',
      companyEmail: cfg?.email || '',
      noteNumber: note.noteNumber,
      billingPeriod: note.billingPeriod,
      issueDate: note.issueDate,
      dueDate: note.dueDate,
      status: note.status,
      unitCode: note.unitCodeSnapshot,
      unitName: unit?.name || note.unitCodeSnapshot,
      tenantName: note.tenantNameSnapshot,
      tenantNif: note.tenantNifSnapshot,
      subtotalNet: note.subtotalNet,
      totalVat: note.totalVat,
      totalGross: note.totalGross,
      paidAmount: note.paidAmount,
      lines: note.lines || [],
      notes: note.notes,
    });

    const filename = note.noteNumber.replace(/[^a-zA-Z0-9-_]/g, '_');
    return new NextResponse(new Uint8Array(pdf), {
      status: 200,
      headers: {
        'Content-Type': 'application/pdf',
        'Content-Disposition': `inline; filename="${filename}.pdf"`,
        'Cache-Control': 'no-store',
      },
    });
  } catch (err) {
    console.error('[GET /api/notes/[id]/pdf]', err);
    return NextResponse.json({ error: 'Erro ao gerar PDF.' }, { status: 500 });
  }
}
