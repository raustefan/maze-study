// Interface texts in English and German. t('key', ...args): a string, or a function of args.
// The data files stay in English (landmark names, answer codes); only what participants see is translated.
export const LANGUAGES = { en: 'English', de: 'Deutsch' };

let current = 'en';

export function setLanguage(lang) {
  current = Object.hasOwn(LANGUAGES, lang) ? lang : 'en';
  document.documentElement.lang = current;
}

export const language = () => current;

export function t(key, ...args) {
  const value = STRINGS[current][key] ?? STRINGS.en[key];
  if (value === undefined) throw new Error(`missing text: ${key}`);
  return typeof value === 'function' ? value(...args) : value;
}

const time = (s) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;

const STRINGS = {
  en: {
    title: 'Maze study',
    chooseLanguage: 'Please choose your language.',
    continue: 'Continue',
    yes: 'Yes',
    no: 'No',
    testMode: 'Test mode',
    testModeHint: 'Play without a participant code – nothing is saved',
    testBadge: 'Test mode – nothing is saved',
    loading: 'Loading the maze…',
    checking: 'Checking…',
    cantStart: (msg) => `This browser could not start the study (${msg}). Please try a recent Chrome or Firefox.`,
    closeNow: 'You can close the website now.',

    reqTitle: 'Before we start',
    reqAdult: 'Are you 18 years or older?',
    reqComputer: 'Are you using a laptop or desktop computer (not a phone or tablet)?',
    reqMouse: 'Do you have a computer mouse connected? You need it to look around in the 3D maze.',
    reqAnswerAll: 'Please answer all three questions.',
    sorryTitle: 'We are sorry',
    sorryAdult: 'You can only take part in this study if you are 18 years or older. Thank you for your interest!',
    sorryComputer: 'The study only works on a laptop or desktop computer. Thank you for your interest!',
    mouseTitle: 'Please connect a mouse',
    mouseText: 'The study needs a computer mouse: with a touchpad alone it is very hard to look around in the 3D maze. '
      + 'Please connect a mouse now if you can.',
    mouseReady: 'A mouse is connected – continue',
    mouseNone: 'I can not get a mouse',
    sorryMouse: 'Without a mouse you can not take part in this study. Thank you for your interest!',

    roomTitle: 'Please get ready',
    roomText: 'Please find a quiet room where nobody will disturb you.\n\n'
      + 'The study takes about 1 hour. Please do not stop or interrupt it in the meantime: put your phone on silent '
      + 'and close other programs and notifications.\n\n'
      + 'Please use a recent Chrome, Firefox, Edge or Safari, and full screen if you can (F11).',

    idTitle: 'Your participant code',
    idText: 'Please create your personal participant code. It keeps your data anonymous: we never learn your '
      + 'name from it, but you can create the same code again at any time.',
    idFather: 'The first two letters of your father\'s last name',
    idFatherExample: 'Georg Müller → MU',
    idDay: 'The day of your birthday (only the day)',
    idDayExample: '29.07.2002 → 29',
    idMother: 'The last two letters of your mother\'s first name',
    idMotherExample: 'Anna → NA',
    idUmlauts: 'Write umlauts without dots (Ä → A, Ö → O, Ü → U) and ß as S.',
    idResult: 'Your code:',
    idExample: 'Example: MU29NA',
    idBadFather: 'Please enter two letters for your father\'s last name.',
    idBadDay: 'Please enter the day of your birthday (1–31).',
    idBadMother: 'Please enter two letters for your mother\'s first name.',
    studyCode: 'Study code (from your invitation)',
    wrongCode: 'The study code is not right.',
    offline: 'The server can not be reached. Please check your internet connection and try again.',

    consentTitle: 'Informed consent',
    consentName: 'Your full name (your signature)',
    consentDate: 'Date',
    consentSign: 'I agree – sign',
    consentDecline: 'I do not want to take part',
    consentMissing: 'Please tick both boxes and enter your name to sign.',
    consentSaving: 'Creating your consent form…',
    consentSigned: 'Thank you – your consent form is signed.',
    consentCopy: 'Download your copy (PDF)',
    declinedTitle: 'Thank you',
    declinedText: 'You decided not to take part. No data was saved.',

    demoTitle: 'About you',
    demoAge: 'Please enter your age:',
    demoGender: 'Please select your gender:',
    demoProfession: 'Please enter your profession:',
    genders: { male: 'male', female: 'female', 'non-binary': 'non-binary', not_disclosed: 'prefer not to disclose' },
    badAge: 'Please enter your age as a number (18 or older), or leave it empty.',
    unanswered: (n) => `You left ${n} question${n === 1 ? '' : 's'} unanswered. You may skip questions: `
      + 'click again to go on anyway.',

    sbsodTitle: 'Sense of direction',
    sbsodText: 'The following statements ask you about your spatial and navigational abilities, preferences, and '
      + 'experiences. After each statement, please click a number to indicate your level of agreement with the '
      + 'statement. Click "1" if you strongly agree that the statement applies to you, "7" if you strongly '
      + 'disagree, or some number in between if your agreement is intermediate. Click "4" if you neither agree '
      + 'nor disagree.',
    agree: 'strongly agree',
    disagree: 'strongly disagree',

    debriefTitle: (i, n) => `Trial ${i} of ${n} done – a few questions`,
    debriefSave: 'Save and continue',
    difficulty: ['very easy', 'easy', 'moderate', 'hard', 'very hard'],
    leastConfident: 'not confident at all',
    mostConfident: 'very confident',

    // Game
    trial: (i, n) => `Trial ${i} of ${n}`,
    practice: 'Practice',
    practiceOf: (i, n) => `Practice ${i} of ${n}`,
    firstPerson: 'First-person view',
    birdView: 'Bird\'s-eye view',
    moveBird: 'with W A S D',
    moveFirst: 'with W A S D and look around with the mouse',
    moreTime: (s) => (s >= 60 ? `${s / 60} more minute${s !== 60 ? 's' : ''}` : `${s} more seconds`),
    learningText: (move) => `Learning phase: explore the maze. Move ${move}.\n\nRemember well where these landmarks are:`,
    learningBelow: (more) => 'The circle in the top right corner fills up as you explore the maze. '
      + `Once it is full, you have ${more} to keep exploring, `
      + 'then the test starts by itself. You can also start it earlier with Enter.\n\n'
      + 'During a trial you can not pause: please take breaks only between the trials.\n\nClick to start.',
    practiceIntro: 'Before the study starts, you practise in a small maze with two landmarks. It works just '
      + 'like the real trials, so you can get to know the controls and the task and check that everything works. '
      + 'The practice is not saved.\n\n'
      + 'Controls: W A S D to walk, Shift to run, the mouse to look around, a click to confirm. '
      + 'If the mouse is released (Esc), click into the window to go on.\n\n',
    practiceDone: (contact, n) => 'Practice done!\n\nIf you could walk, look around and point, everything works. '
      + `If something did not work, please tell ${contact} before you go on.\n\n`
      + `How the study works: there are ${n} trials, all in the same maze. Some landmarks always stay in the same `
      + 'place. The others stand somewhere new in every trial. '
      + 'Some trials are in the first-person view, some in the bird\'s-eye view (a map from above, north up, '
      + 'with only a small circle around you visible).\n\n'
      + '1. Learning: explore the maze freely and remember where the landmarks are in this trial.\n'
      + '2. Test: you are taken to a few places in the maze. There you can only turn, not walk. You see a picture of '
      + 'a landmark: turn to face exactly towards it, in a straight line through the walls, and click.\n'
      + '3. After every trial you answer a few short questions.\n\n'
      + 'Please do not take notes or draw maps. Click to start.',
    help: (bird) => `W A S D: move | Shift: run\n${bird ? '' : 'Mouse: look around | '}R: back to start`,
    explored: (left) => `Everything explored!\nKeep exploring: ${time(left)}\nEnter: start the test now`,
    testTitle: (title) => `${title} – Test phase`,
    testText: (bird, several, practicing) => `You will now be taken to ${several ? 'different places' : 'a place'} `
      + `in this maze. There you can not walk, only ${bird ? 'look at the map around you' : 'look around with the mouse'} `
      + 'to find out where you are.\n\n'
      + `Then you will see a picture of a landmark. ${bird ? 'Turn the arrow with the mouse' : 'Turn with the mouse'} `
      + 'to face exactly towards it (in a straight line, through the walls) and click. Then press a number key '
      + 'from 1 to 7 to say how sure you are (1 = not sure at all, 7 = completely sure).'
      + (practicing ? ' In the practice you are told how close you were.' : '') + '\n\nClick to start.',
    place: (i, n) => `Place ${i} of ${n}\n\nClick to go there.`,
    pointHelp: (bird) => `${bird ? 'Mouse: turn the arrow' : 'Mouse: look around'} | Click: confirm direction`,
    pointPrompt: (bird) => `${bird ? 'Turn the arrow towards this landmark' : 'Turn towards this landmark'} and click.`,
    certaintyPrompt: 'How sure are you that you pointed in the right direction?\n'
      + 'Press a number key: 1 = not sure at all … 7 = completely sure',
    saved: 'Saved',
    skipped: 'Skipped',
    wellDone: (off) => `Well done: only ${off}° off.`,
    furtherTo: (off, name, left) => `${off}° off: the ${name} is further to the ${left ? 'left' : 'right'}.`,
    landmarks: {
      fountain: 'fountain', statue: 'statue', tree: 'tree', bench: 'bench', obelisk: 'obelisk',
      lamp: 'street lamp', planter: 'flower tub', well: 'well', flag: 'flag',
    },
    doneTitle: 'Done – thank you very much for taking part!',
    quitTitle: 'You ended the study early – thank you!',
    saving: 'Saving your data…',
    testNothingSaved: 'Test mode – nothing was saved.',
    dataSaved: 'Data saved ✓\n\nYou can close the website now.',
    uploadFailed: (contact) => 'Your data could not be uploaded. Please download the files below and send them to '
      + `${contact}. Please keep this tab open until you have downloaded them.`,
    retryUpload: 'Try uploading again',
    download: (name) => `Download ${name}`,
    paused: 'Paused',
    resume: 'Continue',
    quit: 'Quit the study',
    quitText: 'Do you want to end the study now? You can keep the data you have produced so far, or withdraw from '
      + 'the study: then all your data, including your consent form, is deleted.',
    quitKeep: 'End – keep my data',
    quitWithdraw: 'End – withdraw and delete my data',
    back: 'Back',
    withdraw: 'Withdraw from the study',
    withdrawConfirm: 'Do you really want to withdraw from the study? It ends now, and all your data, including your '
      + 'consent form, is deleted.',
    withdrawnTitle: 'You withdrew from the study',
    deleting: 'Your data is being deleted…',
    deleted: 'Your data was deleted. Thank you for your time!\n\nYou can close the website now.',
    deleteFailed: (contact, code) => `Your data could not be deleted automatically. Please write to ${contact} with `
      + `your participant code ${code}, and we will delete it.`,
    testDeleted: 'Test mode – nothing was saved, so nothing had to be deleted.',
    relock: 'Click to go on – the trial keeps running.',
    contact: 'the research team (sofiya.pamaranova@uni-ulm.de)',
  },

  de: {
    title: 'Labyrinth-Studie',
    chooseLanguage: 'Bitte wählen Sie Ihre Sprache.',
    continue: 'Weiter',
    yes: 'Ja',
    no: 'Nein',
    testMode: 'Testmodus',
    testModeHint: 'Ohne Teilnehmercode spielen – nichts wird gespeichert',
    testBadge: 'Testmodus – nichts wird gespeichert',
    loading: 'Das Labyrinth wird geladen…',
    checking: 'Wird geprüft…',
    cantStart: (msg) => `Dieser Browser konnte die Studie nicht starten (${msg}). Bitte versuchen Sie es mit einem `
      + 'aktuellen Chrome oder Firefox.',
    closeNow: 'Sie können die Webseite jetzt schließen.',

    reqTitle: 'Bevor es losgeht',
    reqAdult: 'Sind Sie 18 Jahre oder älter?',
    reqComputer: 'Nutzen Sie einen Laptop oder Desktop-Computer (kein Smartphone oder Tablet)?',
    reqMouse: 'Ist eine Computermaus angeschlossen? Sie brauchen sie, um sich im 3D-Labyrinth umzusehen.',
    reqAnswerAll: 'Bitte beantworten Sie alle drei Fragen.',
    sorryTitle: 'Das tut uns leid',
    sorryAdult: 'Sie können nur an dieser Studie teilnehmen, wenn Sie 18 Jahre oder älter sind. Vielen Dank für Ihr '
      + 'Interesse!',
    sorryComputer: 'Die Studie funktioniert nur auf einem Laptop oder Desktop-Computer. Vielen Dank für Ihr Interesse!',
    mouseTitle: 'Bitte schließen Sie eine Maus an',
    mouseText: 'Für die Studie brauchen Sie eine Computermaus: Nur mit dem Touchpad ist es sehr schwer, sich im '
      + '3D-Labyrinth umzusehen. Bitte schließen Sie jetzt eine Maus an, wenn Sie können.',
    mouseReady: 'Eine Maus ist angeschlossen – weiter',
    mouseNone: 'Ich habe keine Maus',
    sorryMouse: 'Ohne Maus können Sie leider nicht an dieser Studie teilnehmen. Vielen Dank für Ihr Interesse!',

    roomTitle: 'Bitte bereiten Sie sich vor',
    roomText: 'Bitte suchen Sie sich einen ruhigen Raum, in dem Sie niemand stört.\n\n'
      + 'Die Studie dauert etwa 1 Stunde. Bitte unterbrechen oder beenden Sie sie in dieser Zeit nicht: Schalten Sie '
      + 'Ihr Handy stumm und schließen Sie andere Programme und Benachrichtigungen.\n\n'
      + 'Bitte nutzen Sie einen aktuellen Chrome, Firefox, Edge oder Safari und, wenn möglich, den Vollbildmodus (F11).',

    idTitle: 'Ihr Teilnehmercode',
    idText: 'Bitte erstellen Sie Ihren persönlichen Teilnehmercode. Er hält Ihre Daten anonym: Wir erfahren daraus '
      + 'nie Ihren Namen, aber Sie können denselben Code jederzeit wieder erstellen.',
    idFather: 'Die ersten zwei Buchstaben des Nachnamens Ihres Vaters',
    idFatherExample: 'Georg Müller → MU',
    idDay: 'Der Tag Ihres Geburtstags (nur der Tag)',
    idDayExample: '29.07.2002 → 29',
    idMother: 'Die letzten zwei Buchstaben des Vornamens Ihrer Mutter',
    idMotherExample: 'Anna → NA',
    idUmlauts: 'Umlaute bitte ohne Punkte schreiben (Ä → A, Ö → O, Ü → U), ß als S.',
    idResult: 'Ihr Code:',
    idExample: 'Beispiel: MU29NA',
    idBadFather: 'Bitte geben Sie zwei Buchstaben für den Nachnamen Ihres Vaters ein.',
    idBadDay: 'Bitte geben Sie den Tag Ihres Geburtstags ein (1–31).',
    idBadMother: 'Bitte geben Sie zwei Buchstaben für den Vornamen Ihrer Mutter ein.',
    studyCode: 'Studiencode (aus Ihrer Einladung)',
    wrongCode: 'Der Studiencode stimmt nicht.',
    offline: 'Der Server ist nicht erreichbar. Bitte prüfen Sie Ihre Internetverbindung und versuchen Sie es erneut.',

    consentTitle: 'Einverständniserklärung',
    consentName: 'Ihr vollständiger Name (Ihre Unterschrift)',
    consentDate: 'Datum',
    consentSign: 'Ich stimme zu – unterschreiben',
    consentDecline: 'Ich möchte nicht teilnehmen',
    consentMissing: 'Bitte kreuzen Sie beide Kästchen an und geben Sie Ihren Namen ein, um zu unterschreiben.',
    consentSaving: 'Ihre Einverständniserklärung wird erstellt…',
    consentSigned: 'Vielen Dank – Ihre Einverständniserklärung ist unterschrieben.',
    consentCopy: 'Ihre Kopie herunterladen (PDF)',
    declinedTitle: 'Vielen Dank',
    declinedText: 'Sie haben sich gegen eine Teilnahme entschieden. Es wurden keine Daten gespeichert.',

    demoTitle: 'Über Sie',
    demoAge: 'Bitte geben Sie Ihr Alter ein:',
    demoGender: 'Bitte wählen Sie Ihr Geschlecht:',
    demoProfession: 'Bitte geben Sie Ihren Beruf ein:',
    genders: { male: 'männlich', female: 'weiblich', 'non-binary': 'nicht-binär', not_disclosed: 'möchte ich nicht angeben' },
    badAge: 'Bitte geben Sie Ihr Alter als Zahl ein (18 oder älter) oder lassen Sie das Feld leer.',
    unanswered: (n) => `Sie haben ${n} Frage${n === 1 ? '' : 'n'} nicht beantwortet. Sie dürfen Fragen auslassen: `
      + 'Klicken Sie noch einmal, um trotzdem weiterzumachen.',

    sbsodTitle: 'Orientierungssinn',
    sbsodText: 'Die folgenden Aussagen betreffen Ihre räumlichen Fähigkeiten und Ihre Orientierung, Ihre Vorlieben '
      + 'und Erfahrungen. Bitte klicken Sie nach jeder Aussage eine Zahl an, die angibt, wie sehr Sie der Aussage '
      + 'zustimmen. Klicken Sie „1“, wenn Sie völlig zustimmen, dass die Aussage auf Sie zutrifft, „7“, wenn Sie '
      + 'überhaupt nicht zustimmen, oder eine Zahl dazwischen, wenn Ihre Zustimmung dazwischen liegt. Klicken Sie '
      + '„4“, wenn Sie weder zustimmen noch nicht zustimmen.',
    agree: 'stimme völlig zu',
    disagree: 'stimme überhaupt nicht zu',

    debriefTitle: (i, n) => `Durchgang ${i} von ${n} geschafft – ein paar Fragen`,
    debriefSave: 'Speichern und weiter',
    difficulty: ['sehr leicht', 'leicht', 'mittel', 'schwer', 'sehr schwer'],
    leastConfident: 'überhaupt nicht sicher',
    mostConfident: 'sehr sicher',

    trial: (i, n) => `Durchgang ${i} von ${n}`,
    practice: 'Übung',
    practiceOf: (i, n) => `Übung ${i} von ${n}`,
    firstPerson: 'Ich-Perspektive',
    birdView: 'Vogelperspektive',
    moveBird: 'mit W A S D',
    moveFirst: 'mit W A S D und schauen Sie sich mit der Maus um',
    moreTime: (s) => (s >= 60 ? `noch ${s / 60} Minute${s !== 60 ? 'n' : ''}` : `noch ${s} Sekunden`),
    learningText: (move) => `Lernphase: Erkunden Sie das Labyrinth. Bewegen Sie sich ${move}.\n\n`
      + 'Merken Sie sich gut, wo diese Orientierungspunkte stehen:',
    learningBelow: (more) => 'Der Kreis oben rechts füllt sich, während Sie das Labyrinth erkunden. '
      + `Sobald er voll ist, haben Sie ${more} Zeit zum Weitererkunden, `
      + 'dann beginnt der Test von selbst. Mit Enter können Sie ihn auch früher starten.\n\n'
      + 'Während eines Durchgangs können Sie keine Pause machen: Bitte machen Sie Pausen nur zwischen den '
      + 'Durchgängen.\n\nKlicken Sie, um zu beginnen.',
    practiceIntro: 'Bevor die Studie beginnt, üben Sie in einem kleinen Labyrinth mit zwei '
      + 'Orientierungspunkten. Es funktioniert genau wie die echten Durchgänge, so lernen Sie die Steuerung und die '
      + 'Aufgabe kennen und können prüfen, ob alles funktioniert. Die Übung wird nicht gespeichert.\n\n'
      + 'Steuerung: W A S D zum Gehen, Shift zum Laufen, die Maus zum Umsehen, ein Klick zum Bestätigen. '
      + 'Wenn die Maus freigegeben wird (Esc), klicken Sie in das Fenster, um weiterzumachen.\n\n',
    practiceDone: (contact, n) => 'Übung geschafft!\n\nWenn Sie gehen, sich umsehen und zeigen konnten, funktioniert '
      + `alles. Falls etwas nicht funktioniert hat, melden Sie sich bitte bei ${contact}, bevor Sie weitermachen.\n\n`
      + `So läuft die Studie ab: Es gibt ${n} Durchgänge, alle im selben Labyrinth. Manche Orientierungspunkte `
      + 'stehen immer am selben Ort. Die anderen stehen in jedem Durchgang woanders. '
      + 'Manche Durchgänge sind in der Ich-Perspektive, manche in der Vogelperspektive (eine '
      + 'Karte von oben, Norden oben; nur ein kleiner Kreis um Sie herum ist sichtbar).\n\n'
      + '1. Lernen: Erkunden Sie das Labyrinth frei und merken Sie sich, wo die Orientierungspunkte in diesem '
      + 'Durchgang stehen.\n'
      + '2. Test: Sie werden an einige Orte im Labyrinth gebracht. Dort können Sie sich nur drehen, nicht gehen. Sie '
      + 'sehen ein Bild eines Orientierungspunkts: Drehen Sie sich genau in seine Richtung, in gerader Linie durch '
      + 'die Wände, und klicken Sie.\n'
      + '3. Nach jedem Durchgang beantworten Sie ein paar kurze Fragen.\n\n'
      + 'Bitte machen Sie sich keine Notizen und zeichnen Sie keine Karten. Klicken Sie, um zu beginnen.',
    help: (bird) => `W A S D: bewegen | Shift: laufen\n${bird ? '' : 'Maus: umsehen | '}R: zurück zum Start`,
    explored: (left) => `Alles erkundet!\nWeiter erkunden: ${time(left)}\nEnter: Test jetzt starten`,
    testTitle: (title) => `${title} – Testphase`,
    testText: (bird, several, practicing) => `Sie werden jetzt an ${several ? 'verschiedene Orte' : 'einen Ort'} `
      + `in diesem Labyrinth gebracht. Dort können Sie nicht gehen, sondern ${bird
        ? 'nur die Karte um sich herum ansehen' : 'sich nur mit der Maus umsehen'}, um herauszufinden, wo Sie sind.\n\n`
      + `Dann sehen Sie ein Bild eines Orientierungspunkts. ${bird ? 'Drehen Sie den Pfeil mit der Maus'
        : 'Drehen Sie sich mit der Maus'} genau in seine Richtung (in gerader Linie, durch die Wände) und klicken Sie. `
      + 'Drücken Sie dann eine Zahlentaste von 1 bis 7: Wie sicher sind Sie? (1 = gar nicht sicher, 7 = ganz sicher)'
      + (practicing ? ' In der Übung erfahren Sie, wie nah Sie dran waren.' : '') + '\n\nKlicken Sie, um zu beginnen.',
    place: (i, n) => `Ort ${i} von ${n}\n\nKlicken Sie, um dorthin zu gelangen.`,
    pointHelp: (bird) => `${bird ? 'Maus: Pfeil drehen' : 'Maus: umsehen'} | Klick: Richtung bestätigen`,
    pointPrompt: (bird) => `${bird ? 'Drehen Sie den Pfeil zu diesem Orientierungspunkt'
      : 'Drehen Sie sich zu diesem Orientierungspunkt'} und klicken Sie.`,
    certaintyPrompt: 'Wie sicher sind Sie, dass Sie in die richtige Richtung gezeigt haben?\n'
      + 'Drücken Sie eine Zahlentaste: 1 = gar nicht sicher … 7 = ganz sicher',
    saved: 'Gespeichert',
    skipped: 'Übersprungen',
    wellDone: (off) => `Gut gemacht: nur ${off}° daneben.`,
    furtherTo: (off, name, left) => `${off}° daneben: ${name} liegt weiter ${left ? 'links' : 'rechts'}.`,
    landmarks: {
      fountain: 'der Brunnen', statue: 'die Statue', tree: 'der Baum', bench: 'die Bank', obelisk: 'der Obelisk',
      lamp: 'die Straßenlaterne', planter: 'der Blumenkübel', well: 'der Ziehbrunnen', flag: 'die Fahne',
    },
    doneTitle: 'Geschafft – vielen Dank für Ihre Teilnahme!',
    quitTitle: 'Sie haben die Studie vorzeitig beendet – vielen Dank!',
    saving: 'Ihre Daten werden gespeichert…',
    testNothingSaved: 'Testmodus – es wurde nichts gespeichert.',
    dataSaved: 'Daten gespeichert ✓\n\nSie können die Webseite jetzt schließen.',
    uploadFailed: (contact) => 'Ihre Daten konnten nicht hochgeladen werden. Bitte laden Sie die Dateien unten '
      + `herunter und schicken Sie sie an ${contact}. Bitte lassen Sie diesen Tab offen, bis Sie sie heruntergeladen haben.`,
    retryUpload: 'Erneut hochladen',
    download: (name) => `${name} herunterladen`,
    paused: 'Pause',
    resume: 'Weiter',
    quit: 'Studie beenden',
    quitText: 'Möchten Sie die Studie jetzt beenden? Sie können die bisher entstandenen Daten behalten lassen oder von '
      + 'der Studie zurücktreten: Dann werden alle Ihre Daten gelöscht, auch Ihre Einverständniserklärung.',
    quitKeep: 'Beenden – Daten behalten',
    quitWithdraw: 'Beenden – zurücktreten und Daten löschen',
    back: 'Zurück',
    withdraw: 'Von der Studie zurücktreten',
    withdrawConfirm: 'Möchten Sie wirklich von der Studie zurücktreten? Sie endet dann sofort, und alle Ihre Daten, '
      + 'auch Ihre Einverständniserklärung, werden gelöscht.',
    withdrawnTitle: 'Sie sind von der Studie zurückgetreten',
    deleting: 'Ihre Daten werden gelöscht…',
    deleted: 'Ihre Daten wurden gelöscht. Vielen Dank für Ihre Zeit!\n\nSie können die Webseite jetzt schließen.',
    deleteFailed: (contact, code) => `Ihre Daten konnten nicht automatisch gelöscht werden. Bitte schreiben Sie an `
      + `${contact} mit Ihrem Teilnehmercode ${code}, dann löschen wir sie.`,
    testDeleted: 'Testmodus – es wurde nichts gespeichert, also musste nichts gelöscht werden.',
    relock: 'Klicken Sie, um weiterzumachen – der Durchgang läuft weiter.',
    contact: 'das Forschungsteam (sofiya.pamaranova@uni-ulm.de)',
  },
};
