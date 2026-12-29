// التقط المايك - the original word lists. The group's changes are kept in the browser: see lists.js.
const list = (text) => text.split(",").map((w) => w.trim());

// The first words of the game. Groups have played with them, so they come after the newer ones: see lists.js.
export const FIRST = {
  ar: list(`حبيبي,قلبي,عيون,ليل,قمر,شمس,بحر,ورد,الشام,بيروت,مصر,دموع,فرح,عرس,أمي,وطن,سفر,شباك,باب,قهوة,
    نار,مطر,نجوم,سهر,غربة,حنين,عريس,دبكة,زعل,ضحكة,سلام,بكرا,هوى,روح,دنيا,حلم,طريق,بيت,جبل,غزال,
    عصفور,ياسمين,صبر,شوق,عود,رقص,عيد,ساعة,تلفون,رسالة,اسمك,سكر,عسل,أحمر,أسمر,صبية,حلوة,جنّة,بلدي,يا ليل,
    يا عين,ناسيني,مشتاق,بحبك,وعد,جرح,كذاب,زمان,صوت,غنّي,ورقة,نسمة,طير,قمح,زيتون,حارة,جارة,بنت,شب,مكتوب,
    سماء,فجر,صباح,مسا,عمري,كاس,مرايا,سيارة,قطار,غيمة,ثلج,شتي,صيف,ربيع,خريف`),
  en: list(`love,baby,heart,night,fire,rain,dance,money,girl,home,sky,dream,summer,crazy,forever,tonight,party,sun,moon,star,
    hello,goodbye,blue,gold,river,phone,kiss,cry,smile,beautiful,happy,alone,friend,world,boy,sweet,heaven,angel,wild,run`),
  nl: list(`liefde,hart,nacht,zon,regen,dansen,feest,Amsterdam,zomer,bloemen,vrij,zee,mama,samen,altijd,nooit,kusje,meisje,jongen,vandaag`),
};

// Added on 2026-12-29. Add a next batch the same way: under a new name, in BATCHES.
const SECOND = {
  ar: list(`حب,غرام,عشق,أمل,فراق,وداع,لقا,خيانة,ندم,خوف,وحدة,غيرة,عتاب,دلع,كرامة,حنان,سعادة,حزن,وجع,جنون,
    ابتسامة,نظرة,بوسة,همسة,كلمة,سؤال,جواب,ذكرى,صورة,موعد,انتظار,حضن,إيد,خد,شعر,رمش,جبين,كتف,خصر,شفايف,
    موج,شط,مركب,رمل,سمك,جسر,نهر,وادي,تراب,حجر,ريح,برد,ضو,شمعة,قنديل,نهار,غروب,نوم,اليوم,مبارح,
    سنة,دقيقة,رمضان,بابا,أختي,خيّي,ولد,ابني,جدّي,ستّي,عمّي,خالي,عروس,صاحبي,ليلى,سلمى,مريم,حسن,محمد,حلب,
    فلسطين,القدس,لبنان,سوريا,عمّان,بغداد,العراق,تونس,النيل,إسكندرية,يافا,أرض,حرية,علم,زهرة,ريحان,نرجس,فل,شجرة,تفاح,
    رمان,عنب,ليمون,برتقال,موز,تين,نخل,توت,بستان,حمام,يمامة,فراشة,حصان,جمل,ديك,بلبل,نسر,قطة,مدرسة,كتاب,
    قلم,جريدة,راديو,طيارة,باص,شارع,مفتاح,فستان,كعب,خاتم,حلق,كحل,عطر,شال,قميص,مصاري,ذهب,ألماس,لولو,حرير,
    شاي,خبز,ملح,طبلة,ناي,وتر,لحن,أغنية,موّال,عتابا,زفّة,حنّة,خيمة,سطح,درج,ضيعة,مختار,ناطور,صياد,دكتور,
    ملك,ملكة,أميرة,سلطان,أبيض,أسود,أخضر,أزرق,أشقر,لون,تعال,ارجع,خليك,نسيت,سامحني,يا ريت,وين,ليش,كيفك,مجنون`),
  en: list(`time,life,eyes,rose,diamond,king,queen,shadow,light,dark,moonlight,sunshine,cloud,storm,wind,ocean,island,mountain,road,street,
    city,car,train,plane,radio,song,music,guitar,piano,drum,letter,picture,mirror,window,door,bed,kitchen,coffee,sugar,honey,
    lemon,cherry,apple,red,black,white,yellow,purple,monday,sunday,yesterday,tomorrow,morning,midnight,winter,december,christmas,birthday,mother,father,
    brother,sister,lady,man,stranger,soul,body,hand,lips,tears,pain,broken,lonely,lost,free,young,old,magic,secret,promise,
    power,hero,champion,fight,bullet,bang,shake,jump,fly,fall,walk,stay,leave,again,always,never,please,sorry,believe,remember`),
  nl: list(`leven,droom,wereld,vriend,vader,oma,kind,vrouw,man,ogen,hand,tranen,lach,vuur,water,wind,maan,sterren,hemel,sneeuw,
    winter,lente,strand,stad,straat,huis,deur,raam,trein,fiets,auto,vliegen,bier,koffie,geld,goud,rood,blauw,zwart,wit,
    morgen,gisteren,weekend,zondag,verliefd,alleen,blijven,terug,muziek,Nederland`),
};
const BATCHES = [FIRST, SECOND];
export const VERSION = BATCHES.length;
export const LATEST = BATCHES[BATCHES.length - 1];

export default Object.fromEntries(Object.keys(FIRST).map((k) => [k, [...new Set(BATCHES.flatMap((b) => b[k]))]]));
