export const interfaceLanguages = ["en", "hi"] as const;
export type InterfaceLanguage = (typeof interfaceLanguages)[number];
export const languageCookie = "scrollsensei.lang";

export function readInterfaceLanguage(value: string | undefined): InterfaceLanguage {
  return value === "hi" ? "hi" : "en";
}

const en = {
  nav: { label: "Main navigation", home: "Home", learn: "Learn", library: "Library", profile: "Profile" },
  header: {
    skip: "Skip to content", status: "Player status", language: "Switch to Hindi (हिन्दी)",
    rank: (rank: string, elo: number) => `${rank}-Rank, ${elo} Elo`,
    streak: (days: number) => `${days} day streak`,
  },
  home: {
    headline: ["Quit doomscrolling.", "Start leveling up."],
    tagline: "Your next level is one chapter away.",
    tip: "Fox sensei. Tap for a reading tip.",
    tips: ["One chapter beats another hour of scrolling.", "Busy day? One paragraph still counts.",
      "Leave a book where you usually pick up your phone.", "Stop mid-story. Tomorrow gets easier to start."],
    guestPass: "Start your streak", signIn: "Sign in to sync", keepProgress: "Save my progress",
    toNext: (elo: number, rank: string) => `${elo} Elo to ${rank}-Rank`, topRank: "Highest rank reached",
    mission: "Today’s learning mission", demoTitle: "A Bookmark for Tomorrow",
    steps: ["Read or listen, 2 min", "Answer five questions, 1 min"],
    start: "Start mission", resume: "Continue", again: "Read another chapter",
    done: "Today’s goal is complete", answered: (count: number) => `${count} of 5 answered`,
    modes: "Choose your mode",
    learn: ["Learn", "Read, see or listen"], blitz: ["Chapter Blitz", "Five questions, 60 seconds"], duel: ["Friend Duel", "Same quiz, two players"],
    demoRound: "Demo round", signInTag: "Sign in",
    roadmap: "Coming soon: more chapters and your own PDFs", soon: "Coming soon",
  },
  clock: { remaining: "Time remaining", left: "left", paused: "Locking in" },
  quiz: {
    question: (number: number, total = 5) => `Question ${number} of ${total}`,
    correct: "Correct", wrong: "Not quite", locked: "Locked in",
    difficulty: { easy: "Easy", medium: "Medium", hard: "Hard" } as Record<string, string>,
  },
  blitz: {
    checking: "Checking your Chapter Blitz…", sync: "Try again", title: "Five questions in 60 seconds",
    rules: "One tap locks each answer. You get one attempt per chapter, and the timer keeps running if you leave.",
    demoRules: "One tap locks each answer. This demo round isn’t saved and earns no Elo.",
    start: "Start Chapter Blitz", timeUp: "Time’s up. Checking your answers.", hurry: "Ten seconds or less remaining.",
    scoring: "All five locked in. Scoring your round…",
    timedOut: "Time’s up", complete: "Blitz complete", perfect: "Perfect Blitz",
    score: "of 5 correct", clear: (seconds: number) => `Cleared in ${seconds} seconds`,
    unanswered: "Unanswered", yours: "Your answer:", answer: "Correct answer:",
    demoNote: "Demo round. No Elo was earned.", replay: "Play again",
    ineligible: {
      practice_revealed: "Practice has already revealed answers for this chapter. Pick a fresh chapter to play a Blitz.",
      missing_questions: "This chapter needs five saved questions to run a Blitz.",
      already_attempted: "You’ve already played a Blitz for another version of this chapter.",
    },
  },
  reward: {
    correct: "Correct answers", speed: "Speed bonus", perfect: "Perfect bonus", multiplier: "Streak multiplier",
    toGo: (elo: number, rank: string) => `${elo} Elo to ${rank}-Rank`, top: "Highest rank reached",
    progress: "Player progress", view: "View player progress", promoted: (rank: string) => `Promoted to ${rank}-Rank`,
  },
  promotion: {
    alert: "System alert", evolving: "Your fox is evolving…", evolved: (form: string) => `Your fox evolved into ${form}`, title: "Rank promoted", unlocked: "Theme unlocked:", flex: "Flex this card", equip: (theme: string) => `Equip ${theme}`,
    equipped: "Theme equipped", preview: "Previewing this theme. It saves once your new rank has synced.", close: "Continue",
  },
  flex: {
    open: "Flex this card", title: "Your Flex Card", preparing: "Drawing your card…", failed: "The card could not be drawn. Close this and try again.",
    share: "Share", download: "Download PNG", shared: "Shared.", downloaded: "PNG downloaded.", cancelled: "Sharing cancelled.",
    fallback: "Sharing isn’t available here, so the PNG was downloaded.", privacy: "Shows only your nickname, rank and saved results.",
    streakReached: (days: number) => `${days} day streak`, dismiss: "Dismiss",
  },
  duel: {
    opening: "Opening your invitation…", awaiting: "Awaiting friend", rank: (rank: string) => `${rank}-Rank`, you: "You",
    invited: "You’re invited", invitedText: "Accept to reserve one attempt at the shared quiz. Start your timer when you’re ready.", accept: "Accept invitation",
    waiting: "Waiting for a friend", link: "Invitation link", copy: "Copy invitation", copied: "Invitation link copied.", copyFailed: "Select and copy the invitation link above.",
    accepted: "Challenge accepted", opponent: (name: string) => `Your opponent is ${name}. Your timer begins when you start.`, start: "Start my 60 seconds",
    submitted: "Round complete. Waiting for the other result.", won: "Duel victory", tied: "Duel tied", lost: "Duel complete", expired: "Invitation expired",
    wonLine: "Well read, well played.", lostLine: "Good match.", submittedLine: "Your answers are in.",
    rematch: "Rematch", rematchHint: "Pick a fresh chapter and send a new invitation.", refresh: "Refresh challenge",
    failed: "Could not sync. Check your connection and retry.", rounds: "Round by round", total: "Score", progress: "Answers locked in",
  },
  practice: {
    title: "Practice questions", answered: (count: number, total: number) => `${count} / ${total} answered`, progress: "Questions answered",
    list: "Questions", results: "Practice results", check: "Check answer", choose: "Choose an answer", checking: "Checking…",
    failed: "Could not check your answer. Try again.", previous: "Previous", next: "Next question", skip: "Skip for now", see: "See results",
    combo: { warm: "2x Warm-Up", fire: "3x On Fire", sensei: "5x Sensei Mode" }, comboFour: "4x On Fire",
    left: (count: number) => `${count} still to answer`, perfect: "Perfect round", done: "Chapter practised", score: (total: number) => `of ${total} correct`,
    review: "Review answers", open: "Go to the next unanswered question",
    xp: "XP", xpNote: "XP counts for this visit. It isn’t saved yet.", toBlitz: "Ready for Chapter Blitz", freshNote: "Practice revealed this chapter’s answers, so choose a fresh chapter.",
  },
  takeaways: { hint: "Tap each one when it clicks.", done: "All clicked. Try the practice questions next." },
  sensei: {
    start: "Take your time. Read it twice.",
    correct: ["Nailed it.", "Sharp reading.", "That one stuck.", "Clean hit.", "You were paying attention."],
    wrong: ["Close. Check the why.", "Now you’ll remember it.", "Tricky one. Read the note.", "Good try. Keep going.", "Shake it off."],
    ready: "Deep breath. Then go.", play: "Trust what you read.", urgent: "Quick, quick, quick!", saved: "All locked in!",
  },
};

