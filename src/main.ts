import './style.css';
import { suggestedLevels, unlockedLevels } from './core/records';
import { SANDBOX_ENEMIES, createSandbox } from './core/sandbox';
import type { RunSave } from './core/save';
import type { Levels } from './data/levels';
import { langTag, setLanguage, type Lang } from './i18n';
import { showCodex } from './ui/codexView';
import { showCombat } from './ui/combatView';
import { installHold } from './ui/hold';
import { setVibrationEnabled } from './ui/haptics';
import { showRun } from './ui/runView';
import type { Settings } from './ui/settings';
import { setSoundEnabled, unlockAudio } from './ui/sound';
import { guideDue, loadGrimoire, loadRecords, loadRun, loadSettings, saveGuide, saveSettings } from './ui/storage';
import { showGrimoire, showRecords, showSettings, showLevelPicker, showTitle } from './ui/titleView';
import { setEffectsEnabled } from './ui/weatherFx';

const app = document.querySelector<HTMLDivElement>('#app');
if (!app) throw new Error('#app element not found');
const root: HTMLElement = app;

/** Discovered recipes, kept across runs. Loaded once and updated in place. */
const grimoire = loadGrimoire();

/** Finished runs and the weather levels they unlocked. Loaded once and updated in place. */
const records = loadRecords();

const settings = loadSettings();
applySettings(settings);

// Phones only allow sound after the player first touches the screen.
document.addEventListener('pointerdown', unlockAudio);
installHold();

/** The first fight's guide. */
const guide = { due: () => guideDue(records), done: () => saveGuide('done') };

function applySettings(s: Settings): void {
  applyLanguage(s.language);
  setSoundEnabled(s.sound);
  setVibrationEnabled(s.vibration);
  setEffectsEnabled(s.effects);
  document.documentElement.classList.toggle('calm', !s.effects);
}

function applyLanguage(lang: Lang): void {
  setLanguage(lang);
  document.documentElement.lang = langTag(lang);
}

function goToTitle(): void {
  window.scrollTo(0, 0);
  const saved = loadRun();
  showTitle(root, {
    onContinue: saved ? () => startRun({ resume: saved }) : undefined,
    onNewRun: newRun,
    onSandbox: () => startSandbox(0),
    onGrimoire: () => showGrimoire(root, grimoire, goToTitle),
    onCodex: () => showCodex(root, goToTitle),
    onRecords: () => showRecords(root, records, goToTitle),
    onSettings: () =>
      showSettings(root, {
        settings,
        onLanguage: (lang) => {
          settings.language = lang;
          saveSettings(settings);
          applyLanguage(lang);
        },
        onToggle: (key, on) => {
          settings[key] = on;
          saveSettings(settings);
          applySettings(settings);
        },
        guideDue: guide.due,
        onGuide: () => saveGuide('again'),
        onBack: goToTitle,
      }),
  });
}

function startRun(start: { resume?: RunSave; levels?: Levels }): void {
  showRun(root, { onExit: goToTitle, onNewRun: newRun, grimoire, records, guide, ...start });
}

/** Starts a new run; after the first win, the player chooses weather levels first. */
function newRun(): void {
  window.scrollTo(0, 0);
  if (!records.best) return startRun({});
  showLevelPicker(root, {
    unlocked: unlockedLevels(records),
    selected: suggestedLevels(records),
    onStart: (levels) => startRun({ levels }),
    onBack: goToTitle,
  });
}

function startSandbox(enemyIndex: number): void {
  const enemy = SANDBOX_ENEMIES[enemyIndex % SANDBOX_ENEMIES.length] ?? 'trainingDummy';
  showCombat(root, {
    state: createSandbox(enemy, Math.floor(Math.random() * 2 ** 32)),
    onFinished: () => startSandbox(enemyIndex),
    onExit: goToTitle,
    onGuided: guide.due() ? guide.done : undefined,
    sandbox: { onNextEnemy: () => startSandbox(enemyIndex + 1) },
  });
}

goToTitle();
