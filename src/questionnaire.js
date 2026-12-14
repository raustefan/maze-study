// Questionnaire contents (English and German), the participant code and the SBSOD score.
// Pure functions and data: no DOM, so the tests can use them.

/** Santa Barbara Sense-of-Direction Scale (Hegarty et al., 2002): 15 items, 1 = strongly agree … 7 = strongly disagree. */
export const SBSOD_ITEMS = {
  en: [
    'I am very good at giving directions.',
    'I have a poor memory for where I left things.',
    'I am very good at judging distances.',
    'My "sense of direction" is very good.',
    'I tend to think of my environment in terms of cardinal directions (N, S, E, W).',
    'I very easily get lost in a new city.',
    'I enjoy reading maps.',
    'I have trouble understanding directions.',
    'I am very good at reading maps.',
    'I don\'t remember routes very well while riding as a passenger in a car.',
    'I don\'t enjoy giving directions.',
    'It\'s not important to me to know where I am.',
    'I usually let someone else do the navigational planning for long trips.',
    'I can usually remember a new route after I have traveled it only once.',
    'I don\'t have a very good "mental map" of my environment.',
  ],
  de: [
    'Ich bin sehr gut darin, Wegbeschreibungen zu geben.',
    'Ich kann mir schlecht merken, wo ich Dinge hingelegt habe.',
    'Ich bin sehr gut darin, Entfernungen einzuschätzen.',
    'Mein „Orientierungssinn“ ist sehr gut.',
    'Ich neige dazu, meine Umgebung in Himmelsrichtungen (N, S, O, W) zu denken.',
    'In einer neuen Stadt verirre ich mich sehr leicht.',
    'Ich lese gerne Karten.',
    'Ich habe Schwierigkeiten, Wegbeschreibungen zu verstehen.',
    'Ich bin sehr gut im Kartenlesen.',
    'Wenn ich als Beifahrer:in im Auto mitfahre, merke ich mir Strecken nicht sehr gut.',
    'Ich gebe nicht gerne Wegbeschreibungen.',
    'Es ist mir nicht wichtig zu wissen, wo ich bin.',
    'Bei langen Reisen überlasse ich die Routenplanung meistens jemand anderem.',
    'Ich kann mir eine neue Strecke meistens merken, nachdem ich sie nur ein einziges Mal zurückgelegt habe.',
    'Ich habe keine sehr gute „mentale Karte“ meiner Umgebung.',
  ],
};

/** Positively worded items: reverse scored (1 <-> 7), see "Instructions for scoring the SBSOD". */
export const SBSOD_REVERSED = [1, 3, 4, 5, 7, 9, 14];

/** answers: 15 values 1..7 or null (skipped). Returns the mean over the answered items after reversing the
 * positive ones: 1 = poor, 7 = good sense of direction; null if nothing was answered. */
export function sbsodScore(answers) {
  const scored = answers.map((a, i) => (a == null ? null : SBSOD_REVERSED.includes(i + 1) ? 8 - a : a))
    .filter((a) => a != null);
  return scored.length ? scored.reduce((x, y) => x + y, 0) / scored.length : null;
}

export const GENDERS = ['male', 'female', 'non-binary', 'not_disclosed'];

/** Debrief after every trial. */
export const DEBRIEF = {
  en: {
    layout: 'How hard was it to understand the environment\'s layout?',
    pointing: 'How hard was the pointing task?',
    confidence: 'In general, how confident were you with your answers?',
    strategies: 'Did you apply any strategies while going through the trial (either to memorize the environment or '
      + 'to find the correct directions in the pointing task)?',
    comments: 'Any comments you want to add?',
  },
  de: {
    layout: 'Wie schwer war es, den Aufbau der Umgebung zu verstehen?',
    pointing: 'Wie schwer war die Zeigeaufgabe?',
    confidence: 'Wie sicher waren Sie sich insgesamt bei Ihren Antworten?',
    strategies: 'Haben Sie in diesem Durchgang Strategien angewendet (um sich die Umgebung zu merken oder um im '
      + 'Zeigetest die richtigen Richtungen zu finden)?',
    comments: 'Möchten Sie noch etwas anmerken?',
  },
};

/** Letters as asked for the code: upper case, umlauts and accents without their marks, ß -> S. */
export function codeLetters(text) {
  return String(text ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/ß/g, 'S').toUpperCase()
    .replace(/[^A-Z]/g, '');
}

/** Participant code: 2 letters of the father's last name, the day of birth (2 digits), 2 letters of the mother's
 * first name, e.g. MU29NA. Returns null while a part is missing or wrong. */
export function participantCode(father, day, mother) {
  const f = codeLetters(father);
  const m = codeLetters(mother);
  const d = Number(String(day ?? '').trim());
  if (f.length !== 2 || m.length !== 2 || !Number.isInteger(d) || d < 1 || d > 31) return null;
  return `${f}${String(d).padStart(2, '0')}${m}`;
}

