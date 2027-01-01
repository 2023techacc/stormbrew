import { t } from '../i18n';
import { esc } from './dom';
import { playSfx } from './sound';

/** What a long press shows. `art` and `lines` are HTML; the title is plain text. */
export interface Info {
  title: string;
  art?: string;
  /** The frame's color around the picture. */
  color?: string;
  lines: string[];
}

/** Explains the element under the finger, or returns null when it has nothing to say. */
export type Explain = (key: string, el: HTMLElement) => Info | null;

const HOLD_MS = 420;
/** A finger that moves further than this is scrolling, not holding. */
const SLIP_PX = 12;

let explain: Explain = () => null;

/** The screen being shown says how its `data-info` keys are explained. */
export function setExplain(next: Explain): void {
  explain = next;
}

function infoFor(target: EventTarget | null): Info | null {
  if (!(target instanceof Element)) return null;
  const el = target.closest<HTMLElement>('[data-info]');
  const info = el && explain(el.dataset.info ?? '', el);
  if (info) return info;
  const titled = target.closest<HTMLElement>('[title]');
  return titled?.title ? { title: titled.title, lines: [] } : null;
}

function show(info: Info): void {
  document.querySelector('.info-overlay')?.remove();
  const overlay = document.createElement('div');
  overlay.className = 'overlay info-overlay';
  overlay.innerHTML = `
    <div class="info-panel" role="dialog" aria-label="${esc(info.title)}">
      <div class="info-head">
        ${info.art ? `<span class="info-art" style="--info-color: ${info.color ?? 'transparent'}">${info.art}</span>` : ''}
        <h2>${esc(info.title)}</h2>
      </div>
      ${info.lines.map((line) => `<p>${line}</p>`).join('')}
      <small class="muted">${esc(t('info.close'))}</small>
    </div>`;
  overlay.addEventListener('click', (event) => {
    event.stopPropagation();
    overlay.remove();
  });
  document.body.append(overlay);
  playSfx('select');
}

/**
 * Long press (or right-click) anything with an explanation to read it. Installed
 * once for the whole page, since screens replace their content all the time.
 */
export function installHold(): void {
  let timer: number | undefined;
  let from = { x: 0, y: 0 };
  /** The press already opened a panel, so letting go must not also tap the thing under it. */
  let swallow = false;
  const cancel = () => window.clearTimeout(timer);

  document.addEventListener('pointerdown', (event) => {
    cancel();
    swallow = false;
    if (!event.isPrimary || event.button !== 0) return;
    from = { x: event.clientX, y: event.clientY };
    const { target } = event;
    timer = window.setTimeout(() => {
      const info = infoFor(target);
      if (!info) return;
      swallow = true;
      show(info);
    }, HOLD_MS);
  });
  document.addEventListener('pointermove', (event) => {
    if (Math.hypot(event.clientX - from.x, event.clientY - from.y) > SLIP_PX) cancel();
  });
  document.addEventListener('pointerup', cancel);
  document.addEventListener('pointercancel', cancel);
  document.addEventListener(
    'click',
    (event) => {
      if (!swallow) return;
      swallow = false;
      event.stopPropagation();
      event.preventDefault();
    },
    true,
  );
  document.addEventListener('contextmenu', (event) => {
    const info = infoFor(event.target);
    if (!info && !swallow) return;
    event.preventDefault();
    cancel();
    // A phone also sends this during a long press, when the panel is already open.
    if (info && !swallow) {
      swallow = event.button !== 2;
      show(info);
    }
  });
}
