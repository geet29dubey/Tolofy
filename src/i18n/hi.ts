// i18n-review: Hindi copy is a draft and needs native-speaker review before release.
import type { Resources } from './en';

export const hi: Resources = {
  common: {
    appName: 'Tolofy',
    tagline: 'Value in everything.', // tagline stays in English by brand rule
    taglineSecondary: 'Turning waste into worth.',
    continue: 'आगे बढ़ें',
    back: 'पीछे',
    save: 'सेव करें',
    cancel: 'रद्द करें',
    optional: 'अपनी मर्ज़ी से',
    sample: '(नमूना)',
    comingSoon: 'अगले अपडेट में आएगा',
    offline: 'आप ऑफ़लाइन हैं। एंट्री इसी फ़ोन में सेव है, नेट आने पर सिंक होगी।',
    sync: { synced: 'सिंक हो गया', queued: 'सिंक बाकी', failed: 'सिंक नहीं हुआ' },
    status: { verified: 'पक्का', pending: 'बाकी', dispute: 'विवाद', private: 'निजी रिकॉर्ड' },
    languageToggle: 'भाषा बदलें',
    perKg: '/ किलो',
  },
  language: {
    title: 'अपनी भाषा चुनें',
    subtitle: 'आप इसे ऊपर की पट्टी से कभी भी बदल सकते हैं।',
    hindi: 'हिंदी',
    english: 'English',
  },
  auth: {
    phoneTitle: 'आपका मोबाइल नंबर',
    phoneHint: 'हम SMS से 6 अंकों का कोड भेजेंगे।',
    phoneLabel: 'मोबाइल नंबर',
    sendOtp: 'कोड भेजें',
    invalidPhone: '10 अंकों का भारतीय मोबाइल नंबर डालें।',
    otpTitle: 'कोड डालें',
    otpSentTo: '{{phone}} पर कोड भेजा गया',
    otpLabel: '6 अंकों का कोड',
    verify: 'पक्का करें',
    resend: 'कोड दोबारा भेजें',
    resendIn: '{{seconds}} सेकंड में दोबारा भेजें',
    invalidOtp: 'कोड सही नहीं है। कृपया फिर से कोशिश करें।',
    networkError: 'सर्वर से जुड़ नहीं पाए। नेटवर्क देखें और फिर कोशिश करें।',
    devHint: 'डेवलपमेंट मोड: कोड 123456 डालें।',
  },
  privacy: {
    title: 'आपका डेटा, आपके हाथ में',
    p1: 'आपके ग्राहकों की सूची, भाव, मार्जिन और स्टॉक सिर्फ़ आपके बिज़नेस के लिए हैं।',
    p2: 'जब तक आप स्टॉक पब्लिश न करें या पूल का न्योता न मानें, कोई और उसे नहीं देखता। आप इसे वापस ले सकते हैं।',
    p3: 'Tolofy न माल खरीदता है, न स्टॉक रखता है, न पैसा रखता है, न भाव की गारंटी देता है।',
    p4: 'आप सेटिंग में जाकर अपना डेटा डाउनलोड कर सकते हैं या उसे मिटाने को कह सकते हैं।',
    accept: 'मैंने यह प्राइवेसी नोटिस पढ़ लिया है',
    whatsapp: 'मुझे WhatsApp पर अपडेट भेजें',
    marketing: 'मुझे ऑफ़र और खबरें भेजें',
    optionalNote: 'ये दोनों आपकी मर्ज़ी पर हैं। बाद में सेटिंग में बदल सकते हैं।',
    agree: 'सहमत हूँ, आगे बढ़ें',
  },
  roles: {
    title: 'आप क्या काम करते हैं?',
    subtitle: 'जितने लागू हों, सब चुनें। बाद में बदल सकते हैं।',
    collector: 'कलेक्टर',
    collectorDesc: 'मैं कबाड़ इकट्ठा करता/करती हूँ और खरीदता/खरीदती हूँ',
    aggregator: 'एग्रीगेटर',
    aggregatorDesc: 'मैं कलेक्टरों से खरीदकर लोड में बेचता/बेचती हूँ',
    trader: 'ट्रेडर / डीलर',
    traderDesc: 'मैं पार्टियों के बीच कबाड़ का व्यापार करता/करती हूँ',
    wholesale_buyer: 'थोक खरीदार',
    wholesale_buyerDesc: 'मैं बड़े लॉट खरीदता/खरीदती हूँ',
    recycler: 'रीसाइक्लर / मिल',
    recyclerDesc: 'मैं माल को प्रोसेस करता/करती हूँ',
    generator: 'जनरेटर',
    generatorDesc: 'दुकान, दफ़्तर या फ़ैक्ट्री जहाँ कबाड़ निकलता है',
    service_provider: 'सेवा देने वाले',
    service_providerDesc: 'ढुलाई, तोल या छँटाई',
    pickOne: 'कम से कम एक चुनें।',
  },
  profile: {
    title: 'आपका बिज़नेस',
    name: 'बिज़नेस या आपका नाम',
    nameError: 'नाम डालें।',
    pincode: 'पिनकोड',
    pincodeError: '6 अंकों का पिनकोड डालें।',
    area: 'इलाका / मोहल्ला',
    areaError: 'अपना इलाका डालें।',
    materials: 'आप कौन-सा माल लेते हैं',
    materialsError: 'कम से कम एक माल चुनें।',
    photo: 'फ़ोटो जोड़ें',
  },
  intro: {
    c1Title: 'पूरा हिसाब एक जगह',
    c1Body: 'हर खरीद-बिक्री तोल और भाव के साथ लिखें। बिना इंटरनेट भी चलता है।',
    c2Title: 'रसीद जिस पर दोनों सहमत',
    c2Body: 'WhatsApp पर रसीद भेजें। दूसरी तरफ़ वाले पक्का करें या सवाल उठाएँ।',
    c3Title: 'मुफ़्त, और फ़ैसला आपका',
    c3Body: 'कलेक्टर के टूल हमेशा मुफ़्त हैं। पूल में तभी जुड़ें जब आपको ठीक लगे।',
    next: 'आगे',
    start: 'शुरू करें',
  },
  tabs: {
    home: 'होम',
    hisaab: 'हिसाब',
    stock: 'स्टॉक',
    market: 'मार्केट',
    pools: 'पूल',
    reconcile: 'मिलान',
    dues: 'बकाया',
    reports: 'रिपोर्ट',
    profile: 'प्रोफ़ाइल',
  },
  home: {
    greeting: 'नमस्ते, {{name}}',
    greetingPlain: 'नमस्ते',
    todayBuys: 'आज की खरीद',
    todaySales: 'आज की बिक्री',
    toReceive: 'लेना है',
    toPay: 'देना है',
    stockOnHand: 'मौजूदा स्टॉक',
    poolInvites: 'खुले पूल न्योते',
    noEntries: 'आज अभी कोई एंट्री नहीं',
  },
  materials: {
    paper: 'कागज़ और गत्ता',
    akhbaar: 'अख़बार',
    gatta: 'गत्ता',
    mixed_paper: 'मिक्स कागज़',
    plastic: 'प्लास्टिक',
    pet_clear: 'PET बोतल, साफ़',
    hdpe_mixed: 'HDPE, मिक्स रंग',
    pp_mixed: 'PP, मिक्स',
    metal: 'धातु',
    iron: 'लोहा',
    aluminium: 'एल्युमिनियम',
    copper: 'तांबा',
    brass: 'पीतल',
    glass: 'कांच',
    glass_mixed: 'कांच, मिक्स',
  },
  settings: {
    downloadRecords: 'Tolofy से मेरे रिकॉर्ड डाउनलोड करें', // i18n-review
    downloaded: 'इस फ़ोन में {{customers}} ग्राहक, {{entries}} एंट्री और {{payments}} भुगतान जोड़े गए।', // i18n-review
    downloadNone: 'सब कुछ पहले से इस फ़ोन में है।', // i18n-review
    downloadFailed: 'आपके रिकॉर्ड डाउनलोड नहीं हो पाए ({{reason}})।', // i18n-review
    title: 'सेटिंग',
    language: 'भाषा',
    theme: 'रंग-रूप',
    themeSystem: 'फ़ोन की सेटिंग',
    themeLight: 'हल्का',
    themeDark: 'गहरा',
    consents: 'मैसेज',
    quietHours: 'शांत समय (रात 9 – सुबह 8)',
    storefront: 'मेरा QR स्टोरफ़्रंट',
    export: 'मेरा डेटा डाउनलोड करें',
    delete: 'मेरा अकाउंट मिटाएँ',
    deleteNote: 'मिटाने से पहले हम SMS से पक्का करेंगे।',
    signOut: 'साइन आउट',
    // i18n-review
    signOutPending: '{{n}} एंट्री अभी सर्वर तक नहीं पहुँचीं। अभी साइन आउट करने पर ये मिट जाएँगी। पहले इंटरनेट चालू करके सिंक होने दें।', // i18n-review
    signOutAnyway: 'फिर भी साइन आउट करें', // i18n-review
    loadSample: 'नमूना डेटा जोड़ें (नमूना)',
    sampleLoaded: 'नमूना एंट्री जुड़ गईं। इन पर (नमूना) लिखा है।',
    customers: 'मेरे ग्राहक',
    dues: 'बकाया',
    plan: 'प्लान और बिलिंग',
    team: 'टीम',
    disputes: 'विवाद',
    trustCard: 'मेरा भरोसा कार्ड',
    homePickups: 'घर से पिकअप',
    notifications: 'सूचनाएँ',
    about: 'Tolofy के बारे में',
  },
  about: {
    title: 'बारे में',
    body: 'Tolofy कबाड़ व्यापार के लिए निष्पक्ष सॉफ़्टवेयर है। यह न माल खरीदता है, न स्टॉक रखता है, न पैसा रखता है, न भाव की गारंटी देता है।',
    venture: 'A Rooklyn venture',
    version: 'वर्ज़न {{version}}',
  },
  ledger: {
    title: 'हिसाब',
    all: 'सभी',
    buy: 'खरीद',
    sell: 'बिक्री',
    newBuy: 'नई खरीद',
    newSell: 'नई बिक्री',
    correctTitle: 'एंट्री सुधारें',
    boughtFrom: 'किससे खरीदा',
    soldTo: 'किसे बेचा',
    pickCustomer: 'आपके ग्राहक',
    newPerson: 'कोई नया',
    name: 'नाम',
    nameRequired: 'नाम डालें।',
    phone: 'मोबाइल (अपनी मर्ज़ी से)',
    material: 'माल',
    gradeRequired: 'माल चुनें।',
    weight: 'तोल (किलो)',
    weightRequired: 'तोल डालें।',
    rate: 'भाव (₹ प्रति किलो)',
    rateRequired: 'भाव डालें।',
    deductions: 'तय की गई कटौती',
    addWeightDeduction: '− किलो',
    addAmountDeduction: '− ₹',
    deductionValueKg: 'कितने किलो काटें',
    deductionValueRs: 'कितने ₹ काटें',
    remove: 'हटाएँ',
    reason: 'वजह',
    reasons: { moisture: 'नमी', dust: 'धूल', contamination: 'मिलावट / गंदा', freight: 'भाड़े का हिस्सा', loading: 'लदाई', other: 'अन्य' },
    payment: 'भुगतान',
    modes: { cash: 'नकद', upi: 'UPI', credit: 'उधार' },
    paidNow: 'अभी दिया/लिया (₹)',
    paidTooMuch: 'भुगतान कुल रकम से ज़्यादा नहीं हो सकता।',
    paymentRef: 'UPI / रेफ़रेंस नंबर (अपनी मर्ज़ी से)',
    channel: 'कैसे आया',
    channels: { walk_in: 'खुद आए', phone: 'फ़ोन', whatsapp: 'WhatsApp' },
    notes: 'नोट (अपनी मर्ज़ी से)',
    amount: 'रकम',
    netReceive: 'कुल लेना है',
    netPay: 'कुल देना है',
    balance: 'बाकी',
    save: 'एंट्री सेव करें',
    saved: 'इस फ़ोन में सेव हो गया',
    empty: 'अभी कोई एंट्री नहीं',
    emptyBody: 'पहली एंट्री के लिए खरीद या बिक्री दबाएँ।',
    correct: 'यह एंट्री सुधारें',
    version: 'वर्ज़न {{v}}',
    history: 'पिछले वर्ज़न',
    correctionNote: 'सुधार नए वर्ज़न में सेव होता है। पुराना रखा रहता है।',
    sample: '(नमूना)',
    tapToEdit: 'खाने पर दबाएँ, फिर बटन से डालें',
  },
  receipt: {
    title: 'आज की रसीद',
    titleOther: 'रसीद',
    weight: 'तोल',
    netWeight: 'कटौती के बाद',
    rate: 'भाव',
    amount: 'रकम',
    netToYou: 'आपको मिलेगा',
    netAmount: 'कुल रकम',
    paid: 'दिया गया',
    balance: 'बाकी',
    ref: 'रेफ़',
    date: 'तारीख',
    from: '{{name}} की ओर से',
    to: '{{name}} के लिए',
    shareImage: 'रसीद भेजें',
    sharePdf: 'PDF भेजें',
    shareLink: 'WhatsApp पर लिंक भेजें',
    shareText: '{{business}} की रसीद: {{material}} {{weight}} @ {{rate}} = {{amount}}. कृपया पक्का करें: {{link}}',
    privateExplain: 'अभी सिर्फ़ आपने पक्का किया है। दूसरी तरफ़ से पक्का होने तक यह निजी रिकॉर्ड है।',
    confirmedExplain: 'दोनों तरफ़ से यह रसीद पक्की है।',
    disputedExplain: 'दूसरी तरफ़ ने इस रसीद पर सवाल उठाया है।',
    confirm: 'तोल पक्का करें',
    dispute: 'सवाल उठाएँ',
    disputeNote: 'क्या गलत है? (अपनी मर्ज़ी से)',
    thanksConfirmed: 'धन्यवाद। आपने यह रसीद पक्की कर दी है।',
    thanksDisputed: 'आपका सवाल {{business}} को भेज दिया गया है।',
    notFound: 'यह रसीद लिंक सही नहीं है।',
    loading: 'रसीद खुल रही है…',
    poweredBy: 'Tolofy से बनी · Value in everything.',
    noGuarantee: 'Tolofy वही दर्ज करता है जिस पर दोनों सहमत हों। यह पैसा नहीं रखता, न भुगतान की गारंटी देता है।',
  },
  payments: {
    record: 'भुगतान दर्ज करें',
    amount: 'मिली / दी रकम (₹)',
    amountError: 'बाकी रकम तक की रकम डालें।',
    mode: 'तरीका',
    save: 'भुगतान सेव करें',
    list: 'भुगतान',
  },
  dues: {
    title: 'बकाया',
    receive: 'लेना है',
    pay: 'देना है',
    buckets: { '0_30': '0–30 दिन', '31_60': '31–60 दिन', '61_90': '61–90 दिन', '90_plus': '90+ दिन' },
    days: '{{n}} दिन',
    remind: 'WhatsApp पर याद दिलाएँ',
    reminderText: 'नमस्ते {{name}} जी। {{business}} के साथ बाकी: {{amount}}, {{material}}, {{date}}। रसीद: {{link}}',
    none: 'कोई बकाया नहीं। सब चुकता।',
    disputed: 'विवाद में (अलग रखा)',
    cashflowNote: 'बकाया नकदी का हिसाब है, मुनाफ़ा नहीं।',
  },
  stock: {
    title: 'स्टॉक',
    onHand: 'मौजूद',
    bought: 'खरीदा',
    sold: 'बेचा',
    empty: 'अभी कोई स्टॉक नहीं',
    emptyBody: 'स्टॉक = आपकी खरीद − बिक्री।',
    negative: 'खरीद से ज़्यादा बिक्री दर्ज है। एंट्री जाँचें।',
    total: 'कुल मौजूद',
  },
  customers: {
    remove: 'ग्राहक हटाएँ', // i18n-review
    removeTitle: '{{name}} को हटाएँ?', // i18n-review
    removeBody: 'वे आपकी सूची में और नई एंट्री में नहीं दिखेंगे। पुरानी एंट्री और रसीदें वैसी ही रहेंगी।', // i18n-review
    title: 'मेरे ग्राहक',
    add: 'ग्राहक जोड़ें',
    edit: 'ग्राहक बदलें',
    kind: 'किस्म',
    kinds: { supplier: 'मैं इनसे खरीदता/खरीदती हूँ', buyer: 'मैं इन्हें बेचता/बेचती हूँ', both: 'दोनों' },
    notes: 'नोट (अपनी मर्ज़ी से)',
    private: 'यह सूची सिर्फ़ आपका बिज़नेस देख सकता है।',
    empty: 'अभी कोई ग्राहक नहीं',
    save: 'ग्राहक सेव करें',
  },
  sync: {
    waiting: '{{n}} सिंक बाकी',
    failed: '{{n}} सिंक नहीं हुए',
    retry: 'फिर कोशिश करें',
    devOnly: 'सर्वर से नहीं जुड़ा। एंट्री इसी फ़ोन में रहेंगी।',
  },
  voice: {
    title: 'बोलकर एंट्री करें',
    open: 'बोलें',
    hold: 'दबाकर रखें और बोलें',
    listening: 'सुन रहे हैं… बोलकर छोड़ दें',
    example: 'ऐसे बोलें: "रमेश से 38 किलो गत्ता 9 रुपये"',
    typeInstead: 'लिखकर करें',
    typeLabel: 'जैसे बोलते हैं वैसे ही लिखें',
    read: 'पढ़ें',
    confirmTitle: 'क्या यह सही है?',
    heard: 'आपने कहा',
    needs: 'कृपया भरें: {{fields}}',
    fields: { direction: 'खरीद या बिक्री', counterparty: 'नाम', grade: 'माल', weight: 'तोल', rate: 'भाव' },
    editFull: 'पूरे फ़ॉर्म में बदलें',
    confirmSave: 'हाँ, सेव करें',
    again: 'फिर से बोलें',
    notAvailable: 'इस फ़ोन पर आवाज़ से एंट्री नहीं हो सकती। आप लिखकर कर सकते हैं।',
    permission: 'आपकी आवाज़ सुनने के लिए Tolofy को माइक्रोफ़ोन चाहिए। आप लिखकर भी कर सकते हैं।',
    noSpeech: 'कुछ सुनाई नहीं दिया। फिर से कोशिश करें।',
    failed: 'आवाज़ से नहीं हो पाया। फिर कोशिश करें या लिखें।',
  },
  storefront: {
    title: 'मेरा QR स्टोरफ़्रंट',
    intro: 'आपके नाम और माल का एक सीधा पब्लिक पेज। इसका QR कोड दुकान या ठेले पर लगाएँ।',
    published: 'मेरा स्टोरफ़्रंट सबको दिखाएँ',
    unpublishedNote: 'छिपा है। जब तक आप चालू न करें, कोई आपका पेज नहीं खोल सकता।',
    name: 'पेज पर नाम',
    showMaterials: 'मैं जो माल लेता/लेती हूँ वो दिखाएँ',
    zones: 'मैं किन इलाकों में जाता/जाती हूँ (हर लाइन में एक)',
    pickupDays: 'आम तौर पर किन दिनों में आता/आती हूँ',
    days: { '0': 'रवि', '1': 'सोम', '2': 'मंगल', '3': 'बुध', '4': 'गुरु', '5': 'शुक्र', '6': 'शनि' },
    showRates: 'मेरे भाव सबको दिखाएँ',
    ratesNote: 'शुरू में बंद है। जब तक आप चालू न करें, आपके भाव निजी रहते हैं।',
    rateFor: '{{material}} (₹/किलो)',
    showPhone: 'मेरा फ़ोन नंबर दिखाएँ',
    phone: 'दिखाने वाला फ़ोन नंबर',
    note: 'छोटा नोट (अपनी मर्ज़ी से)',
    save: 'स्टोरफ़्रंट सेव करें',
    saved: 'सेव हो गया',
    preview: 'झलक',
    shareQr: 'QR कोड भेजें',
    shareLink: 'लिंक भेजें',
    qrLabel: 'Tolofy पर {{name}} देखने के लिए स्कैन करें',
    shareText: 'Tolofy पर {{name}}: {{link}}',
    publicRatesNote: '{{name}} के बताए अनुमानित भाव। पक्का भाव तोल के बाद तय होता है।',
    updated: '{{date}} को बदला',
    serves: 'इलाके',
    pickup: 'आने के दिन',
    collects: 'माल',
    rates: 'भाव',
    call: 'कॉल करें',
    whatsapp: 'WhatsApp',
    saveKabadiwala: 'मेरा कबाड़ीवाला के रूप में सेव करें',
    savedKabadiwala: 'इस फ़ोन पर आपके कबाड़ीवाला के रूप में सेव हो गया',
    notFound: 'यह स्टोरफ़्रंट उपलब्ध नहीं है।',
    noFee: 'Tolofy घरों से कोई फ़ीस नहीं लेता, न बिक्री में कोई हिस्सा।',
  },
  exportData: {
    title: 'मेरा डेटा डाउनलोड करें',
    intro: 'आपका हिसाब आपका है। कभी भी डाउनलोड करें।',
    period: 'समय',
    periods: { all: 'पूरा', this_month: 'इस महीने', last_30: 'पिछले 30 दिन' },
    csv: 'हिसाब CSV (Excel) में',
    pdf: 'हिसाब PDF में',
    json: 'सब कुछ (ग्राहक, हिसाब, भुगतान, स्टोरफ़्रंट)',
    summary: '{{count}} एंट्री',
    pdfTitle: 'हिसाब',
    cols: { date: 'तारीख', type: 'किस्म', who: 'नाम', material: 'माल', weight: 'तोल', rate: 'भाव', net: 'कुल' },
    generated: 'Tolofy से बनाया गया,',
    deleteTitle: 'मेरा अकाउंट मिटाएँ',
    deleteConfirm: 'मिटाने से पहले हम SMS से पक्का करेंगे। कॉपी चाहिए तो पहले अपना डेटा डाउनलोड कर लें।',
    deleteRequested: 'अनुरोध मिल गया। हम SMS से पक्का करेंगे।',
    deleteOffline: 'यह अनुरोध भेजने के लिए इंटरनेट से जुड़ें।',
  },
  market: {
    title: 'मार्केट',
    tabs: { requirements: 'खरीदार', invitations: 'पूल न्योते', offers: 'मेरे ऑफ़र', mine: 'मेरी ज़रूरतें', listings: 'लिस्ट हुआ स्टॉक', rates: 'भाव' },
    sampleBanner: 'नमूना मार्केट डेटा। असली खरीदार देखने के लिए सर्वर जोड़ें।',
    offline: 'मार्केट के लिए इंटरनेट चाहिए। आपका हिसाब बिना इंटरनेट चलता रहेगा।',
    noRequirements: 'अभी आपके पास आपके माल के लिए कोई खरीदार की ज़रूरत नहीं है।',
    noInvitations: 'अभी कोई पूल न्योता नहीं। दिखने के लिए अपना स्टॉक लिस्ट करें।',
    noOffers: 'आपने अभी कोई ऑफ़र नहीं दिया।',
    noMine: 'आपने अभी कोई ज़रूरत नहीं डाली।',
    noListings: 'अभी आपके पास कोई स्टॉक लिस्ट नहीं है।',
    lot: 'लॉट {{min}} – {{max}}',
    target: 'चाहिए {{kg}}',
    indicative: 'अनुमानित भाव',
    indicativeNote: 'सिर्फ़ अनुमान। पक्का भाव तोल और जाँच के बाद तय होगा।',
    terms: 'माल लेने की शर्तें',
    moisture: 'नमी {{pct}}% तक',
    freight: { buyer_pays: 'भाड़ा खरीदार देगा', seller_pays: 'भाड़ा बेचने वाला देगा', shared: 'भाड़ा आधा-आधा' },
    paymentDays: '{{n}} दिन में भुगतान',
    confirmedRecord: '{{n}} रसीदें दोनों तरफ़ से पक्की',
    expiresIn: '{{d}} दिन {{h}} घंटे में बंद',
    expiresInHours: '{{h}} घंटे में बंद',
    expired: 'बंद',
    makeOffer: 'ऑफ़र दें',
    offered: 'आपने ऑफ़र दिया',
    withdraw: 'वापस लें',
    offerTitle: 'आपका ऑफ़र',
    qty: 'मात्रा (किलो)',
    netRate: 'आपका भाव (₹/किलो, आपकी जगह पर)',
    rateOptional: 'आपका भाव (₹/किलो), अपनी मर्ज़ी से',
    collection: 'उठाने के लिए तैयार',
    days: { '0': 'आज', '1': 'कल', '2': '2 दिन में', '3': '3 दिन में' },
    sendOffer: 'ऑफ़र भेजें',
    notASale: 'यह बिक्री नहीं है। तोल पर दोनों के सहमत होने तक कुछ नहीं बिकता। कभी भी वापस ले सकते हैं। कोई फ़ीस नहीं।',
    shareStock: 'उपलब्ध के रूप में दिखाएँ',
    listTitle: 'स्टॉक उपलब्ध के रूप में दिखाएँ',
    listNote: 'पास के खरीदार यह माल, मात्रा और आपका इलाका देखेंगे। आपके ग्राहक, बाकी भाव या मार्जिन नहीं। कभी भी वापस ले सकते हैं।',
    publish: 'लिस्टिंग डालें',
    status: { open: 'खुला', expired: 'बंद', accepted: 'माना', declined: 'मना किया', withdrawn: 'वापस लिया', fulfilled: 'पूरा', invited: 'न्योता', planning: 'भर रहा है', locked: 'लॉक' },
    listing: 'स्टॉक लिस्टिंग',
    // i18n-review
    accept: 'ऑफ़र मानें',
    decline: 'मना करें',
    acceptTitle: '{{name}} का ऑफ़र मानें?',
    acceptBody: 'आप दोनों को एक-दूसरे का फ़ोन नंबर दिखेगा ताकि उठाने और तौलने का दिन तय कर सकें। साथ में तौलकर दोनों के मानने तक कुछ नहीं बिकता। Tolofy पैसे नहीं रखता और कोई फ़ीस नहीं लेता।',
    declineTitle: '{{name}} के ऑफ़र को मना करें?',
    acceptedTitle: 'माने गए ऑफ़र',
    acceptedNote: 'फ़ोन करके उठाने का दिन तय करें। साथ में तौलें, आख़िरी रेट तय करें और पैसे सीधे एक-दूसरे को दें।',
    acceptedOn: '{{date}} को माना',
    openOffers: 'खुले ऑफ़र',
    call: 'फ़ोन करें',
    whatsapp: 'WhatsApp',
    noPhone: 'फ़ोन नंबर अभी उपलब्ध नहीं है।',
    addToLoad: 'लोड में जोड़ें',
    loadNote: 'माल मिलाने के लिए पूल में लोड बनाएँ। जिन विक्रेताओं का ऑफ़र आपने माना, वे "विक्रेता बुलाएँ" में दिखेंगे।',
    buyerMessage: 'नमस्ते {{name}}, मैंने Tolofy पर आपका ऑफ़र माना है: {{qty}} {{material}}{{rate}}। माल कब उठाएँ?',
    sellerAccepted: '{{name}} ने आपका ऑफ़र माना',
    deliverTo: 'डिलीवरी का इलाका: {{area}}',
    sellerNote: 'उठाने का दिन तय करने के लिए खरीदार को फ़ोन करें। साथ में तौलकर दोनों के मानने तक कुछ नहीं बिकता।',
    sellerMessage: 'नमस्ते {{name}}, Tolofy पर आपने जो ऑफ़र माना: {{qty}} {{material}}{{rate}}। माल कब लाएँ?',
    invite: {
      from: '{{name}} की ओर से',
      fills: '{{target}} में से {{done}}',
      consolidation: 'लोड का दिन {{date}}',
      offered: 'दिया गया भाव',
      freight: 'आपके हिस्से का भाड़ा',
      deduction: 'अनुमानित क्वालिटी कटौती',
      netToYou: 'आपको मिलेगा',
      perKg: 'यानी {{rate}}',
      vsLocal: 'इस माल की आपकी पिछली बिक्री: {{rate}} ({{date}})',
      better: 'पिछली बिक्री से {{amount}} ज़्यादा',
      worse: 'पिछली बिक्री से {{amount}} कम',
      noLocal: 'तुलना के लिए आपके हिसाब में इस माल की हाल की बिक्री नहीं है।',
      commit: 'आप कितना डालेंगे? (किलो)',
      accept: '{{kg}} के साथ जुड़ें',
      decline: 'इस बार नहीं',
      withdraw: 'इस पूल से निकलें',
      freedom: 'कोई बंधन नहीं, कोई फ़ीस नहीं, कहीं और बेचने पर कोई जुर्माना नहीं। लोड लॉक होने तक निकल सकते हैं।',
      locked: 'आयोजक ने यह लोड लॉक कर दिया है।',
    },
    post: 'ज़रूरत डालें',
    postTitle: 'आप क्या खरीदना चाहते हैं?',
    minLot: 'कम से कम लॉट (किलो)',
    maxLot: 'ज़्यादा से ज़्यादा लॉट (किलो)',
    targetKg: 'कुल कितना चाहिए (किलो)',
    indicativeRate: 'अनुमानित भाव (₹/किलो), अपनी मर्ज़ी से',
    acceptanceTerms: 'माल लेने की शर्तें',
    acceptanceHint: 'जैसे: सूखा, प्लास्टिक नहीं, हमारे काँटे पर तोल',
    maxMoisture: 'ज़्यादा से ज़्यादा नमी %, अपनी मर्ज़ी से',
    freightTerms: 'भाड़ा',
    payment: 'भुगतान (दिन में)',
    deliveryPincode: 'डिलीवरी पिनकोड',
    deliveryArea: 'डिलीवरी इलाका',
    postNote: 'अगर आप दोबारा पक्का न करें तो आपकी ज़रूरत 7 दिन बाद अपने आप बंद हो जाएगी।',
    postSave: 'ज़रूरत डालें',
    invalid: 'कृपया लाल किए गए खाने जाँचें।',
    reconfirm: '7 दिन के लिए दोबारा पक्का करें',
    offers: '{{n}} ऑफ़र',
    viewOffers: 'ऑफ़र देखें',
    matchTitle: 'ऑफ़र, सबसे अच्छा पहले',
    includeSmall: 'कम से कम लॉट से छोटे भी दिखाएँ (पूल के लिए)',
    belowMin: 'कम से कम लॉट से छोटा',
    noMatches: 'अभी कोई मिलता ऑफ़र नहीं।',
    rankNote: 'क्रम: भाव, फिर दूरी, फिर दोनों तरफ़ से पक्की रसीदें।',
  },
  trader: {
    upgradeTitle: 'Tolofy Trader',
    upgradePitch: 'कई सप्लायरों से लोड बनाएँ, हर कदम पर तोल मिलाएँ और हर लोड का मुनाफ़ा देखें।',
    seePlans: 'प्लान देखें',
    plansTitle: 'प्लान',
    perMonth: '/ महीना',
    oneTime: 'एक बार · 30 दिन',
    users: 'लोग: {{n}}',
    warehouses: 'गोदाम: {{n}}',
    current: 'मौजूदा प्लान',
    renews: '{{date}} को रिन्यू',
    ends: '{{date}} को खत्म',
    choose: '{{name}} चुनें',
    pilotUsed: 'पायलट इस्तेमाल हो चुका है',
    sampleBilling: 'डेवलपमेंट: भुगतान सिर्फ़ दिखावटी है, कोई पैसा नहीं जाता।',
    payments: 'भुगतान',
    noPayments: 'अभी कोई भुगतान नहीं',
    collectorFree: 'कलेक्टर के टूल हमेशा मुफ़्त रहेंगे।',
    feesOnly: 'आप Tolofy को सिर्फ़ Trader सॉफ़्टवेयर के पैसे देते हैं। Tolofy कभी आपके व्यापार का पैसा नहीं संभालता।',
    opened: 'ब्राउज़र में भुगतान पूरा करें। Razorpay के पक्का करने पर आपका प्लान शुरू होगा।',
    notConfigured: 'इस सर्वर पर अभी बिलिंग सेट नहीं है।',
    onlyOwner: 'सिर्फ़ मालिक प्लान बदल सकता है।',
    billingFailed: 'भुगतान शुरू नहीं हो सका। फिर कोशिश करें।',
    active: 'चालू',
    pools: {
      title: 'पूल',
      new: 'नया पूल',
      empty: 'अभी कोई पूल नहीं',
      fromRequirement: 'किसी खरीदार की ज़रूरत से शुरू करें',
      manual: 'या खुद सेट करें',
      buyer: 'खरीदार का नाम',
      buyerRate: 'खरीदार का भाव (₹/किलो)',
      buyerDays: 'खरीदार कितने दिन में देगा',
      target: 'लोड का साइज़ (किलो)',
      loadDay: 'माल इकट्ठा करने का दिन',
      create: 'पूल बनाएँ',
      fills: '{{target}} में से {{done}}',
      status: { planning: 'भर रहा है', locked: 'लॉक', dispatched: 'भेजा गया', closed: 'बंद', cancelled: 'रद्द' },
      reserved: 'रिज़र्व लॉट',
      candidates: 'जो लॉट रिज़र्व कर सकते हैं',
      own: 'अपना स्टॉक',
      committedBy: '{{name}} ने दिया',
      availableAt: '{{kg}} उपलब्ध · लागत {{rate}}',
      reserve: '{{kg}} रिज़र्व करें',
      release: 'छोड़ें',
      projectedRate: 'अनुमानित शुद्ध मार्जिन',
      lock: 'पूल लॉक करें',
      lockNote: 'लॉक के बाद रिज़र्व लॉट और सप्लायरों की हामी उस दिन के लिए तय हो जाती है।',
      dispatch: 'भेजें',
      openLoad: 'लोड खोलें',
      inviteSellers: 'जिन्होंने यह माल लिस्ट किया उन्हें न्योता दें',
      inviteRate: 'ऑफ़र (₹/किलो)',
      invite: '{{kg}} का न्योता',
      invited: 'न्योता भेजा',
      noSellers: 'अभी पास में इस माल की कोई लिस्टिंग नहीं।',
      noLots: 'अभी रिज़र्व करने को कुछ नहीं। स्टॉक खरीदें या सप्लायरों से हामी लें।',
    },
    dispatch: {
      title: 'डिस्पैच मैनिफ़ेस्ट',
      vehicle: 'गाड़ी नंबर',
      driver: 'ड्राइवर का नाम (अपनी मर्ज़ी से)',
      reconfirm: 'मैंने आज खरीदार से माँग दोबारा पक्की कर ली है',
      reconfirmNote: 'कैसे पक्की की? (कॉल, WhatsApp…)',
      create: 'मैनिफ़ेस्ट बनाएँ और भेजें',
      lots: 'इस लोड के लॉट',
      needReconfirm: 'पहले खरीदार की माँग दोबारा पक्की करें।',
    },
    recon: {
      title: 'मिलान',
      empty: 'अभी कोई भेजा गया लोड नहीं',
      steps: { supplier_receipt: 'सप्लायर से मिला', warehouse_intake: 'गोदाम में आया', dispatch: 'भेजा', buyer_received: 'खरीदार को मिला', accepted: 'माना गया' },
      notWeighed: 'अभी तोला नहीं',
      addWeight: 'तोल डालें',
      correct: 'सुधारें',
      correction: 'सुधार (नया वर्ज़न)',
      versions: 'पिछली रीडिंग',
      explained: 'वजह दर्ज {{kg}}',
      unexplained: 'वजह बाकी {{kg}}',
      classify: 'अंतर की वजह दर्ज करें',
      classes: { warehouse: 'गोदाम', transit: 'रास्ते में', quality_deduction: 'क्वालिटी कटौती', other: 'अन्य' },
      evidence: 'सबूत (टिकट नंबर या फ़ोटो)',
      recovered: 'सप्लायर/ट्रांसपोर्टर से वसूला (₹)',
      note: 'नोट',
      save: 'सेव करें',
      source: { weighbridge: 'धर्मकाँटा', scale: 'तराज़ू', manual: 'हाथ से' },
      ticket: 'टिकट नंबर (अपनी मर्ज़ी से)',
      kg: 'तोल (किलो)',
      totalLoss: 'शुरू से आखिर तक: {{first}} → {{last}} ({{loss}})',
      buyerDeduction: 'खरीदार की क्वालिटी कटौती (₹)',
      close: 'लोड बंद करें',
      neverOverwritten: 'तोल कभी मिटाया नहीं जाता। सुधार नया वर्ज़न जोड़ता है और पुराना रखा रहता है।',
      noEvidence: 'कोई सबूत नहीं जुड़ा',
    },
    profit: {
      title: 'हर लोड का मुनाफ़ा',
      projected: 'अनुमान',
      actual: 'असल',
      proceeds: 'खरीदार से मिला',
      suppliers: 'सप्लायरों को दिया',
      costs: { pickup: 'उठवाई', freight: 'भाड़ा', sorting: 'छँटाई', weighment: 'तुलाई', other: 'अन्य' },
      contribution: 'बचत',
      perKg: 'प्रति किलो',
      breakEven: 'बराबरी का बिक्री भाव',
      addCost: 'खर्च जोड़ें',
      planned: 'अनुमानित',
      paid: 'दिया गया',
      amount: 'रकम (₹)',
      notAccepted: 'माना गया तोल दर्ज होने पर असल दिखेगा।',
    },
    report: {
      title: 'महीने की वैल्यू रिपोर्ट',
      current: 'यह महीना',
      baseline: 'आधार (पिछले {{n}} महीने)',
      netPerKg: 'प्रति किलो शुद्ध मार्जिन',
      soldKg: '{{kg}} बिक्री पर',
      gain: 'इस महीने मार्जिन में बढ़त',
      recovered: 'सबूत के साथ वसूली गई कटौती',
      withoutEvidence: 'बिना सबूत की {{n}} वसूली नहीं गिनी गईं',
      overdue: 'पुराना बकाया वसूला',
      cashflow: 'नकदी, मुनाफ़ा नहीं',
      noMargin: 'तुलना के लिए एक ही माल की काफ़ी खरीद-बिक्री नहीं है।',
      noDoubleCount: 'हर रुपया सिर्फ़ एक लाइन में गिना गया है।',
      prev: 'पिछला महीना',
      next: 'अगला महीना',
    },
    team: {
      title: 'टीम',
      seats: '{{seats}} में से {{used}} सीट भरी',
      invite: 'किसी को जोड़ें',
      phone: 'उनका मोबाइल नंबर',
      role: 'भूमिका',
      roles: { owner: 'मालिक', manager: 'मैनेजर', worker: 'कर्मचारी', admin: 'एडमिन' },
      roleHelp: 'कर्मचारी एंट्री और तोल डाल सकते हैं। मैनेजर पूल, खर्च और मार्केट भी चला सकते हैं। प्लान और टीम सिर्फ़ मालिक संभालता है।',
      sendInvite: 'न्योता बनाएँ',
      inviteReady: '{{phone}} के लिए न्योता तैयार। WhatsApp पर भेजें।',
      inviteText: 'Tolofy पर {{business}} में {{role}} के रूप में जुड़ें। इसी नंबर से साइन इन करें और खोलें: {{link}}',
      share: 'WhatsApp पर भेजें',
      remove: 'हटाएँ',
      invited: 'न्योता भेजा',
      needsPlus: 'टीम के लिए Trader Plus चाहिए।',
    },
  },
  join: {
    title: 'टीम में जुड़ें',
    signInFirst: 'जिस नंबर पर न्योता आया उसी से साइन इन करें, फिर यह लिंक दोबारा खोलें।',
    joining: 'जुड़ रहे हैं…',
    joined: 'आप टीम में जुड़ गए हैं।',
    failed: 'यह न्योता आपके नंबर के लिए नहीं है या खत्म हो गया है।',
    devOnly: 'टीम न्योते के लिए सर्वर कनेक्शन चाहिए।',
  },
  trust: {
    disputes: 'विवाद',
    noDisputes: 'कोई विवाद नहीं। अच्छा है।',
    status: { raised: 'उठाया', evidence_added: 'सबूत जोड़ा', responded: 'जवाब दिया', resolved: 'सुलझा', withdrawn: 'वापस लिया' },
    subject: { receipt: 'रसीद', weighment: 'तोल', settlement: 'भुगतान', pickup: 'घर से पिकअप' },
    actor: { owner: 'आप', counterparty: 'दूसरी तरफ़' },
    kind: { raised: 'ने सवाल उठाया', evidence: 'ने सबूत जोड़ा', response: 'ने जवाब दिया', resolved: 'ने सुलझाया', withdrawn: 'ने वापस लिया' },
    respond: 'जवाब दें',
    addEvidence: 'सबूत जोड़ें',
    resolve: 'सुलझाएँ',
    resolution: { accepted: 'उनकी बात मानें', rejected: 'हमारा रिकॉर्ड सही', corrected: 'एंट्री सुधार दी' },
    note: 'आप क्या कहना चाहते हैं?',
    attachPhoto: 'फ़ोटो जोड़ें',
    photoAttached: 'फ़ोटो जुड़ गई',
    send: 'भेजें',
    answerFirst: 'सुलझाने से पहले दूसरी तरफ़ को जवाब दें।',
    flow: 'सवाल → सबूत → जवाब → हल। हर कदम रखा जाता है।',
    theirClaim: 'उनकी तोल {{kg}} अलग है',
    disputedAmount: 'विवाद की रकम: {{amount}}',
    openDispute: 'विवाद देखें',
    counterpartyEvidence: 'और जानकारी दें',
    counterpartyWithdraw: 'अपना सवाल वापस लें',
    sent: 'भेज दिया।',
    thread: 'सवाल का इतिहास',
    weight: {
      title: 'तोल पक्का करें',
      share: 'दूसरी तरफ़ से पक्का करवाएँ',
      shareText: '{{business}} ने {{kg}} दर्ज किया ({{step}}, {{date}})। कृपया पक्का करें या सुधारें: {{link}}',
      waiting: 'दूसरी तरफ़ के जवाब का इंतज़ार',
      confirmed: 'दूसरी तरफ़ ने पक्का किया',
      disputed: 'दूसरी तरफ़ कहती है {{kg}}',
      oneSide: 'सिर्फ़ एक तरफ़ से दर्ज',
      confirm: 'हाँ, यह तोल सही है',
      dispute: 'नहीं, मेरी तोल अलग है',
      theirKg: 'आपकी तोल (किलो)',
      reason: 'क्यों? (अपनी मर्ज़ी से)',
      thanksConfirmed: 'धन्यवाद। आपने यह तोल पक्की कर दी।',
      thanksDisputed: 'भेज दिया। {{business}} आपकी तोल देखेगा।',
      corrected: 'यह तोल सुधारकर {{kg}} की गई है। नया लिंक माँगें।',
      notFound: 'यह तोल लिंक सही नहीं है।',
      recordedBy: '{{business}} ने दर्ज किया',
    },
    settlements: {
      title: 'भुगतान हिसाब',
      intro: 'हर बंद लोड पर कितना लेना-देना है। सिर्फ़ रिकॉर्ड: Tolofy यह पैसा न रखता है न भेजता है, न भुगतान की गारंटी देता है।',
      empty: 'अभी कोई हिसाब नहीं। लोड बंद करने पर दिखेगा।',
      receivable: '{{name}} से लेना है',
      payable: '{{name}} को देना है',
      state: { pending: 'बाकी', partially_paid: 'कुछ मिला', paid: 'चुकता', overdue: 'देर हो गई', disputed: 'विवाद में' },
      due: '{{date}} तक',
      paidOf: '{{total}} में से {{paid}}',
      record: 'भुगतान दर्ज करें',
      amount: 'रकम (₹)',
      reference: 'रेफ़रेंस (UTR / चेक नंबर)',
      save: 'सेव करें',
      dispute: 'रकम विवाद में डालें',
      disputeAmount: 'विवाद की रकम (₹)',
      disputeNote: 'वजह',
      open: 'भुगतान हिसाब',
    },
    verify: {
      title: 'अपनी ID जाँच करवाएँ', // i18n-review
      why: 'घरों के पिकअप भेजने से पहले Tolofy आपकी ID जाँचता है। घर वालों को सिर्फ़ "जाँचा हुआ" निशान दिखता है, आपकी ID या उसका नंबर नहीं।', // i18n-review
      type: 'ID का प्रकार', // i18n-review
      types: { aadhaar_masked: 'मास्क्ड आधार', pan: 'PAN कार्ड', voter_id: 'वोटर ID', driving_licence: 'ड्राइविंग लाइसेंस' }, // i18n-review
      aadhaarNote: 'मास्क्ड आधार ही लगाएँ: इसमें सिर्फ़ आख़िरी 4 अंक दिखते हैं। इसे mAadhaar या DigiLocker ऐप से डाउनलोड कर सकते हैं।', // i18n-review
      front: 'ID का आगे का हिस्सा', // i18n-review
      back: 'ID का पीछे का हिस्सा (ज़रूरी नहीं)', // i18n-review
      takePhoto: 'फ़ोटो लें', // i18n-review
      choosePhoto: 'फ़ोटो चुनें', // i18n-review
      added: 'फ़ोटो जुड़ गई', // i18n-review
      consent: 'मैं सहमत हूँ कि मेरी जाँच के लिए Tolofy के कर्मचारी यह ID देख सकते हैं। यह निजी रखी जाती है और किसी और को नहीं दिखती।', // i18n-review
      send: 'जाँच के लिए भेजें', // i18n-review
      status: { none: 'अभी जाँच नहीं हुई', submitted: 'Tolofy जाँच कर रहा है', approved: 'ID जाँची हुई', rejected: 'मंज़ूर नहीं हुई' }, // i18n-review
      reason: 'कारण: {{reason}}', // i18n-review
      sentOn: '{{date}} को भेजी', // i18n-review
      tryAgain: 'नई ID भेजें', // i18n-review
      ownerOnly: 'ID सिर्फ़ मालिक या मैनेजर भेज सकते हैं।', // i18n-review
      sample: 'सैंपल मोड: इस ID की कोई जाँच नहीं करता।', // i18n-review
    },
    card: {
      title: 'मेरा भरोसा कार्ड',
      intro: 'Tolofy पर आपके रिकॉर्ड का सार। जब तक आप शेयर न करें, कोई नहीं देखता।',
      period: 'पिछले {{days}} दिन',
      twoSided: 'दोनों तरफ़ से पक्का',
      receipts: 'दूसरी तरफ़ से पक्की रसीदें',
      weights: 'दूसरी तरफ़ से पक्की तोल',
      selfReported: 'सिर्फ़ आपने दर्ज किया (पक्का नहीं)',
      settlements: 'सप्लायरों को समय पर भुगतान',
      onTime: '{{total}} में से {{on}}',
      disputes: 'सुलझे विवाद',
      variance: 'हर लोड पर औसत तोल अंतर',
      loads: 'बंद हुए लोड',
      none: '—',
      share: 'मेरा कार्ड शेयर करें',
      shareConsent: 'मैं ये आँकड़े शेयर करने को सहमत हूँ। लिंक {{days}} दिन चलेगा और मैं कभी भी बंद कर सकता/सकती हूँ।',
      shareText: 'Tolofy पर {{business}} का भरोसा कार्ड: {{link}}',
      shares: 'शेयर किए लिंक',
      active: '{{date}} तक चालू',
      revoked: 'बंद किया',
      expired: 'खत्म',
      revoke: 'शेयर बंद करें',
      publicTitle: 'भरोसा कार्ड',
      sharedOn: '{{date}} को शेयर किया। आँकड़े उसी दिन के।',
      notFound: 'यह कार्ड अब शेयर नहीं है।',
      neverVerified: 'सिर्फ़ वही आँकड़े पक्के गिने जाते हैं जिन्हें दूसरी तरफ़ ने माना। खुद दर्ज की गई एंट्री अलग दिखाई जाती हैं।',
    },
    rates: {
      tab: 'भाव',
      title: 'मार्केट भाव (पिछला)',
      intro: 'सिर्फ़ पिछले महीने, इलाके के हिसाब से। हर आँकड़ा कई बिज़नेस को मिलाकर है; किसी एक का भाव नहीं दिखता।',
      region: 'इलाका',
      month: 'महीना',
      buy: 'खरीद भाव',
      sell: 'बिक्री भाव',
      median: 'बीच का भाव',
      range: 'ज़्यादातर सौदे {{low}} – {{high}}',
      sampleSize: '{{n}} सौदे · {{orgs}} बिज़नेस',
      hidden: 'दिखाने लायक डेटा नहीं',
      hiddenNote: '5 से कम बिज़नेस या 10 से कम सौदे हों तो छिपाया जाता है।',
      notLive: 'ये आज के भाव नहीं हैं और खरीदने का ऑफ़र नहीं हैं।',
      sample: 'डेवलपमेंट के लिए नमूना आँकड़े।',
      empty: 'इस माल का अभी कोई इतिहास नहीं।',
    },
  },
  account: {
    restoreFailed: 'आपकी सेव की गई जानकारी नहीं मिल पाई ({{reason}})। आप सेटअप जारी रख सकते हैं।', // i18n-review
    title: 'आप Tolofy का इस्तेमाल कैसे करेंगे?',
    household: 'अपने घर के लिए',
    householdDesc: 'घर का कबाड़ अपने चुने कलेक्टर को बेचें। मुफ़्त, कोई बुकिंग फ़ीस नहीं।',
    business: 'अपने बिज़नेस के लिए',
    businessDesc: 'मैं कबाड़ इकट्ठा करता/करती हूँ, खरीदता/खरीदती हूँ या व्यापार करता/करती हूँ।',
  },
  // i18n-review
  location: {
    useCurrent: 'मेरी अभी की लोकेशन लें',
    filled: 'आपकी लोकेशन से भरा गया। एक बार जाँच लें और जो गलत हो उसे ठीक करें।',
    noPincode: 'इलाका मिला पर पिनकोड नहीं। कृपया पिनकोड लिखें।',
    privacy: 'ज़रूरी नहीं। आपकी लोकेशन सिर्फ़ यह फ़ॉर्म भरने के लिए एक बार ली जाती है और सेव नहीं होती। आप पता खुद भी लिख सकते हैं।',
    errors: {
      denied: 'लोकेशन की इजाज़त नहीं मिली। पता खुद लिखें, या सेटिंग में लोकेशन की इजाज़त दें।',
      off: 'इस फ़ोन में लोकेशन बंद है। इसे चालू करें, या पता खुद लिखें।',
      not_found: 'यहाँ का पता नहीं मिला। कृपया खुद लिखें।',
      failed: 'अभी लोकेशन नहीं मिल पाई। कृपया पता खुद लिखें।',
    },
  },
  household: {
    setupTitle: 'आपका घर',
    name: 'आपका या परिवार का नाम',
    address: 'पूरा पता (कलेक्टर को सिर्फ़ उनके मानने के बाद दिखेगा)',
    pinSaved: 'लोकेशन पिन सेव हुआ (लगभग 100 मीटर)। इससे पास में काम कर रहे कलेक्टर को भेजने में मदद मिलती है।', // i18n-review
    materialsTitle: 'आपके पास आमतौर पर क्या होता है? (अंदाज़े से)', // i18n-review
    pincode: 'पिनकोड',
    locality: 'इलाका / कॉलोनी',
    save: 'सेव करें',
    title: 'Tolofy होम',
    noFee: 'कोई फ़ीस नहीं। कोई ज़बरदस्ती बुकिंग नहीं। फ़ैसला आप दरवाज़े पर करें।',
    book: 'पिकअप बुक करें',
    myKabadiwala: 'मेरा कबाड़ीवाला',
    // i18n-review
    sellTitle: 'आप क्या बेचना चाहते हैं?',
    sellHint: 'पिकअप बुक करने के लिए सामान चुनें।',
    rateList: 'रेट लिस्ट',
    showAll: 'सारे सामान दिखाएँ',
    rates: {
      title: 'रेट लिस्ट',
      search: 'सामान खोजें',
      all: 'सभी',
      note: 'ये सिर्फ़ अंदाज़न रेट हैं। आख़िरी रेट आपके दरवाज़े पर तौलने के बाद तय होता है। Tolofy रेट तय नहीं करता और न ही कोई वादा करता है।',
      fromKabadiwala: '{{name}} के रेट',
      noKabadiwala: 'यहाँ उनके अपने रेट देखने के लिए मेरा कबाड़ीवाला चुनें।',
      kabadiwala: 'मेरा कबाड़ीवाला',
      nearYou: 'आपके पास: {{low}} – {{high}}',
      nearYouNote: 'पिछले तीन महीनों में आपके इलाके के कबाड़ीवालों ने जो दाम दिए।',
      noData: 'अभी इलाके के सौदे काफ़ी नहीं हैं',
      none: 'कोई सामान नहीं मिला।',
      book: 'पिकअप बुक करें',
    },
    noKabadiwala: 'अभी नहीं चुना। कलेक्टर का QR स्कैन करें या पार्टनर ID डालें।',
    partnerRef: 'पार्टनर ID (जैसे TLF-1A2B3C)',
    setKabadiwala: 'मेरा कबाड़ीवाला सेव करें',
    clearKabadiwala: 'हटाएँ',
    preferredNote: 'आपके कबाड़ीवाले खाली और पास हों तो Tolofy आपकी बुकिंग में उन्हें पहले रखता है। यह पक्का नहीं है।', // i18n-review
    keptCollector: 'चुने हुए कलेक्टर', // i18n-review
    pickups: 'मेरे पिकअप',
    noPickups: 'अभी कोई पिकअप नहीं।',
    bookTitle: 'आपके पास क्या है?',
    allowed: 'हम ये लेते हैं',
    blocked: 'घर से नहीं लिया जाता',
    blockedWhy: 'सुरक्षा के लिए ये अधिकृत लोगों को ही दिए जाते हैं, आम कलेक्टर को नहीं।',
    blockedItems: { batteries: 'बैटरी', e_waste: 'फ़ोन, चार्जर, ई-कचरा', hazardous: 'केमिकल, पेंट, गैस सिलेंडर', medical: 'दवाइयाँ, सिरिंज, मेडिकल कचरा' },
    estKg: 'लगभग कितने किलो?',
    addItem: 'जोड़ें',
    remove: 'हटाएँ',
    when: 'समय चुनें', // i18n-review
    today: 'आज', // i18n-review
    tomorrow: 'कल', // i18n-review
    slotHint: 'समय आप चुनें; Tolofy उस समय आपके पास काम कर रहे जाँचे हुए कलेक्टर को भेजेगा।', // i18n-review
    noSlots: 'इस हफ़्ते आपके पास अभी कोई खाली समय नहीं। बाद में देखें या सोसाइटी ड्राइव से जुड़ें।', // i18n-review
    spotsLeft: '{{n}} बाकी', // i18n-review
    slotLabel: '{{day}}, {{window}}',
    societyDrives: 'पास की सोसाइटी कलेक्शन ड्राइव',
    joinDrive: '{{name}} में जुड़ें',
    notes: 'कलेक्टर के लिए नोट (अपनी मर्ज़ी से)',
    request: 'यह समय बुक करें', // i18n-review
    needItem: 'कम से कम एक चीज़ जोड़ें।',
    // i18n-review
    states: { requested: 'कलेक्टर ढूँढ रहे हैं', assigned: 'कलेक्टर तय', confirmed: 'कलेक्टर ने पक्का किया', en_route: 'कलेक्टर रास्ते में', weighed: 'तोल हो गई — कृपया जाँचें', completed: 'पूरा', no_show: 'कलेक्टर नहीं आए', cancelled: 'रद्द', disputed: 'सवाल उठाया' },
    waitlisted: 'इंतज़ार सूची में', // i18n-review
    waitlistNote: 'इस समय के लिए अभी कोई कलेक्टर खाली नहीं। कोई खाली होते ही हम आपको जोड़ देंगे, या दूसरा समय खुलने पर बताएँगे।', // i18n-review
    pickNewSlot: 'दूसरा समय चुनें', // i18n-review
    arrival: '{{day}}, {{window}} के बीच आएँगे', // i18n-review
    phone: 'फ़ोन {{phone}}', // i18n-review
    phoneLater: 'कलेक्टर के पक्का करने के बाद, आने के समय के पास नंबर दिखेगा।', // i18n-review
    showNumber: 'नंबर दिखाएँ', // i18n-review
    callCollector: '{{phone}} पर कॉल करें', // i18n-review
    keep: 'यही कलेक्टर रखें', // i18n-review
    keepNote: 'रास्ता और उनका समय ठीक हो तो हम इन्हें ही दोबारा भेजने की कोशिश करेंगे।', // i18n-review
    keepNotYet: 'साथ में {{n}} पिकअप पूरे होने के बाद आप यह कलेक्टर रख सकते हैं।', // i18n-review
    requestDifferent: 'दूसरा कलेक्टर माँगें', // i18n-review
    differentWhy: 'आप किसी और को क्यों चाहते हैं?', // i18n-review
    reasons: { timing: 'समय', behaviour: 'बर्ताव', weighing: 'तोल', language: 'भाषा', other: 'और कुछ' }, // i18n-review
    differentNote: 'नोट (अपनी मर्ज़ी से)', // i18n-review
    differentSend: 'किसी और को भेजें', // i18n-review
    differentDone: 'हम किसी और को भेजेंगे।', // i18n-review
    noShow: 'कलेक्टर नहीं आए', // i18n-review
    noShowDone: 'माफ़ कीजिए। कलेक्टर पर निशान लगा दिया गया है और हम दूसरा कलेक्टर ढूँढ रहे हैं।', // i18n-review
    collector: 'आपके कलेक्टर',
    partnerId: 'पार्टनर ID {{id}}',
    verifiedDocs: 'ID जाँची गई',
    rating: '★ {{rating}} ({{n}})',
    code: 'दरवाज़े पर कलेक्टर को यह कोड दिखाएँ',
    codeNote: 'कलेक्टर को सामने देखकर ही कोड दें।',
    flowNote: 'कलेक्टर आपके दरवाज़े पर तोलते हैं और नकद या UPI से देते हैं। तोल जाँचें, फिर पक्का करें।', // i18n-review
    weighed: 'तोल',
    item: '{{kg}} × {{rate}}',
    deduction: '− {{amount}} ({{reason}})',
    total: 'आपको मिलेगा',
    raiseIssue: 'सवाल उठाएँ',
    issueNote: 'क्या गलत है?',
    waitingPayment: 'कलेक्टर आपको सीधे नकद या UPI से देंगे।',
    paidBy: 'कलेक्टर कहते हैं {{amount}} {{mode}} से दिया',
    confirmPayment: 'मुझे {{amount}} मिल गए',
    receipt: 'रसीद {{no}}',
    review: 'पिकअप कैसा रहा?',
    reviewThanks: 'रेटिंग के लिए धन्यवाद।',
    reminder: 'दोबारा बुक करने की याद दिलाएँ',
    reminderDays: '{{days}} दिन में',
    reminderSet: 'हम {{days}} दिन में याद दिलाएँगे।',
    report: 'समस्या बताएँ',
    reportCats: { safety: 'सुरक्षा', behaviour: 'बर्ताव', payment: 'भुगतान', no_show: 'नहीं आए', weighing: 'तोल', other: 'अन्य' },
    reportSent: 'Tolofy को भेज दिया। धन्यवाद।',
    cancel: 'बुकिंग रद्द करें',
    // i18n-review
    invite: {
      title: '{{name}} ने आपको बुलाया है',
      body: 'इस लिंक से जुड़ें; {{name}} खाली और पास हों तो Tolofy आपके पिकअप में उन्हें पहले रखेगा।',
      setupFirst: 'पहले अपना घर सेट करें, फिर लिंक दोबारा खोलें।',
      accept: '{{name}} को जोड़ें',
      done: '{{name}} अब आपके पसंदीदा कलेक्टर हैं।',
      invalid: 'यह न्योता लिंक पुराना हो गया है या पहले इस्तेमाल हो चुका है।',
    },
    profile: {
      title: 'मेरी प्रोफ़ाइल', // i18n-review
      open: 'मेरी प्रोफ़ाइल', // i18n-review
      name: 'नाम', // i18n-review
      phone: 'मोबाइल नंबर', // i18n-review
      phoneNote: 'पिकअप के समय के पास तक कलेक्टर आपका नंबर नहीं देखते।', // i18n-review
      save: 'सेव करें', // i18n-review
      saved: 'सेव हो गया', // i18n-review
      addresses: 'मेरे पते', // i18n-review
      addAddress: 'एक और पता जोड़ें', // i18n-review
      newAddress: 'नया पता', // i18n-review
      label: 'इस पते का नाम (घर, ऑफ़िस…)', // i18n-review
      edit: 'बदलें', // i18n-review
      remove: 'हटाएँ', // i18n-review
      removeConfirm: 'यह पता हटाएँ?', // i18n-review
      cancel: 'रद्द करें', // i18n-review
      busy: 'इस पते पर पिकअप बुक है। वह पिकअप होने के बाद इसे बदल सकते हैं।', // i18n-review
      materials: 'मेरे पास आम तौर पर क्या होता है', // i18n-review
      payments: 'भुगतान', // i18n-review
      payoutTitle: 'मुझे पैसे कैसे चाहिए', // i18n-review
      payout: { either: 'नकद या UPI', cash: 'सिर्फ़ नकद', upi: 'सिर्फ़ UPI' }, // i18n-review
      upi: 'मेरी UPI ID', // i18n-review
      upiHint: 'जैसे name@bank. कलेक्टर इसे सिर्फ़ रास्ते में होने पर देखते हैं, ताकि आपको पैसे भेज सकें।', // i18n-review
      received: 'मिले पैसे', // i18n-review
      receivedTotal: '{{n}} पिकअप से {{amount}}', // i18n-review
      noReceived: 'अभी तक कोई भुगतान नहीं।', // i18n-review
      language: 'भाषा', // i18n-review
      more: 'मैसेज, मेरा डेटा और खाता', // i18n-review
    },
    pickAddress: 'पिकअप का पता', // i18n-review
    notAvailable: 'Tolofy होम जल्द आ रहा है।',
  },
  homePickups: {
    title: 'घर से पिकअप',
    setup: 'घरों से पिकअप लें',
    displayName: 'घरों को दिखने वाला नाम',
    accepts: 'मैं घरों से पिकअप लेता/लेती हूँ',
    pincodes: 'मैं किन पिनकोड में जाता/जाती हूँ (कॉमा से अलग)',
    save: 'सेव करें',
    partnerId: 'आपकी पार्टनर ID: {{id}}',
    // i18n-review
    route: 'आज का रूट',
    noStops: 'आज कोई स्टॉप नहीं।',
    upcoming: 'आगे के स्टॉप',
    assignedNote: 'Tolofy आपके दूसरे स्टॉप के पास वाले स्टॉप देता है। हर एक को मानें या मना करें।',
    accept: 'स्टॉप मानें',
    decline: 'मना करें',
    declineReason: 'वजह (अपनी मर्ज़ी से)',
    declineNote: 'मना करने और न पहुँचने से आपको कम पिकअप मिलते हैं।',
    start: 'मैं रास्ते में हूँ',
    absent: 'घर पर कोई नहीं',
    giveUp: 'यह स्टॉप छोड़ें',
    mine: 'मेरे पिकअप',
    noMine: 'अभी कोई पिकअप नहीं।',
    privacy: 'पूरा पता मानने के बाद दिखेगा। फ़ोन नंबर सिर्फ़ आने के समय के पास दिखेंगे।',
    showNumber: 'नंबर दिखाएँ',
    underReview: 'आपकी ID की जाँच हो रही है। जाँच पूरी होने पर Tolofy आपको घरों के पिकअप भेजेगा।', // i18n-review
    notVerified: 'Tolofy सिर्फ़ जाँचे हुए कलेक्टर को पिकअप देता है। ट्रस्ट कार्ड में अपना ID प्रूफ़ जोड़ें।',
    zones: 'मेरे इलाके',
    invite: 'घरों को बुलाएँ',
    inviteNote: 'आपके लिंक से जुड़ने वाले घरों में, आप खाली और पास हों तो आपको पहले रखा जाएगा।',
    inviteShare: 'WhatsApp पर भेजें',
    inviteMessage: 'Tolofy पर मुझसे कबाड़ पिकअप बुक करें। कोई फ़ीस नहीं; आपके दरवाज़े पर तोल: {{url}}',
    inviteExpires: 'लिंक एक बार चलेगा, {{date}} तक।',
    enterCode: 'घर वालों का कोड',
    verify: 'कोड जाँचें',
    wrongCode: 'कोड गलत है। घर वालों से ऐप में देखने को कहें।',
    weigh: 'हर चीज़ तोलें',
    actualKg: 'तोल (किलो)',
    rate: 'भाव (₹/किलो)',
    deduction: 'कटौती (₹), अपनी मर्ज़ी से',
    submitWeights: 'तोल घर वालों को भेजें',
    waitingHousehold: 'घर वालों के तोल मानने का इंतज़ार।',
    pay: 'मैंने {{amount}} दिए',
    payMode: 'कैसे दिया',
    payRef: 'UPI रेफ़रेंस (अपनी मर्ज़ी से)',
    waitingConfirm: 'घर वालों के भुगतान पक्का करने का इंतज़ार।',
    payPrefers: 'घर वाले चाहते हैं: {{mode}}', // i18n-review
    payUpi: 'UPI ID: {{upi}}', // i18n-review
    cancel: 'रद्द करें',
    call: 'कॉल करें',
    addToHisaab: 'मेरे हिसाब में जोड़ें',
    addedToHisaab: 'आपके हिसाब में जुड़ गया।',
    drives: 'सोसाइटी ड्राइव',
    newDrive: 'सोसाइटी ड्राइव तय करें',
    society: 'सोसाइटी का नाम',
    driveWhen: 'तारीख',
    createDrive: 'ड्राइव बनाएँ',
    reviews: 'रेटिंग',
  },
  notifications: {
    title: 'सूचनाएँ',
    empty: 'कुछ नया नहीं।',
    devNote: 'सर्वर से नहीं जुड़ा। जुड़ने पर सूचनाएँ यहाँ दिखेंगी।',
    markRead: 'सब पढ़ा हुआ करें',
    push: 'फ़ोन पर सूचनाएँ',
    quietFrom: 'शांत समय',
    quietTo: 'से',
    quietNote: 'शांत समय में हम संदेश सुबह तक रोकते हैं, सिवाय पिकअप के चालू अपडेट के।',
    whatsappNote: 'WhatsApp संदेश सिर्फ़ तभी आते हैं जब आपने WhatsApp अपडेट के लिए हाँ कहा हो।',
    kinds: {
      pool_invitation: 'पूल का न्योता: {{organiser}}',
      requirement_expiring: 'आपकी खरीद की ज़रूरत एक दिन में बंद होगी',
      dispute_raised: '{{subject}} पर सवाल उठाया गया',
      dues_reminder: '{{count}} पुरानी रकमें लेनी हैं',
      pickup_update: 'पिकअप अपडेट',
      subscription_renewal: 'आपका Tolofy प्लान जल्द खत्म होगा',
      // i18n-review
      offer_accepted: '{{buyer}} ने आपका ऑफ़र माना',
      pickup_assigned: '{{collector}} {{date}} को {{window}} के बीच आएँगे', // i18n-review
      pickup_reminder: '{{collector}} आज {{window}} के बीच आएँगे', // i18n-review
      pickup_reassigned: 'नए कलेक्टर: {{collector}}, {{date}}, {{window}}', // i18n-review
      pickup_no_show: 'आपके कलेक्टर नहीं आए। दूसरा ढूँढ रहे हैं।', // i18n-review
      waitlist_slot_open: 'पिकअप का समय खुला: {{date}}, {{window}}', // i18n-review
    },
    reminderTitle: 'कबाड़ हटाने का समय?',
    reminderBody: 'Tolofy पर अपने कबाड़ीवाले से पिकअप बुक करें।',
  },
  placeholder: {
    title: 'बन रहा है',
    body: 'यह स्क्रीन अगले चरण में आएगी।',
  },
  admin: {
    backToApp: 'ऐप पर वापस जाएँ', // i18n-review
    setUpAccount: 'मेरा बिज़नेस या घर का खाता बनाएँ', // i18n-review
    settings: 'सेटिंग्स और साइन आउट', // i18n-review
    title: 'Tolofy स्टाफ़', // i18n-review
    open: 'Tolofy स्टाफ़ टूल', // i18n-review
    notStaff: 'इसे सिर्फ़ Tolofy स्टाफ़ खोल सकता है।', // i18n-review
    ids: 'ID जाँच', // i18n-review
    idsCount: '{{n}} बाकी', // i18n-review
    areas: 'इलाके और पिकअप समय', // i18n-review
    coverage: 'पिकअप समय क्यों नहीं दिख रहे?', // i18n-review
    staff: 'स्टाफ़', // i18n-review
    noPending: 'कोई ID बाकी नहीं।', // i18n-review
    sentBy: '{{name}} · {{phone}}', // i18n-review
    place: '{{area}} · {{pincode}}', // i18n-review
    sentAt: '{{date}} को भेजी', // i18n-review
    rejectedBefore: 'पहले {{n}} बार नामंज़ूर', // i18n-review
    front: 'आगे', // i18n-review
    back: 'पीछे', // i18n-review
    openPhoto: 'पूरी फ़ोटो खोलें', // i18n-review
    photoMissing: 'फ़ोटो नहीं खुल पाई।', // i18n-review
    checklist: 'जाँचें: नाम व्यक्ति से मिलता है, फ़ोटो साफ़ है और ID की मियाद बाकी है। आधार मास्क्ड होना चाहिए: पूरा आधार नामंज़ूर करें।', // i18n-review
    approve: 'मंज़ूर करें', // i18n-review
    reject: 'नामंज़ूर करें', // i18n-review
    rejectReason: 'कारण (कलेक्टर को दिखेगा)', // i18n-review
    rejectSend: 'इस कारण से नामंज़ूर करें', // i18n-review
    recent: 'हाल में जाँची गईं', // i18n-review
    status: { approved: 'मंज़ूर', rejected: 'नामंज़ूर' }, // i18n-review
    newArea: 'नया इलाका', // i18n-review
    areaName: 'इलाके का नाम', // i18n-review
    city: 'शहर', // i18n-review
    pincodes: 'पिनकोड (कॉमा से अलग)', // i18n-review
    saveArea: 'इलाका सेव करें', // i18n-review
    on: 'चालू', // i18n-review
    off: 'बंद', // i18n-review
    edit: 'बदलें', // i18n-review
    cancel: 'रद्द करें', // i18n-review
    collectorsInArea: '{{n}} कलेक्टरों ने यह इलाका चुना', // i18n-review
    noTimes: 'अभी कोई पिकअप समय नहीं।', // i18n-review
    addTimes: 'पिकअप समय जोड़ें', // i18n-review
    days: 'दिन', // i18n-review
    from: 'से (HH:MM)', // i18n-review
    to: 'तक (HH:MM)', // i18n-review
    capacity: 'हर समय में कितने स्टॉप (सभी कलेक्टर मिलाकर)', // i18n-review
    saveTimes: 'समय सेव करें', // i18n-review
    timesSaved: '{{n}} समय सेव हुए', // i18n-review
    turnOff: 'बंद करें', // i18n-review
    turnOn: 'चालू करें', // i18n-review
    weekdays: { '1': 'सोम', '2': 'मंगल', '3': 'बुध', '4': 'गुरु', '5': 'शुक्र', '6': 'शनि', '7': 'रवि' }, // i18n-review
    pincode: 'पिनकोड', // i18n-review
    check: 'जाँचें', // i18n-review
    allGood: '{{pincode}} के घर पिकअप बुक कर सकते हैं।', // i18n-review
    problems: {
      no_area: 'यह पिनकोड किसी इलाके में नहीं है। "इलाके और पिकअप समय" में इसे किसी इलाके में जोड़ें।', // i18n-review
      no_times: 'इलाके में कोई पिकअप समय चालू नहीं है। समय जोड़ें।', // i18n-review
      no_times_soon: 'अगले 7 दिनों में कोई पिकअप समय नहीं है।', // i18n-review
      no_collectors: 'किसी कलेक्टर ने यह पिनकोड या इलाका नहीं चुना।', // i18n-review
      none_serving: 'कलेक्टर यहाँ से जुड़े हैं, पर किसी ने होम पिकअप में यह पिनकोड या इलाका नहीं जोड़ा।', // i18n-review
      none_verified: 'यहाँ किसी कलेक्टर की ID मंज़ूर नहीं है। ID जाँच देखें।', // i18n-review
      none_accepting: 'यहाँ किसी कलेक्टर ने "मैं घरों से पिकअप लेता हूँ" चालू नहीं किया।', // i18n-review
      no_eligible: 'आने वाले किसी भी समय को कोई कलेक्टर नहीं ले सकता (भरा है या योग्य नहीं)।', // i18n-review
    },
    areasFound: 'इस पिनकोड वाले इलाके', // i18n-review
    upcoming: 'अगले 7 दिनों के पिकअप समय', // i18n-review
    eligible: '{{n}} कलेक्टर ले सकते हैं', // i18n-review
    booked: '{{capacity}} में से {{taken}} बुक', // i18n-review
    collectors: 'इस पिनकोड से जुड़े कलेक्टर', // i18n-review
    cond: { accepts: 'घरों से पिकअप लेते हैं', verified: 'ID मंज़ूर', idPending: 'ID जाँच के लिए बाकी', serves: 'यह पिनकोड या इलाका लेते हैं' }, // i18n-review
    none: 'कोई नहीं।', // i18n-review
    addStaff: 'मोबाइल नंबर से स्टाफ़ जोड़ें', // i18n-review
    addStaffNote: 'उन्होंने कम से कम एक बार Tolofy में साइन इन किया हो।', // i18n-review
    phone: 'मोबाइल नंबर', // i18n-review
    note: 'नोट (ज़रूरी नहीं)', // i18n-review
    add: 'जोड़ें', // i18n-review
    remove: 'हटाएँ', // i18n-review
    you: '(आप)', // i18n-review
  },
  tabBusy: {
    title: 'Tolofy दूसरे टैब में खुला है', // i18n-review
    body: 'आपका हिसाब एक समय में सिर्फ़ एक टैब या विंडो में खुल सकता है। दूसरा बंद करें, या यहीं Tolofy इस्तेमाल करें।', // i18n-review
    useHere: 'यहीं Tolofy इस्तेमाल करें', // i18n-review
  },
};
