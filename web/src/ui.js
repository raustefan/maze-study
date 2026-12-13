// On-screen interface as HTML on top of the canvas (port of maze/game/ui.py): help text, crosshair,
// bird's-eye view circle, progress ring, status, question prompt and picture, full screens, pause menu.
const $ = (id) => document.getElementById(id);

export const VIEW_MASK_RADIUS = 0.9; // view circle, share of half the shorter screen side

export class Ui {
  constructor() {
    this.hud = $('hud');
    this.help = $('help');
    this.crosshair = $('crosshair');
    this.viewMask = $('view-mask');
    this.progressBox = $('progress');
    this.progressFill = this.progressBox.querySelector('.fill');
    this.progressLabel = $('progress-label');
    this.status = $('status');
    this.prompt = $('prompt');
    this.picture = $('picture');
    this.pictureImg = this.picture.querySelector('img');
    this.screen = $('screen');
    this.screenText = $('screen-text');
    this.gallery = $('gallery');
    this.screenBelow = $('screen-below');
    this.screenExtra = $('screen-extra');
    this.pause = $('pause');
    this.progressValue = null;
    window.addEventListener('resize', () => this.fitViewMask());
    this.fitViewMask();
  }

  setHelp(text) { this.help.textContent = text; }

  show(el, visible = true) { el.hidden = !visible; }

  setProgress(value, color) {
    const shown = Math.round(Math.min(Math.max(value, 0), 1) * 100);
    this.progressFill.style.stroke = color;
    if (shown === this.progressValue) return;
    this.progressValue = shown;
    this.progressFill.style.strokeDasharray = `${shown} 100`;
    this.progressLabel.textContent = `${shown}%`;
  }

  setStatus(text) { this.status.textContent = text; }

  setPrompt(text) { this.prompt.textContent = text; }

  showPicture(url) {
    this.pictureImg.src = url;
    this.show(this.picture);
  }

  /** Full screen: text, optionally a row of landmark pictures and a text under them, optional extra elements. */
  showScreen(text, { pictures = null, below = '', extra = [] } = {}) {
    this.screenText.textContent = text;
    this.gallery.replaceChildren(...(pictures ?? []).map((url) => Object.assign(new Image(), { src: url, alt: '' })));
    this.show(this.gallery, Boolean(pictures));
    this.screenBelow.textContent = below;
    this.screenExtra.replaceChildren(...extra);
    this.show(this.screen);
    this.show(this.prompt, false);
    this.show(this.picture, false);
  }

  hideScreen() { this.show(this.screen, false); }

  setBird(bird) {
    this.show(this.viewMask, bird);
    this.show(this.crosshair, !bird);
  }

  fitViewMask() {
    const r = (VIEW_MASK_RADIUS * Math.min(innerWidth, innerHeight)) / 2;
    this.viewMask.style.background = `radial-gradient(circle at 50% 50%, transparent ${0.85 * r}px, #000 ${r}px)`;
  }
}
