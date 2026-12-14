// Pages before the maze: language, requirements, preparation, participant code, consent, demographics, SBSOD.
// Everything is shown in #intro; the answers go to the recorder (CSV logs + uploader) made by main.js.
import { consentPdf } from './consent.js';
import { LANGUAGES, language, setLanguage, t } from './i18n.js';
import { download, int } from './log.js';
import { CONSENT, GENDERS, oneLine, participantCode, SBSOD_ITEMS, sbsodScore } from './questionnaire.js';

const box = document.getElementById('intro');

/** el('p', {className: 'x'}, 'text', child, …) */
export function el(tag, props = {}, ...children) {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children.flat().filter((c) => c != null && c !== false));
  return node;
}

function page(...nodes) {
  box.replaceChildren(...nodes.flat().filter((n) => n != null && n !== false));
  box.hidden = false;
  box.scrollTop = 0;
  window.scrollTo(0, 0);
}

/** Withdrawal before the maze: asks once, deletes everything uploaded so far, ends the session. */
async function withdrawNow(recorder) {
  if (!window.confirm(t('withdrawConfirm'))) return;
  page(el('h1', { textContent: t('withdrawnTitle') }), el('p', { textContent: t('deleting') }));
  const ok = await recorder.withdraw();
  page(el('h1', { textContent: t('withdrawnTitle') }),
    el('p', { className: 'pre', textContent: ok ? t('deleted') : t('deleteFailed', t('contact'), recorder.participant) }));
}

const withdrawButton = (recorder) => button(t('withdraw'), () => withdrawNow(recorder), 'secondary');

/** A page with one line of text (loading, errors). */
export function message(text) {
  page(el('p', { className: 'pre', textContent: text }));
}

const error = () => el('p', { className: 'error', role: 'alert' });
const button = (text, onClick, className = '') => {
  const b = el('button', { type: 'button', textContent: text, className });
  b.addEventListener('click', onClick);
  return b;
};

let groups = 0;
/** Radio buttons. options: [[value, label]]. Returns {node, value()}. */
export function choice(options, { inline = false, labelledBy = null } = {}) {
  const name = `choice-${++groups}`;
  const inputs = [];
  const node = el('div', { className: inline ? 'choice inline' : 'choice', role: 'radiogroup' },
    options.map(([value, label]) => {
      const input = el('input', { type: 'radio', name, value: String(value) });
      inputs.push(input);
      return el('label', {}, input, el('span', { textContent: label }));
    }));
  if (labelledBy) node.setAttribute('aria-labelledby', labelledBy);
  return { node, value: () => inputs.find((i) => i.checked)?.value ?? null };
}

/** Number scale 1..n with words at both ends (SBSOD, confidence). */
export function scale(n, low, high, labelledBy) {
  const c = choice(Array.from({ length: n }, (_, i) => [i + 1, String(i + 1)]), { inline: true, labelledBy });
  c.node.classList.add('scale');
  return { node: el('div', { className: 'scale-row' }, el('span', { className: 'anchor', textContent: low }), c.node,
    el('span', { className: 'anchor', textContent: high })), value: c.value };
}

let questionIds = 0;
const question = (text, control) => {
  const id = `q-${++questionIds}`;
  return el('div', { className: 'question' }, el('p', { id, className: 'question-text', textContent: text }),
    typeof control === 'function' ? control(id) : control);
};

/** "You skipped N questions" once, then lets the participant go on. */
function skipCheck(errorEl) {
  let warnedFor = -1;
  return (missing) => {
    if (missing === 0 || missing === warnedFor) return true;
    warnedFor = missing;
    errorEl.textContent = t('unanswered', missing);
    return false;
  };
}

// ---------- Pages ----------

function chooseLanguage() {
  return new Promise((resolve) => {
    page(
      el('h1', { textContent: 'Maze study · Labyrinth-Studie' }),
      el('p', { textContent: 'Please choose your language. · Bitte wählen Sie Ihre Sprache.' }),
      el('div', { className: 'buttons' }, Object.entries(LANGUAGES).map(([code, name]) => button(name, () => {
        setLanguage(code);
        const test = document.getElementById('test-mode');
        test.textContent = t('testMode');
        test.title = t('testModeHint');
        resolve();
      }))),
    );
  });
}

