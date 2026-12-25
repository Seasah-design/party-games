// عامل حالو فاهم - the questions, in Syrian dialect. 25 per type; add or change freely.
// The interface text (type names, buttons) is in strings.js.
//
// Every question asks for a fact or something logical, never a taste, an opinion or a guess about
// someone's character. "How much do you like falafel?" doesn't work: any number is believable, so
// the faker's answer never looks wrong. "How many hours did you sleep?" does: 0 and 10 are odd.
//   hands:  true or not, best if the others can see it or know it
//   number: a real count from 0 to 10, where some numbers make no sense
//   write:  many right answers, but a random word is usually wrong

export const TYPES = { hands: "✋", number: "🔢", write: "✍️" };

/** Put before every "hands" question. */
export const HANDS = "ارفع إيدك إذا ";

export const PROMPTS = {
  hands: [
    "لابس نضّارات هلّق", "لابس شي أسود", "لابس ساعة", "شعرك أطول من إصبعك", "لابس جرابات",
    "عندك أخ أكبر منك", "عندك أخت", "إنت أصغر واحد بين إخواتك", "عندك ولاد", "إسمك فيه حرف الميم",
    "معك شهادة سواقة", "ركبت طيارة هالسنة", "بتعرف تسبح", "عندك حيوان بالبيت", "عندك بسكليت",
    "أكلت خبز اليوم", "شربت قهوة اليوم", "تحمّمت اليوم", "جيت لهون بالسيارة", "طبخت شي هالأسبوع",
    "بطارية تلفونك تحت الـ50%", "تلفونك آيفون", "نمت قبل نص الليل مبارح", "انولدت بالصيف", "كسرت عضمة بحياتك",
  ],
  number: [
    "كم مرة بتفوت عالتواليت باليوم؟", "كم ساعة نمت مبارح بالليل؟", "كم مرة بتفرّش سنانك باليوم؟", "كم مرة بتتحمّم بالأسبوع؟",
    "كم مرة أكلت اليوم؟", "كم كاسة مي بتشرب باليوم؟", "كم فنجان قهوة أو شاي شربت اليوم؟", "كم أخ وأخت عندك؟",
    "كم شخص عايش ببيتك، وإنت معهم؟", "كم غرفة نوم ببيتك؟", "كم لغة بتعرف تحكي؟", "كم يوم بالأسبوع بتشتغل أو بتدرس؟",
    "كم مرة بتغسل إيديك باليوم؟ (أكتر من 10؟ حط 10)", "كم مرة بتاكل رز بالأسبوع؟", "كم مرة بتروح عالسوبرماركت بالأسبوع؟",
    "كم بلد زرت بحياتك؟ (أكتر من 10؟ حط 10)", "كم حرف بإسمك الأول؟", "كم مرة بتقصّ شعرك بالسنة؟ (أكتر من 10؟ حط 10)",
    "كم مرة بتشحن تلفونك باليوم؟", "كم مخدّة عندك عالتخت؟",
    "كم دقيقة بدها البيضة لتنسلق؟", "كم شخص بيشبعوا من جاجة وحدة؟", "كم شخص بيوسع بسيارة عادية؟",
    "كم سنة بيكون عمر الولد لما يتعلّم يقرا؟", "كم قطعة بتنقصّ البيتزا؟",
  ],
  write: [
    "شي بتلاقيه بالبراد؟", "شي بتلاقيه بالحمّام؟", "شي بتلاقيه بالمطبخ؟", "شي موجود بهالغرفة؟", "شي بتشوفو بالشارع؟",
    "شي بينكسر إذا وقع؟", "شي بيشتغل عالكهربا؟", "شي بيدوب؟", "شي بيطير؟", "شي مدوّر؟",
    "شي لونو أبيض؟", "شي أصغر من إيدك؟", "شي أتقل منك؟", "شي أغلى من 100 يورو؟", "شي إلو ريحة قوية؟",
    "شي بتلبسو بالشتي؟", "شي بتاخدو معك عالسفر؟", "شي بتشتريه من السوبرماركت؟", "شي بينحط بالجيبة؟", "شي بينغسل؟",
    "شو آخر شي أكلتو؟", "شو آخر شي اشتريتو؟", "شغلة بتعملها كل يوم الصبح؟", "شغلة بتعملها قبل النوم؟", "شغلة بتاخد أكتر من ساعة؟",
  ],
};

export const COLORS = ["#ffc53d", "#2ee6c5", "#ff4f8b", "#7cc4ff", "#b78bff", "#ff8f3d", "#9be15d", "#ff6b6b"];
export const TASK_PTS = [1000, 750, 500]; // an innocent who votes for the faker when caught, by investigation
export const MISSED = 250;               // voted for the faker, but the faker was not caught
export const SURVIVED = 500;             // the faker, for each investigation survived
export const ESCAPED = 2000;             // the faker, extra after surviving all three