/** Free text for a CSV cell: one line, trimmed, at most `max` characters. */
export function oneLine(text, max = 2000) {
  return String(text ?? '').replace(/\s+/g, ' ').trim().slice(0, max);
}

/** Informed consent form. Blocks: {h}, {p}, {table: [[k, v]]}, {ol: []}, {ul: []}. */
export const CONSENT = {
  en: {
    title: 'Informed Consent Form',
    blocks: [
      { h: '1. Study information' },
      { table: [
        ['Study title', 'Survey vs. Route Exploration: Orientation in Digital 3D Environments'],
        ['Researchers', 'Ana Stojanovic, Sacha Macedo, Sofiya Pamaranova, Isabella Schwarz'],
        ['Institution / course', 'Universität Ulm, Theories and Applications of Navigation in Men and Machines'],
        ['Supervisor', 'Katharina Wünning, katharina.wuenning@uni-ulm.de'],
      ] },
      { p: 'You are invited to take part in a research study on how people find their way in a virtual environment. '
        + 'Please read this form carefully. Ask the researcher about anything that is unclear before you decide '
        + 'whether to take part.' },
      { h: '2. Purpose of the study' },
      { p: 'We want to understand how the way people learn a place, from a bird\'s-eye map or by moving through it in '
        + 'first person, affects how well they can later point toward a hidden landmark after being placed at an '
        + 'unfamiliar spot. We also examine how confident people feel about their answers.' },
      { p: 'The study uses a custom 3D environment that contains landmarks but no environmental cues. Your '
        + 'results will be compared with those of other participants as a group. They are not an evaluation of you, '
        + 'and there are no right or wrong ways to perform.' },
      { h: '3. What participation involves' },
      { p: 'You will take part in one session of about 60 minutes, with the following steps:' },
      { ol: ['Consent and instructions.', 'Questionnaire.', 'Practice trial.', 'Experimental trials.', 'End of session.'] },
      { p: 'We do not make audio or video recordings.' },
      { h: '4. Risks and discomforts' },
      { p: 'The risks are minimal and no greater than those of everyday computer use or playing a 3D video game. '
        + 'You may experience:' },
      { ul: ['eye strain or tiredness from looking at a screen.'] },
      { h: '5. Benefits' },
      { p: 'There is no direct personal benefit from taking part. Your participation contributes to research on '
        + 'spatial orientation and can inform the design of maps, navigation aids and virtual environments.' },
      { h: '6. Voluntary participation and withdrawal' },
      { p: 'Participation is voluntary. You may decline to take part, skip any question, or stop the session at any '
        + 'time without giving a reason. This will have no negative consequences for you.' },
      { p: 'If you withdraw during the session, your data will be deleted unless you agree otherwise. After the '
        + 'session we can no longer identify your data, so it cannot be removed.' },
      { h: '7. Confidentiality and data protection' },
      { table: [
        ['Data collected', 'Questionnaire answers, results from experiment trials'],
        ['Identifiers', 'Your name appears only on this consent form. Your study data carry a participant code, '
          + 'not your name.'],
        ['Access', 'Only the research team and the supervisor can access the data.'],
        ['Use', 'Group-level results are reported in a presentation. No individual can be identified.'],
      ] },
      { h: '8. Contacts and questions' },
      { p: 'If you have questions about the study, now or later, or want to withdraw your data, contact:' },
      { ul: ['Research team: sofiya.pamaranova@uni-ulm.de, isabella.schwarz@uni-ulm.de, '
        + 'sacha.santos-macedo@uni-ulm.de, ana.stojanovic@uni-ulm.de'] },
      { p: 'You will receive a copy of this form to keep.' },
      { h: '9. Consent statement' },
    ],
    checks: [
      'I have read and understood the information above, and I have had the chance to ask questions and received '
        + 'satisfactory answers.',
      'I agree that my data will be collected, stored and processed as described in section 7.',
    ],
    signedBy: 'Signed electronically by typing the name',
    name: 'Name',
    date: 'Date',
    code: 'Participant code',
    session: 'Session',
  },
  de: {
    title: 'Einverständniserklärung',
    blocks: [
      { h: '1. Informationen zur Studie' },
      { table: [
        ['Titel der Studie', 'Survey vs. Route Exploration: Orientation in Digital 3D Environments'],
        ['Forschende', 'Ana Stojanovic, Sacha Macedo, Sofiya Pamaranova, Isabella Schwarz'],
        ['Institution / Kurs', 'Universität Ulm, Theories and Applications of Navigation in Men and Machines'],
        ['Betreuung', 'Katharina Wünning, katharina.wuenning@uni-ulm.de'],
      ] },
      { p: 'Sie sind eingeladen, an einer Forschungsstudie darüber teilzunehmen, wie Menschen sich in einer virtuellen '
        + 'Umgebung zurechtfinden. Bitte lesen Sie dieses Formular sorgfältig. Fragen Sie das Forschungsteam zu allem, '
        + 'was unklar ist, bevor Sie sich für oder gegen eine Teilnahme entscheiden.' },
      { h: '2. Ziel der Studie' },
      { p: 'Man kann einen Ort auf zwei Arten kennenlernen: von oben auf einer Karte (Vogelperspektive) oder indem '
        + 'man selbst hindurchgeht (Ich-Perspektive). Wir untersuchen, welche Art besser hilft, sich zu orientieren. '
        + 'Dazu werden Sie später an eine unbekannte Stelle gebracht. Von dort zeigen Sie auf einen '
        + 'Orientierungspunkt, den Sie nicht sehen können. Außerdem fragen wir, wie sicher Sie sich bei Ihren '
        + 'Antworten sind.' },
      { p: 'Die Studie findet in einer 3D-Umgebung statt, die wir selbst gebaut haben. Darin gibt es '
        + 'Orientierungspunkte, aber keine weiteren Hinweise aus der Umgebung. '
        + 'Wir werten Ihre Ergebnisse zusammen mit denen aller anderen Teilnehmenden aus. '
        + 'Es geht nicht darum, Sie persönlich zu bewerten. Es gibt kein Richtig oder Falsch.' },
      { h: '3. Ablauf der Teilnahme' },
      { p: 'Sie nehmen an einer Sitzung von etwa 60 Minuten mit den folgenden Schritten teil:' },
      { ol: ['Einverständnis und Anleitung.', 'Fragebogen.', 'Übungsdurchgang.', 'Experimentelle Durchgänge.',
        'Ende der Sitzung.'] },
      { p: 'Wir machen keine Audio- oder Videoaufnahmen.' },
      { h: '4. Risiken und Beschwerden' },
      { p: 'Die Risiken sind minimal und nicht größer als bei der alltäglichen Computernutzung oder beim Spielen eines '
        + '3D-Videospiels. Möglich sind:' },
      { ul: ['Belastung der Augen oder Müdigkeit durch den Blick auf einen Bildschirm.'] },
      { h: '5. Nutzen' },
      { p: 'Die Teilnahme hat für Sie keinen direkten persönlichen Nutzen. Sie trägt zur Forschung über räumliche '
        + 'Orientierung bei und kann die Gestaltung von Karten, Navigationshilfen und virtuellen Umgebungen '
        + 'unterstützen.' },
      { h: '6. Freiwillige Teilnahme und Rücktritt' },
      { p: 'Die Teilnahme ist freiwillig. Sie können die Teilnahme ablehnen, jede Frage auslassen oder die Sitzung '
        + 'jederzeit ohne Angabe von Gründen beenden. Daraus entstehen Ihnen keine Nachteile.' },
      { p: 'Wenn Sie während der Sitzung zurücktreten, werden Ihre Daten gelöscht, sofern Sie nicht etwas anderes '
        + 'vereinbaren. Nach der Sitzung können wir Ihre Daten nicht mehr Ihnen zuordnen, daher können sie dann nicht '
        + 'mehr entfernt werden.' },
      { h: '7. Vertraulichkeit und Datenschutz' },
      { table: [
        ['Erhobene Daten', 'Antworten im Fragebogen, Ergebnisse der Durchgänge'],
        ['Kennzeichnung', 'Ihr Name steht nur auf dieser Einverständniserklärung. Ihre Studiendaten tragen einen '
          + 'Teilnehmercode, nicht Ihren Namen.'],
        ['Zugriff', 'Nur das Forschungsteam und die Betreuerin haben Zugriff auf die Daten.'],
        ['Verwendung', 'Ergebnisse auf Gruppenebene werden in einer Präsentation vorgestellt. Keine einzelne Person '
          + 'kann identifiziert werden.'],
      ] },
      { h: '8. Kontakt und Fragen' },
      { p: 'Wenn Sie jetzt oder später Fragen zur Studie haben oder Ihre Daten zurückziehen möchten, wenden Sie sich an:' },
      { ul: ['Forschungsteam: sofiya.pamaranova@uni-ulm.de, isabella.schwarz@uni-ulm.de, '
        + 'sacha.santos-macedo@uni-ulm.de, ana.stojanovic@uni-ulm.de'] },
      { p: 'Sie erhalten eine Kopie dieses Formulars für Ihre Unterlagen.' },
      { h: '9. Einverständniserklärung' },
    ],
    checks: [
      'Ich habe die obigen Informationen gelesen und verstanden, und ich hatte die Möglichkeit, Fragen zu stellen, '
        + 'die zufriedenstellend beantwortet wurden.',
      'Ich bin damit einverstanden, dass meine Daten wie in Abschnitt 7 beschrieben erhoben, gespeichert und '
        + 'verarbeitet werden.',
    ],
    signedBy: 'Elektronisch unterschrieben durch Eingabe des Namens',
    name: 'Name',
    date: 'Datum',
    code: 'Teilnehmercode',
    session: 'Sitzung',
  },
};
