// Style: Sessiz Ay Takvimi — asymmetric dashboard, bone canvas, sage ink, lemon moments.
import { useEffect, useMemo, useRef, useState } from "react";
import {
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Cloud,
  Droplets,
  Flower2,
  Home as HomeIcon,
  LockKeyhole,
  MoreHorizontal,
  Plus,
  Settings,
  Sparkles,
  Sun,
  Trash2,
  TrendingUp,
} from "lucide-react";
import { toast } from "sonner";
import {
  clearAllData,
  deleteDailyLog,
  exportBackup,
  getDailyLogs,
  getPeriodRecords,
  getPreferences,
  importBackup,
  saveDailyLog,
  savePeriodRecords,
  savePreferences,
  validateBackup,
} from "../features/cycle/cycle.storage";
import type { DailyLog } from "../features/symptoms/symptom.types";
import { energyOptions, flowOptions, labelFor, moodOptions } from "../features/symptoms/symptom.catalog";
import { calculatePrediction } from "../features/cycle/cyclePrediction.service";
import { PRIVACY_POLICY_URL, TERMS_VERSION, termsSections } from "../features/legal/terms";
import { periodLength, validatePeriodRange } from "../features/cycle/periodRecord.validation";
import { DailyCheckin as RichDailyCheckin } from "../features/symptoms/DailyCheckin";
import { PreferenceControls } from "../features/preferences/PreferenceControls";
import { PeriodGuide, PeriodGuideEntry } from "../features/education/PeriodGuide";
import { ThemeSelector } from "../features/preferences/ThemeSelector";
import { ConfirmDialog } from "../components/ConfirmDialog";
import {
  buildPersonalInsights,
  mostFrequentSymptoms,
} from "../features/insights/personalInsights.service";
import { isNativePlatform } from "../platform/platform";
import { useNativeLifecycle } from "../platform/useNativeLifecycle";
import {
  checkBiometricAvailability,
  enableBiometricLock,
} from "../features/security/biometric.service";
import {
  getNotificationPermission,
  requestNotificationPermission,
  syncCycleReminder,
  syncWeeklyCheckIn,
} from "../features/notifications/notification.service";
import {
  exportNativeBackup,
  importNativeBackup,
} from "../features/backup/nativeBackup.service";
import {
  addDays as addLocalDays,
  parseLocalDate,
  toLocalDateKey,
} from "../utils/date";
import { formatLocalizedDate, getLanguage, localizedMonth, localizedWeekdays, msg, t } from "../i18n";
import { LanguageSelector } from "../i18n/LanguageSelector";

type Tab = "home" | "calendar" | "history" | "insights" | "settings" | "guide";
type RecordItem = {
  id: number;
  date: string;
  endDate?: string | null;
  length: number;
};

const initialRecords: RecordItem[] = [];

const monthNames = () => Array.from({ length: 12 }, (_, month) => localizedMonth(new Date(2024, month, 1)));
const weekdayNames = () => localizedWeekdays();

function parseDate(value: string) {
  return parseLocalDate(value);
}
function iso(date: Date) {
  return toLocalDateKey(date);
}
function pretty(date: Date, withYear = true) {
  return formatLocalizedDate(date, withYear);
}
function addDays(date: Date, days: number) {
  return addLocalDays(date, days);
}
function startOfToday() {
  const d = new Date();
  return new Date(d.getFullYear(), d.getMonth(), d.getDate(), 12);
}
function actualPeriodDays(records: RecordItem[]) {
  const todayKey = iso(startOfToday());
  return new Set(records.flatMap(record =>
    Array.from({ length: Math.max(1, Math.min(record.length, 14)) }, (_, index) =>
      iso(addDays(parseDate(record.date), index))
    ).filter(day => day <= todayKey)
  ));
}
function greeting() {
  const hour = new Date().getHours();
  return t(hour < 12 ? "Günaydın" : hour < 18 ? "İyi günler" : "İyi akşamlar");
}

const prediction = (records: RecordItem[]) => {
  const preferences = getPreferences();
  return calculatePrediction(records.map(record => ({ date: record.date, endDate: record.endDate, length: record.length })), {
    fallbackCycleLength: preferences.averageCycleLength,
    fallbackPeriodLength: preferences.averagePeriodLength,
  });
};

function Logo() {
  return (
    <div className="brand-mark" aria-label="Luna Cycle">
      <img className="brand-icon" src="/luna-icon-192.png" alt="" />
      <span className="brand-word">
        <b>Luna</b>
        <small>{t("CYCLE")}</small>
      </span>
    </div>
  );
}

function Nav({
  active,
  setActive,
}: {
  active: Tab;
  setActive: (tab: Tab) => void;
}) {
  const items: [Tab, string, typeof HomeIcon][] = [
    ["home", "Ana sayfa", HomeIcon],
    ["calendar", "Takvim", CalendarDays],
    ["history", "Geçmiş", TrendingUp],
    ["insights", "İçgörüler", Sparkles],
    ["settings", "Ayarlar", Settings],
  ];
  return (
    <nav className="side-nav">
      <div className="nav-brand">
        <Logo />
      </div>
      <div className="nav-links">
        {items.map(([id, label, Icon]) => (
          <button
            key={id}
            className={`nav-item ${active === id ? "active" : ""}`}
            onClick={() => setActive(id)}
          >
            <Icon size={18} strokeWidth={1.8} />
            <span>{t(label)}</span>
            {active === id && <i />}
          </button>
        ))}
      </div>
      <div className="privacy-mini">
        <LockKeyhole size={16} />
        <span>{t("Verilerin cihazında")}</span>
        <ChevronRight size={14} />
      </div>
    </nav>
  );
}

function Onboarding({
  onDone,
}: {
  onDone: (setup?: { startDate: string }) => void;
}) {
  const [step, setStep] = useState(0);
  const [startDate, setStartDate] = useState(iso(startOfToday()));
  const slides = [
    {
      title: "Döngünü takip et",
      text: "Adet dönemlerini kaydet ve yaklaşan dönemini tahmini olarak görüntüle.",
      icon: CalendarDays,
    },
    {
      title: "Verilerin sana ait",
      text: "Döngü ve sağlık bilgilerin cihazında saklanır. Bu bilgiler sunucularımıza gönderilmez.",
      icon: LockKeyhole,
    },
    {
      title: "Tahminler kesin değildir",
      text: "Adet döngüsü kişiden kişiye ve aydan aya değişebilir. Gösterilen tarihler yalnızca tahmindir.",
      icon: Flower2,
    },
  ];
  if (step === 3)
    return (
      <div className="onboarding-screen setup-screen">
        <div className="onboarding-orbit">
          <CalendarDays size={30} strokeWidth={1.3} />
        </div>
        <span className="eyebrow">{t("LUNA CYCLE / KURULUM")}</span>
        <h2>
          {t("Ritmini")}
          <br />
          <em>{t("buradan başlat.")}</em>
        </h2>
        <p>
          {t("Bildiğin son adet başlangıcını ekle. Bitiş tarihini ve geçmiş başlangıçları sonra da girebilirsin; kişisel tahmin için birkaç döngüye zaman tanıyacağız.")}
        </p>
        <div className="setup-fields">
          <label>
            {t("Son adet başlangıcı")}
            <input
              type="date"
              max={iso(startOfToday())}
              value={startDate}
              onChange={event => setStartDate(event.target.value)}
            />
          </label>
        </div>
        <button
          className="secondary-button"
          onClick={() => {
            if (validatePeriodRange(startDate, null, [])) { toast.error(t("Geçerli bir geçmiş başlangıç tarihi seç.")); return; }
            onDone({ startDate });
          }}
        >
          {t("Takibi başlat")} <ChevronRight size={16} />
        </button>
      </div>
    );
  const current = slides[step];
  return (
    <div className="onboarding-screen">
      <div className="onboarding-orbit">
        <current.icon size={30} strokeWidth={1.3} />
      </div>
      <span className="eyebrow">{t("LUNA CYCLE / 0")}{step + 1}</span>
      <h2>{t(current.title)}</h2>
      <p>{t(current.text)}</p>
      <div className="onboarding-dots">
        {slides.map((_, index) => (
          <span className={index === step ? "active" : ""} key={index} />
        ))}
      </div>
      <button
        className="secondary-button"
        onClick={() => {
          if (step < 2) setStep(step + 1);
          else setStep(3);
        }}
      >
        {t(step === 2 ? "Başla" : "Devam et")}
        <ChevronRight size={16} />
      </button>
    </div>
  );
}

