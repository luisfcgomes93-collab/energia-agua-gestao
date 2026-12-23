import { num, round2, round3 } from '@/src/lib/format';
import type { tariffs, meters } from '@/src/db/schema';

type TariffRow = typeof tariffs.$inferSelect;
type MeterRow = typeof meters.$inferSelect;

export interface ReadingCalculationInput {
  meter: MeterRow;
  tariff: TariffRow | null;
  currTotal?: number | string | null;
  currVazio?: number | string | null;
  currForaVazio?: number | string | null;
  allowReset?: boolean;
  recentConsumptions?: number[];
}

export interface ReadingCalculationResult {
  prevTotal: number;
  currTotal: number;
  prevVazio: number;
  currVazio: number;
  prevForaVazio: number;
  currForaVazio: number;
  consumptionTotal: number;
  consumptionVazio: number;
  consumptionForaVazio: number;
  subtotalNet: number;
  vatAmount: number;
  totalGross: number;
  anomalyFlag: boolean;
  anomalyNote: string | null;
  unitLabel: string;
}

export function calculateReading(input: ReadingCalculationInput): ReadingCalculationResult {
  const { meter, tariff, allowReset = false, recentConsumptions = [] } = input;
  const mult = num(meter.multiplier, 1);
  const structure = tariff?.structure ?? 'SIMPLE';
  const unitLabel = meter.utilityType === 'WATER' ? 'm³' : 'kWh';

  const prevTotal = num(meter.lastReadingTotal, 0);
  const prevVazio = num(meter.lastReadingVazio, 0);
  const prevForaVazio = num(meter.lastReadingForaVazio, 0);

  let currTotal = prevTotal;
  let currVazio = prevVazio;
  let currForaVazio = prevForaVazio;
  let consumptionTotal = 0;
  let consumptionVazio = 0;
  let consumptionForaVazio = 0;

  if (structure === 'BI_HORARIA' && meter.utilityType === 'ELECTRICITY') {
    currVazio = num(input.currVazio, prevVazio);
    currForaVazio = num(input.currForaVazio, prevForaVazio);
    if (!allowReset && (currVazio < prevVazio || currForaVazio < prevForaVazio)) {
      throw new Error(
        `Leitura inferior à anterior (Vazio anterior: ${prevVazio}, Fora Vazio anterior: ${prevForaVazio}). Ative "Reset/Troca de contador" se o contador foi substituído.`
      );
    }
    consumptionVazio = round3(Math.max(0, currVazio - prevVazio) * mult);
    consumptionForaVazio = round3(Math.max(0, currForaVazio - prevForaVazio) * mult);
    consumptionTotal = round3(consumptionVazio + consumptionForaVazio);
    currTotal = round3(currVazio + currForaVazio);
  } else {
    currTotal = num(input.currTotal, prevTotal);
    if (!allowReset && currTotal < prevTotal) {
      throw new Error(
        `Leitura atual (${currTotal}) inferior à leitura anterior (${prevTotal} ${unitLabel}). Ative "Reset/Troca de contador" se o contador foi substituído.`
      );
    }
    consumptionTotal = round3(Math.max(0, currTotal - prevTotal) * mult);
  }

  let variableNet = 0;
  if (tariff) {
    if (structure === 'BI_HORARIA' && meter.utilityType === 'ELECTRICITY') {
      variableNet =
        consumptionVazio * num(tariff.priceVazio) +
        consumptionForaVazio * num(tariff.priceForaVazio);
    } else {
      variableNet = consumptionTotal * num(tariff.priceSimple);
    }
    const extraPct = num(tariff.extraFeePercent, 0);
    if (extraPct > 0) {
      variableNet += variableNet * (extraPct / 100);
    }
  }

  const fixedFee = tariff ? num(tariff.fixedFeeMonthly, 0) : 0;
  const subtotalNet = round2(variableNet + fixedFee);
  const vatPct = tariff ? num(tariff.vatPercent, meter.utilityType === 'WATER' ? 6 : 23) : 23;
  const vatAmount = round2(subtotalNet * (vatPct / 100));
  const totalGross = round2(subtotalNet + vatAmount);

  // Deteção de anomalia face à média das últimas 3 leituras
  let anomalyFlag = false;
  let anomalyNote: string | null = null;
  const validHistory = recentConsumptions.filter((c) => c > 0);
  if (validHistory.length >= 2 && consumptionTotal > 0) {
    const avg = validHistory.reduce((a, b) => a + b, 0) / validHistory.length;
    if (avg > 0) {
      const diffPct = ((consumptionTotal - avg) / avg) * 100;
      if (Math.abs(diffPct) >= 50) {
        anomalyFlag = true;
        const sign = diffPct > 0 ? '+' : '';
        anomalyNote = `Desvio de ${sign}${diffPct.toFixed(0)}% face à média anterior (${avg.toFixed(1)} ${unitLabel}).`;
      }
    }
  }

  return {
    prevTotal,
    currTotal,
    prevVazio,
    currVazio,
    prevForaVazio,
    currForaVazio,
    consumptionTotal,
    consumptionVazio,
    consumptionForaVazio,
    subtotalNet,
    vatAmount,
    totalGross,
    anomalyFlag,
    anomalyNote,
    unitLabel,
  };
}
