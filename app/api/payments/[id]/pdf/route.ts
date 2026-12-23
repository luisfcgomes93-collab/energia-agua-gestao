import { eq } from 'drizzle-orm';
import { NextResponse } from 'next/server';
import { getDb, payments, billingNotes, settings } from '@/src/db';
import { requireAuth } from '@/src/lib/auth';
import { generateReceiptPdf } from '@/src/services/pdf';

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = requireAuth(request);
  if (!auth.ok) return auth.response;

  try {
    const { id } = await context.params;
    const db = getDb();
    const [pay] = await db.select().from(payments).where(eq(payments.id, id)).limit(1);
    if (!pay) return NextResponse.json({ error: 'Recibo não encontrado.' }, { status: 404 });

    if (auth.session.role === 'INQUILINO' && pay.tenantId !== auth.session.tenantId) {
      return NextResponse.json({ error: 'Sem permissão para este recibo.' }, { status: 403 });
    }

    const [[note], [cfg]] = await Promise.all([
      db.select().from(billingNotes).where(eq(billingNotes.id, pay.billingNoteId)).limit(1),
      db.select().from(settings).limit(1),
    ]);

    const pdf = await generateReceiptPdf({
      companyName: cfg?.companyName || 'Gestão de Consumos',
      companyNif: cfg?.nif || '999999990',
      companyAddress: cfg?.address || '',
      receiptNumber: pay.receiptNumber,
      noteNumber: note?.noteNumber || '—',
      unitCode: note?.unitCodeSnapshot || '—',
      tenantName: note?.tenantNameSnapshot || '—',
      tenantNif: note?.tenantNifSnapshot || '999999990',
      paymentDate: pay.paymentDate,
      method: pay.method,
      amount: pay.amount,
      reference: pay.reference,
    });

    const filename = pay.receiptNumber.replace(/[^a-zA-Z0-9-_]/g, '_');
    return new NextResponse(new Uint8Array(pdf), {
      status: 200,
      headers: {
        'Content-Type': 'application/pdf',
        'Content-Disposition': `inline; filename="${filename}.pdf"`,
        'Cache-Control': 'no-store',
      },
    });
  } catch (err) {
    console.error('[GET /api/payments/[id]/pdf]', err);
    return NextResponse.json({ error: 'Erro ao gerar PDF do recibo.' }, { status: 500 });
  }
}