function Header({ active, onAdd }: { active: Tab; onAdd: () => void }) {
  return (
    <header className="topbar">
      <div>
        <p className="eyebrow">
          {t("LUNA /")} {t(active === "home" ? "BUGÜN" : active === "calendar" ? "TAKVİM" : active === "history" ? "GEÇMİŞ" : active === "insights" ? "İÇGÖRÜLER" : "AYARLAR")}
        </p>
        <h1>
          {active === "home"
            ? greeting()
            : active === "calendar"
              ? t("Takvim")
              : active === "history"
                ? t("Geçmiş kayıtların")
                : active === "insights"
                  ? t("İçgörüler")
                  : t("Ayarlar")}
        </h1>
      </div>
      <div className="top-actions">
        <button className="secondary-button" onClick={onAdd}>
          <Plus size={17} /> {t("Adet başladı")}
        </button>
      </div>
    </header>
  );
}

function HomeView({
  records,
  setActive,
}: {
  records: RecordItem[];
  setActive: (tab: Tab) => void;
}) {
  const [checkinRequest, setCheckinRequest] = useState(0);
  const openDailyCheckin = () => setCheckinRequest(value => value + 1);
  const p = prediction(records);
  const nextWindow = p.futureWindows[0];
  return (
    <div className="home-view">
      <section className="hero-card">
        <div className="hero-copy">
          <span className="tiny-label">{t(nextWindow ? "YAKLAŞIK BAŞLANGIÇ ARALIĞI" : "DÖNGÜNÜ TANIMAYA BAŞLIYORUZ")}</span>
          {nextWindow ? (
            <h2 className="hero-window">{pretty(nextWindow.start, false)} – {pretty(nextWindow.end, false)}</h2>
          ) : (
            <h2 className="hero-learning-title">{t(p.stage === "stale" ? "Yeni bir kayıtla devam." : "Zamanla netleşir.")}</h2>
          )}
          <p className="hero-guidance">{t(p.confidenceReason)}</p>
          {nextWindow && p.confidenceKey === "low" && <p className="muted-note">{t("Tahmin güveni düşük")}</p>}
          {!p.hasPersonalizedPrediction && (
            <button className="hero-history-link" onClick={() => setActive("history")}>
              {t("Geçmiş başlangıçları ekle")} <ChevronRight size={16} />
            </button>
          )}
        </div>
        <div className="hero-art">
          <img className="rose-disc" src="/luna-icon-512.png" alt="" />
          <p>
            {t("kesinlik değil,")}
            <br />
            <em>{t("hazırlık.")}</em>
          </p>
        </div>
      </section>
      <section className="dashboard-grid">
        <div className="surface today-card">
          <div className="section-top">
            <div>
              <span className="tiny-label">{t("BUGÜNÜN NOTU")}</span>
              <h3>{t("Ritmini dinle.")}</h3>
            </div>
            <button className="more-button" aria-label={t("Günlük kaydı aç")} onClick={openDailyCheckin}>
              <MoreHorizontal size={19} />
            </button>
          </div>
          <p>
            {t("Takvimine küçük bir not bırakmak, bedenindeki değişimleri fark\n            etmenin nazik bir yolu olabilir.")}
          </p>
          <button className="text-link" onClick={openDailyCheckin}>
            {t("Bugünü kaydet")} <ChevronRight size={16} />
          </button>
        </div>
        <div className="surface stats-card">
          <div className="section-top">
            <div>
              <span className="tiny-label">{t("DÖNGÜ ÖZETİ")}</span>
              <h3>{t("Son kayıtların")}</h3>
            </div>
            <TrendingUp size={20} className="sage-icon" />
          </div>
          <div className="stat-row">
            <div>
              <strong>{p.hasPersonalizedPrediction ? p.average : "—"}</strong>
              <span>{t(p.hasPersonalizedPrediction ? "yaklaşık döngü günü" : "ortalama için erken")}</span>
            </div>
            <div>
              <strong>{p.hasPeriodDurationEstimate ? p.averagePeriodLength : "—"}</strong>
              <span>{t(p.hasPeriodDurationEstimate ? "ortalama adet günü" : "bitiş kaydı bekleniyor")}</span>
            </div>
            <div>
              <strong>{p.lengths.length}</strong>
              <span>{t("kayıtlı döngü")}</span>
            </div>
          </div>
          <button className="text-link" onClick={() => setActive("history")}>
            {t("Geçmiş kayıtları gör")} <ChevronRight size={16} />
          </button>
        </div>
      </section>
      <RichDailyCheckin key={checkinRequest} openInitially={checkinRequest > 0} />
      <PeriodGuideEntry onOpen={() => setActive("guide")} />
      <section className="lower-grid">
        <div className="surface calendar-preview">
          <div className="section-top">
            <div>
              <span className="tiny-label">
                {monthNames()[startOfToday().getMonth()].toLocaleUpperCase(getLanguage())}{" "}
                {startOfToday().getFullYear()}
              </span>
              <h3>{t("Bu ay")}</h3>
            </div>
            <button
              className="round-arrow"
              aria-label={t("Takvimi aç")}
              onClick={() => setActive("calendar")}
            >
              <ChevronRight size={17} />
            </button>
          </div>
          <MiniCalendar records={records} prediction={p} />
        </div>
        <div className="side-note">
          <div className="note-icon">
            <LockKeyhole size={17} />
          </div>
          <div>
            <span className="tiny-label">{t("GİZLİLİK NOTU")}</span>
            <h3>
              {t("Senin verin,")}
              <br />
              {t("senin alanın.")}
            </h3>
            <p>
              {t("Luna Cycle kayıtlarını bu cihazda tutar. Hiçbir sunucuya\n              göndermez.")}
            </p>
            <button className="text-link" onClick={() => setActive("settings")}>
              {t("Ayarları gör")} <ChevronRight size={16} />
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}

function DailyCheckin() {
  const today = iso(startOfToday());
  const existing = getDailyLogs<DailyLog>().find(log => log.date === today);
  const [flow, setFlow] = useState(existing?.flow ?? "none");
  const [cramps, setCramps] = useState(existing?.cramps ?? "none");
  const [energy, setEnergy] = useState(existing?.energy ?? "normal");
  const save = (field: "flow" | "cramps" | "energy", value: string) => {
    const next = {
      id: existing?.id ?? today,
      date: today,
      flow,
      cramps,
      energy,
      createdAt: existing?.createdAt ?? new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      [field]: value,
    } as DailyLog;
    saveDailyLog(next);
    toast.success(t("Bugünkü notun kaydedildi"));
  };
  const Chip = ({
    value,
    label,
    selected,
    onClick,
  }: {
    value: string;
    label: string;
    selected: boolean;
    onClick: () => void;
  }) => (
    <button
      className={`check-chip ${selected ? "selected" : ""}`}
      onClick={onClick}
    >
      {label}
    </button>
  );
  return (
    <section className="checkin surface">
      <div className="section-top">
        <div>
          <span className="tiny-label">{t("BUGÜN NASILSIN?")}</span>
          <h3>{t("Kendine küçük bir not.")}</h3>
        </div>
        <Droplets size={20} className="sage-icon" />
      </div>
      <div className="check-grid">
        <div>
          <span>{t("Kanama")}</span>
          <div className="check-chips">
            {[
              ["none", "Yok"],
              ["light", "Hafif"],
              ["medium", "Orta"],
              ["heavy", "Yoğun"],
            ].map(([v, l]) => (
              <Chip
                key={v}
                value={v}
                label={l}
                selected={flow === v}
                onClick={() => {
                  setFlow(v as Exclude<DailyLog["flow"], undefined>);
                  save("flow", v);
                }}
              />
            ))}
          </div>
        </div>
        <div>
          <span>{t("Kramp")}</span>
          <div className="check-chips">
            {[
              ["none", "Yok"],
              ["mild", "Hafif"],
              ["medium", "Orta"],
              ["severe", "Şiddetli"],
            ].map(([v, l]) => (
              <Chip
                key={v}
                value={v}
                label={l}
                selected={cramps === v}
                onClick={() => {
                  setCramps(v as Exclude<DailyLog["cramps"], undefined>);
                  save("cramps", v);
                }}
              />
            ))}
          </div>
        </div>
        <div>
          <span>{t("Enerji")}</span>
          <div className="check-chips">
            {[
              ["low", "Düşük"],
              ["normal", "Normal"],
              ["high", "Yüksek"],
            ].map(([v, l]) => (
              <Chip
                key={v}
                value={v}
                label={l}
                selected={energy === v}
                onClick={() => {
                  setEnergy(v as Exclude<DailyLog["energy"], undefined>);
                  save("energy", v);
                }}
              />
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}

function MiniCalendar({
  records,
  prediction: p,
}: {
  records: RecordItem[];
  prediction: ReturnType<typeof prediction>;
}) {
  const base = startOfToday();
  base.setDate(1);
  const start = (base.getDay() + 6) % 7;
  const days = new Date(base.getFullYear(), base.getMonth() + 1, 0).getDate();
  const actual = actualPeriodDays(records);
  const dailyLogDates = new Set(getDailyLogs<DailyLog>().map(log => log.date));
  return (
    <div className="mini-calendar">
      <div className="weekday-row">
        {weekdayNames().map(day => (
          <span key={day}>{day}</span>
        ))}
      </div>
      <div className="day-grid">
        {Array.from({ length: start }).map((_, i) => (
          <span className="day muted" key={`empty-${i}`} />
        ))}
        {Array.from({ length: days }, (_, i) => {
          const d = new Date(base.getFullYear(), base.getMonth(), i + 1, 12);
          const id = iso(d);
          const isActual = actual.has(id);
          const isPred = p.futureWindows.some(window => d >= window.start && d <= window.end);
          const isToday = d.toDateString() === startOfToday().toDateString();
          const hasDailyLog = dailyLogDates.has(id);
          return (
            <span
              className={`day ${isActual ? "actual" : ""} ${isPred ? "predicted" : ""} ${isToday ? "today" : ""}`}
              key={id}
            >
              <span>{i + 1}</span>
              {hasDailyLog && (
                <i className="daily-indicator" aria-label={t("Günlük kayıt")} />
              )}
            </span>
          );
        })}
      </div>
      <div className="calendar-legend">
        <span>
          <i className="dot actual-dot" />
          {t("Gerçek")}
        </span>
        <span>
          <i className="dot predicted-dot" />
          {t("Yaklaşık başlangıç")}
        </span>
      </div>
      <p className="calendar-safety-note">{t("İşaretlenmeyen günler güvenli gün değildir; takvim doğum kontrolü için kullanılamaz.")}</p>
    </div>
  );
}

function CalendarView({
  records,
  setRecords,
}: {
  records: RecordItem[];
  setRecords: (records: RecordItem[]) => boolean;
}) {
  const now = startOfToday();
  const [month, setMonth] = useState(now.getMonth());
  const [year, setYear] = useState(now.getFullYear());
  const [selected, setSelected] = useState(now.getDate());
  const [modalOpen, setModalOpen] = useState(false);
  const [modalMode, setModalMode] = useState<"edit" | "delete">("edit");
  const [checkinDate, setCheckinDate] = useState<string | null>(null);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [deleteBusy, setDeleteBusy] = useState(false);
  const deleteTriggerRef = useRef<HTMLButtonElement>(null);
  const [logVersion, setLogVersion] = useState(0);
  const p = prediction(records);
  const days = new Date(year, month + 1, 0).getDate();
  const selectedDay = Math.min(selected, days);
  const start = (new Date(year, month, 1, 12).getDay() + 6) % 7;
  const actual = actualPeriodDays(records);
  const dailyLogs = getDailyLogs<DailyLog>();
  const dailyLogDates = new Set(dailyLogs.map(log => log.date));
  const selectedId = iso(new Date(year, month, selectedDay, 12));
  const selectedPredicted = p.futureWindows.some(window => selectedId >= iso(window.start) && selectedId <= iso(window.end));
  const selectedLog = dailyLogs.find(log => log.date === selectedId);
  void logVersion;
  return (
    <div className="page-view calendar-page">
      <div className="calendar-heading">
        <div>
          <span className="tiny-label">{t("DÖNGÜ TAKVİMİ")}</span>
          <h2>{t("Her gün bir veri noktası değil.")}</h2>
          <p>
            {t("Takvimini gözlemlemek için kullan; kendini yargılamak için değil.")}
          </p>
        </div>
        <div className="month-switch">
          <button
            aria-label={t("Önceki ay")}
            onClick={() => {
              if (month === 0) {
                setMonth(11);
                setYear(value => value - 1);
              } else setMonth(value => value - 1);
            }}
          >
            <ChevronLeft size={18} />
          </button>
          <strong>
            {monthNames()[month]} {year}
          </strong>
          <button
            aria-label={t("Sonraki ay")}
            onClick={() => {
              if (month === 11) {
                setMonth(0);
                setYear(value => value + 1);
              } else setMonth(value => value + 1);
            }}
          >
            <ChevronRight size={18} />
          </button>
        </div>
      </div>
      <div className="calendar-layout">
        <div className="surface full-calendar">
          <div className="weekday-row">
            {weekdayNames().map(day => (
              <span key={day}>{day}</span>
            ))}
          </div>
          <div className="large-day-grid">
            {Array.from({ length: start }).map((_, i) => (
              <span className="large-day muted" key={`empty-${i}`} />
            ))}
            {Array.from({ length: days }, (_, i) => {
              const d = new Date(year, month, i + 1, 12);
              const id = iso(d);
              const isActual = actual.has(id);
              const isPred = p.futureWindows.some(window => d >= window.start && d <= window.end);
              const hasDailyLog = dailyLogDates.has(id);
              return (
                <button
                  className={`large-day ${isActual ? "actual" : ""} ${isPred ? "predicted" : ""} ${selectedDay === i + 1 ? "selected" : ""}`}
                  onClick={() => setSelected(i + 1)}
                  key={id}
                >
                  <span>{i + 1}</span>
                  {isActual && <small>{t("kayıt")}</small>}
                  {isPred && <small>{t("yaklaşık")}</small>}
                  {hasDailyLog && (
                    <i className="daily-indicator" aria-label={t("Günlük kayıt")} />
                  )}
                </button>
              );
            })}
          </div>
          <div className="calendar-legend">
            <span><i className="dot actual-dot" />{t("Gerçek adet")}</span>
            <span><i className="dot predicted-dot" />{t("Yaklaşık başlangıç")}</span>
          </div>
          <p className="calendar-safety-note">{t("Bu takvim doğum kontrolü için kullanılamaz. İşaretlenmeyen günler güvenli gün anlamına gelmez.")}</p>
        </div>
        <aside className="surface selected-day">
          <span className="tiny-label">{t("SEÇİLİ GÜN")}</span>
          <h3>
            {selectedDay} {monthNames()[month]}
          </h3>
          <div className="selected-state">
            <span className="state-dot" />
            {t(actual.has(selectedId)
              ? "Gerçek adet günü"
              : selectedPredicted
                ? "Yaklaşık başlangıç aralığı"
                : "Henüz kayıt yok")}
          </div>
          <p>{t("Bu tarihte adet işareti olmaması gebelik riskinin olmadığı anlamına gelmez. Bu uygulama doğum kontrolü için kullanılamaz.")}</p>
          <p>
            {t("Bir güne dokunarak adet başlangıcını veya gününü manuel olarak\n            ekleyebilirsin.")}
          </p>
          {selectedLog && (
            <div className="daily-summary">
              <span className="tiny-label">{t("GÜNLÜK ÖZET")}</span>
              {selectedLog.flow && (
                <p>
                  <b>{t("Kanama")}</b>
                  {t(flowOptions.find(([key]) => key === selectedLog.flow)?.[1] ?? selectedLog.flow)}
                </p>
              )}
              {selectedLog.cramps && selectedLog.cramps !== "none" && (
                <p>
                  <b>{t("Kramp")}</b>
                  {t(({ mild: "Hafif", medium: "Orta", severe: "Şiddetli" } as Record<string, string>)[selectedLog.cramps] ?? selectedLog.cramps)}
                </p>
              )}
              {selectedLog.energy && (
                <p>
                  <b>{t("Enerji")}</b>
                  {t(energyOptions.find(([key]) => key === selectedLog.energy)?.[1] ?? selectedLog.energy)}
                </p>
              )}
              {selectedLog.mood?.length ? (
                <p>
                  <b>{t("Ruh hali")}</b>
                  {selectedLog.mood.map(key => t(moodOptions.find(([value]) => value === key)?.[1] ?? key)).join(", ")}
                </p>
              ) : null}
              {selectedLog.symptoms?.length ? (
                <p>
                  <b>{t("Belirtiler")}</b>
                  {selectedLog.symptoms.map(key => t(labelFor(key))).join(", ")}
                </p>
              ) : null}
              {selectedLog.note ? (
                <p>
                  <b>{t("Not")}</b>
                  {selectedLog.note}
                </p>
              ) : null}
              <div className="summary-actions">
                <button
                  className="text-link"
                  onClick={() => setCheckinDate(selectedId)}
                >
                  {t("Düzenle")} <ChevronRight size={15} />
                </button>
                <button
                  ref={deleteTriggerRef}
                  className="danger-link"
                  onClick={() => setDeleteDialogOpen(true)}
                >
                  {t("Günlük kaydı sil")}
                </button>
              </div>
            </div>
          )}
          <ConfirmDialog
            open={deleteDialogOpen}
            title={t("Bu günlük kaydı silinsin mi?")}
            description={t("Bu işlem yalnızca seçili günün belirtilerini, ruh hali kayıtlarını ve notunu silecektir. Adet kayıtların etkilenmez.")}
            confirmLabel={t("Kaydı Sil")}
            cancelLabel={t("İptal")}
            destructive
            loading={deleteBusy}
            onCancel={() => {
              if (!deleteBusy) {
                setDeleteDialogOpen(false);
                deleteTriggerRef.current?.focus();
              }
            }}
            onConfirm={() => {
              if (!selectedLog || deleteBusy) return;
              setDeleteBusy(true);
              deleteDailyLog(selectedLog.id);
              setLogVersion(value => value + 1);
              setDeleteBusy(false);
              setDeleteDialogOpen(false);
              toast.success(t("Günlük kayıt silindi."));
              requestAnimationFrame(() => deleteTriggerRef.current?.focus());
            }}
          />
          <button
            className="secondary-button wide"
            onClick={() => {
              setModalMode("edit");
              setModalOpen(true);
            }}
          >
            <Plus size={16} /> {t("Bu günü düzenle")}
          </button>
        </aside>
      </div>
      {modalOpen && <CalendarRecordModal
        key={`${year}-${month}-${selectedDay}`}
        open={modalOpen}
        mode={modalMode}
        selectedDate={new Date(year, month, selectedDay, 12)}
        records={records}
        onClose={() => setModalOpen(false)}
        onSave={next => {
          if (!setRecords(next)) return false;
          setModalOpen(false);
          return true;
        }}
        onDelete={next => {
          if (!setRecords(next)) return false;
          setModalOpen(false);
          return true;
        }}
      />}
      {checkinDate && (
        <RichDailyCheckin
          dateProp={checkinDate}
          openInitially
          onSaved={() => {
            setCheckinDate(null);
            setLogVersion(value => value + 1);
          }}
        />
      )}
    </div>
  );
}

function CalendarRecordModal({
  open,
  mode,
  forceCreate = false,
  selectedDate,
  records,
  onClose,
  onSave,
  onDelete,
}: {
  open: boolean;
  mode: "edit" | "delete";
  forceCreate?: boolean;
  selectedDate: Date;
  records: RecordItem[];
  onClose: () => void;
  onSave: (next: RecordItem[]) => boolean;
  onDelete: (next: RecordItem[]) => boolean;
}) {
  const existing = forceCreate ? undefined : records.find(record => {
    const start = parseDate(record.date);
    const end = record.endDate ? parseDate(record.endDate) : addDays(start, Math.max(1, record.length) - 1);
    return selectedDate >= start && selectedDate <= end;
  });
  const storedEnd = existing?.endDate ?? (existing && existing.length > 0 ? iso(addDays(parseDate(existing.date), existing.length - 1)) : undefined);
  const futureStoredEnd = Boolean(storedEnd && storedEnd > iso(startOfToday()));
  const initialEnd = futureStoredEnd ? iso(startOfToday()) : storedEnd ?? iso(selectedDate);
  const [hasEndDate, setHasEndDate] = useState(Boolean(storedEnd));
  const [startDate, setStartDate] = useState(
    existing?.date ?? iso(selectedDate)
  );
  const [endDate, setEndDate] = useState(initialEnd);
  const [length, setLength] = useState(existing && storedEnd ? periodLength(existing.date, initialEnd) : 1);
  const [confirming, setConfirming] = useState(mode === "delete");
  if (!open) return null;
  const validationError = validatePeriodRange(startDate, hasEndDate ? endDate : null, records, existing?.id);
  const calculatedLength = validationError || !hasEndDate ? 0 : periodLength(startDate, endDate);
  const save = () => {
    if (validationError) { toast.error(t(validationError)); return; }
    const nextRecord = {
      id: existing?.id ?? Math.max(Date.now(), ...records.map(record => record.id + 1)),
      date: startDate,
      endDate: hasEndDate ? endDate : null,
      length: calculatedLength,
    };
    const next = existing
      ? records.map(record => (record.id === existing.id ? nextRecord : record))
      : [...records, nextRecord];
    if (!onSave(next)) return;
    toast.success(t(existing ? "Başlangıç kaydı güncellendi" : "Başlangıç kaydı eklendi"), {
      description: t("Kişisel tahmin için geçmiş başlangıçlarını eklemeye devam edebilirsin."),
    });
  };
  const remove = () => {
    if (!existing) {
      toast.info(t("Bu gün için silinecek kayıt yok."));
      onClose();
      return;
    }
    if (!onDelete(records.filter(record => record.id !== existing.id))) return;
    toast.success(t("Adet kaydı silindi"));
  };
  return (
    <div
      className="modal-backdrop"
      role="presentation"
      onMouseDown={event => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <section
        className="record-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="record-modal-title"
      >
        <div className="modal-heading">
          <div>
            <span className="tiny-label">{t("TAKVİM KAYDI")}</span>
            <h3 id="record-modal-title">
              {t(confirming
                ? "Kaydı sil?"
                : existing
                  ? "Kaydı düzenle"
                  : forceCreate ? "Geçmiş başlangıç ekle" : "Bu günü kaydet")}
            </h3>
          </div>
          <button
            className="icon-button"
            aria-label={t("Modalı kapat")}
            onClick={onClose}
          >
            ×
          </button>
        </div>
        {confirming ? (
          <div className="delete-confirm">
            <div className="delete-symbol">
              <Trash2 size={22} />
            </div>
            <p>{t("Bu adet kaydını silmek istediğinizden emin misin?")}</p>
            <span>{t("Bu işlem tahmini tarihleri de yeniden hesaplar.")}</span>
            <div className="modal-actions">
              <button
                className="ghost-button"
                onClick={() => setConfirming(false)}
              >
                {t("Vazgeç")}
              </button>
              <button className="danger-solid" onClick={remove}>
                {t("Evet, sil")}
              </button>
            </div>
          </div>
        ) : (
          <>
            <div className="modal-fields">
              <label className="field-label">
                {t("Başlangıç tarihi")}
                <input
                  type="date"
                  max={iso(startOfToday())}
                  value={startDate}
                  onChange={event => {
                    const value = event.target.value;
                    setStartDate(value);
                    if (value && hasEndDate) setEndDate(existing ? iso(addDays(parseDate(value), Math.max(1, length) - 1)) : value);
                  }}
                />
              </label>
              <label className="optional-end-toggle">
                <input type="checkbox" checked={hasEndDate} onChange={event => {
                  setHasEndDate(event.target.checked);
                  if (event.target.checked && !endDate) setEndDate(startDate);
                }} />
                {t("Bitiş tarihini de biliyorum")}
              </label>
              {hasEndDate && <label className="field-label">
                {t("Bitiş tarihi (isteğe bağlı)")}
                <input
                  type="date"
                  min={startDate}
                  max={iso(startOfToday())}
                  value={endDate}
                  onChange={event => {
                    const value = event.target.value;
                    setEndDate(value);
                    if (value && startDate) setLength(Math.max(1, periodLength(startDate, value)));
                  }}
                />
              </label>}
            </div>
            {hasEndDate && <p className="calculated-duration">
              {t("Otomatik hesaplanan süre:")}{" "}
              <strong>{calculatedLength ? msg("days", { count: calculatedLength }) : "—"}</strong>
            </p>}
            {validationError && <p className="form-error" role="alert">{t(validationError)}</p>}
            <p className="modal-note">
              {futureStoredEnd && <>{t("Önceki kayıttaki bitiş tarihi henüz gelmediği için formda bugün gösteriliyor; kaydedene kadar mevcut kayıt değişmez.")} </>}
              {t("Başlangıç günü yeterli; bitişi bilmiyorsan boş bırak. Adet süresi ancak bitişi eklediğinde hesaplanır. Kayıt yalnızca bu cihazda saklanır; tahmin kesin değildir.")}
            </p>
            <div className="modal-actions">
              <button className="ghost-button" onClick={onClose}>
                {t("Vazgeç")}
              </button>
              {existing && (
                <button
                  className="danger-link"
                  onClick={() => setConfirming(true)}
                >
                  {t("Sil")}
                </button>
              )}
              <button className="primary-solid" onClick={save} disabled={Boolean(validationError)}>
                {t("Kaydet")}
              </button>
            </div>
          </>
        )}
      </section>
    </div>
  );
}

function HistoryView({
  records,
  setRecords,
}: {
  records: RecordItem[];
  setRecords: (records: RecordItem[]) => boolean;
}) {
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState<RecordItem | null>(null);
  const [deleting, setDeleting] = useState<RecordItem | null>(null);
  const ordered = records.slice().sort((a, b) => a.date.localeCompare(b.date));
  const p = prediction(records);
  return (
    <div className="page-view">
      <div className="page-intro">
        <span className="tiny-label">{t("KAYIT ARŞİVİ")}</span>
        <h2>
          {t("Geçmiş, geleceği")}
          <br />
          <em>{t("anlamak")}</em> {t("için.")}
        </h2>
        <p>
          {t("Geçmiş başlangıç günlerini ekle; bitişi bilmiyorsan boş bırakabilirsin. Tahmin yeni kayıtlarınla güncellenir.")}
        </p>
      </div>
      <div className="history-toolbar">
        <div>
          <strong>{p.hasPersonalizedPrediction ? msg("days", { count: p.average }) : "—"}</strong><span>{t("yaklaşık döngü ortalaması")}</span>
          <strong>{p.hasPeriodDurationEstimate ? msg("days", { count: p.averagePeriodLength }) : "—"}</strong><span>{t("adet süresi ortalaması")}</span>
        </div>
        <button className="secondary-button" onClick={() => setAdding(true)}><Plus size={16} /> {t("Geçmiş başlangıç ekle")}</button>
      </div>
      {p.futureWindows.length === 0 && <section className="learning-panel surface" aria-label={t("Kişisel tahmin durumu")}>
        <span className="tiny-label">{t("KİŞİSEL TAHMİN DURUMU")}</span>
        <h3>{t(p.stage === "stale" ? "Yeni kayıtlarla devam edelim" : "Önce kendi ritmini tanıyalım")}</h3>
        <p>{t(p.confidenceReason)}</p>
      </section>}
      <div className="history-list surface">
        {ordered.length === 0 && <p className="history-empty">{t("Henüz kayıt yok. İlk başlangıç gününü ekleyebilirsin.")}</p>}
        {ordered
          .slice().reverse()
          .map((record, index) => {
            const date = parseDate(record.date);
            const endDate = record.endDate ?? (record.length > 0 ? iso(addDays(date, record.length - 1)) : null);
            const incomplete = Boolean(endDate && endDate > iso(startOfToday()));
            const next = ordered.find(item => item.date > record.date);
            const cycle = next
              ? Math.round(
                  (parseDate(next.date).getTime() - date.getTime()) / 86400000
                )
              : null;
            return (
              <div className="history-row" key={record.id}>
                <div className="history-date">
                  <span className="history-index">
                    0{ordered.length - index}
                  </span>
                  <div>
                    <strong>{pretty(date)}{endDate ? ` – ${pretty(parseDate(endDate))}` : ""}</strong>
                    <span>{t(!endDate ? "Yalnızca başlangıç kayıtlı" : incomplete ? "Bitiş tarihi henüz gelmedi; düzenleyebilirsin" : "Başlangıç ve bitiş kayıtlı")}</span>
                  </div>
                </div>
                <div className="history-metric">
                  <strong>{endDate ? msg("days", { count: record.length }) : "—"}</strong>
                  <span>{t(incomplete ? "planlanan süre" : "adet süresi")}</span>
                </div>
                <div className="history-metric">
                  <strong>{cycle ? msg("days", { count: cycle }) : "—"}</strong>
                  <span>{t("iki başlangıç arası")}</span>
                </div>
                <button className="text-link" aria-label={`${pretty(date)} ${t("kaydını düzenle")}`} onClick={() => setEditing(record)}>{t("Düzenle")}</button>
                <button
                  className="delete-button"
                  aria-label={`${pretty(date)} ${t("kaydını sil")}`}
                  onClick={() => setDeleting(record)}
                >
                  <Trash2 size={17} />
                </button>
              </div>
            );
          })}
      </div>
      {p.futureWindows.length > 0 && <section className="future-periods surface" aria-label={t("Yaklaşık başlangıç aralıkları")}>
        <span className="tiny-label">{t("YAKLAŞIK BAŞLANGIÇ ARALIKLARI")}</span>
        <p>{t(p.confidenceReason)}</p>
        <ol>{p.futureWindows.map(window => <li key={iso(window.start)}><strong>{pretty(window.start)} – {pretty(window.end)}</strong><span>{t("Olası adet başlangıcı")}</span></li>)}</ol>
      </section>}
      {(adding || editing) && <CalendarRecordModal
        key={adding ? "new-history" : editing?.id}
        open
        mode="edit"
        forceCreate={adding}
        selectedDate={editing ? parseDate(editing.date) : startOfToday()}
        records={records}
        onClose={() => { setAdding(false); setEditing(null); }}
        onSave={next => { if (!setRecords(next)) return false; setAdding(false); setEditing(null); return true; }}
        onDelete={next => { if (!setRecords(next)) return false; setAdding(false); setEditing(null); return true; }}
      />}
      <ConfirmDialog
        open={Boolean(deleting)}
        title={t("Bu adet kaydı silinsin mi?")}
        description={t("Bu işlem gelecekteki tahminleri yeniden hesaplar.")}
        confirmLabel={t("Kaydı sil")}
        destructive
        onCancel={() => setDeleting(null)}
        onConfirm={() => {
          if (!deleting) return;
          if (!setRecords(records.filter(record => record.id !== deleting.id))) return;
          setDeleting(null);
          toast.success(t("Kayıt silindi"));
        }}
      />
    </div>
  );
}

function InsightsView({ records }: { records: RecordItem[] }) {
  const p = prediction(records);
  const bars = p.hasPersonalizedPrediction ? p.lengths : [];
  const personal = useMemo(
    () =>
      buildPersonalInsights(
        records.map(record => record.date),
        getDailyLogs<DailyLog>()
      ),
    [records]
  );
  const frequent = useMemo(
    () => mostFrequentSymptoms(getDailyLogs<DailyLog>()),
    [records]
  );
  return (
    <div className="page-view">
      <div className="page-intro split-intro">
        <div>
          <span className="tiny-label">{t("DÖNGÜLERİNİN RİTMİ")}</span>
          <h2>
            {t("Veri var.")}
            <br />
            <em>{t("Yargı yok.")}</em>
          </h2>
        </div>
        <p>
          {t("İçgörüler yalnızca kayıtlarını düzenli görmene yardım eder. Vücudun\n          bir grafik değildir; değişkenlik doğaldır.")}
        </p>
      </div>
      <div className="insight-grid">
        <div className="surface big-stat">
          <span className="tiny-label">{t(p.hasPersonalizedPrediction ? "YAKLAŞIK DÖNGÜ ORTALAMASI" : "KAYIT BİRİKİYOR")}</span>
          <strong>
            {p.hasPersonalizedPrediction ? p.average : "—"}
            {p.hasPersonalizedPrediction && <small> {t("gün")}</small>}
          </strong>
          <div className="trend">
            <TrendingUp size={15} /> {p.hasPersonalizedPrediction ? t("Kayıtlarına dayalı yaklaşık değer") : p.stage === "stale" ? t("Yeni başlangıç kaydı bekleniyor") : t("Döngü uzunluğu için iki başlangıç tarihi gerekir.")}
          </div>
        </div>
        <div className="surface chart-card">
          <div className="section-top">
            <div>
              <span className="tiny-label">{t("SON 6 DÖNGÜ")}</span>
              <h3>{t("Uzunluk değişimi")}</h3>
            </div>
          </div>
          {bars.length ? (
            <div className="bar-chart">
              {bars.map((value, index) => (
                <div className="bar-wrap" key={index}>
                  <div
                    className="bar"
                    style={{ height: `${Math.max(28, value * 2.4)}px` }}
                  >
                    <span>{value}</span>
                  </div>
                  <small>
                    {index === bars.length - 1
                      ? t("şimdi")
                      : `${bars.length - index}.`}
                  </small>
                </div>
              ))}
            </div>
          ) : (
            <div className="empty-insight">
              {t(p.stage === "stale" ? "Yeni bir başlangıç kaydıyla güncel içgörülere dön." : "Döngü uzunluğu için iki başlangıç tarihi gerekir.")}
            </div>
          )}
        </div>
        <div className="surface insight-note">
          <Sparkles size={20} />
          <h3>{t("Bir not düşelim")}</h3>
          <p>
            {t(p.hasPersonalizedPrediction
              ? "Döngülerin arasında farklılıklar olabilir. Bu grafik bir sağlık değerlendirmesi değil, kaydettiklerinin özeti."
              : "Başlangıç günlerini kaydettikçe döngünün nasıl değiştiğini görebilirsin.")}
          </p>
        </div>
      </div>
        <div className="personal-insights">
          <div>
            <span className="tiny-label">{t("KİŞİSEL İÇGÖRÜLER")}</span>
            {personal.length ? (
              personal.map(insight => <p key={insight.kind}>{t(insight.text)}</p>)
            ) : (
              <p>{t("İçgörüler için birkaç döngü ve günlük kayıt daha gerekiyor.")}</p>
            )}
          </div>
          {frequent.length > 0 && (
            <div>
              <span className="tiny-label">{t("EN SIK BELİRTİLER")}</span>
              <p>
                {frequent
                  .map(item => `${t(item.label)} · ${msg("records", { count: item.count })}`)
                  .join(" · ")}
              </p>
            </div>
          )}
        </div>
      <p className="disclaimer">
        {t("Bu bilgiler tıbbi değerlendirme yerine geçmez. Adet başlangıcı aralıkları yalnızca kayıtlarına dayalı yaklaşık hesaplardır. Uygulama yumurtlama, doğurgan veya güvenli günleri hesaplamaz; doğum kontrolü ya da gebelik planlaması için kullanılamaz.")}
      </p>
    </div>
  );
}

function NativeSettingsPanel() {
  const [native] = useState(isNativePlatform());
  const [biometricAvailable, setBiometricAvailable] = useState<
    "available" | "unavailable" | "not-enrolled" | "unknown"
  >("unknown");
  const [biometricEnabled, setBiometricEnabled] = useState(() =>
    Boolean((getPreferences() as UserPreferencesWithLock).biometricLockEnabled)
  );
  const [notificationState, setNotificationState] = useState<
    "prompt" | "granted" | "denied"
  >("prompt");
  const [showNotificationIntro, setShowNotificationIntro] = useState(false);
  const [weeklyCheckIn, setWeeklyCheckIn] = useState(
    () => getPreferences().weeklyCheckInEnabled === true
  );
  const [weeklyCheckInBusy, setWeeklyCheckInBusy] = useState(false);
  useEffect(() => {
    if (!native) return;
    void checkBiometricAvailability().then(setBiometricAvailable);
    void getNotificationPermission().then(setNotificationState);
  }, [native]);
  const toggleBiometric = async () => {
    if (biometricEnabled) {
      setBiometricEnabled(false);
      savePreferences({
        ...getPreferences(),
        biometricLockEnabled: false,
      } as UserPreferencesWithLock);
      window.dispatchEvent(new Event("luna-biometric-lock-change"));
      return;
    }
    const enabled = await enableBiometricLock();
    if (!enabled) {
      toast.error(
        t(biometricAvailable === "unavailable"
          ? "Bu cihazda biyometrik doğrulama kullanılamıyor."
          : "Biyometrik doğrulama tamamlanmadı.")
      );
      return;
    }
    setBiometricEnabled(true);
    savePreferences({
      ...getPreferences(),
      biometricLockEnabled: true,
    } as UserPreferencesWithLock);
    window.dispatchEvent(new Event("luna-biometric-lock-change"));
    toast.success(t("Uygulama kilidi etkinleştirildi."));
  };
  const enableNotifications = async () => {
    if (notificationState === "prompt" && !showNotificationIntro) {
      setShowNotificationIntro(true);
      return;
    }
    setShowNotificationIntro(false);
    const permission = await requestNotificationPermission();
    setNotificationState(permission);
    if (permission === "granted") {
      savePreferences({ ...getPreferences(), notificationEnabled: true });
      toast.success(
        t(native
          ? "Cihaz bildirimleri etkinleştirildi."
          : "Tarayıcı bildirimleri etkinleştirildi.")
      );
    } else {
      savePreferences({ ...getPreferences(), notificationEnabled: false });
      toast.error(
        t("Bildirim izni kapalı. Cihaz ayarlarından Luna bildirimlerine izin verebilirsin.")
      );
    }
  };
  const toggleWeeklyCheckIn = async () => {
    setWeeklyCheckInBusy(true);
    try {
      const enabled = !weeklyCheckIn;
      if (enabled) {
        const permission = await requestNotificationPermission();
        setNotificationState(permission);
        if (permission !== "granted") {
          toast.error(t("Bildirim izni kapalı. Cihaz ayarlarından Luna bildirimlerine izin verebilirsin."));
          return;
        }
      }
      const preferences = getPreferences();
      if (!savePreferences({ ...preferences, weeklyCheckInEnabled: enabled })) {
        toast.error(t("Haftalık hatırlatma ayarı güncellenemedi."));
        return;
      }
      if (!(await syncWeeklyCheckIn(enabled))) {
        savePreferences({ ...getPreferences(), weeklyCheckInEnabled: weeklyCheckIn });
        toast.error(t("Haftalık hatırlatma ayarı güncellenemedi."));
        return;
      }
      setWeeklyCheckIn(enabled);
    } finally {
      setWeeklyCheckInBusy(false);
    }
  };
  if (!native)
    return (
      <div className="settings-group native-settings-note">
        <span className="tiny-label">{t("MOBİL ÖZELLİKLER")}</span>
        <div className="privacy-panel">
          <LockKeyhole size={22} />
          <div>
            <strong>{t("Mobil uygulamada bildirim planlama etkinleşir.")}</strong>
            <p>
              {t("Web sürümünde hatırlatma tercihi saklanır; native bildirim,\n              biyometrik kilit ve güvenli depolama Capacitor uygulamasında\n              kullanılır.")}
            </p>
          </div>
        </div>
      </div>
    );
  return (
    <>
      <div className="settings-group">
        <span className="tiny-label">{t("MOBİL GİZLİLİK")}</span>
        <div className="setting-row">
          <div className="setting-icon">
            <Cloud size={17} />
          </div>
          <div>
            <strong>{t("Yerel bildirimler")}</strong>
            <span>
              {t(notificationState === "denied"
                ? "Bildirim izni kapalı"
                : notificationState === "granted"
                  ? "Cihazda planlanır"
                  : "İzin bekleniyor")}
            </span>
          </div>
          <button
            className="toggle"
            aria-label={t("Yerel bildirimleri etkinleştir")}
            onClick={enableNotifications}
          >
            <span className={notificationState === "granted" ? "on" : ""} />
          </button>
        </div>
        <div className="setting-row">
          <div className="setting-icon">
            <LockKeyhole size={17} />
          </div>
          <div>
            <strong>{t("Uygulamayı biyometrik kilitle koru")}</strong>
            <span>
              {t(biometricAvailable === "unavailable"
                ? "Bu cihazda biyometrik doğrulama kullanılamıyor."
                : biometricAvailable === "not-enrolled"
                  ? "Cihaz ayarlarından parmak izi ekle."
                  : biometricEnabled
                    ? "Açılışta doğrulama istenir"
                    : "Kapalı")}
            </span>
          </div>
          <button
            className="toggle"
            disabled={biometricAvailable !== "available"}
            aria-label={t("Biyometrik uygulama kilidini değiştir")}
            onClick={toggleBiometric}
          >
            <span className={biometricEnabled ? "on" : ""} />
          </button>
        </div>
      </div>
      <div className="settings-group">
        <div className="setting-row">
          <div>
            <strong>{t("Haftalık duygu hatırlatması")}</strong>
            <span>{t("Her pazar 18.00’de Luna nasıl hissettiğini sorar.")}</span>
          </div>
          <button
            className="toggle"
            aria-label={t("Haftalık duygu hatırlatması")}
            aria-pressed={weeklyCheckIn}
            disabled={weeklyCheckInBusy}
            onClick={() => void toggleWeeklyCheckIn()}
          >
            <span className={weeklyCheckIn ? "on" : ""} />
          </button>
        </div>
      </div>
      {showNotificationIntro && (
        <ConfirmDialog
          open
          title={t("Cihazında hatırlat")}
          description={t("Luna, yaklaşan tahmini dönemini cihazında hatırlatabilir. Bildirim verileri cihazında planlanır.")}
          confirmLabel={t("İzin iste")}
          onConfirm={() => void enableNotifications()}
          onCancel={() => setShowNotificationIntro(false)}
        />
      )}{" "}
    </>
  );
}

type UserPreferencesWithLock = ReturnType<typeof getPreferences> & {
  biometricLockEnabled?: boolean;
};

function SettingsView({
  dark,
  setDark,
  setRecords,
  setOnboarded,
}: {
  dark: boolean;
  setDark: (value: boolean) => void;
  setRecords: (records: RecordItem[]) => void;
  setOnboarded: (value: boolean) => void;
}) {
  const [confirmClear, setConfirmClear] = useState(false);
  const clearDeviceData = () => {
    clearAllData();
    void syncWeeklyCheckIn(false);
    setRecords([]);
    setOnboarded(false);
    setConfirmClear(false);
    toast.success(t("Tüm yerel sağlık verilerin temizlendi"));
  };
  return (
    <div className="page-view">
      <div className="page-intro">
        <span className="tiny-label">{t("KONTROL SENDE")}</span>
        <h2>
          {t("Alanını")}
          <br />
          <em>{t("kendin kur.")}</em>
        </h2>
        <p>
          {t("Luna Cycle’ın temel ayarları bu cihazda saklanır. Burada yaptığın\n          değişiklikler başka yere gitmez.")}
        </p>
      </div>
      <div className="settings-layout">
        <div className="settings-group" aria-label={t("Ücretsiz sürüm")}>
          <span className="tiny-label">{t("BU SÜRÜM")}</span>
          <p>{t("Tüm mevcut özellikler ücretsizdir. Uygulama içi satın alma veya abonelik yoktur.")}</p>
        </div>
        <div className="settings-group" aria-label={t("Yasal bilgiler")}>
          <span className="tiny-label">{t("YASAL BİLGİLER")}</span>
          <a href={PRIVACY_POLICY_URL} target="_blank" rel="noopener noreferrer">{t("Gizlilik politikasını oku")}</a>
          <details className="legal-details">
            <summary>{t("Kullanım Koşullarını yeniden oku")} <small>{t("Sürüm")} {TERMS_VERSION}</small></summary>
            <div className="legal-details-content">
              {termsSections.map(section => <section key={section.title}>
                <h3>{t(section.title)}</h3>
                {section.paragraphs.map(paragraph => <p key={paragraph}>{t(paragraph)}</p>)}
              </section>)}
              <a href="https://www.apple.com/legal/internet-services/itunes/dev/stdeula/" target="_blank" rel="noopener noreferrer">{t("Apple standart lisansı")}</a>
            </div>
          </details>
        </div>
        <div className="settings-group">
          <LanguageSelector />
        </div>
        <div className="settings-group">
          <span className="tiny-label">{t("GÖRÜNÜM")}</span>
          <div className="setting-row">
            <div className="setting-icon">
              <Sun size={17} />
            </div>
            <div>
              <strong>{t("Renk modu")}</strong>
              <span>{t(dark ? "Gece paleti" : "Gündüz paleti")}</span>
            </div>
            <button
              className="toggle"
              aria-label={t("Renk modunu değiştir")}
              onClick={() => {
                const next = !dark;
                setDark(next);
                const nextTheme = next ? "dark" : "light";
                savePreferences({ ...getPreferences(), theme: nextTheme });
                window.dispatchEvent(
                  new CustomEvent("luna-theme-change", { detail: nextTheme })
                );
              }}
            >
              <span className={dark ? "on" : ""} />
            </button>
          </div>
          <ThemeSelector />
        </div>
        <div className="settings-group">
          <span className="tiny-label">{t("GİZLİLİK")}</span>
          <div className="privacy-panel">
            <LockKeyhole size={22} />
            <div>
              <strong>{t("Verilerin cihazında")}</strong>
              <p>
                {t("Adet döngüsü ve kişisel sağlık kayıtların bir sunucuya\n                gönderilmez.")}
              </p>
            </div>
          </div>
          <button className="danger-row" onClick={() => setConfirmClear(true)}>
            <Trash2 size={17} /> {t("Tüm yerel kayıtları sil")}
          </button>
        </div>
        <NativeSettingsPanel />
        <PreferenceControls />
        <DataTools setRecords={setRecords} />
      </div>
      <ConfirmDialog
        open={confirmClear}
        eyebrow={t("GİZLİLİK MERKEZİ")}
        title={t("Tüm yerel kayıtlar silinsin mi?")}
        description={t("Adet dönemleri, günlük kayıtlar ve tercihler bu cihazdan kalıcı olarak silinecek. Bu işlem geri alınamaz.")}
        confirmLabel={t("Tümünü Sil")}
        destructive
        onConfirm={clearDeviceData}
        onCancel={() => setConfirmClear(false)}
      />
    </div>
  );
}

function ImportConfirmDialog({
  onCancel,
  onConfirm,
  busy,
}: {
  onCancel: () => void;
  onConfirm: () => void;
  busy: boolean;
}) {
  const firstRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    firstRef.current?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !busy) {
        event.preventDefault();
        onCancel();
        return;
      }
      if (event.key === "Tab") {
        const dialog = firstRef.current?.closest("[role=dialog]");
        const focusable = dialog
          ? Array.from(
              dialog.querySelectorAll<HTMLElement>(
                "button:not(:disabled), [href], input:not(:disabled), select:not(:disabled), textarea:not(:disabled)"
              )
            )
          : [];
        if (!focusable.length) return;
        const first = focusable[0];
        const last = focusable[focusable.length - 1];
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first.focus();
        }
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [busy, onCancel]);
  return (
    <div className="modal-backdrop" role="presentation">
      <section
        className="record-modal import-confirm-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="import-dialog-title"
        aria-describedby="import-dialog-description"
      >
        <div className="modal-heading">
          <div>
            <span className="tiny-label">{t("GİZLİLİK MERKEZİ")}</span>
            <h3 id="import-dialog-title">{t("Yedeği geri yükle")}</h3>
          </div>
          <button
            className="icon-button"
            aria-label={t("İçe aktarmayı kapat")}
            onClick={onCancel}
            disabled={busy}
          >
            ×
          </button>
        </div>
        <p id="import-dialog-description" className="import-warning">
          {t("Bu işlem mevcut Luna Cycle kayıtlarının üzerine yazacaktır. Devam\n          etmek istiyor musun?")}
        </p>
        <p className="modal-note">
          {t("Mevcut adet ve günlük kayıtların, seçtiğin yedekteki verilerle\n          değiştirilecektir.")}
        </p>
        <div className="modal-actions">
          <button
            ref={firstRef}
            className="ghost-button"
            onClick={onCancel}
            disabled={busy}
          >
            {t("İptal")}
          </button>
          <button className="danger-solid" onClick={onConfirm} disabled={busy}>
            {t(busy ? "Geri yükleniyor…" : "Yedeği Geri Yükle")}
          </button>
        </div>
      </section>
    </div>
  );
}

function DataTools({
  setRecords,
}: {
  setRecords: (records: RecordItem[]) => void;
}) {
  const [pendingRaw, setPendingRaw] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const resetInput = () => {
    if (inputRef.current) inputRef.current.value = "";
  };
  const download = async () => {
    const raw = exportBackup();
    const date = iso(startOfToday());
    if (isNativePlatform()) {
      toast.info(
        t("Bu dosya adet ve günlük sağlık kayıtlarını içerir. Yalnızca güvendiğin bir yerde sakla veya paylaş.")
      );
      const shared = await exportNativeBackup(raw, date);
      if (shared) toast.success(t("Yedek paylaşım ekranı açıldı"));
      else
        toast.error(t("Yedek dışa aktarılamadı. Dosya paylaşımı kullanılamıyor."));
      return;
    }
    const blob = new Blob([raw], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `luna-cycle-backup-${date}.json`;
    anchor.click();
    URL.revokeObjectURL(url);
    toast.success(t("Yedek dosyası indirildi"));
  };
  const importNative = async () => {
    const result = await importNativeBackup();
    if (result === "imported") {
      setRecords(
        getPeriodRecords().map(item => ({
          id: Number(item.id) || Date.now(),
          date: item.startDate,
          endDate: item.endDate,
          length: item.length ?? 5,
        }))
      );
      toast.success(t("Yedek başarıyla geri yüklendi."));
    } else if (result === "invalid")
      toast.error(t("Bu dosya geçerli bir Luna yedeği değil."));
  };
  const importFile = (file?: File) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const raw = String(reader.result);
      try {
        validateBackup(raw);
        setPendingRaw(raw);
      } catch {
        resetInput();
        toast.error(t("Bu dosya geçerli bir Luna yedeği değil"));
      }
    };
    reader.readAsText(file);
  };
  const cancelImport = () => {
    setPendingRaw(null);
    setBusy(false);
    resetInput();
  };
  const confirmImport = () => {
    if (!pendingRaw || busy) return;
    setBusy(true);
    try {
      importBackup(pendingRaw);
      const next = getPeriodRecords().map(item => ({
        id: Number(item.id) || Date.now(),
        date: item.startDate,
        endDate: item.endDate,
        length: item.length ?? 5,
      }));
      setRecords(next);
      toast.success(t("Yedek başarıyla geri yüklendi."));
      cancelImport();
    } catch {
      setBusy(false);
      resetInput();
      toast.error(t("Yedek geri yüklenemedi. Mevcut verilerin korunuyor."));
    }
  };
  return (
    <div className="settings-group">
      <span className="tiny-label">{t("GİZLİLİK MERKEZİ")}</span>
      <div className="privacy-panel">
        <LockKeyhole size={22} />
        <div>
          <strong>{t("Sağlık verisi sunucuya gönderimi: Yok")}</strong>
          <p>
            {t("Adet ve semptom kayıtların cihazında tutulur; analytics olaylarına\n            veya reklam isteklerine eklenmez.")}
          </p>
        </div>
      </div>
      <div className="data-actions">
        <button className="secondary-button" onClick={download}>
          {t("JSON dışa aktar")}
        </button>
        {isNativePlatform() && (
          <button
            className="secondary-button"
            onClick={() => void importNative()}
          >
            {t("Yedek seç")}
          </button>
        )}
        <label className="import-button">
          {t("Yedek içe aktar")}
          <input
            ref={inputRef}
            type="file"
            accept="application/json"
            onChange={event => importFile(event.target.files?.[0])}
          />
        </label>
      </div>
      {pendingRaw && (
        <ImportConfirmDialog
          onCancel={cancelImport}
          onConfirm={confirmImport}
          busy={busy}
        />
      )}
    </div>
  );
}

export default function Home() {
  const language = getLanguage();
  const [active, setActive] = useState<Tab>("home");
  const [recordModalOpen, setRecordModalOpen] = useState(false);
  useEffect(() => { window.scrollTo(0, 0); }, [active]);
  const [biometricLockEnabled, setBiometricLockEnabled] = useState(() =>
    Boolean((getPreferences() as UserPreferencesWithLock).biometricLockEnabled)
  );
  const lifecycle = useNativeLifecycle({
    biometricLockEnabled,
    onBack: () => {
      if (active !== "home") {
        setActive("home");
        return true;
      }
      return false;
    },
  });
  useEffect(() => {
    const onBiometricLockChange = () =>
      setBiometricLockEnabled(
        Boolean(
          (getPreferences() as UserPreferencesWithLock).biometricLockEnabled
        )
      );
    window.addEventListener(
      "luna-biometric-lock-change",
      onBiometricLockChange
    );
    return () =>
      window.removeEventListener(
        "luna-biometric-lock-change",
        onBiometricLockChange
      );
  }, []);
  const [dark, setDark] = useState(() => {
    const theme = getPreferences().theme ?? "system";
    return (
      theme === "dark" ||
      (theme === "system" &&
        window.matchMedia?.("(prefers-color-scheme: dark)").matches === true)
    );
  });
  useEffect(() => {
    const media = window.matchMedia("(prefers-color-scheme: dark)");
    const apply = () => {
      const theme = getPreferences().theme ?? "system";
      setDark(theme === "dark" || (theme === "system" && media.matches));
    };
    const onThemeChange = () => apply();
    const onSystemChange = () => {
      if ((getPreferences().theme ?? "system") === "system")
        setDark(media.matches);
    };
    apply();
    window.addEventListener("luna-theme-change", onThemeChange);
    media.addEventListener?.("change", onSystemChange);
    return () => {
      window.removeEventListener("luna-theme-change", onThemeChange);
      media.removeEventListener?.("change", onSystemChange);
    };
  }, []);
  const [onboarded, setOnboarded] = useState(
    () => getPreferences().onboardingCompleted
  );
  const [records, setRecords] = useState<RecordItem[]>(() => {
    try {
      return getPeriodRecords().map(item => ({
        id: Number(item.id) || Date.now(),
        date: item.startDate,
        endDate: item.endDate ?? (item.length && item.length > 0 ? iso(addDays(parseDate(item.startDate), item.length - 1)) : null),
        length: item.length ?? (item.endDate ? periodLength(item.startDate, item.endDate) : 0),
      })).sort((a, b) => a.date.localeCompare(b.date));
    } catch {
      return initialRecords;
    }
  });
  useEffect(() => {
    const current = prediction(records);
    void syncCycleReminder(current.hasPersonalizedPrediction ? current.futureWindows[0]?.start ?? null : null, getPreferences());
  }, [records, onboarded, language]);
  useEffect(() => {
    if (onboarded && getPreferences().weeklyCheckInEnabled === true) {
      void syncWeeklyCheckIn(true);
    }
  }, [onboarded, language]);
  const saveRecords = (next: RecordItem[]) => {
    const ordered = next.slice().sort((a, b) => a.date.localeCompare(b.date));
    const previous = new Map(getPeriodRecords().map(item => [item.id, item]));
    const saved = savePeriodRecords(
      ordered.map(item => ({
        id: String(item.id),
        startDate: item.date,
        endDate: item.endDate ?? null,
        createdAt: previous.get(String(item.id))?.createdAt ?? new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        length: item.length,
      }))
    );
    if (!saved) {
      toast.error(t("Kayıt kaydedilemedi. Lütfen tekrar dene."));
      return false;
    }
    setRecords(ordered);
    return true;
  };
  const add = () => setRecordModalOpen(true);
  const view = (() => {
    if (active === "guide") return <PeriodGuide onBack={() => setActive("home")} />;
    if (active === "calendar")
      return <CalendarView records={records} setRecords={saveRecords} />;
    if (active === "history")
      return <HistoryView records={records} setRecords={saveRecords} />;
    if (active === "insights") return <InsightsView records={records} />;
    if (active === "settings")
      return (
        <SettingsView
          dark={dark}
          setDark={setDark}
          setRecords={saveRecords}
          setOnboarded={setOnboarded}
        />
      );
    return <HomeView records={records} setActive={setActive} />;
  })();
  if (!onboarded)
    return (
      <Onboarding
        onDone={setup => {
          if (setup) {
            const record = {
              id: String(Date.now()),
              startDate: setup.startDate,
              endDate: null,
              createdAt: new Date().toISOString(),
              updatedAt: new Date().toISOString(),
              length: 0,
            };
            if (!savePeriodRecords([record]) || !savePreferences({ ...getPreferences(), onboardingCompleted: true })) {
              toast.error(t("Başlangıç kaydı saklanamadı. Lütfen tekrar dene."));
              return;
            }
            setRecords([
              {
                id: Number(record.id),
                date: record.startDate,
                endDate: record.endDate,
                length: record.length,
              },
            ]);
          } else
            savePreferences({ ...getPreferences(), onboardingCompleted: true });
          setOnboarded(true);
        }}
      />
    );
  return (
    <>
      <div className={`app-shell ${dark ? "dark-mode" : ""}`}>
        {!lifecycle.privacyHidden && !lifecycle.locked && (
          <div className="rose-petals" aria-hidden="true">
            <span /><span /><span /><span /><span /><span /><span />
          </div>
        )}
        <Nav active={active} setActive={setActive} />
        <main className="main-stage">
          {active !== "guide" && <Header active={active} onAdd={add} />}
          {view}
          <footer className="app-footer">
            <span>{t("v1.0 · Tasarım gereği özel")}</span>
            <span>
              <LockKeyhole size={13} /> {t("kayıtların cihazında kalır")}
            </span>
          </footer>
        </main>
        <div className="mobile-nav">
          {(
            [
              ["home", HomeIcon],
              ["calendar", CalendarDays],
              ["history", TrendingUp],
              ["insights", Sparkles],
              ["settings", Settings],
            ] as [Tab, typeof HomeIcon][]
          ).map(([id, Icon]) => (
            <button
              key={id}
              className={active === id ? "active" : ""}
              onClick={() => setActive(id)}
            >
              <Icon size={19} />
              <span>
                {t(id === "home"
                  ? "Ana"
                  : id === "calendar"
                    ? "Takvim"
                    : id === "history"
                      ? "Geçmiş"
                    : id === "insights"
                      ? "İçgörü"
                      : "Ayarlar")}
              </span>
            </button>
          ))}
        </div>
      </div>
      {recordModalOpen && (
        <CalendarRecordModal
          open
          mode="edit"
          selectedDate={startOfToday()}
          records={records}
          onClose={() => setRecordModalOpen(false)}
          onSave={next => {
            if (!saveRecords(next)) return false;
            setRecordModalOpen(false);
            return true;
          }}
          onDelete={next => {
            if (!saveRecords(next)) return false;
            setRecordModalOpen(false);
            return true;
          }}
        />
      )}
      {(lifecycle.privacyHidden || lifecycle.locked) && (
        <div
          className="native-privacy-overlay"
          role="dialog"
          aria-modal="true"
          aria-labelledby="native-lock-title"
        >
          <div className="native-lock-card">
            <span className="tiny-label">LUNA CYCLE</span>
            <LockKeyhole size={28} />
            <h2 id="native-lock-title">
              {t(lifecycle.locked
                ? "Verilerini açmak için doğrula"
                : "Özel alanın gizlendi")}
            </h2>
            {lifecycle.locked && (
              <button
                className="primary-solid"
                onClick={() => void lifecycle.unlock()}
              >
                {t("Kilidi Aç")}
              </button>
            )}
          </div>
        </div>
      )}
    </>
  );
}
