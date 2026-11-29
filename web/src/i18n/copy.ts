import type { LanguageCode } from '../types/simulation'

export const SAMPLE_PROMPTS: Record<LanguageCode, string> = {
  en: 'Society with 30 flats, 45 cars, 28 families, 6 smoke indoors, 2 DG sets, wood heating in 3 homes, construction next door in Gurugram Sector 56',
  hi: 'गुरुग्राम सेक्टर 56 में 30 फ्लैट, 28 परिवार, 45 कारें, 6 घरों में अंदर धूम्रपान, 2 DG सेट, 3 जगह लकड़ी से हीटिंग और बगल में निर्माण कार्य',
}

export const DEMO_PRESETS: Array<{
  id: string
  label_en: string
  label_hi: string
  location: string
  text_en: string
  text_hi: string
}> = [
  {
    id: 'gurugram_society',
    label_en: '30-FLAT SOCIETY',
    label_hi: '30-फ्लैट सोसाइटी',
    location: 'Gurugram Sector 56',
    text_en:
      'Society with 30 flats, 45 cars, 28 families, 6 smoke indoors, 2 DG sets, wood heating in 3 homes, construction next door in Gurugram Sector 56',
    text_hi:
      'गुरुग्राम सेक्टर 56 में 30 फ्लैट, 28 परिवार, 45 कारें, 6 घरों में अंदर धूम्रपान, 2 DG सेट, 3 जगह लकड़ी से हीटिंग और बगल में निर्माण कार्य',
  },
  {
    id: 'severe_lane',
    label_en: 'SEVERE WINTER LANE',
    label_hi: 'गंभीर सर्दी गली',
    location: 'Dwarka Sector 12, New Delhi',
    text_en:
      '40 flats, 38 families, 55 cars, 30 two wheelers, 3 DG sets, wood heating in 6 homes, 10 smoke indoors, heavy construction in Dwarka Sector 12',
    text_hi:
      'द्वारका सेक्टर 12 में 40 फ्लैट, 38 परिवार, 55 कारें, 30 बाइक, 3 DG सेट, 6 जगह लकड़ी जलाना, 10 घरों में धूम्रपान और भारी निर्माण कार्य',
  },
  {
    id: 'clean_habits',
    label_en: 'CLEAN HABITS MODEL',
    label_hi: 'स्वच्छ आदत मॉडल',
    location: 'Noida Sector 62',
    text_en:
      '30 flats, 28 families, 18 cars, 0 DG sets, 0 smoke indoors, 0 wood heating in Noida Sector 62',
    text_hi:
      'नोएडा सेक्टर 62 में 30 फ्लैट, 28 परिवार, 18 कारें, 0 DG सेट, 0 धूम्रपान और 0 लकड़ी हीटिंग',
  },
]