export type InterfaceText = typeof en;

const hi: InterfaceText = {
  nav: { label: "मुख्य नेविगेशन", home: "होम", learn: "सीखें", library: "लाइब्रेरी", profile: "प्रोफ़ाइल" },
  header: {
    skip: "सीधे सामग्री पर जाएँ", status: "खिलाड़ी की स्थिति", language: "Switch to English",
    rank: (rank, elo) => `${rank}-रैंक, ${elo} Elo`,
    streak: (days) => `${days} दिन की स्ट्रीक`,
  },
  home: {
    headline: ["स्क्रॉल करना छोड़ो।", "लेवल अप शुरू करो।"],
    tagline: "अगला लेवल बस एक चैप्टर दूर है।",
    tip: "फ़ॉक्स सेंसेई। पढ़ने की टिप के लिए टैप करें।",
    tips: ["एक चैप्टर, एक घंटे की स्क्रॉलिंग से बेहतर है।", "व्यस्त दिन? एक अनुच्छेद भी काफ़ी है।",
      "किताब वहीं रखें जहाँ से आप फ़ोन उठाते हैं।", "कहानी बीच में रोकें। कल शुरू करना आसान होगा।"],
    guestPass: "अपनी स्ट्रीक शुरू करें", signIn: "सिंक के लिए साइन इन", keepProgress: "प्रगति सेव करें",
    toNext: (elo, rank) => `${rank}-रैंक तक ${elo} Elo`, topRank: "सबसे ऊँची रैंक मिल गई",
    mission: "आज का मिशन", demoTitle: "कल के लिए एक बुकमार्क",
    steps: ["पढ़ें या सुनें, 2 मिनट", "पाँच सवाल, 1 मिनट"],
    start: "मिशन शुरू करें", resume: "जारी रखें", again: "एक और चैप्टर पढ़ें",
    done: "आज का लक्ष्य पूरा हुआ", answered: (count) => `5 में से ${count} जवाब`,
    modes: "अपना मोड चुनें",
    learn: ["सीखें", "पढ़ें, देखें या सुनें"], blitz: ["चैप्टर ब्लिट्ज़", "पाँच सवाल, 60 सेकंड"], duel: ["फ़्रेंड ड्यूल", "एक क्विज़, दो खिलाड़ी"],
    demoRound: "डेमो राउंड", signInTag: "साइन इन",
    roadmap: "जल्द आ रहा है: नए चैप्टर और आपके PDF", soon: "जल्द आ रहा है",
  },
  clock: { remaining: "बचा हुआ समय", left: "बाकी", paused: "लॉक हो रहा है" },
  quiz: {
    question: (number, total = 5) => `सवाल ${number} / ${total}`,
    correct: "सही", wrong: "सही नहीं", locked: "लॉक हो गया",
    difficulty: { easy: "आसान", medium: "मध्यम", hard: "कठिन" },
  },
  blitz: {
    checking: "आपका चैप्टर ब्लिट्ज़ खुल रहा है…", sync: "फिर कोशिश करें", title: "60 सेकंड में पाँच सवाल",
    rules: "एक टैप से जवाब लॉक होता है। हर चैप्टर में एक ही मौका है, और बाहर जाने पर भी टाइमर चलता रहता है।",
    demoRules: "एक टैप से जवाब लॉक होता है। यह डेमो राउंड सेव नहीं होता और इसमें Elo नहीं मिलता।",
    start: "चैप्टर ब्लिट्ज़ शुरू करें", timeUp: "समय पूरा। जवाब जाँचे जा रहे हैं।", hurry: "दस सेकंड या उससे कम बचे हैं।",
    scoring: "पाँचों जवाब लॉक। स्कोर बन रहा है…",
    timedOut: "समय पूरा", complete: "ब्लिट्ज़ पूरा", perfect: "परफ़ेक्ट ब्लिट्ज़",
    score: "/ 5 सही", clear: (seconds) => `${seconds} सेकंड में पूरा`,
    unanswered: "जवाब नहीं दिया", yours: "आपका जवाब:", answer: "सही जवाब:",
    demoNote: "डेमो राउंड। इसमें Elo नहीं मिला।", replay: "फिर से खेलें",
    ineligible: {
      practice_revealed: "अभ्यास में इस चैप्टर के जवाब दिख चुके हैं। ब्लिट्ज़ के लिए नया चैप्टर चुनें।",
      missing_questions: "ब्लिट्ज़ के लिए इस चैप्टर में पाँच सेव सवाल चाहिए।",
      already_attempted: "आप इस चैप्टर के दूसरे संस्करण का ब्लिट्ज़ खेल चुके हैं।",
    },
  },
  reward: {
    correct: "सही जवाब", speed: "स्पीड बोनस", perfect: "परफ़ेक्ट बोनस", multiplier: "स्ट्रीक गुणक",
    toGo: (elo, rank) => `${rank}-रैंक तक ${elo} Elo`, top: "सबसे ऊँची रैंक मिल गई",
    progress: "आपकी प्रगति", view: "अपनी प्रगति देखें", promoted: (rank) => `${rank}-रैंक मिली`,
  },
  promotion: {
    alert: "सिस्टम अलर्ट", evolving: "आपकी लोमड़ी बदल रही है…", evolved: (form) => `आपकी लोमड़ी अब ${form} है`, title: "रैंक बढ़ गई", unlocked: "नई थीम खुली:", flex: "कार्ड शेयर करें", equip: (theme) => `${theme} लगाएँ`,
    equipped: "थीम लग गई", preview: "थीम का प्रीव्यू चल रहा है। नई रैंक सिंक होने पर यह सेव होगी।", close: "आगे बढ़ें",
  },
  flex: {
    open: "कार्ड शेयर करें", title: "आपका फ़्लेक्स कार्ड", preparing: "कार्ड बन रहा है…", failed: "कार्ड नहीं बन पाया। इसे बंद करके फिर कोशिश करें।",
    share: "शेयर करें", download: "PNG डाउनलोड", shared: "शेयर हो गया।", downloaded: "PNG डाउनलोड हो गया।", cancelled: "शेयर रद्द हुआ।",
    fallback: "यहाँ शेयर उपलब्ध नहीं है, इसलिए PNG डाउनलोड हो गया।", privacy: "इसमें सिर्फ़ आपका उपनाम, रैंक और सेव नतीजे दिखते हैं।",
    streakReached: (days) => `${days} दिन की स्ट्रीक`, dismiss: "हटाएँ",
  },
  duel: {
    opening: "आपका न्योता खुल रहा है…", awaiting: "दोस्त का इंतज़ार", rank: (rank) => `${rank}-रैंक`, you: "आप",
    invited: "आपको चुनौती मिली है", invitedText: "स्वीकार करने पर इस क्विज़ का एक मौका आपका होगा। तैयार होने पर टाइमर शुरू करें।", accept: "चुनौती स्वीकार करें",
    waiting: "दोस्त का इंतज़ार है", link: "न्योते का लिंक", copy: "लिंक कॉपी करें", copied: "लिंक कॉपी हो गया।", copyFailed: "ऊपर दिया लिंक चुनकर कॉपी करें।",
    accepted: "चुनौती स्वीकार हुई", opponent: (name) => `आपका मुकाबला ${name} से है। शुरू करते ही आपका टाइमर चलेगा।`, start: "मेरे 60 सेकंड शुरू करें",
    submitted: "राउंड पूरा। दूसरे नतीजे का इंतज़ार है।", won: "ड्यूल में जीत", tied: "ड्यूल बराबर", lost: "ड्यूल पूरा", expired: "न्योता खत्म हो गया",
    wonLine: "बढ़िया पढ़ा, बढ़िया खेला।", lostLine: "अच्छा मुकाबला।", submittedLine: "आपके जवाब जमा हो गए।",
    rematch: "फिर मुकाबला", rematchHint: "नया चैप्टर चुनकर नया न्योता भेजें।", refresh: "चुनौती रीफ़्रेश करें",
    failed: "सिंक नहीं हो पाया। कनेक्शन जाँचकर फिर कोशिश करें।", rounds: "हर सवाल का नतीजा", total: "स्कोर", progress: "लॉक किए गए जवाब",
  },
  practice: {
    title: "अभ्यास के सवाल", answered: (count, total) => `${count} / ${total} जवाब`, progress: "दिए गए जवाब",
    list: "सवाल", results: "अभ्यास के नतीजे", check: "जवाब जाँचें", choose: "एक जवाब चुनें", checking: "जाँच रहे हैं…",
    failed: "जवाब जाँचा नहीं जा सका। फिर कोशिश करें।", previous: "पिछला", next: "अगला सवाल", skip: "अभी छोड़ें", see: "नतीजे देखें",
    combo: { warm: "2x वॉर्म-अप", fire: "3x ऑन फ़ायर", sensei: "5x सेंसेई मोड" }, comboFour: "4x ऑन फ़ायर",
    left: (count) => `${count} जवाब बाकी`, perfect: "परफ़ेक्ट राउंड", done: "अभ्यास पूरा", score: (total) => `/ ${total} सही`,
    review: "जवाब दोबारा देखें", open: "अगले बाकी सवाल पर जाएँ",
    xp: "XP", xpNote: "XP सिर्फ़ इस विज़िट के लिए है। यह अभी सेव नहीं होता।", toBlitz: "चैप्टर ब्लिट्ज़ के लिए तैयार", freshNote: "अभ्यास में इस चैप्टर के जवाब दिख चुके हैं, इसलिए नया चैप्टर चुनें।",
  },
  takeaways: { hint: "जो बात समझ आए, उस पर टैप करें।", done: "सब समझ लिया। अब अभ्यास के सवाल करें।" },
  sensei: {
    start: "आराम से, दो बार पढ़ें।",
    correct: ["एकदम सही।", "बढ़िया पढ़ा।", "यह याद रह गया।", "सीधा निशाना।", "ध्यान से पढ़ा था!"],
    wrong: ["करीब थे। वजह देखें।", "अब यह याद रहेगा।", "मुश्किल था। नोट पढ़ें।", "अच्छी कोशिश। चलते रहें।", "कोई बात नहीं।"],
    ready: "गहरी साँस लें, फिर शुरू।", play: "जो पढ़ा, उस पर भरोसा रखें।", urgent: "जल्दी, जल्दी!", saved: "सब लॉक हो गया!",
  },
};

export const interfaceText: Record<InterfaceLanguage, InterfaceText> = { en, hi };