function stop(text, title = t('sorryTitle')) {
  page(el('h1', { textContent: title }), el('p', { textContent: text }), el('p', { textContent: t('closeNow') }));
  return new Promise(() => {}); // the end
}

async function requirements() {
  const yesNo = () => choice([['yes', t('yes')], ['no', t('no')]], { inline: true });
  const adult = yesNo();
  const computer = yesNo();
  const mouse = yesNo();
  const err = error();
  const answer = await new Promise((resolve) => {
    page(
      el('h1', { textContent: t('reqTitle') }),
      question(t('reqAdult'), adult.node),
      question(t('reqComputer'), computer.node),
      question(t('reqMouse'), mouse.node),
      err,
      button(t('continue'), () => {
        const a = [adult.value(), computer.value(), mouse.value()];
        if (a.includes(null)) err.textContent = t('reqAnswerAll');
        else resolve(a);
      }),
    );
  });
  if (answer[0] === 'no') return stop(t('sorryAdult'));
  if (answer[1] === 'no') return stop(t('sorryComputer'));
  if (answer[2] === 'no') {
    const ok = await new Promise((resolve) => {
      page(el('h1', { textContent: t('mouseTitle') }), el('p', { textContent: t('mouseText') }),
        el('div', { className: 'buttons' }, button(t('mouseReady'), () => resolve(true)),
          button(t('mouseNone'), () => resolve(false), 'secondary')));
    });
    if (!ok) return stop(t('sorryMouse'));
  }
  return undefined;
}

function prepare() {
  return new Promise((resolve) => {
    page(el('h1', { textContent: t('roomTitle') }), el('p', { className: 'pre', textContent: t('roomText') }),
      button(t('continue'), resolve));
  });
}

/** Returns {participant, studyCode} once the code is complete and the study code is accepted. */
function participantPage({ studyCode: given, checkCode }) {
  return new Promise((resolve) => {
    const input = (props) => el('input', { spellcheck: false, autocomplete: 'off', ...props });
    const father = input({ maxLength: 2, className: 'code-part', placeholder: 'MU' });
    const day = input({ inputMode: 'numeric', maxLength: 2, className: 'code-part', placeholder: '29' });
    const mother = input({ maxLength: 2, className: 'code-part', placeholder: 'NA' });
    const code = input({ value: given ?? '' });
    const result = el('strong', { className: 'code-result', textContent: '– – – – – –' });
    const err = error();
    const update = () => { result.textContent = participantCode(father.value, day.value, mother.value) ?? '– – – – – –'; };
    for (const i of [father, day, mother]) i.addEventListener('input', update);
    const field = (label, example, control) => el('label', { className: 'code-field' },
      el('span', { textContent: label }), el('span', { className: 'example', textContent: example }), control);
    const go = button(t('continue'), async () => {
      const participant = participantCode(father.value, day.value, mother.value);
      const d = Number(day.value.trim());
      if (participantCode(father.value, 1, 'AA') === null) err.textContent = t('idBadFather');
      else if (!Number.isInteger(d) || d < 1 || d > 31) err.textContent = t('idBadDay');
      else if (participantCode('AA', 1, mother.value) === null) err.textContent = t('idBadMother');
      if (!participant) return;
      go.disabled = true;
      err.textContent = t('checking');
      const check = await checkCode(code.value.trim());
      go.disabled = false;
      if (check !== 'ok') {
        err.textContent = check === 'wrong' ? t('wrongCode') : t('offline');
        return;
      }
      err.textContent = '';
      resolve({ participant, studyCode: code.value.trim() });
    });
    page(
      el('h1', { textContent: t('idTitle') }),
      el('p', { textContent: t('idText') }),
      field(t('idFather'), t('idFatherExample'), father),
      field(t('idDay'), t('idDayExample'), day),
      field(t('idMother'), t('idMotherExample'), mother),
      el('p', { className: 'hint', textContent: t('idUmlauts') }),
      el('p', { className: 'code-line' }, `${t('idResult')} `, result, el('span', { className: 'hint', textContent: `  (${t('idExample')})` })),
      given ? null : el('label', { className: 'code-field' }, el('span', { textContent: t('studyCode') }), code),
      err,
      go,
    );
    father.focus();
  });
}

