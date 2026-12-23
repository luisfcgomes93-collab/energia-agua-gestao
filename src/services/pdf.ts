import PDFDocument from 'pdfkit';
import type { BillingNoteLine } from '@/src/db/schema';
import { formatCurrency, formatDatePT, formatNumber } from '@/src/lib/format';

export interface NotePdfData {
  companyName: string;
  companyNif: string;
  companyAddress: string;
  companyIban: string;
  companyPhone: string;
  companyEmail: string;
  noteNumber: string;
  billingPeriod: string;
  issueDate: string;
  dueDate: string;
  status: string;
  unitCode: string;
  unitName: string;
  tenantName: string;
  tenantNif: string;
  subtotalNet: string | number;
  totalVat: string | number;
  totalGross: string | number;
  paidAmount: string | number;
  lines: BillingNoteLine[];
  notes?: string | null;
}

export function generateBillingNotePdf(data: NotePdfData): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: 'A4', margin: 45 });
    const chunks: Buffer[] = [];
    doc.on('data', (c: Buffer) => chunks.push(c));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    // Cabeçalho
    doc.fillColor('#0f172a').font('Helvetica-Bold').fontSize(17).text(data.companyName, 45, 45);
    doc
      .fillColor('#475569')
      .font('Helvetica')
      .fontSize(9)
      .text(`NIF: ${data.companyNif}`, 45, 67)
      .text(data.companyAddress || 'Portugal', 45, 80, { width: 260 });
    if (data.companyEmail || data.companyPhone) {
      doc.text([data.companyPhone, data.companyEmail].filter(Boolean).join(' · '), 45, 104);
    }

    // Caixa do Documento à direita
    doc
      .roundedRect(355, 42, 195, 76, 6)
      .fillAndStroke('#f8fafc', '#cbd5e1');
    doc
      .fillColor('#0369a1')
      .font('Helvetica-Bold')
      .fontSize(9)
      .text('NOTA DE COBRANÇA — CONSUMOS', 367, 52);
    doc.fillColor('#0f172a').font('Helvetica-Bold').fontSize(14).text(data.noteNumber, 367, 66);
    doc
      .fillColor('#475569')
      .font('Helvetica')
      .fontSize(8.5)
      .text(`Período: ${data.billingPeriod}  |  Emissão: ${formatDatePT(data.issueDate)}`, 367, 86)
      .text(`Vencimento: ${formatDatePT(data.dueDate)}  |  Estado: ${data.status.toUpperCase()}`, 367, 99);

    // Caixa do Inquilino / Unidade
    doc.roundedRect(45, 132, 505, 56, 6).fillAndStroke('#f1f5f9', '#e2e8f0');
    doc.fillColor('#64748b').font('Helvetica-Bold').fontSize(8).text('DESTINATÁRIO / UNIDADE', 58, 141);
    doc
      .fillColor('#0f172a')
      .font('Helvetica-Bold')
      .fontSize(11)
      .text(data.tenantName, 58, 154);
    doc
      .fillColor('#334155')
      .font('Helvetica')
      .fontSize(9)
      .text(`NIF: ${data.tenantNif}`, 58, 170);

    doc
      .fillColor('#0f172a')
      .font('Helvetica-Bold')
      .fontSize(10)
      .text(`Unidade: ${data.unitCode}`, 330, 154);
    doc
      .fillColor('#475569')
      .font('Helvetica')
      .fontSize(9)
      .text(data.unitName, 330, 170, { width: 205 });

    // Tabela de Consumos
    let y = 208;
    doc.rect(45, y, 505, 22).fill('#0f172a');
    doc.fillColor('#ffffff').font('Helvetica-Bold').fontSize(8.5);
    doc.text('Descrição & Contagens', 53, y + 7);
    doc.text('Consumo', 295, y + 7, { width: 65, align: 'right' });
    doc.text('Preço Unit.', 365, y + 7, { width: 60, align: 'right' });
    doc.text('IVA', 430, y + 7, { width: 35, align: 'right' });
    doc.text('Total c/ IVA', 470, y + 7, { width: 72, align: 'right' });
    y += 26;

    for (const line of data.lines) {
      if (y > 680) {
        doc.addPage();
        y = 50;
      }
      doc.fillColor('#0f172a').font('Helvetica-Bold').fontSize(9).text(line.description, 53, y, { width: 238 });
      let rowHeight = 16;
      if (line.detailText) {
        doc.fillColor('#64748b').font('Helvetica').fontSize(7.8).text(line.detailText, 53, y + 12, { width: 238 });
        rowHeight = 28;
      }
      doc
        .fillColor('#0f172a')
        .font('Helvetica')
        .fontSize(8.5)
        .text(`${formatNumber(line.quantity, 2)} ${line.unitLabel}`, 295, y, { width: 65, align: 'right' })
        .text(`${formatNumber(line.unitPriceNet, 4)} €`, 365, y, { width: 60, align: 'right' })
        .text(`${formatNumber(line.vatPercent, 0)}%`, 430, y, { width: 35, align: 'right' });
      doc
        .font('Helvetica-Bold')
        .text(formatCurrency(line.totalGross), 470, y, { width: 72, align: 'right' });

      y += rowHeight;
      doc.moveTo(45, y).lineTo(550, y).strokeColor('#e2e8f0').lineWidth(0.5).stroke();
      y += 6;
    }

    // Totais
    y += 10;
    const remaining = Math.max(0, Number(data.totalGross) - Number(data.paidAmount));
    doc.roundedRect(330, y, 220, 86, 6).fillAndStroke('#f8fafc', '#cbd5e1');
    doc.fillColor('#475569').font('Helvetica').fontSize(9);
    doc.text('Subtotal Líquido:', 342, y + 10);
    doc.text(formatCurrency(data.subtotalNet), 455, y + 10, { width: 85, align: 'right' });
    doc.text('Total IVA:', 342, y + 25);
    doc.text(formatCurrency(data.totalVat), 455, y + 25, { width: 85, align: 'right' });
    doc.moveTo(342, y + 40).lineTo(540, y + 40).strokeColor('#cbd5e1').stroke();
    doc.fillColor('#0f172a').font('Helvetica-Bold').fontSize(11);
    doc.text('TOTAL A PAGAR:', 342, y + 47);
    doc.text(formatCurrency(data.totalGross), 450, y + 47, { width: 90, align: 'right' });
    doc.fillColor('#0369a1').font('Helvetica').fontSize(8.5);
    doc.text(`Pago: ${formatCurrency(data.paidAmount)}  ·  Em falta: ${formatCurrency(remaining)}`, 342, y + 67);

    // Dados para Pagamento à esquerda
    if (data.companyIban) {
      doc.roundedRect(45, y, 270, 86, 6).fillAndStroke('#ecfeff', '#a5f3fc');
      doc.fillColor('#0e7490').font('Helvetica-Bold').fontSize(9).text('DADOS PARA PAGAMENTO', 57, y + 11);
      doc.fillColor('#0f172a').font('Helvetica').fontSize(8.5);
      doc.text(`IBAN: ${data.companyIban}`, 57, y + 28, { width: 245 });
      doc.text(`Referência: ${data.noteNumber} (${data.unitCode})`, 57, y + 44, { width: 245 });
      doc.fillColor('#475569').fontSize(8).text(`Prazo de pagamento: até ${formatDatePT(data.dueDate)}`, 57, y + 64);
    }

    if (data.notes) {
      y += 102;
      doc.fillColor('#475569').font('Helvetica').fontSize(8.5).text(`Observações: ${data.notes}`, 45, y, { width: 505 });
    }

    doc
      .fillColor('#94a3b8')
      .font('Helvetica')
      .fontSize(7.5)
      .text(
        'Documento de aviso e liquidação interna de consumos de eletricidade e água — Consumos & Contadores.',
        45,
        785,
        { align: 'center', width: 505 }
      );

    doc.end();
  });
}

