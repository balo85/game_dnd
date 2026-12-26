import type { GameContext } from '../core/context';
import { t } from '../core/i18n';
import { metAt } from '../core/memorial';
import type { Session } from '../core/session';
import type { MonsterDef } from '../rules/data';
import { h } from './dom';
import { PageScreen } from './page';

/** A portrait picture in the 4:5 shape that social networks show whole. */
const WIDTH = 1080;
const HEIGHT = 1350;
const TEXT_WIDTH = 830;
const SPRITE = 448;
const INK = '#3a2214';
const RED = '#8a2a2c';

async function picture(src: string): Promise<HTMLImageElement> {
  const image = new Image();
  image.src = src;
  await image.decode();
  return image;
}

/** Splits a text into lines that fit the card. */
function wrap(g: CanvasRenderingContext2D, text: string): string[] {
  const lines: string[] = [];
  for (const word of text.split(' ')) {
    const longer = lines.length ? `${lines.at(-1)} ${word}` : word;
    if (lines.length && g.measureText(longer).width <= TEXT_WIDTH) lines[lines.length - 1] = longer;
    else lines.push(word);
  }
  return lines;
}

/** Draws a monster on parchment, with its land and the monk's note. */
async function drawCard(ctx: GameContext, m: MonsterDef, biome: string): Promise<Blob> {
  const [paper, sprite] = await Promise.all([picture(ctx.assets.images.card_parchment), picture(m.sprite)]);
  const canvas = h('canvas', '', { width: String(WIDTH), height: String(HEIGHT) });
  const g = canvas.getContext('2d')!;
  g.imageSmoothingEnabled = false;
  g.drawImage(paper, 0, 0, WIDTH, HEIGHT);
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  /** Writes one line, smaller when it is too long. */
  const write = (text: string, y: number, size: number, color: string, font = '"Jersey 15"'): void => {
    g.font = `${size}px ${font}`;
    const fit = Math.min(1, TEXT_WIDTH / g.measureText(text).width);
    g.font = `${Math.floor(size * fit)}px ${font}`;
    g.fillStyle = color;
    g.fillText(text, WIDTH / 2, y);
  };
  write(t(m.name_key), 168, 92, RED, '"Pixelify Sans"');
  // Whole multiples keep the pixels square.
  const scale = Math.max(1, Math.floor(SPRITE / Math.max(sprite.width, sprite.height)));
  const [w, tall] = [sprite.width * scale, sprite.height * scale];
  g.drawImage(sprite, Math.round((WIDTH - w) / 2), 700 - tall, w, tall);
  write(t('ui.card.found', { biome: t(ctx.data.biomes[biome].name_key) }), 772, 52, INK);
  write(t('ui.bestiary.note'), 866, 48, RED);
  g.font = '56px "Jersey 15"';
  wrap(g, t(m.bestiary.monk_note_key)).forEach((line, i) => write(line, 930 + i * 58, 56, INK));
  write(t('app.title'), 1254, 40, RED);
  // `toBlob` waits for the browser to be idle, which can take seconds on a slow device while the game is drawn.
  const [, base64] = canvas.toDataURL('image/png').split(',');
  return new Blob([Uint8Array.from(atob(base64), (c) => c.charCodeAt(0))], { type: 'image/png' });
}

/** Preview of the card of a monster, to share with an app of the phone or to save. */
export class CardScreen extends PageScreen {
  private url: string | null = null;
  private closed = false;
  private status = h('p', 'form-status', { role: 'status' }, t('ui.card.drawing'));

  constructor(ctx: GameContext, session: Session, m: MonsterDef) {
    super(ctx, t('ui.card.title'));
    this.panel.classList.add('card-page');
    this.panel.prepend(h('h2', '', {}, t('ui.card.title')));
    this.panel.insertBefore(this.status, this.back);
    this.rows = [[this.back]];
    drawCard(ctx, m, metAt(session, m)).then((blob) => { if (!this.closed) this.show(blob, m); }).catch((e: unknown) => {
      console.warn('Card not drawn', e);
      this.status.textContent = t('ui.card.failed');
    });
  }

  onClose(): void {
    this.closed = true;
    if (this.url) URL.revokeObjectURL(this.url);
  }

  private show(blob: Blob, m: MonsterDef): void {
    const file = new File([blob], `${m.id}.png`, { type: blob.type });
    this.url = URL.createObjectURL(blob);
    const name = t(m.name_key);
    this.body.append(h('img', 'card', { src: this.url, alt: t('ui.card.alt', { name }), draggable: 'false' }));
    const save = this.button('ui.card.save', () => {
      h('a', '', { href: this.url!, download: file.name }).click();
      this.status.textContent = t('ui.card.saved');
    });
    const data: ShareData = { files: [file], title: name };
    const canShare = navigator.canShare?.(data) ?? false;
    const buttons = canShare ? [this.button('ui.card.share', () => this.share(data)), save] : [save];
    this.status.textContent = t(canShare ? 'ui.card.hint' : 'ui.card.no_share');
    this.panel.insertBefore(h('div', canShare ? 'pair' : 'list', {}, ...buttons), this.back);
    this.rows = [buttons, [this.back]];
    this.focused = buttons[0];
    if (this.ctx.ui.top === this) this.onFocus();
  }

  private share(data: ShareData): void {
    navigator.share(data).catch((e: unknown) => {
      // Closing the list of apps is a choice, not a problem.
      if (e instanceof DOMException && e.name === 'AbortError') return;
      console.warn('Card not shared', e);
      this.status.textContent = t('ui.card.no_share');
    });
  }
}
