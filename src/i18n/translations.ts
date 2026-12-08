import { LanguageCode, PageId } from '../types/assistant';

export interface LanguageOption {
  code: LanguageCode;
  name: string;
  nativeName: string;
  dir: 'ltr' | 'rtl';
  speechLang: string;
}

export const SUPPORTED_LANGUAGES: LanguageOption[] = [
  { code: 'en', name: 'English', nativeName: 'English', dir: 'ltr', speechLang: 'en-IN' },
  { code: 'hi', name: 'Hindi', nativeName: 'हिन्दी', dir: 'ltr', speechLang: 'hi-IN' },
  { code: 'hinglish', name: 'Hinglish', nativeName: 'Hinglish', dir: 'ltr', speechLang: 'en-IN' },
  { code: 'bn', name: 'Bengali', nativeName: 'বাংলা', dir: 'ltr', speechLang: 'bn-IN' },
  { code: 'mr', name: 'Marathi', nativeName: 'मराठी', dir: 'ltr', speechLang: 'mr-IN' },
  { code: 'ta', name: 'Tamil', nativeName: 'தமிழ்', dir: 'ltr', speechLang: 'ta-IN' },
  { code: 'te', name: 'Telugu', nativeName: 'తెలుగు', dir: 'ltr', speechLang: 'te-IN' },
  { code: 'gu', name: 'Gujarati', nativeName: 'ગુજરાતી', dir: 'ltr', speechLang: 'gu-IN' },
  { code: 'kn', name: 'Kannada', nativeName: 'ಕನ್ನಡ', dir: 'ltr', speechLang: 'kn-IN' },
  { code: 'ml', name: 'Malayalam', nativeName: 'മലയാളം', dir: 'ltr', speechLang: 'ml-IN' },
  { code: 'pa', name: 'Punjabi', nativeName: 'ਪੰਜਾਬੀ', dir: 'ltr', speechLang: 'pa-IN' },
  { code: 'ur', name: 'Urdu', nativeName: 'اردو', dir: 'rtl', speechLang: 'ur-PK' },
  { code: 'or', name: 'Odia', nativeName: 'ଓଡ଼ିଆ', dir: 'ltr', speechLang: 'or-IN' },
  { code: 'as', name: 'Assamese', nativeName: 'অসমীয়া', dir: 'ltr', speechLang: 'as-IN' },
  { code: 'es', name: 'Spanish', nativeName: 'Español', dir: 'ltr', speechLang: 'es-ES' },
  { code: 'fr', name: 'French', nativeName: 'Français', dir: 'ltr', speechLang: 'fr-FR' },
];

export interface TranslationBundle {
  tagline: string;
  nav: Record<PageId, string>;
  common: {
    analyze: string;
    analyzing: string;
    translate: string;
    saveReport: string;
    saved: string;
    exportPdf: string;
    exportJson: string;
    exportMarkdown: string;
    approveAction: string;
    approved: string;
    deleteRecord: string;
    signIn: string;
    signOut: string;
    inputLanguage: string;
    outputLanguage: string;
    autoDetect: string;
    recordVoice: string;
    stopVoice: string;
    speakOutput: string;
    uploadFiles: string;
    contextLabel: string;
    domainRouting: string;
    notIndependentlyVerified: string;
    noDataYet: string;
    themeLight: string;
    themeDark: string;
    notifications: string;
    clearAll: string;
  };
  sections: {
    understanding: string;
    extractedInfo: string;
    aiAnalysis: string;
    evidenceAndReferences: string;
    confidenceAndLimitations: string;
    recommendedActions: string;
    nextSteps: string;
  };
}

