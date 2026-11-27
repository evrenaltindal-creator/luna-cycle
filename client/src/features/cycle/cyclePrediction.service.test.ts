import { describe, expect, it } from "vitest";
import { calculatePrediction } from "./cyclePrediction.service";

const day = (key: string, offset = 0) => {
  const date = new Date(`${key}T12:00:00`);
  date.setDate(date.getDate() + offset);
  return date;
};
const key = (date: Date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
const starts = (intervals: number[]) => intervals.reduce<string[]>((dates, interval) => {
  dates.push(key(day(dates.at(-1) ?? "2026-01-01", interval)));
  return dates;
}, ["2026-01-01"]);
const records = (dates: string[]) => dates.map(startDate => ({ startDate }));
const afterLast = (dates: string[]) => day(dates.at(-1) ?? "2026-01-01", 1);

describe("calculatePrediction", () => {
  it("kayıt yokken tahmin göstermez, ilk başlangıçta genel bir aralık gösterir", () => {
    const referenceDate = day("2026-01-01");
    expect(calculatePrediction([], { referenceDate }).futureWindows).toEqual([]);
    const result = calculatePrediction(records(["2026-01-01"]), { referenceDate });
    expect(result.stage).toBe("initial");
    expect(result.hasPersonalizedPrediction).toBe(false);
    expect(result.confidenceKey).toBe("low");
    expect(result.futureWindows).toEqual([{ start: day("2026-01-22"), end: day("2026-02-05") }]);
    expect(result.futurePeriods).toEqual([]);
  });

  it("bir veya iki ölçülen aralıkla düşük güvenli kişisel tahmin gösterir", () => {
    for (const intervals of [[21], [21, 24]]) {
      const dates = starts(intervals);
      const result = calculatePrediction(records(dates), { referenceDate: afterLast(dates) });
      expect(result.stage).toBe("tentative");
      expect(result.hasPersonalizedPrediction).toBe(true);
      expect(result.confidenceKey).toBe("low");
      expect(result.futureWindows).toHaveLength(1);
      expect(result.futurePeriods).toEqual([]);
      expect(result.average).toBe(intervals.length === 1 ? 21 : 22.5);
    }
  });

  it("üç ölçülen döngüyle tahmin güvenini orta seviyeye çıkarır", () => {
    const dates = starts([21, 24, 22]);
    const referenceDate = afterLast(dates);
    const result = calculatePrediction(records(dates), { referenceDate });
    expect(result.stage).toBe("tentative");
    expect(result.confidenceKey).toBe("medium");
    expect(result.hasPersonalizedPrediction).toBe(true);
    expect(result.lengths).toEqual([21, 24, 22]);
    expect(result.average).toBe(22.3);
    expect(result.futureWindows).toHaveLength(1);
    expect(result.futureWindows[0].start >= referenceDate).toBe(true);
    expect(result.futureWindows[0].end > result.futureWindows[0].start).toBe(true);
    expect(result).not.toHaveProperty("estimatedOvulationWindows");
    expect(result).not.toHaveProperty("phase");
  });

  it("altı birbirine yakın döngüde aralığı daraltır fakat tek kesin gün iddia etmez", () => {
    const dates = starts([24, 24, 25, 24, 23, 24]);
    const result = calculatePrediction(records(dates), { referenceDate: afterLast(dates) });
    expect(result.stage).toBe("familiar");
    expect(result.lengths).toHaveLength(6);
    expect(result.futureWindows).toHaveLength(3);
    expect(result.futureWindows[0].start < result.futureWindows[0].end).toBe(true);
    expect(result.futureWindows[0].end < result.futureWindows[1].start).toBe(true);
  });

  it("tek uzun kayıt boşluğunu ortalamaya katmadan açıklama üretir", () => {
    const dates = starts([24, 60, 23, 25]);
    const result = calculatePrediction(records(dates), { referenceDate: afterLast(dates) });
    expect(result.lengths).toEqual([24, 23, 25]);
    expect(result.excludedGaps).toBe(1);
    expect(result.average).toBe(24);
    expect(result.stage).toBe("tentative");
    expect(result.confidenceReason).toContain("atlanmış");
  });

  it("90 günü aşan kayıtsız boşluktan sonra eski ritmi yeni kayda taşımaz", () => {
    const dates = starts([24, 25, 24, 120, 23, 24]);
    const result = calculatePrediction(records(dates), { referenceDate: afterLast(dates) });
    expect(result.resetAfterLongGap).toBe(true);
    expect(result.recordedStarts).toBe(3);
    expect(result.lengths).toEqual([23, 24]);
    expect(result.stage).toBe("tentative");
    expect(result.confidenceKey).toBe("low");
    expect(result.futureWindows).toHaveLength(1);
    expect(result.confidenceReason).toContain("yeniden öğreniyoruz");
  });

  it("bitişi bilinmeyen kayıttan adet süresi uydurmaz", () => {
    const dates = starts([28, 28, 28]);
    const result = calculatePrediction(records(dates), { referenceDate: afterLast(dates) });
    expect(result.hasPersonalizedPrediction).toBe(true);
    expect(result.periodLengths).toEqual([]);
    expect(result.hasPeriodDurationEstimate).toBe(false);
    expect(result.futurePeriods).toEqual([]);
  });

  it("üç gerçek bitişten sonra adet süresini ayrı hesaplar", () => {
    const dates = starts([28, 29, 27]);
    const durations = [5, 6, 4, 5];
    const result = calculatePrediction(dates.map((startDate, index) => ({
      startDate,
      endDate: key(day(startDate, durations[index] - 1)),
    })), { referenceDate: day(dates.at(-1) ?? "2026-01-01", 10) });
    expect(result.periodLengths).toEqual(durations);
    expect(result.averagePeriodLength).toBe(5);
    expect(result.hasPeriodDurationEstimate).toBe(true);
    expect(result.futurePeriods).toHaveLength(1);
  });

  it("yaklaşık aralık geçince kayıt olmadan sonraki ayı tahmin etmez", () => {
    const dates = starts([28, 28, 28]);
    const expectedCenter = day(dates.at(-1) ?? "2026-01-01", 28);
    const result = calculatePrediction(records(dates), { referenceDate: day(key(expectedCenter), 5) });
    expect(result.stage).toBe("stale");
    expect(result.hasPersonalizedPrediction).toBe(false);
    expect(result.futureWindows).toEqual([]);
  });

  it("eski başlangıçlardan bugüne otomatik yeni tarih taşımayı durdurur", () => {
    const dates = starts([28, 28, 28]);
    const result = calculatePrediction(records(dates), { referenceDate: day("2026-09-27") });
    expect(result.stage).toBe("stale");
    expect(result.hasPersonalizedPrediction).toBe(false);
    expect(result.futureWindows).toEqual([]);
  });

  it("ölçülen aralık silinince kalan başlangıçtan genel tahmine döner", () => {
    const dates = starts([21]);
    const before = calculatePrediction(records(dates), { referenceDate: afterLast(dates) });
    const after = calculatePrediction(records(dates.slice(0, -1)), { referenceDate: afterLast(dates) });
    expect(before.hasPersonalizedPrediction).toBe(true);
    expect(after.hasPersonalizedPrediction).toBe(false);
    expect(after.stage).toBe("initial");
    expect(after.futureWindows).toHaveLength(1);
  });

  it("kullanıcı tercihi tek kayıtla kişisel tahmin sayılmaz", () => {
    const result = calculatePrediction([{ startDate: "2026-09-01" }], {
      referenceDate: day("2026-09-05"), fallbackCycleLength: 32, fallbackPeriodLength: 4,
    });
    expect(result.average).toBe(32);
    expect(result.hasPersonalizedPrediction).toBe(false);
    expect(result.futureWindows).toEqual([{ start: day("2026-09-22"), end: day("2026-10-10") }]);
  });

  it("tek eski kayıttan süresi dolan tahmini ileri taşımaz", () => {
    const input = records(["2026-01-01"]);
    const lastDay = calculatePrediction(input, { referenceDate: day("2026-02-05") });
    expect(lastDay.futureWindows).toEqual([{ start: day("2026-02-05"), end: day("2026-02-05") }]);
    const expired = calculatePrediction(input, { referenceDate: day("2026-02-06") });
    expect(expired.stage).toBe("stale");
    expect(expired.futureWindows).toEqual([]);
  });
});
