export interface AnomalyAssessment {
  status: 'insufficient_data' | 'normal' | 'elevated';
  currentKwh: number;
  baselineAverageKwh: number | null;
  percentChange: number | null;
  thresholdPct: number;
  sampleCount: number;
  explanation: string;
}

/**
 * Transparent baseline comparison anomaly detector (PRD 7.13 & BR-18).
 * Never claims electrical fault, theft, or installation damage.
 */
export function detectUsageAnomaly(
  currentKwh: number,
  previousPeriodsKwh: number[],
  thresholdPct = 25
): AnomalyAssessment {
  const validPrev = previousPeriodsKwh.filter((v) => Number.isFinite(v) && v > 0);
  if (validPrev.length < 2) {
    return {
      status: 'insufficient_data',
      currentKwh,
      baselineAverageKwh: null,
      percentChange: null,
      thresholdPct,
      sampleCount: validPrev.length,
      explanation:
        'Belum cukup data pembanding. Dibutuhkan minimal 2 periode pencatatan sebelumnya pada rumah yang sama untuk membentuk baseline.',
    };
  }

  const avg = validPrev.reduce((sum, v) => sum + v, 0) / validPrev.length;
  const roundedAvg = Math.round(avg * 100) / 100;
  const pctChange = Math.round(((currentKwh - avg) / avg) * 1000) / 10;

  if (pctChange >= thresholdPct) {
    return {
      status: 'elevated',
      currentKwh,
      baselineAverageKwh: roundedAvg,
      percentChange: pctChange,
      thresholdPct,
      sampleCount: validPrev.length,
      explanation: `Pemakaian periode terbaru (${currentKwh.toLocaleString('id-ID')} kWh) meningkat ${pctChange}% dibandingkan rata-rata ${validPrev.length} periode sebelumnya (${roundedAvg.toLocaleString('id-ID')} kWh), melewati ambang ${thresholdPct}%. Indikator ini bersifat informasional untuk meninjau pola pemakaian perangkat atau durasi periode catat, bukan diagnosis gangguan instalasi listrik.`,
    };
  }

  return {
    status: 'normal',
    currentKwh,
    baselineAverageKwh: roundedAvg,
    percentChange: pctChange,
    thresholdPct,
    sampleCount: validPrev.length,
    explanation: `Pemakaian (${currentKwh.toLocaleString('id-ID')} kWh) berada dalam rentang wajar terhadap rata-rata ${validPrev.length} periode sebelumnya (${roundedAvg.toLocaleString('id-ID')} kWh; selisih ${pctChange > 0 ? '+' : ''}${pctChange}%).`,
  };
}