export interface ReceiptPdfData {
  companyName: string;
  companyNif: string;
  companyAddress: string;
  receiptNumber: string;
  noteNumber: string;
  unitCode: string;
  tenantName: string;
  tenantNif: string;
  paymentDate: string;
  method: string;
  amount: string | number;
  reference?: string | null;
}

export function generateReceiptPdf(data: ReceiptPdfData): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: 'A4', margin: 45 });
    const chunks: Buffer[] = [];
    doc.on('data', (c: Buffer) => chunks.push(c));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    doc.fillColor('#0f172a').font('Helvetica-Bold').fontSize(17).text(data.companyName, 45, 45);
    doc.fillColor('#475569').font('Helvetica').fontSize(9).text(`NIF: ${data.companyNif} · ${data.companyAddress}`, 45, 67);

    doc.roundedRect(45, 100, 505, 46, 6).fill('#047857');
    doc.fillColor('#ffffff').font('Helvetica-Bold').fontSize(14).text(`RECIBO DE PAGAMENTO ${data.receiptNumber}`, 60, 115);

    doc.roundedRect(45, 165, 505, 140, 6).fillAndStroke('#f8fafc', '#cbd5e1');
    doc.fillColor('#0f172a').font('Helvetica').fontSize(10);
    doc.text(`Recebemos de: ${data.tenantName} (NIF ${data.tenantNif})`, 60, 182);
    doc.text(`Unidade: ${data.unitCode}   |   Referente à Nota de Cobrança: ${data.noteNumber}`, 60, 202);
    doc.text(`Data do Pagamento: ${formatDatePT(data.paymentDate)}   |   Meio: ${data.method}`, 60, 222);
    if (data.reference) {
      doc.text(`Referência Bancária: ${data.reference}`, 60, 242);
    }
    doc.font('Helvetica-Bold').fontSize(15).fillColor('#047857').text(`Valor Recebido: ${formatCurrency(data.amount)}`, 60, 270);

    doc
      .fillColor('#94a3b8')
      .font('Helvetica')
      .fontSize(8)
      .text('Comprovativo de recebimento emitido pelo sistema Consumos & Contadores.', 45, 780, {
        align: 'center',
        width: 505,
      });

    doc.end();
  });
}