const EN_BUNDLE: TranslationBundle = {
  tagline: 'One Platform. Every Language. Smarter Actions.',
  nav: {
    overview: 'Overview',
    assistant: 'Universal AI Assistant',
    healthcare: 'Healthcare Intelligence',
    agriculture: 'Agriculture Intelligence',
    education: 'Education Intelligence',
    emergency: 'Emergency Intelligence',
    traffic: 'Traffic Intelligence',
    civic: 'Civic Services',
    news: 'Public Information',
    multilingual: 'Multilingual Center',
    verification: 'Verification Center',
    evaluation: 'Evaluation Lab',
    performance: 'Performance Monitor',
    reports: 'Reports & History',
    settings: 'Settings',
  },
  common: {
    analyze: 'Analyze Input',
    analyzing: 'Analyzing...',
    translate: 'Translate & Compare',
    saveReport: 'Save to Reports',
    saved: 'Saved',
    exportPdf: 'Print / PDF',
    exportJson: 'Export JSON',
    exportMarkdown: 'Export Report (.md)',
    approveAction: 'Approve Recommended Action',
    approved: 'Action Approved by User',
    deleteRecord: 'Delete',
    signIn: 'Sign In',
    signOut: 'Sign Out',
    inputLanguage: 'Input Language',
    outputLanguage: 'Output Language',
    autoDetect: 'Auto-Detect',
    recordVoice: 'Voice Input',
    stopVoice: 'Stop Recording',
    speakOutput: 'Listen',
    uploadFiles: 'Upload Images / PDFs (Multiple)',
    contextLabel: 'Additional Context (Location, Weather, Dates)',
    domainRouting: 'Domain Routing',
    notIndependentlyVerified: 'Not independently verified.',
    noDataYet: 'No executed records yet.',
    themeLight: 'Light',
    themeDark: 'Dark',
    notifications: 'Notifications',
    clearAll: 'Clear',
  },
  sections: {
    understanding: 'Understanding of Your Request',
    extractedInfo: 'Extracted Information',
    aiAnalysis: 'AI Analysis',
    evidenceAndReferences: 'Evidence & References',
    confidenceAndLimitations: 'Confidence & Limitations',
    recommendedActions: 'Recommended Actions',
    nextSteps: 'Next Steps',
  },
};

type PartialOverrides = {
  tagline?: string;
  nav?: Partial<Record<PageId, string>>;
  common?: Partial<TranslationBundle['common']>;
  sections?: Partial<TranslationBundle['sections']>;
};

