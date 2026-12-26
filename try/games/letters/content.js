// اسم، حيوان، نبات، جماد، بلاد - the content: letters, categories, points.
// The interface text is in strings.js.

export const LETTERS = ["ا", "ب", "ت", "ث", "ج", "ح", "خ", "د", "ذ", "ر", "ز", "س", "ش", "ص", "ض", "ط", "ظ", "ع", "غ", "ف", "ق", "ك", "ل", "م", "ن", "ه", "و", "ي"];
export const HARD = ["ث", "ذ", "ض", "ظ"];
export const DEFAULT_CATS = ["اسم", "حيوان", "نبات", "جماد", "بلاد"];
export const SUGGEST = ["أكلة", "مهنة", "لون", "ماركة", "مغنٍّ أو مغنية", "فيلم أو مسلسل", "رياضة", "مدينة", "شيء في المطبخ", "فاكهة أو خضار", "اسم بنت", "اسم شب"];
export const PTS = { solo: 20, ok: 10, dup: 5 };

// Used by both the big screen (to judge) and the phone (to show ✓ or ! while typing).

/** For comparing words: no diacritics or tatweel, one alef, ة as ه, ى as ي, lower case. */
export const norm = (s) => String(s || "").trim()
  .replace(/[\u064B-\u065F\u0670\u0640]/g, "")
  .replace(/[أإآٱ]/g, "ا").replace(/ة/g, "ه").replace(/ى/g, "ي")
  .replace(/\s+/g, " ").toLowerCase();

/** The same, without a leading "ال" when the word is longer than 3 letters. */
export const core = (s) => { const n = norm(s); return n.length > 3 && n.startsWith("ال") ? n.slice(2) : n; };

/** "الأردن" counts for ا, and "الليمون" for ل. */
export function startsOK(word, letter) {
  const n = norm(word), first = norm(letter);
  return !!n && (n[0] === first || core(word)[0] === first);
}

// Control characters, invisible characters and direction overrides: never in an answer.
const JUNK = /[\u0000-\u001f\u007f-\u009f\u00ad\u061c\u200b-\u200f\u2028-\u202e\u2060-\u206f\ufeff]/g;
export const MAX_ANSWER = 40;
export const MAX_CAT = 24;

export function cleanText(text, max) {
  if (typeof text !== "string") return "";
  return Array.from(text.slice(0, max * 4).replace(JUNK, "").replace(/\s+/g, " ")).slice(0, max).join("");
}
