import { useCallback, useEffect, useState } from "react";
import type { GameCheats, RocketBlueprint } from "./engine/types";
import { PRESET_BLUEPRINTS } from "./engine/blueprints";
import type { GuideSection } from "./engine/guideData";
import { VabWorkspace } from "./components/VabWorkspace";
import { FlightWorkspace } from "./components/FlightWorkspace";
import { GuideModal } from "./components/GuideModal";

const STORAGE_BLUEPRINTS_KEY = "orbital_foundry_blueprints_v1";
const STORAGE_DRAFT_KEY = "orbital_foundry_draft_v1";
const STORAGE_CHEATS_KEY = "orbital_foundry_cheats_v1";
const STORAGE_GUIDE_SEEN_KEY = "orbital_foundry_guide_seen_v1";

const DEFAULT_CHEATS: GameCheats = {
  infiniteBuildArea: true,
  partClipping: true,
  infiniteFuel: false,
  noHeatDamage: false,
  noGravity: false,
  unbreakableParts: false
};

function cloneBlueprint(bp: RocketBlueprint): RocketBlueprint {
  return {
    ...bp,
    parts: bp.parts.map((p) => ({ ...p }))
  };
}

function loadSavedBlueprints(): RocketBlueprint[] {
  try {
    const raw = localStorage.getItem(STORAGE_BLUEPRINTS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function loadSavedCheats(): GameCheats {
  try {
    const raw = localStorage.getItem(STORAGE_CHEATS_KEY);
    if (!raw) return { ...DEFAULT_CHEATS };
    const parsed = JSON.parse(raw);
    return { ...DEFAULT_CHEATS, ...parsed };
  } catch {
    return { ...DEFAULT_CHEATS };
  }
}

function loadGuideSeen(): boolean {
  try {
    return localStorage.getItem(STORAGE_GUIDE_SEEN_KEY) === "1";
  } catch {
    return true;
  }
}

function loadDraftBlueprint(): RocketBlueprint {
  try {
    const raw = localStorage.getItem(STORAGE_DRAFT_KEY);
    if (!raw) return cloneBlueprint(PRESET_BLUEPRINTS[0]);
    const parsed = JSON.parse(raw);
    if (parsed && Array.isArray(parsed.parts) && parsed.parts.length > 0) {
      return cloneBlueprint(parsed);
    }
    return cloneBlueprint(PRESET_BLUEPRINTS[0]);
  } catch {
    return cloneBlueprint(PRESET_BLUEPRINTS[0]);
  }
}

export function App() {
  const [mode, setMode] = useState<"vab" | "flight">("vab");
  const [blueprint, setBlueprint] = useState<RocketBlueprint>(() =>
    loadDraftBlueprint()
  );
  const [savedBlueprints, setSavedBlueprints] = useState<RocketBlueprint[]>(() =>
    loadSavedBlueprints()
  );
  const [cheats, setCheats] = useState<GameCheats>(() => loadSavedCheats());
  const [launchCount, setLaunchCount] = useState(0);

  const [guideOpen, setGuideOpen] = useState(false);
  const [guideTab, setGuideTab] = useState<GuideSection["id"]>("vab");
  const [guideSeen, setGuideSeen] = useState<boolean>(() => loadGuideSeen());

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_DRAFT_KEY, JSON.stringify(blueprint));
    } catch {
      // Ignore storage quota errors
    }
  }, [blueprint]);

  useEffect(() => {
    try {
      localStorage.setItem(
        STORAGE_BLUEPRINTS_KEY,
        JSON.stringify(savedBlueprints)
      );
    } catch {
      // Ignore storage quota errors
    }
  }, [savedBlueprints]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_CHEATS_KEY, JSON.stringify(cheats));
    } catch {
      // Ignore storage quota errors
    }
  }, [cheats]);

  const handleOpenGuide = useCallback((tab: GuideSection["id"] = "vab") => {
    setGuideTab(tab);
    setGuideOpen(true);
  }, []);

  const handleCloseGuide = useCallback((dismissWelcome = true) => {
    setGuideOpen(false);
    if (dismissWelcome) {
      setGuideSeen(true);
      try {
        localStorage.setItem(STORAGE_GUIDE_SEEN_KEY, "1");
      } catch {
        // Ignore
      }
    }
  }, []);

  const handleSaveBlueprint = useCallback((bp: RocketBlueprint) => {
    const clean = cloneBlueprint({
      ...bp,
      id: bp.id.startsWith("preset-") ? `custom-${Date.now()}` : bp.id,
      updatedAt: Date.now()
    });
    setBlueprint(clean);
    setSavedBlueprints((prev) => {
      const idx = prev.findIndex((item) => item.id === clean.id);
      if (idx >= 0) {
        const next = [...prev];
        next[idx] = clean;
        return next;
      }
      return [clean, ...prev];
    });
  }, []);

  const handleDeleteSavedBlueprint = useCallback((id: string) => {
    setSavedBlueprints((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const handleToggleCheat = useCallback((key: keyof GameCheats) => {
    setCheats((prev) => ({ ...prev, [key]: !prev[key] }));
  }, []);

  const handleLaunch = useCallback((bp: RocketBlueprint) => {
    setBlueprint(cloneBlueprint(bp));
    setLaunchCount((n) => n + 1);
    setMode("flight");
  }, []);

  return (
    <div className="relative h-screen w-screen overflow-hidden">
      {mode === "flight" ? (
        <FlightWorkspace
          key={launchCount}
          blueprint={blueprint}
          cheats={cheats}
          onToggleCheat={handleToggleCheat}
          onOpenGuide={handleOpenGuide}
          onExitToVab={() => setMode("vab")}
        />
      ) : (
        <VabWorkspace
          blueprint={blueprint}
          savedBlueprints={savedBlueprints}
          cheats={cheats}
          onChangeBlueprint={setBlueprint}
          onSaveBlueprint={handleSaveBlueprint}
          onDeleteSavedBlueprint={handleDeleteSavedBlueprint}
          onToggleCheat={handleToggleCheat}
          onOpenGuide={handleOpenGuide}
          onLaunch={handleLaunch}
        />
      )}

      {/* Non-intrusive first-visit quick-start banner in VAB */}
      {mode === "vab" && !guideSeen && !guideOpen && (
        <div className="pointer-events-auto fixed bottom-16 right-3 z-30 flex max-w-xs items-start gap-2 rounded-xl border border-sky-400/50 bg-[#0A1324]/95 p-3 text-xs shadow-2xl backdrop-blur-md">
          <div className="flex-1 space-y-1.5">
            <div className="font-bold text-sky-300">
              Baru pertama kali bermain?
            </div>
            <p className="text-[11px] leading-relaxed text-slate-300">
              Klik ikon <strong>(i)</strong> di setiap part untuk melihat fungsi &amp; fisika nyatanya, atau buka panduan singkat cara merakit &amp; terbang ke orbit.
            </p>
            <div className="flex items-center gap-1.5 pt-0.5">
              <button
                type="button"
                onClick={() => handleOpenGuide("vab")}
                className="rounded-md bg-sky-500 px-2.5 py-1 text-[11px] font-bold text-slate-950 hover:bg-sky-400 cursor-pointer"
              >
                Lihat Panduan
              </button>
              <button
                type="button"
                onClick={() => handleCloseGuide(true)}
                className="rounded-md border border-slate-700 px-2 py-1 text-[11px] text-slate-300 hover:bg-slate-800 cursor-pointer"
              >
                Nanti Saja
              </button>
            </div>
          </div>
        </div>
      )}

      <GuideModal
        key={`${guideTab}-${guideOpen}`}
        open={guideOpen}
        initialTab={guideTab}
        isFirstVisit={!guideSeen}
        onClose={handleCloseGuide}
      />
    </div>
  );
}

export default App;