export const UI_COPY = {
  en: {
    brand: 'WORST-CASE AIR',
    brandSub: 'URBAN SMOG PRE-MORTEM',
    navSimulate: 'SIMULATE',
    navChannels: 'CHANNELS',
    navRate: '30-DAY RATE',
    navTipping: 'TIPPING STATUS',
    navExit: 'AVOIDABLE EXIT',
    systemNominal: 'SYSTEM NOMINAL',
    fallbackActive: 'FALLBACK BASELINE',
    heroTitle: 'EVERY BREATH LEAVES EVIDENCE',
    heroSub:
      'Describe your apartment society or lane in plain words. Inspect the do-nothing winter smog pre-mortem first, then unlock the avoidable share.',
    inputLabel: 'Community description (English or Hindi)',
    inputPlaceholder:
      'e.g. society with 30 flats, 45 cars, 28 families, 6 smoke indoors, 2 DG sets, wood heating in 3 homes, construction next door',
    locationLabel: 'City / Locality (for Google Air Quality baseline)',
    locationPlaceholder: 'e.g. Gurugram Sector 56, Dwarka Delhi...',
    runBtn: 'RUN PRE-MORTEM',
    runningBtn: 'COMPUTING...',
    sampleBtn: 'LOAD SAMPLE SOCIETY',
    quickFillOpen: 'QUICK-FILL PARAMETERS',
    quickFillClose: 'HIDE PARAMETERS',
    applyQuickFill: 'RECOMPUTE WITH PARAMETERS',
    primaryCounter: 'PRIMARY TELEMETRY',
    pm25RangeLabel: '24H COMBINED PM2.5 (µG/M³)',
    cigEqLabel: 'CIGARETTE APPROX / DAY',
    cigFootnote: '~22 µg/m³ 24h PM2.5 ≈ 1 cig/day (population approximation)',
    indoorLabel: 'INDOOR',
    outdoorLabel: 'OUTDOOR',
    channelsTitle: 'SOURCE CHANNELS',
    channelsSub: 'Blame-free community shares (100% deterministic)',
    assumptionBadge: 'ASSUMPTION',
    signalRateTitle: '30-DAY EXPOSURE RATE',
    signalRateSub: 'Do-nothing winter accumulation vs avoidable exit path',
    doNothingLegend: 'Do-Nothing',
    avoidableLegend: 'Avoidable Path',
    cumCigLabel: '30-DAY CUMULATIVE CIG-EQ',
    aqiGaugeTitle: 'CPCB AQI SPECTRUM',
    tippingTitle: 'SYSTEM STATUS & TIPPING POINTS',
    worseningTitle: 'WORSENING STRESSORS',
    briefTitle: 'GROUNDED PRE-MORTEM BRIEF',
    followupTitle: 'MISSING CRITICAL INPUTS',
    followupDesc: 'Supply missing community details below for a tighter baseline:',
    avoidableHeader: 'AVOIDABLE EXIT',
    avoidableSub: 'Community levers that cut exposure without blaming individual homes',
    topLeversTitle: 'TOP 3 INTERVENTION LEVERS',
    compareTitle: 'PRECISION COMPARE: SAME SIZE, DIFFERENT HABITS',
    severeDaysLabel: 'SEVERE DAYS / 30D',
    aqiBandLabel: 'AQI BAND',
    cigDayLabel: 'CIG-EQ / DAY',
    disclaimerPrefix: 'ESTIMATE NOTICE:',
    injectionNotice: 'Instruction-like text was stripped before parsing; deterministic physics remained locked.',
  },
  hi: {
    brand: 'WORST-CASE AIR',
    brandSub: 'सर्दियों का स्मॉग प्री-मॉर्टम',
    navSimulate: 'सिमुलेट',
    navChannels: 'स्रोत चैनल',
    navRate: '30-दिन दर',
    navTipping: 'टिपिंग स्थिति',
    navExit: 'बचाव मार्ग',
    systemNominal: 'सिस्टम सक्रिय',
    fallbackActive: 'फ़ॉलबैक बेसलाइन',
    heroTitle: 'हर सांस सबूत छोड़ती है',
    heroSub:
      'अपनी सोसाइटी या गली का विवरण सरल भाषा में लिखें। पहले बिना बदलाव का सबसे खराब असर देखें, फिर टाले जा सकने वाले कदम जानें।',
    inputLabel: 'सोसाइटी / समुदाय का विवरण (हिंदी या अंग्रेज़ी)',
    inputPlaceholder:
      'उदाहरण: 30 फ्लैट, 45 कारें, 28 परिवार, 6 घरों में अंदर धूम्रपान, 2 DG सेट, 3 जगह लकड़ी जलाना, बगल में निर्माण कार्य',
    locationLabel: 'शहर / इलाका (Google Air Quality बेसलाइन के लिए)',
    locationPlaceholder: 'जैसे: गुरुग्राम सेक्टर 56, द्वारका दिल्ली...',
    runBtn: 'प्री-मॉर्टम चलाएं',
    runningBtn: 'गणना जारी...',
    sampleBtn: 'उदाहरण लोड करें',
    quickFillOpen: 'त्वरित फॉर्म खोलें',
    quickFillClose: 'फॉर्म छुपाएं',
    applyQuickFill: 'नए मानों से गणना करें',
    primaryCounter: 'मुख्य टेलीमेट्री काउंटर',
    pm25RangeLabel: '24 घंटे PM2.5 रेंज (µG/M³)',
    cigEqLabel: 'सिगरेट समतुल्य / दिन',
    cigFootnote: '~22 µg/m³ 24h PM2.5 ≈ 1 सिगरेट/दिन (केवल अनुमान)',
    indoorLabel: 'घर के अंदर',
    outdoorLabel: 'बाहर',
    channelsTitle: 'प्रदूषण स्रोत चैनल',
    channelsSub: 'दोष-मुक्त सामुदायिक हिस्सेदारी (100% सटीक मॉडल)',
    assumptionBadge: 'अनुमानित गुणांक',
    signalRateTitle: '30-दिन का संचयी जोखिम',
    signalRateSub: 'बिना बदलाव का ग्राफ बनाम टाले जा सकने वाला मार्ग',
    doNothingLegend: 'बिना बदलाव',
    avoidableLegend: 'सुधार मार्ग',
    cumCigLabel: '30-दिन कुल सिगरेट-समतुल्य',
    aqiGaugeTitle: 'CPCB AQI स्तर',
    tippingTitle: 'सिस्टम स्थिति व टिपिंग पॉइंट',
    worseningTitle: 'स्थिति बिगाड़ने वाले कारक',
    briefTitle: 'सटीक प्री-मॉर्टम सारांश',
    followupTitle: 'अधूरी जानकारी जोड़ें',
    followupDesc: 'सटीक अनुमान के लिए नीचे दी गई जानकारी अपडेट करें:',
    avoidableHeader: 'बचाव का रास्ता',
    avoidableSub: 'किसी परिवार को दोष दिए बिना समुदाय स्तर पर प्रदूषण घटाने के कदम',
    topLeversTitle: 'शीर्ष 3 सुधार कदम',
    compareTitle: 'सटीक तुलना: समान आकार, बेहतर आदतें',
    severeDaysLabel: 'गंभीर दिन / 30 दिन',
    aqiBandLabel: 'AQI रेंज',
    cigDayLabel: 'सिगरेट / दिन',
    disclaimerPrefix: 'अनुमान सूचना:',
    injectionNotice: 'असुरक्षित निर्देश हटा दिए गए; गणना पूरी तरह सुरक्षित मॉडल से हुई।',
  },
} as const
