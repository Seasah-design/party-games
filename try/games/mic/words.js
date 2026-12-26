// التقط المايك - the original word lists. The group's changes are kept in the browser: see lists.js.
const list = (text) => text.split(",").map((w) => w.trim());

export default {
  ar: list(`حبيبي,قلبي,عيون,ليل,قمر,شمس,بحر,ورد,الشام,بيروت,مصر,دموع,فرح,عرس,أمي,وطن,سفر,شباك,باب,قهوة,
    نار,مطر,نجوم,سهر,غربة,حنين,عريس,دبكة,زعل,ضحكة,سلام,بكرا,هوى,روح,دنيا,حلم,طريق,بيت,جبل,غزال,
    عصفور,ياسمين,صبر,شوق,عود,رقص,عيد,ساعة,تلفون,رسالة,اسمك,سكر,عسل,أحمر,أسمر,صبية,حلوة,جنّة,بلدي,يا ليل,
    يا عين,ناسيني,مشتاق,بحبك,وعد,جرح,كذاب,زمان,صوت,غنّي,ورقة,نسمة,طير,قمح,زيتون,حارة,جارة,بنت,شب,مكتوب,
    سماء,فجر,صباح,مسا,عمري,كاس,مرايا,سيارة,قطار,غيمة,ثلج,شتي,صيف,ربيع,خريف`),
  en: list(`love,baby,heart,night,fire,rain,dance,money,girl,home,sky,dream,summer,crazy,forever,tonight,party,sun,moon,star,
    hello,goodbye,blue,gold,river,phone,kiss,cry,smile,beautiful,happy,alone,friend,world,boy,sweet,heaven,angel,wild,run`),
  nl: list(`liefde,hart,nacht,zon,regen,dansen,feest,Amsterdam,zomer,bloemen,vrij,zee,mama,samen,altijd,nooit,kusje,meisje,jongen,vandaag`),
};