const OVERRIDES: Partial<Record<LanguageCode, PartialOverrides>> = {
  hi: {
    tagline: 'एक मंच। हर भाषा। स्मार्ट कार्रवाई।',
    nav: {
      overview: 'अवलोकन',
      assistant: 'यूनिवर्सल एआई सहायक',
      healthcare: 'स्वास्थ्य बुद्धिमत्ता',
      agriculture: 'कृषि बुद्धिमत्ता',
      education: 'शिक्षा बुद्धिमत्ता',
      emergency: 'आपातकाल बुद्धिमत्ता',
      traffic: 'यातायात बुद्धिमत्ता',
      civic: 'नागरिक सेवाएं',
      news: 'सार्वजनिक सूचना',
      multilingual: 'बहुभाषी केंद्र',
      verification: 'सत्यापन केंद्र',
      evaluation: 'मूल्यांकन प्रयोगशाला',
      performance: 'प्रदर्शन मॉनिटर',
      reports: 'रिपोर्ट और इतिहास',
      settings: 'सेटिंग्स',
    },
    common: {
      analyze: 'विश्लेषण करें',
      analyzing: 'विश्लेषण जारी है...',
      translate: 'अनुवाद व तुलना करें',
      saveReport: 'रिपोर्ट सहेजें',
      saved: 'सहेजा गया',
      exportPdf: 'प्रिंट / पीडीएफ',
      exportJson: 'JSON निर्यात',
      approveAction: 'सुझाई गई कार्रवाई स्वीकृत करें',
      approved: 'उपयोगकर्ता द्वारा स्वीकृत',
      deleteRecord: 'हटाएं',
      signIn: 'साइन इन',
      signOut: 'साइन आउट',
      inputLanguage: 'इनपुट भाषा',
      outputLanguage: 'आउटपुट भाषा',
      autoDetect: 'स्वतः पहचान',
      recordVoice: 'वॉइस इनपुट',
      stopVoice: 'रिकॉर्डिंग रोकें',
      speakOutput: 'सुनें',
      uploadFiles: 'चित्र / पीडीएफ अपलोड करें',
      notIndependentlyVerified: 'स्वतंत्र रूप से सत्यापित नहीं है।',
    },
    sections: {
      understanding: 'आपके अनुरोध की समझ',
      extractedInfo: 'निकाली गई जानकारी',
      aiAnalysis: 'एआई विश्लेषण',
      evidenceAndReferences: 'साक्ष्य और संदर्भ',
      confidenceAndLimitations: 'विश्वसनीयता और सीमाएं',
      recommendedActions: 'अनुशंसित कार्रवाइयां',
      nextSteps: 'अगले कदम',
    },
  },
  hinglish: {
    tagline: 'Ek Platform. Har Bhasha. Smarter Actions.',
    nav: {
      overview: 'Overview',
      assistant: 'Universal AI Assistant',
      healthcare: 'Health Support',
      agriculture: 'Kisan & Crop AI',
      education: 'Study & Education',
      emergency: 'Emergency Help',
      traffic: 'Traffic & Roads',
      civic: 'Sarkari & Civic Seva',
      news: 'Public Info Check',
      multilingual: 'Bhasha Center',
      verification: 'Sachai Verification',
      evaluation: 'Evaluation Lab',
      performance: 'Performance Monitor',
      reports: 'Reports aur History',
      settings: 'Settings',
    },
    common: {
      analyze: 'Analyze Karein',
      analyzing: 'Check ho raha hai...',
      translate: 'Translate & Compare',
      saveReport: 'Report Save Karein',
      approveAction: 'Action Approve Karein',
      approved: 'User ne Approve kiya',
      notIndependentlyVerified: 'Independently verify nahi hua hai.',
    },
  },
  bn: {
    tagline: 'একটি প্ল্যাটফর্ম। প্রতিটি ভাষা। আরও স্মার্ট পদক্ষেপ।',
    nav: {
      overview: 'সংক্ষিপ্তসার',
      assistant: 'ইউনিভার্সাল এআই অ্যাসিস্ট্যান্ট',
      healthcare: 'স্বাস্থ্য বুদ্ধিমত্তা',
      agriculture: 'কৃষি বুদ্ধিমত্তা',
      education: 'শিক্ষা বুদ্ধিমত্তা',
      emergency: 'জরুরি বুদ্ধিমত্তা',
      traffic: 'ট্রাফিক বুদ্ধিমত্তা',
      civic: 'নাগরিক পরিষেবা',
      news: 'জনতথ্য ও সংবাদ',
      multilingual: 'বহুভাষিক কেন্দ্র',
      verification: 'যাচাইকরণ কেন্দ্র',
      evaluation: 'মূল্যায়ন ল্যাব',
      performance: 'পারফরম্যান্স মনিটর',
      reports: 'রিপোর্ট ও ইতিহাস',
      settings: 'সেটিংস',
    },
    common: {
      analyze: 'বিশ্লেষণ করুন',
      translate: 'অনুবাদ ও তুলনা',
      saveReport: 'রিপোর্ট সংরক্ষণ',
      notIndependentlyVerified: 'স্বাধীনভাবে যাচাই করা হয়নি।',
    },
  },
  mr: {
    tagline: 'एक व्यासपीठ. प्रत्येक भाषा. स्मार्ट कृती.',
    nav: {
      overview: 'आढावा',
      assistant: 'युनिव्हर्सल एआय सहाय्यक',
      healthcare: 'आरोग्य बुद्धिमत्ता',
      agriculture: 'कृषी बुद्धिमत्ता',
      education: 'शिक्षण बुद्धिमत्ता',
      emergency: 'आपत्कालीन बुद्धिमत्ता',
      traffic: 'वाहतूक बुद्धिमत्ता',
      civic: 'नागरी सेवा',
      news: 'सार्वजनिक माहिती',
      multilingual: 'बहुभाषिक केंद्र',
      verification: 'पडताळणी केंद्र',
      evaluation: 'मूल्यमापन लॅब',
      performance: 'कार्यप्रदर्शन मॉनिटर',
      reports: 'अहवाल आणि इतिहास',
      settings: 'सेटिंग्ज',
    },
    common: {
      analyze: 'विश्लेषण करा',
      notIndependentlyVerified: 'स्वतंत्रपणे पडताळलेले नाही.',
    },
  },
  ta: {
    tagline: 'ஒரே தளம். அனைத்து மொழிகள். சிறந்த செயல்பாடுகள்.',
    nav: {
      overview: 'மேலோட்டம்',
      assistant: 'அனைத்து AI உதவியாளர்',
      healthcare: 'சுகாதார நுண்ணறிவு',
      agriculture: 'வேளாண் நுண்ணறிவு',
      education: 'கல்வி நுண்ணறிவு',
      emergency: 'அவசர நுண்ணறிவு',
      traffic: 'போக்குவரத்து நுண்ணறிவு',
      civic: 'குடிமை சேவைகள்',
      news: 'பொது தகவல்',
      multilingual: 'பன்மொழி மையம்',
      verification: 'சரிபார்ப்பு மையம்',
      evaluation: 'மதிப்பீட்டு ஆய்வகம்',
      performance: 'செயல்திறன் கண்காணிப்பு',
      reports: 'அறிக்கைகள் & வரலாறு',
      settings: 'அமைப்புகள்',
    },
    common: {
      analyze: 'பகுப்பாய்வு செய்',
      notIndependentlyVerified: 'சுயாதீனமாக சரிபார்க்கப்படவில்லை.',
    },
  },
  te: {
    tagline: 'ఒకే వేదిక. ప్రతి భాష. తెలివైన చర్యలు.',
    nav: {
      overview: 'అవలోకనం',
      assistant: 'యూనివర్సల్ AI అసిస్టెంట్',
      healthcare: 'ఆరోగ్య మేధస్సు',
      agriculture: 'వ్యవసాయ మేధస్సు',
      education: 'విద్యా మేధస్సు',
      emergency: 'అత్యవసర మేధస్సు',
      traffic: 'ట్రాఫిక్ మేధస్సు',
      civic: 'పౌర సేవలు',
      news: 'ప్రజా సమాచారం',
      multilingual: 'బహుభాషా కేంద్రం',
      verification: 'ధృవీకరణ కేంద్రం',
      evaluation: 'మూల్యాంకన ల్యాబ్',
      performance: 'పనితీరు మానిటర్',
      reports: 'నివేదికలు & చరిత్ర',
      settings: 'సెట్టింగ్‌లు',
    },
    common: {
      analyze: 'విశ్లేషించండి',
      notIndependentlyVerified: 'స్వతంత్రంగా ధృవీకరించబడలేదు.',
    },
  },
  gu: {
    tagline: 'એક પ્લેટફોર્મ. દરેક ભાષા. સ્માર્ટ પગલાં.',
    nav: {
      overview: 'ઝાંખી',
      assistant: 'યુનિવર્સલ AI સહાયક',
      healthcare: 'આરોગ્ય બુદ્ધિમત્તા',
      agriculture: 'કૃષિ બુદ્ધિમત્તા',
      education: 'શિક્ષણ બુદ્ધિમત્તા',
      emergency: 'કટોકટી બુદ્ધિમત્તા',
      traffic: 'ટ્રાફિક બુદ્ધિમત્તા',
      civic: 'નાગરિક સેવાઓ',
      news: 'જાહેર માહિતી',
      multilingual: 'બહુભાષી કેન્દ્ર',
      verification: 'ચકાસણી કેન્દ્ર',
      evaluation: 'મૂલ્યાંકન લેબ',
      performance: 'પ્રદર્શન મોનિટર',
      reports: 'રિપોર્ટ્સ અને ઇતિહાસ',
      settings: 'સેટિંગ્સ',
    },
    common: {
      analyze: 'વિશ્લેષણ કરો',
      notIndependentlyVerified: 'સ્વતંત્ર રીતે ચકાસાયેલ નથી.',
    },
  },
  kn: {
    tagline: 'ಒಂದೇ ವೇದಿಕೆ. ಪ್ರತಿಯೊಂದು ಭಾಷೆ. ಚುರುಕಾದ ಕ್ರಮಗಳು.',
    nav: {
      overview: 'ಅವಲೋಕನ',
      assistant: 'ಯುನಿವರ್ಸಲ್ AI ಸಹಾಯಕ',
      healthcare: 'ಆರೋಗ್ಯ ಬುದ್ಧಿಮತ್ತೆ',
      agriculture: 'ಕೃಷಿ ಬುದ್ಧಿಮತ್ತೆ',
      education: 'ಶಿಕ್ಷಣ ಬುದ್ಧಿಮತ್ತೆ',
      emergency: 'ತುರ್ತು ಬುದ್ಧಿಮತ್ತೆ',
      traffic: 'ಸಂಚಾರ ಬುದ್ಧಿಮತ್ತೆ',
      civic: 'ನಾಗರಿಕ ಸೇವೆಗಳು',
      news: 'ಸಾರ್ವಜನಿಕ ಮಾಹಿತಿ',
      multilingual: 'ಬಹುಭಾಷಾ ಕೇಂದ್ರ',
      verification: 'ಪರಿಶೀಲನಾ ಕೇಂದ್ರ',
      evaluation: 'ಮೌಲ್ಯಮಾಪನ ಪ್ರಯೋಗಾಲಯ',
      performance: 'ಕಾರ್ಯಕ್ಷಮತೆ ಮಾನಿಟರ್',
      reports: 'ವರದಿಗಳು ಮತ್ತು ಇತಿಹಾಸ',
      settings: 'ಸೆಟ್ಟಿಂಗ್‌ಗಳು',
    },
    common: {
      analyze: 'ವಿಶ್ಲೇಷಿಸಿ',
      notIndependentlyVerified: 'ಸ್ವತಂತ್ರವಾಗಿ ಪರಿಶೀಲಿಸಲಾಗಿಲ್ಲ.',
    },
  },
  ml: {
    tagline: 'ഒരു പ്ലാറ്റ്ഫോം. എല്ലാ ഭാഷയും. മികച്ച നടപടികൾ.',
    nav: {
      overview: 'അവലോകനം',
      assistant: 'യൂണിവേഴ്സൽ AI അസിസ്റ്റന്റ്',
      healthcare: 'ആരോഗ്യ ഇന്റലിജൻസ്',
      agriculture: 'കാർഷിക ഇന്റലിജൻസ്',
      education: 'വിദ്യാഭ്യാസ ഇന്റലിജൻസ്',
      emergency: 'അടിയന്തര ഇന്റലിജൻസ്',
      traffic: 'ട്രാഫിക് ഇന്റലിജൻസ്',
      civic: 'പൗര സേവനങ്ങൾ',
      news: 'പൊതു വിവരങ്ങൾ',
      multilingual: 'ബഹുഭാഷാ കേന്ദ്രം',
      verification: 'സ്ഥിരീകരണ കേന്ദ്രം',
      evaluation: 'മൂല്യനിർണ്ണയ ലാബ്',
      performance: 'പ്രകടന മോണിറ്റർ',
      reports: 'റിപ്പോർട്ടുകളും ചരിത്രവും',
      settings: 'ക്രമീകരണങ്ങൾ',
    },
    common: {
      analyze: 'വിശകലനം ചെയ്യുക',
      notIndependentlyVerified: 'സ്വതന്ത്രമായി സ്ഥിരീകരിച്ചിട്ടില്ല.',
    },
  },
  pa: {
    tagline: 'ਇੱਕ ਪਲੇਟਫਾਰਮ। ਹਰ ਭਾਸ਼ਾ। ਸਮਝਦਾਰ ਕਾਰਵਾਈਆਂ।',
    nav: {
      overview: 'ਸੰਖੇਪ ਜਾਣਕਾਰੀ',
      assistant: 'ਯੂਨੀਵਰਸਲ AI ਸਹਾਇਕ',
      healthcare: 'ਸਿਹਤ ਸੂਝ',
      agriculture: 'ਖੇਤੀਬਾੜੀ ਸੂਝ',
      education: 'ਸਿੱਖਿਆ ਸੂਝ',
      emergency: 'ਐਮਰਜੈਂਸੀ ਸੂਝ',
      traffic: 'ਟ੍ਰੈਫਿਕ ਸੂਝ',
      civic: 'ਨਾਗਰਿਕ ਸੇਵਾਵਾਂ',
      news: 'ਜਨਤਕ ਜਾਣਕਾਰੀ',
      multilingual: 'ਬਹੁਭਾਸ਼ੀ ਕੇਂਦਰ',
      verification: 'ਤਸਦੀਕ ਕੇਂਦਰ',
      evaluation: 'ਮੁਲਾਂਕਣ ਲੈਬ',
      performance: 'ਪ੍ਰਦਰਸ਼ਨ ਮਾਨੀਟਰ',
      reports: 'ਰਿਪੋਰਟਾਂ ਅਤੇ ਇਤਿਹਾਸ',
      settings: 'ਸੈਟਿੰਗਾਂ',
    },
    common: {
      analyze: 'ਵਿਸ਼ਲੇਸ਼ਣ ਕਰੋ',
      notIndependentlyVerified: 'ਸੁਤੰਤਰ ਤੌਰ ਤੇ ਤਸਦੀਕ ਨਹੀਂ ਕੀਤਾ ਗਿਆ।',
    },
  },
  ur: {
    tagline: 'ایک پلیٹ فارم۔ ہر زبان۔ بہتر اقدامات۔',
    nav: {
      overview: 'جائزہ',
      assistant: 'یونیورسل اے آئی اسسٹنٹ',
      healthcare: 'صحت کی ذہانت',
      agriculture: 'زرعی ذہانت',
      education: 'تعلیمی ذہانت',
      emergency: 'ہنگامی ذہانت',
      traffic: 'ٹریفک ذہانت',
      civic: 'شہری خدمات',
      news: 'عوامی معلومات',
      multilingual: 'کثیر لسانی مرکز',
      verification: 'تصدیقی مرکز',
      evaluation: 'ایویلیوایشن لیب',
      performance: 'کارکردگی مانیٹر',
      reports: 'رپورٹس اور تاریخ',
      settings: 'ترتیبات',
    },
    common: {
      analyze: 'تجزیہ کریں',
      analyzing: 'تجزیہ جاری ہے...',
      translate: 'ترجمہ اور موازنہ',
      saveReport: 'رپورٹ محفوظ کریں',
      saved: 'محفوظ شدہ',
      exportPdf: 'پرنٹ / پی ڈی ایف',
      exportJson: 'JSON برآمد',
      approveAction: 'تجویز کردہ اقدام منظور کریں',
      approved: 'صارف کی طرف سے منظور شدہ',
      deleteRecord: 'حذف کریں',
      signIn: 'سائن ان',
      signOut: 'سائن آؤٹ',
      inputLanguage: 'ان پٹ زبان',
      outputLanguage: 'آؤٹ پٹ زبان',
      autoDetect: 'خودکار شناخت',
      recordVoice: 'صوتی ان پٹ',
      stopVoice: 'ریکارڈنگ روکیں',
      speakOutput: 'سنیں',
      uploadFiles: 'تصاویر / پی ڈی ایف اپ لوڈ کریں',
      notIndependentlyVerified: 'آزادانہ طور پر تصدیق شدہ نہیں ہے۔',
    },
    sections: {
      understanding: 'آپ کی درخواست کی تفہیم',
      extractedInfo: 'اخذ شدہ معلومات',
      aiAnalysis: 'اے آئی تجزیہ',
      evidenceAndReferences: 'شواہد اور حوالہ جات',
      confidenceAndLimitations: 'اعتماد اور حدود',
      recommendedActions: 'تجویز کردہ اقدامات',
      nextSteps: 'اگلے مراحل',
    },
  },
  or: {
    tagline: 'ଗୋଟିଏ ପ୍ଲାଟଫର୍ମ। ପ୍ରତିଟି ਭਾଷା। ସ୍ମାର୍ଟ ପଦକ୍ଷେପ।',
    nav: {
      overview: 'ସମୀକ୍ଷା',
      assistant: 'ୟୁନିଭର୍ସାଲ୍ AI ସହାୟକ',
      healthcare: 'ସ୍ୱାସ୍ଥ୍ୟ ବୁଦ୍ଧିମତ୍ତା',
      agriculture: 'କୃଷି ବୁଦ୍ଧିମତ୍ତା',
      education: 'ଶିକ୍ଷା ବୁଦ୍ଧିମତ୍ତା',
      emergency: 'ଜରୁରୀକାଳୀନ ବୁଦ୍ଧିମତ୍ତା',
      traffic: 'ଟ୍ରାଫିକ୍ ବୁଦ୍ଧିମତ୍ତା',
      civic: 'ନାଗରିକ ସେବା',
      news: 'ଜନସୂଚନା',
      multilingual: 'ବହୁଭାଷୀ କେନ୍ଦ୍ର',
      verification: 'ଯାଞ୍ଚ କେନ୍ଦ୍ର',
      evaluation: 'ମୂଲ୍ୟାଙ୍କନ ଲ୍ୟାବ୍',
      performance: 'କାର୍ଯ୍ୟଦକ୍ଷତା ମନିଟର୍',
      reports: 'ରିପୋର୍ଟ ଓ ଇତିହାସ',
      settings: 'ସେଟିଂସ୍',
    },
    common: {
      analyze: 'ବିଶ୍ଳେଷଣ କରନ୍ତୁ',
      notIndependentlyVerified: 'ସ୍ୱାଧୀନ ଭାବରେ ଯାଞ୍ଚ ହୋଇନାହିଁ।',
    },
  },
  as: {
    tagline: 'এটা প্লেটফৰ্ম। প্ৰতিটো ভাষা। স্মাৰ্ট পদক্ষেপ।',
    nav: {
      overview: 'সামগ্ৰিক অৱলোকন',
      assistant: 'ইউনিভাৰ্চেল AI সহায়ক',
      healthcare: 'স্বাস্থ্য বুদ্ধিমত্তা',
      agriculture: 'কৃষি বুদ্ধিমত্তা',
      education: 'শিক্ষা বুদ্ধিমত্তা',
      emergency: 'জৰুৰীকালীন বুদ্ধিমত্তা',
      traffic: 'ট্ৰেফিক বুদ্ধিমত্তা',
      civic: 'নাগৰিক সেৱা',
      news: 'ৰাজহুৱা তথ্য',
      multilingual: 'বহুভাষিক কেন্দ্ৰ',
      verification: 'সত্যাপন কেন্দ্ৰ',
      evaluation: 'মূল্যায়ন লেব',
      performance: 'পাৰফৰমেন্স মনিটৰ',
      reports: 'প্ৰতিবেদন আৰু ইতিহাস',
      settings: 'ছেটিংছ',
    },
    common: {
      analyze: 'বিশ্লেষণ কৰক',
      notIndependentlyVerified: 'স্বতন্ত্ৰভাৱে সত্যাপিত নহয়।',
    },
  },
  es: {
    tagline: 'Una Plataforma. Cada Idioma. Acciones Inteligentes.',
    nav: {
      overview: 'Resumen General',
      assistant: 'Asistente IA Universal',
      healthcare: 'Inteligencia Sanitaria',
      agriculture: 'Inteligencia Agrícola',
      education: 'Inteligencia Educativa',
      emergency: 'Inteligencia de Emergencias',
      traffic: 'Inteligencia de Tráfico',
      civic: 'Servicios Cívicos',
      news: 'Información Pública',
      multilingual: 'Centro Multilingüe',
      verification: 'Centro de Verificación',
      evaluation: 'Laboratorio de Evaluación',
      performance: 'Monitor de Rendimiento',
      reports: 'Informes e Historial',
      settings: 'Configuración',
    },
    common: {
      analyze: 'Analizar Entrada',
      analyzing: 'Analizando...',
      translate: 'Traducir y Comparar',
      saveReport: 'Guardar Informe',
      saved: 'Guardado',
      exportPdf: 'Imprimir / PDF',
      exportJson: 'Exportar JSON',
      approveAction: 'Aprobar Acción Recomendada',
      approved: 'Aprobado por el Usuario',
      deleteRecord: 'Eliminar',
      signIn: 'Iniciar Sesión',
      signOut: 'Cerrar Sesión',
      inputLanguage: 'Idioma de Entrada',
      outputLanguage: 'Idioma de Salida',
      autoDetect: 'Detección Automática',
      notIndependentlyVerified: 'No verificado de forma independiente.',
    },
    sections: {
      understanding: 'Comprensión de su Solicitud',
      extractedInfo: 'Información Extraída',
      aiAnalysis: 'Análisis de IA',
      evidenceAndReferences: 'Evidencia y Referencias',
      confidenceAndLimitations: 'Confianza y Limitaciones',
      recommendedActions: 'Acciones Recomendadas',
      nextSteps: 'Próximos Pasos',
    },
  },
  fr: {
    tagline: 'Une Plateforme. Chaque Langue. Des Actions Plus Intelligentes.',
    nav: {
      overview: 'Vue d’ensemble',
      assistant: 'Assistant IA Universel',
      healthcare: 'Intelligence Santé',
      agriculture: 'Intelligence Agricole',
      education: 'Intelligence Éducative',
      emergency: 'Intelligence Urgences',
      traffic: 'Intelligence Trafic',
      civic: 'Services Civiques',
      news: 'Information Publique',
      multilingual: 'Centre Multilingue',
      verification: 'Centre de Vérification',
      evaluation: 'Laboratoire d’Évaluation',
      performance: 'Moniteur de Performance',
      reports: 'Rapports et Historique',
      settings: 'Paramètres',
    },
    common: {
      analyze: 'Analyser',
      analyzing: 'Analyse en cours...',
      translate: 'Traduire et Comparer',
      saveReport: 'Enregistrer le Rapport',
      saved: 'Enregistré',
      exportPdf: 'Imprimer / PDF',
      exportJson: 'Exporter JSON',
      approveAction: 'Approuver l’Action',
      approved: 'Approuvé par l’Utilisateur',
      deleteRecord: 'Supprimer',
      signIn: 'Connexion',
      signOut: 'Déconnexion',
      inputLanguage: 'Langue d’Entrée',
      outputLanguage: 'Langue de Sortie',
      autoDetect: 'Détection Auto',
      notIndependentlyVerified: 'Non vérifié de manière indépendante.',
    },
    sections: {
      understanding: 'Compréhension de Votre Demande',
      extractedInfo: 'Informations Extraites',
      aiAnalysis: 'Analyse IA',
      evidenceAndReferences: 'Preuves et Références',
      confidenceAndLimitations: 'Confiance et Limites',
      recommendedActions: 'Actions Recommandées',
      nextSteps: 'Prochaines Étapes',
    },
  },
};

export function getTranslation(lang: LanguageCode): TranslationBundle {
  const ov = OVERRIDES[lang];
  if (!ov) return EN_BUNDLE;
  return {
    tagline: ov.tagline ?? EN_BUNDLE.tagline,
    nav: { ...EN_BUNDLE.nav, ...(ov.nav ?? {}) },
    common: { ...EN_BUNDLE.common, ...(ov.common ?? {}) },
    sections: { ...EN_BUNDLE.sections, ...(ov.sections ?? {}) },
  };
}

export function getLanguageMeta(lang: LanguageCode): LanguageOption {
  return SUPPORTED_LANGUAGES.find((l) => l.code === lang) ?? SUPPORTED_LANGUAGES[0];
}
