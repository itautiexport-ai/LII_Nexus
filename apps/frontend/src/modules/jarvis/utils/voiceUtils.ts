// Selects a natural female voice for Kiki AI across macOS Safari, Chrome, and Edge.

const MALE_VOICE_KEYWORDS = [
  "daniel",
  "alex",
  "fred",
  "rishi",
  "oliver",
  "aaron",
  "arthur",
  "gordon",
  "albert",
  "bruce",
  "ralph",
  "reed",
  "rocko",
  "grandpa",
  "eddy",
  "jacques",
  "martin",
  "thomas",
  "luca",
  "david",
  "mark",
  "george",
  "james",
  "richard",
  "guy",
  "ryan",
  "christopher",
  "eric",
  "steffan",
  "prabhat",
  "madhur",
  "male",
];

const FEMALE_EN_PREFERENCES = [
  "samantha",
  "veena",
  "isha",
  "karen",
  "moira",
  "tessa",
  "victoria",
  "fiona",
  "nicky",
  "aria",
  "jenny",
  "sara",
  "zira",
  "google uk english female",
  "google us english",
  "allison",
  "ava",
  "zoe",
  "susan",
  "kate",
  "serena",
  "female",
];

const FEMALE_HI_PREFERENCES = [
  "lekha",
  "swara",
  "kalpana",
  "heera",
  "google हिन्दी",
  "hindi",
  "isha",
  "veena",
  "female",
];

let voicesWarm = false;

export function warmupVoices(): void {
  if (voicesWarm || typeof window === "undefined" || !("speechSynthesis" in window)) return;
  voicesWarm = true;
  try {
    window.speechSynthesis.getVoices();
    window.speechSynthesis.onvoiceschanged = () => {
      window.speechSynthesis.getVoices();
    };
  } catch {}
}

function isLikelyMale(name: string): boolean {
  const lower = name.toLowerCase();
  if (lower.includes("female")) return false;
  return MALE_VOICE_KEYWORDS.some((kw) => new RegExp(`\\b${kw}\\b`, "i").test(lower));
}

export function pickFemaleVoice(lang: string): SpeechSynthesisVoice | null {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) return null;
  const voices = window.speechSynthesis.getVoices();
  if (!voices || voices.length === 0) return null;

  const isHindi = lang.toLowerCase().startsWith("hi");
  const prefs = isHindi ? FEMALE_HI_PREFERENCES : FEMALE_EN_PREFERENCES;

  // 1. Exact preferred female voice matching language prefix
  for (const pref of prefs) {
    const found = voices.find((v) => {
      const n = v.name.toLowerCase();
      const l = v.lang.toLowerCase();
      const langOk = isHindi ? l.startsWith("hi") || l.includes("in") : l.startsWith("en");
      return langOk && n.includes(pref) && !isLikelyMale(n);
    });
    if (found) return found;
  }

  // 2. Any preferred female voice regardless of region
  for (const pref of prefs) {
    const found = voices.find((v) => v.name.toLowerCase().includes(pref) && !isLikelyMale(v.name));
    if (found) return found;
  }

  // 3. Any non-male voice for the target language
  const langPrefix = lang.split("-")[0].toLowerCase();
  const nonMaleLang = voices.find(
    (v) => v.lang.toLowerCase().startsWith(langPrefix) && !isLikelyMale(v.name)
  );
  if (nonMaleLang) return nonMaleLang;

  // 4. Fallback to any non-male English voice
  const nonMaleEn = voices.find(
    (v) => v.lang.toLowerCase().startsWith("en") && !isLikelyMale(v.name)
  );
  return nonMaleEn || voices[0] || null;
}

export function applyFemaleVoice(utt: SpeechSynthesisUtterance, lang: string): void {
  warmupVoices();
  // Auto-detect Devanagari Hindi text so Kiki uses a Hindi female voice naturally even in EN mode
  const effectiveLang = /[\u0900-\u097F]/.test(utt.text || "") ? "hi-IN" : lang;
  utt.lang = effectiveLang;
  const voice = pickFemaleVoice(effectiveLang);
  if (voice) {
    utt.voice = voice;
    utt.lang = voice.lang || effectiveLang;
  }
  utt.rate = 1.08;
  utt.pitch = 1.08;
}

export function isShutdownCommand(text: string): boolean {
  const cleaned = (text || "").trim().toLowerCase();
  if (!cleaned) return false;
  // Don't hijack real task/module commands that happen to mention a word like "shutdown"
  if (/\b(delegat|dedicat|checklist|task|assign|costing|report|dashboard|employee)\b/i.test(cleaned)) {
    return false;
  }
  return /\b(shut\s*down|shutdown|turn\s*off|power\s*off|close\s*(kiki|yourself|assistant|now)?|exit(\s*kiki)?|go\s*to\s*sleep|sleep(\s*now)?|go\s*away|dismiss|good\s*bye|goodbye|bye\s*kiki|band\s*ho\s*jao?|band\s*karo)\b|बंद\s*(हो\s*जाओ|करो)/i.test(
    cleaned
  );
}