/** Consent: read, tick, sign with the name. The PDF goes to the uploader; declining ends here. */
async function consent(recorder) {
  const c = CONSENT[language()];
  const today = new Date();
  const date = `${String(today.getDate()).padStart(2, '0')}.${String(today.getMonth() + 1).padStart(2, '0')}.${today.getFullYear()}`;
  const blocks = c.blocks.map((b) => {
    if (b.h) return el('h2', { textContent: b.h });
    if (b.p) return el('p', { textContent: b.p });
    if (b.table) return el('table', {}, el('tbody', {}, b.table.map(([k, v]) => el('tr', {}, el('th', { textContent: k }), el('td', { textContent: v })))));
    return el(b.ol ? 'ol' : 'ul', {}, (b.ol ?? b.ul).map((item) => el('li', { textContent: item })));
  });
  const checks = c.checks.map((text) => {
    const input = el('input', { type: 'checkbox' });
    return { input, node: el('label', { className: 'check' }, input, el('span', { textContent: text })) };
  });
  const name = el('input', { autocomplete: 'name', spellcheck: false });
  const err = error();
  const signed = await new Promise((resolve) => {
    const sign = button(t('consentSign'), async () => {
      const fullName = oneLine(name.value, 200);
      if (!checks.every((ch) => ch.input.checked) || fullName.length < 2) {
        err.textContent = t('consentMissing');
        return;
      }
      sign.disabled = true;
      err.textContent = t('consentSaving');
      try {
        const pdf = await consentPdf({ lang: language(), name: fullName, date, participant: recorder.participant,
          session: recorder.session });
        resolve(pdf);
      } catch (e) {
        console.error(e);
        err.textContent = t('cantStart', e.message);
        sign.disabled = false;
      }
    });
    page(
      el('h1', { textContent: c.title }),
      el('div', { className: 'consent' }, blocks),
      checks.map((ch) => ch.node),
      el('label', { className: 'code-field' }, el('span', { textContent: t('consentName') }), name),
      el('p', {}, `${t('consentDate')}: ${date}`),
      err,
      el('div', { className: 'buttons' }, sign, button(t('consentDecline'), () => resolve(null), 'secondary')),
    );
  });
  if (!signed) return stop(t('declinedText'), t('declinedTitle'));
  recorder.uploader.pdfs.consent = signed.base64;
  recorder.upload();
  await new Promise((resolve) => {
    page(
      el('h1', { textContent: c.title }),
      el('p', { className: 'ok', textContent: t('consentSigned') }),
      el('div', { className: 'buttons' },
        button(t('consentCopy'), () => download(recorder.uploader.fileName('consent'), signed.blob), 'secondary'),
        button(t('continue'), resolve)),
      el('div', { className: 'buttons withdraw' }, withdrawButton(recorder)),
    );
  });
  return undefined;
}

function demographics(recorder) {
  return new Promise((resolve) => {
    const age = el('input', { type: 'number', min: 18, max: 120, step: 1, className: 'short' });
    const gender = choice(GENDERS.map((g) => [g, t('genders')[g]]));
    const profession = el('input', { maxLength: 200 });
    const err = error();
    const skipOk = skipCheck(err);
    page(
      el('h1', { textContent: t('demoTitle') }),
      question(t('demoAge'), age),
      question(t('demoGender'), gender.node),
      question(t('demoProfession'), profession),
      err,
      button(t('continue'), () => {
        const a = age.value.trim();
        if (a && (!/^\d+$/.test(a) || Number(a) < 18 || Number(a) > 120)) {
          err.textContent = t('badAge');
          return;
        }
        const answers = { age: a ? Number(a) : null, gender: gender.value(), profession: oneLine(profession.value, 200) };
        if (!skipOk([answers.age, answers.gender, answers.profession].filter((v) => v == null || v === '').length)) return;
        resolve(answers);
      }),
      el('div', { className: 'buttons withdraw' }, withdrawButton(recorder)),
    );
  });
}

