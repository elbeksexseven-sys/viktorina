# Yangi yil viktorinasi (Telegram Mini App)

Hammasi Telegram ichidagi Mini App'da bajariladi, qora oyna (cmd) kerak emas.
- O‘qituvchi: parol bilan kiradi, mavzu yozadi, kod yaratadi, arizalarni qabul qiladi, natija va statistikani ko‘radi.
- O‘quvchi: ism bilan ariza yuboradi, tasdiqlangach kod bilan o‘yinga kiradi. Test to‘liq ekranda o‘ynaladi.
- To‘liq ekrandan 1 marta chiqsa, tanga berilmaydi. 2 marta chiqsa, testdan chetlashtiriladi.
- O‘yin paytida to‘g‘ri yoki xato ko‘rsatilmaydi, hammasi oxirida chiqadi.
- 1-2-3 o‘rinlarga 3-2-1 tanga (qoidani buzmaganlar orasidan).

## Cmd'siz ishlashi uchun: internetdagi bepul serverga joylash (Render)

Bot sizning kompyuteringizda emas, Render serverida ishlaydi. Hammasini brauzerda qilasiz.

1. **GitHub.** github.com'da hisob oching, "New repository" bilan yangi repozitoriy yarating (nomi ixtiyoriy). "uploading an existing file" havolasini bosing va shu papkadagi fayllarni sudrab tashlang: `bot.js`, `package.json`, `questions.js` va `public` papkasi (ichida `index.html`). "Commit changes" ni bosing.
2. **Render.** render.com'da GitHub orqali kiring. "New" > "Web Service" > shu repozitoriyni tanlang.
   - Runtime: Node
   - Build Command: `npm install`
   - Start Command: `npm start`
   - Instance Type: Free
3. **Environment Variables** (Render'da "Environment" bo‘limi), uchta qo‘shing:
   - `BOT_TOKEN` = BotFather bergan token
   - `TEACHER_PASSWORD` = o‘zingiz o‘ylab topgan parol
   - `GEMINI_API_KEY` = aistudio.google.com'dan olingan kalit (mavzu bo‘yicha savollar uchun; bo‘lmasa tayyor baza ishlaydi)
4. "Create Web Service" ni bosing. Birinchi yuklanish bir necha daqiqa oladi. Loglarda "Tayyor: https://..." chiqsa, bot ishlayapti.
5. Telegramda botingizni oching va `/start` yozing. Pastdagi "O‘yin" tugmasi yoki xabardagi tugma Mini App'ni ochadi.

## Birinchi marta
1. Mini App'ni oching. "Sinfga ariza" oynasi chiqadi. Pastdagi **O‘qituvchi sifatida kirish** tugmasini bosib, parolni yozing.
2. O‘quvchilar botni ochib, ism-familiya yozib ariza yuboradi. Sizga botdan xabar keladi. "Sinf" bo‘limida ✔ yoki ✖ bosasiz.
3. "O‘yin" bo‘limida mavzu, qiyinlik va soniya yozib "Kod yaratish" ni bosasiz. O‘quvchilar kodni yozib kiradi (ismi arizadagi ism bo‘ladi). Hammasi kirgach "Boshlash".
4. "Yakunlash va natijalar" ni bosganda reyting, tangalar va statistika chiqadi.

## Bilib qo‘ying
- Renderning bepul rejasida server uzoq vaqt ishlatilmasa uxlaydi, keyingi ochilishi bir daqiqa oladi. Darsdan oldin Mini App'ni o‘zingiz bir marta oching. Joriy o‘yin va kodlar server xotirasida turadi, server qayta ishga tushsa yo‘qoladi.
- Sinf ro‘yxati va o‘qituvchi ro‘yxati `data.json` faylida saqlanadi, lekin bepul rejada fayllar server qayta ishga tushganda o‘chishi mumkin. Shunda o‘quvchilar arizasini qayta yuboradi va siz parol bilan qayta kirasiz.
- To‘liq ekran nazorati brauzer/Telegram imkoniyatiga bog‘liq. Eski Telegram yoki ba‘zi qurilmalarda to‘liq ekran ishlamaydi, shunda nazorat o‘chiq bo‘ladi. Bundan tashqari, bu nazorat sahifa ichida ishlaydi, u bilan ataylab aldamoqchi bo‘lgan o‘quvchini 100% to‘xtatib bo‘lmaydi.
- Savollarni sun’iy intellekt yozadi, kam bo‘lsa ham xato chiqishi mumkin. Muhim darsdan oldin sinab ko‘ring.
- Tokenni va kalitlarni hech kimga bermang va chatga yozmang. Faqat Render'ning "Environment" bo‘limiga yozing.
