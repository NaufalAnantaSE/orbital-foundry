import { useState } from "react";
import {
  Atom,
  BookOpen,
  Compass,
  Globe2,
  Info,
  Keyboard,
  Rocket,
  Wrench,
  X
} from "lucide-react";
import {
  FLIGHT_MANUAL_SECTIONS,
  METRIC_HELP,
  type GuideSection
} from "../engine/guideData";

interface GuideModalProps {
  open: boolean;
  initialTab?: GuideSection["id"];
  isFirstVisit?: boolean;
  onClose: (dismissWelcome?: boolean) => void;
}

const TAB_ICONS: Record<GuideSection["id"], React.ReactNode> = {
  vab: <Wrench className="h-3.5 w-3.5" />,
  orbit: <Rocket className="h-3.5 w-3.5" />,
  planets: <Globe2 className="h-3.5 w-3.5" />,
  physics: <Atom className="h-3.5 w-3.5" />,
  controls: <Keyboard className="h-3.5 w-3.5" />
};

export function GuideModal({
  open,
  initialTab = "vab",
  isFirstVisit = false,
  onClose
}: GuideModalProps) {
  const [activeTab, setActiveTab] = useState<GuideSection["id"]>(initialTab);
  const [showGlossary, setShowGlossary] = useState(false);

  if (!open) return null;

  const section =
    FLIGHT_MANUAL_SECTIONS.find((s) => s.id === activeTab) ??
    FLIGHT_MANUAL_SECTIONS[0];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-2.5 sm:p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label="Panduan Penerbangan Orbital Foundry"
    >
      <div className="flex max-h-[90vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-[#243450] bg-[#09101E] text-slate-100 shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between gap-3 border-b border-[#1D2B44] bg-[#0C1426] px-4 py-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg border border-sky-500/40 bg-sky-500/15 text-sky-400">
              <BookOpen className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-sm font-bold tracking-wide text-slate-100 sm:text-base">
                {isFirstVisit
                  ? "Selamat Datang di ORBITAL FOUNDRY"
                  : "Flight Manual & Panduan Fisika"}
              </h2>
              <p className="text-[11px] text-slate-400">
                Simulator roket 2D fisika nyata dengan Infinite Build Area — pelajari dasar merakit, Gravity Turn, dan orbit.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => onClose(true)}
            className="rounded-lg border border-slate-700 bg-slate-900 p-1.5 text-slate-400 transition hover:border-slate-500 hover:text-white cursor-pointer"
            aria-label="Tutup Panduan"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Navigation Tabs */}
        <div className="flex items-center gap-1 overflow-x-auto border-b border-[#1A263D] bg-[#0B1221] px-3 py-2">
          {FLIGHT_MANUAL_SECTIONS.map((sec) => {
            const active = !showGlossary && activeTab === sec.id;
            return (
              <button
                key={sec.id}
                type="button"
                onClick={() => {
                  setShowGlossary(false);
                  setActiveTab(sec.id);
                }}
                className={`flex shrink-0 items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition cursor-pointer ${
                  active
                    ? "border-sky-400/60 bg-sky-500/20 text-sky-200"
                    : "border-transparent bg-[#111B2E] text-slate-400 hover:border-slate-700 hover:text-slate-200"
                }`}
              >
                {TAB_ICONS[sec.id]}
                <span>{sec.shortTitle}</span>
              </button>
            );
          })}
          <button
            type="button"
            onClick={() => setShowGlossary(true)}
            className={`flex shrink-0 items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition cursor-pointer ${
              showGlossary
                ? "border-amber-400/60 bg-amber-500/20 text-amber-200"
                : "border-transparent bg-[#111B2E] text-slate-400 hover:border-slate-700 hover:text-slate-200"
            }`}
          >
            <Info className="h-3.5 w-3.5" />
            <span>Glosarium HUD</span>
          </button>
        </div>

        {/* Content Body */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4">
          {!showGlossary ? (
            <>
              <div>
                <h3 className="text-sm font-bold text-sky-300 sm:text-base">
                  {section.title}
                </h3>
                <p className="mt-1 text-xs leading-relaxed text-slate-300 sm:text-[13px]">
                  {section.intro}
                </p>
              </div>

              <div className="grid gap-3">
                {section.steps.map((step, idx) => (
                  <div
                    key={step.heading}
                    className="rounded-xl border border-[#1E2B44] bg-[#0D1628]/90 p-3.5"
                  >
                    <div className="flex items-start gap-2.5">
                      <span className="font-mono-num flex h-5 w-5 shrink-0 items-center justify-center rounded-full border border-sky-500/40 bg-sky-500/15 text-[11px] font-bold text-sky-300">
                        {idx + 1}
                      </span>
                      <div className="min-w-0 flex-1 space-y-1.5">
                        <h4 className="text-xs font-semibold text-slate-100 sm:text-[13px]">
                          {step.heading}
                        </h4>
                        <p className="text-xs leading-relaxed text-slate-300">
                          {step.detail}
                        </p>
                        {step.highlight && (
                          <div className="flex items-start gap-1.5 rounded-lg border border-amber-500/30 bg-amber-500/10 px-2.5 py-1.5 text-[11px] text-amber-200">
                            <Compass className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-400" />
                            <span>{step.highlight}</span>
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </>
          ) : (
            <>
              <div>
                <h3 className="text-sm font-bold text-amber-300 sm:text-base">
                  Glosarium Metrik & Instrumen Penerbangan
                </h3>
                <p className="mt-1 text-xs text-slate-300">
                  Kamu juga bisa mengklik langsung setiap angka di HUD (ALT, VEL, AP, PE, MACH, Q, G, TWR, Δv, AERO) saat bermain untuk melihat penjelasannya secara instan.
                </p>
              </div>
              <div className="grid gap-2.5 sm:grid-cols-2">
                {Object.values(METRIC_HELP).map((m) => (
                  <div
                    key={m.id}
                    className="rounded-xl border border-[#1E2B44] bg-[#0D1628]/90 p-3 space-y-1.5"
                  >
                    <div className="flex items-center gap-2">
                      <span className="font-mono-num rounded border border-sky-500/40 bg-sky-500/15 px-1.5 py-0.5 text-[10px] font-bold text-sky-300">
                        {m.label}
                      </span>
                      <span className="text-xs font-semibold text-slate-100">
                        {m.title}
                      </span>
                    </div>
                    <p className="text-[11px] leading-relaxed text-slate-300">
                      {m.summary}
                    </p>
                    <p className="text-[11px] leading-relaxed text-emerald-300/90">
                      Tips: {m.tip}
                    </p>
                  </div>
                ))}
              </div>
            </>
          )}
        </div>

        {/* Footer */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#1D2B44] bg-[#0C1426] px-4 py-2.5">
          <span className="text-[11px] text-slate-400">
            Tips: Klik ikon <strong className="text-sky-300">(i)</strong> pada part mana saja di VAB atau klik angka HUD untuk melihat deskripsi cepat.
          </span>
          <button
            type="button"
            onClick={() => onClose(true)}
            className="rounded-lg bg-amber-500 px-4 py-1.5 text-xs font-bold tracking-wide text-slate-950 uppercase transition hover:bg-amber-400 cursor-pointer"
          >
            {isFirstVisit ? "Mulai Merakit & Terbang" : "Mengerti, Tutup"}
          </button>
        </div>
      </div>
    </div>
  );
}