function sbsod(recorder) {
  return new Promise((resolve) => {
    const items = SBSOD_ITEMS[language()].map((text, i) => {
      const id = `sbsod-${i + 1}`;
      const s = scale(7, t('agree'), t('disagree'), id);
      return { s, node: el('div', { className: 'question' }, el('p', { id, className: 'question-text', textContent: `${i + 1}. ${text}` }), s.node) };
    });
    const err = error();
    const skipOk = skipCheck(err);
    page(
      el('h1', { textContent: t('sbsodTitle') }),
      el('p', { textContent: t('sbsodText') }),
      items.map((item) => item.node),
      err,
      button(t('continue'), () => {
        const answers = items.map((item) => (item.s.value() === null ? null : Number(item.s.value())));
        if (!skipOk(answers.filter((a) => a === null).length)) return;
        resolve(answers);
      }),
      el('div', { className: 'buttons withdraw' }, withdrawButton(recorder)),
    );
  });
}

/** Debrief form after a trial, inside the game's full screen. Calls done(answers) on submit. */
export function debriefForm(texts, done, onWithdraw) {
  const diff = () => choice(t('difficulty').map((label, i) => [i + 1, label]), { inline: true });
  const layout = diff();
  const pointing = diff();
  const confidence = (id) => scale(7, t('leastConfident'), t('mostConfident'), id);
  let conf;
  const strategies = el('textarea', { rows: 3, maxLength: 2000 });
  const comments = el('textarea', { rows: 2, maxLength: 2000 });
  const err = error();
  const skipOk = skipCheck(err);
  const form = el('div', { className: 'form' },
    question(texts.layout, layout.node),
    question(texts.pointing, pointing.node),
    question(texts.confidence, (id) => {
      conf = confidence(id);
      return conf.node;
    }),
    question(texts.strategies, strategies),
    question(texts.comments, comments),
    err,
    button(t('debriefSave'), () => {
      const n = (v) => (v === null ? null : Number(v));
      const answers = { layout: n(layout.value()), pointing: n(pointing.value()), confidence: n(conf.value()),
        strategies: oneLine(strategies.value), comments: oneLine(comments.value) };
      // The comments are optional anyway: only the first four count as skipped.
      const missing = [answers.layout, answers.pointing, answers.confidence].filter((v) => v === null).length
        + (answers.strategies ? 0 : 1);
      if (!skipOk(missing)) return;
      done(answers);
    }),
    el('div', { className: 'buttons withdraw' }, button(t('withdraw'), () => {
      if (window.confirm(t('withdrawConfirm'))) onWithdraw();
    }, 'secondary')),
  );
  return form;
}

/** The whole intro. recorderFor(participant, studyCode) makes the CSV logs and uploader. Resolves with the recorder. */
export async function runIntro({ studyCode, checkCode, recorderFor }) {
  await chooseLanguage();
  await requirements();
  await prepare();
  const { participant, studyCode: code } = await participantPage({ studyCode, checkCode });
  const recorder = recorderFor(participant, code);
  await consent(recorder);
  const demo = await demographics(recorder);
  const answers = await sbsod(recorder);
  const score = sbsodScore(answers);
  recorder.logs.questionnaire.write(participant, recorder.session, language(), demo.age === null ? '' : int(demo.age),
    demo.gender ?? '', demo.profession, ...answers.map((a) => (a === null ? '' : int(a))),
    int(answers.filter((a) => a !== null).length), score ?? '');
  recorder.upload();
  box.hidden = true;
  return recorder;
}
