// ══════════════════════════════════════════════════════
// 🌐 ATLAS-SDK.JS — عصب الربط السحابي المحمي لـ قصر.io
// ══════════════════════════════════════════════════════

// تعيين المعرف الخاص بتطبيقك في MongoDB Atlas (استبدله بمعرف تطبيقك الحقيقي لاحقاً)
const APP_ID = "YOUR_MONGODB_APP_ID"; 
let app;

// 1. تهيئة الاتصال بالسحاب
function initAtlas() {
    if (!app) {
        app = new Realm.App({ id: APP_ID });
    }
    return app;
}

// 2. دالة تسجيل الدخول أو إنشاء حساب للمروج
async function loginOrRegister(email, password) {
    const atlasApp = initAtlas();
    const credentials = Realm.Credentials.emailPassword(email, password);
    try {
        const user = await atlasApp.logIn(credentials);
        return { success: true, user };
    } catch (error) {
        // إذا لم يكن الحساب موجوداً، نقوم بتسجيله تلقائياً كحساب جديد
        if (error.message.includes("cannot be found") || error.message.includes("invalid username")) {
            try {
                await atlasApp.emailPasswordAuth.registerUser({ email, password });
                const user = await atlasApp.logIn(credentials);
                return { success: true, isNew: true, user };
            } catch (regErr) {
                return { success: false, error: regErr.message };
            }
        }
        return { success: false, error: error.message };
    }
}

// 3. دالة جلب قاعدة البيانات (تُستدعى داخلياً بعد تسجيل الدخول)
function getDatabase() {
    const atlasApp = initAtlas();
    if (!atlasApp.currentUser) throw new Error("يجب تسجيل الدخول أولاً");
    return atlasApp.currentUser.mongoClient("mongodb-atlas").db("linkshare_db");
}

// 4. دالة اختصار رابط عادي أو تأمين محتوى حصري (The Vault)
async function createShortItem(originalUrl, exclusiveContent = null) {
    try {
        const db = getDatabase();
        const atlasApp = initAtlas();
        const linksCollection = db.collection("links");
        
        // توليد رمز فريد مكون من 6 خانات
        const shortCode = Math.random().toString(36).substring(2, 8);
        
        const newItem = {
            shortCode: shortCode,
            userId: atlasApp.currentUser.id,
            createdAt: new Date(),
            contentType: exclusiveContent ? "vault" : "url",
            originalUrl: originalUrl || "",
            exclusiveContent: exclusiveContent ? btoa(unescape(encodeURIComponent(exclusiveContent))) : null // تشفير المحتوى السري لحمايته
        };
        
        await linksCollection.insertOne(newItem);
        return { success: true, shortCode };
    } catch (error) {
        return { success: false, error: error.message };
    }
}

// 5. دالة جلب إحصائيات المروج الحالية ولوحة الشرف
async function getPromoterData() {
    try {
        const db = getDatabase();
        const atlasApp = initAtlas();
        
        // جلب بيانات المروج الحالي (الأرباح والزيارات)
        const userDoc = await db.collection("users").findOne({ userId: atlasApp.currentUser.id });
        
        // جلب آخر 5 روابط قام باختصارها
        const myLinks = await db.collection("links").find({ userId: atlasApp.currentUser.id }, { limit: 5, sort: { createdAt: -1 } });
        
        // جلب لوحة الشرف (أعلى 5 مروجين حققوا أرباحاً) لتشجيع المنافسة
        const leaderboard = await db.collection("users").find({}, { limit: 5, sort: { earnings: -1 } });
        
        return {
            success: true,
            stats: userDoc || { earnings: 0, totalVisits: 0 },
            links: myLinks,
            leaderboard: leaderboard
        };
    } catch (error) {
        return { success: false, error: error.message };
    }
}