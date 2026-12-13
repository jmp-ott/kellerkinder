import {
  Suspense,
  lazy,
  useCallback,
  useEffect,
  useMemo,
  useState,
} from "react";
import type { Training } from "./sim/debrief";
import type { Match } from "./sim/match";
import {
  GROWTH,
  addPractice,
  addTraining,
  withProgress,
  type Progress,
} from "./sim/progress";
import {
  finished,
  fixtures,
  matchSeed,
  memoryFor,
  recentTargets,
  recordDay,
  teamById,
  type Season,
} from "./sim/season";
import { NORDWIND } from "./sim/teams";
import type { Team } from "./sim/types";
import type { OpponentMemory } from "./sim/ai";
import { loadProgress, saveProgress } from "./state/progress";
import { loadSeason, resetAll, saveSeason } from "./state/save";
import {
  loadSettings,
  saveSettings,
  type TacticSettings,
} from "./state/tactics";
import Home from "./ui/Home";
import League from "./ui/League";
import NavBar, { type Tab } from "./ui/NavBar";
import OpponentReport from "./ui/OpponentReport";
import SeasonEnd from "./ui/SeasonEnd";
import TacticsScreen from "./ui/TacticsScreen";
import TestMatch from "./ui/TestMatch";

// Der Match-Bildschirm mit der Grafik wird erst nach dem Start geladen, aber gleich im Hintergrund vorgeholt
const loadMatch = () => import("./ui/MatchScreen");
const MatchScreen = lazy(loadMatch);

export default function App() {
  useEffect(() => {
    const t = setTimeout(loadMatch, 1500);
    return () => clearTimeout(t);
  }, []);
  const [screen, setScreen] = useState<"tabs" | "test" | "match">("tabs");
  const [tab, setTab] = useState<Tab>("start");
  const [report, setReport] = useState(false);
  // Gegner, Zufallswert und Gedächtnis, festgehalten beim Anpfiff
  const [live, setLive] = useState<{
    opponent: Team;
    seed: number;
    memory?: OpponentMemory;
  } | null>(null);

  const [settings, setSettingsState] = useState<TacticSettings>(loadSettings);
  const setSettings = useCallback((s: TacticSettings) => {
    setSettingsState(s);
    saveSettings(s);
  }, []);
  const [progress, setProgressState] = useState<Progress>(loadProgress);
  const updateProgress = useCallback((f: (p: Progress) => Progress) => {
    setProgressState((p) => {
      const next = f(p);
      saveProgress(next);
      return next;
    });
  }, []);
  const [season, setSeasonState] = useState<Season>(loadSeason);

  const own = useMemo(() => withProgress(NORDWIND, progress), [progress]);
  const done = finished(season);
  const day = season.day + 1;
  const oppId = done ? null : fixtures(day)[0].away;
  const opponent = oppId ? teamById(oppId, own) : null;
  const memory = useMemo(
    () => (oppId ? memoryFor(season, oppId) : undefined),
    [season, oppId],
  );
  const history = useMemo(() => recentTargets(season), [season]);

  // Nach dem Match: Ergebnis eintragen, das andere Spiel simulieren, Spielpraxis gutschreiben
  const onPlayed = useCallback(
    (m: Match) => {
      setSeasonState((s) => {
        const next = recordDay(s, own, m);
        saveSeason(next);
        return next;
      });
      updateProgress((p) => addPractice(p, NORDWIND));
    },
    [own, updateProgress],
  );

  const onTrain = (t: Training) => {
    if (t.kind === "attr")
      updateProgress((p) => addTraining(p, t.player, t.attr));
    else if (t.kind === "tactic")
      setSettings({
        ...settings,
        einstudiert: {
          ...settings.einstudiert,
          [t.tactic]: Math.min(
            100,
            settings.einstudiert[t.tactic] + GROWTH.tactic,
          ),
        },
      });
    else
      setSettings({
        ...settings,
        buyRules: { ...settings.buyRules, ...t.rules },
      });
  };

  const reload = () => {
    setSeasonState(loadSeason());
    setSettingsState(loadSettings());
    setProgressState(loadProgress());
    setTab("start");
  };
  const reset = (number = 1) => {
    resetAll(number);
    reload();
  };

  if (screen === "test") return <TestMatch onBack={() => setScreen("tabs")} />;
  if (screen === "match" && live)
    return (
      <Suspense
        fallback={
          <p className="text-ink-3 p-6 text-center text-[15px]">
            Match wird geladen …
          </p>
        }
      >
        <MatchScreen
          own={own}
          opponent={live.opponent}
          seed={live.seed}
          memory={live.memory}
          settings={settings}
          onSettings={setSettings}
          onPlayed={onPlayed}
          onTrain={onTrain}
          onExit={() => {
            setScreen("tabs");
            setTab("start");
          }}
        />
      </Suspense>
    );

  return (
    <>
      <main
        className="mx-auto flex min-h-full max-w-[430px] flex-col px-4"
        style={{
          paddingTop: "max(env(safe-area-inset-top), 20px)",
          paddingBottom: "calc(max(env(safe-area-inset-bottom), 0px) + 90px)",
        }}
      >
        {tab === "taktik" && opponent && (
          <TacticsScreen
            settings={settings}
            onChange={setSettings}
            opponent={opponent}
            history={history}
            memory={memory}
          />
        )}
        {tab === "taktik" && !opponent && (
          <p className="text-ink-2 text-[15px]">
            Die Saison ist vorbei. Starte unter Start eine neue.
          </p>
        )}
        {tab === "liga" && (
          <League
            season={season}
            own={own}
            onReload={reload}
            onReset={() => reset(1)}
            onTest={() => setScreen("test")}
          />
        )}
        {tab === "start" && done && (
          <SeasonEnd
            season={season}
            own={own}
            onNew={() => reset(season.number + 1)}
          />
        )}
        {tab === "start" && !done && (
          <Home
            season={season}
            own={own}
            settings={settings}
            onStart={() => {
              if (!opponent) return;
              setLive({ opponent, seed: matchSeed(season, day, 0), memory });
              setScreen("match");
            }}
            onTactics={() => setTab("taktik")}
            onReport={() => setReport(true)}
          />
        )}
      </main>
      <NavBar tab={tab} onTab={setTab} />
      {report && opponent && (
        <OpponentReport
          opponent={opponent}
          memory={memory ?? { A: 0, B: 0 }}
          past={season.results.filter(
            (r) => r.away === opponent.id && r.home === own.id,
          )}
          onClose={() => setReport(false)}
        />
      )}
    </>
  );
}
