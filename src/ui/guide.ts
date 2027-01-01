import { t, type MessageKey } from '../i18n';
import { esc } from './dom';
import { playSfx } from './sound';

/** The first fight's guide: what each part of the screen is for, in the order you need it. */
export const GUIDE_STEPS: readonly { target: string; text: MessageKey }[] = [
  { target: '.enemy', text: 'guide.enemy' },
  { target: '.hand', text: 'guide.hand' },
  { target: '.player', text: 'guide.energy' },
  { target: '.forecast', text: 'guide.weather' },
  { target: '.stance', text: 'guide.out' },
  { target: '.cauldron', text: 'guide.cauldron' },
  { target: '[data-action="end-turn"]', text: 'guide.endTurn' },
];

const MARGIN = 6;

/** Lights up one part of the screen at a time with a short note. Nothing else can be tapped until it ends. */
export function showGuide(root: HTMLElement, onDone: () => void): void {
  let step = 0;
  const layer = document.createElement('div');
  layer.className = 'guide';

  const place = () => {
    const spot = layer.querySelector<HTMLElement>('.guide-spot');
    const note = layer.querySelector<HTMLElement>('.guide-note');
    const rect = root.querySelector(GUIDE_STEPS[step]?.target ?? '')?.getBoundingClientRect();
    if (!spot || !note || !rect) return;
    Object.assign(spot.style, {
      left: `${rect.left - MARGIN}px`,
      top: `${rect.top - MARGIN}px`,
      width: `${rect.width + MARGIN * 2}px`,
      height: `${rect.height + MARGIN * 2}px`,
    });
    // The note goes on the side with more room.
    const below = window.innerHeight - rect.bottom > rect.top;
    note.style.top = below ? `${rect.bottom + MARGIN * 3}px` : '';
    note.style.bottom = below ? '' : `${window.innerHeight - rect.top + MARGIN * 3}px`;
  };

  const draw = () => {
    const last = step === GUIDE_STEPS.length - 1;
    layer.innerHTML = `
      <div class="guide-spot"></div>
      <div class="guide-note" role="dialog" aria-live="polite">
        <p>${esc(t(GUIDE_STEPS[step]!.text))}</p>
        <div class="guide-buttons">
          ${last ? '<span></span>' : `<button class="text-button" data-guide="skip">${esc(t('guide.skip'))}</button>`}
          <small class="muted">${step + 1}/${GUIDE_STEPS.length}</small>
          <button class="primary-button" data-guide="next">${esc(t(last ? 'guide.start' : 'guide.next'))}</button>
        </div>
      </div>`;
    place();
    layer.querySelector<HTMLElement>('[data-guide="next"]')?.focus({ preventScroll: true });
  };

  const close = () => {
    window.removeEventListener('resize', place);
    layer.remove();
    onDone();
  };
  layer.addEventListener('click', (event) => {
    event.stopPropagation();
    const button = (event.target as HTMLElement).closest<HTMLElement>('[data-guide]');
    if (!button) return;
    playSfx('tap');
    step += 1;
    if (button.dataset.guide === 'skip' || step >= GUIDE_STEPS.length) close();
    else draw();
  });
  window.addEventListener('resize', place);
  document.body.append(layer);
  draw();
}
