/**
 * Multilingual UI & guidance messages for the Public School Transfer Certificate
 * and Academic Record Inter-State Continuity Planner (#5478).
 *
 * Aligns with LanguageContext supported codes: en, hi, bn, ta.
 * Missing non-English strings explicitly fall back to English and trigger a
 * visible fallback notice so users never mistake partial translations for full coverage.
 */

export const PLANNER_MESSAGES_EN = Object.freeze({
  'header.eyebrow': 'Inter-State Education Continuity',
  'header.title': 'School Transfer Certificate & Record Continuity Planner',
  'header.subtitle':
    'Organize transfer certificates, marksheets, migration documents, subject mapping, and admission timelines across districts, boards, or states — separately for each child.',
  'header.badge': 'Local-Only Drafts',
  'notice.nonGuaranteeTitle': 'No guarantee of admission, equivalence, or subject acceptance',
  'notice.privacyTitle': 'Minimal personal data & local-only drafts',
  'notice.fallback':
    'Some labels and detailed guidance remain in English because reviewed translations in your selected language are not yet complete.',
  'children.heading': 'Child Profiles (Isolated Records)',
  'children.hint': 'Keep each child in a separate profile. Use non-identifying aliases only (for example, "Child A — Class 6").',
  'children.add': 'Add child profile',
  'children.duplicateSettings': 'Copy route settings to new child',
  'children.delete': 'Delete active profile',
  'children.confirmDelete': 'Confirm delete',
  'children.cancelDelete': 'Cancel',
  'children.aliasLabel': 'Non-identifying alias',
  'section.journey': '1. Origin & Destination Comparison',
  'section.rules': '2. Published Requirements (Board vs State vs School)',
  'section.documents': '3. Documents, Missing Records & Name Consistency',
  'section.subjects': '4. Subject Mapping Organizer',
  'section.timeline': '5. Academic Calendar & Admission Timeline',
  'section.checklist': '6. Per-Child Transfer Checklist',
  'section.flags': 'Direct Confirmation Flags',
  'ruleLayer.all': 'All rule layers',
  'ruleLayer.board_rule': 'Board Rule',
  'ruleLayer.state_rule': 'State Rule',
  'ruleLayer.school_policy': 'School Policy',
  'source.status.primary_document': 'Official primary document linked',
  'source.status.official_guidance': 'Official guidance linked',
  'source.status.official_portal_reference': 'Official portal only · exact notice not linked',
  'source.status.institution_confirmation_required': 'No public school policy linked · confirm directly',
  'source.scope': 'Scope',
  'source.published': 'Published / enacted',
  'source.effective': 'Effective',
  'source.checked': 'Source page checked',
  'source.open': 'Open official source',
  'draft.heading': 'Local-Only Draft Controls',
  'draft.consentLabel': 'Save drafts on this device only (requires explicit consent; never sent to any server)',
  'draft.save': 'Save draft locally',
  'draft.export': 'Export JSON (local)',
  'draft.print': 'Print active child checklist',
  'draft.clearChild': 'Reset active child checklist',
  'draft.purgeAll': 'Revoke consent & delete all local drafts',
  'print.heading': 'Printable Transfer Continuity Checklist',
  'print.activeOnlyNote': 'This printout covers only the active child profile to prevent mixing records.',
  'links.relatedTitle': 'Related Civic-Help-Setu tools',
  'links.equivalenceGuide': 'School Transfer & Equivalence Guide (Source Review)',
  'links.tcFollowUp': 'TC Delay Follow-Up Letter Guide',
  'status.ready': 'Ready',
  'status.needsConfirmation': 'Needs direct school confirmation',
  'status.highRisk': 'High attention',
});

export const PLANNER_MESSAGES_HI = Object.freeze({
  'header.eyebrow': 'अंतर-राज्य शिक्षा निरंतरता',
  'header.title': 'स्कूल ट्रांसफर सर्टिफिकेट और शैक्षणिक रिकॉर्ड निरंतरता योजनाकार',
  'header.subtitle':
    'जिलों, बोर्डों या राज्यों के बीच टीसी, अंकतालिका, माइग्रेशन दस्तावेज़, विषय मैपिंग और प्रवेश समय-सीमा को प्रत्येक बच्चे के लिए अलग-अलग व्यवस्थित करें।',
  'header.badge': 'केवल स्थानीय ड्राफ़्ट',
  'notice.nonGuaranteeTitle': 'प्रवेश, समकक्षता या विषय स्वीकृति की कोई गारंटी नहीं',
  'notice.privacyTitle': 'न्यूनतम व्यक्तिगत डेटा और केवल स्थानीय ड्राफ़्ट',
  'notice.fallback':
    'चयनित भाषा में सभी सत्यापित अनुवाद उपलब्ध न होने के कारण कुछ लेबल और विस्तृत मार्गदर्शन अंग्रेज़ी में दिखाए जा रहे हैं।',
  'children.heading': 'बच्चों की प्रोफ़ाइल (अलग-अलग रिकॉर्ड)',
  'children.add': 'नई प्रोफ़ाइल जोड़ें',
  'children.duplicateSettings': 'मार्ग सेटिंग्स नई प्रोफ़ाइल में कॉपी करें',
  'children.delete': 'सक्रिय प्रोफ़ाइल हटाएं',
  'section.journey': '1. मूल और गंतव्य तुलना',
  'section.rules': '2. प्रकाशित नियम (बोर्ड बनाम राज्य बनाम स्कूल नीति)',
  'section.documents': '3. दस्तावेज़, गुम रिकॉर्ड और नाम मिलान जांच',
  'section.subjects': '4. विषय मैपिंग आयोजक',
  'section.timeline': '5. शैक्षणिक कैलेंडर और प्रवेश समय-सीमा',
  'section.checklist': '6. प्रत्येक बच्चे की ट्रांसफर चेकलिस्ट',
  'section.flags': 'स्कूल से सीधी पुष्टि के बिंदु',
  'ruleLayer.all': 'सभी नियम स्तर',
  'ruleLayer.board_rule': 'बोर्ड नियम',
  'ruleLayer.state_rule': 'राज्य नियम',
  'ruleLayer.school_policy': 'स्कूल नीति',
  'source.status.primary_document': 'आधिकारिक प्राथमिक दस्तावेज़ लिंक किया गया',
  'source.status.official_guidance': 'आधिकारिक मार्गदर्शन लिंक किया गया',
  'source.status.official_portal_reference': 'केवल सरकारी पोर्टल · सटीक सूचना लिंक नहीं है',
  'source.status.institution_confirmation_required': 'स्कूल नीति का सार्वजनिक स्रोत लिंक नहीं है · सीधे पुष्टि करें',
  'source.scope': 'दायरा',
  'source.published': 'प्रकाशित / अधिनियमित',
  'source.effective': 'प्रभावी',
  'source.checked': 'स्रोत पृष्ठ की जांच',
  'source.open': 'आधिकारिक स्रोत खोलें',
  'draft.heading': 'स्थानीय ड्राफ़्ट नियंत्रण',
  'draft.consentLabel': 'ड्राफ़्ट केवल इसी डिवाइस पर सहेजें (सर्वर पर नहीं भेजा जाता)',
  'draft.save': 'ड्राफ़्ट सहेजें',
  'draft.export': 'JSON निर्यात करें',
  'draft.print': 'सक्रिय बच्चे की चेकलिस्ट प्रिंट करें',
  'draft.purgeAll': 'सहमति वापस लें और सभी स्थानीय ड्राफ़्ट मिटाएं',
  'print.heading': 'प्रिंट योग्य ट्रांसफर निरंतरता चेकलिस्ट',
  'print.activeOnlyNote': 'रिकॉर्ड मिलाने से बचाने के लिए इस प्रिंट में केवल सक्रिय बच्चे की प्रोफ़ाइल शामिल है।',
});

export const PLANNER_MESSAGES_BN = Object.freeze({
  'header.eyebrow': 'আন্তঃরাজ্য শিক্ষা ধারাবাহিকতা',
  'header.title': 'স্কুল ট্রান্সফার সার্টিফিকেট ও রেকর্ড ধারাবাহিকতা পরিকল্পনাকারী',
  'header.badge': 'শুধু স্থানীয় খসড়া',
  'notice.nonGuaranteeTitle': 'ভর্তি, সমতুল্যতা বা বিষয় অনুমোদনের কোনো নিশ্চয়তা নেই',
  'notice.fallback':
    'নির্বাচিত ভাষায় সব যাচাইকৃত অনুবাদ না থাকায় কিছু লেবেল ও বিস্তারিত নির্দেশিকা ইংরেজিতে দেখানো হচ্ছে।',
  'children.heading': 'শিশুর প্রোফাইল (আলাদা রেকর্ড)',
  'children.add': 'নতুন প্রোফাইল যোগ করুন',
  'section.rules': '2. প্রকাশিত নিয়ম (বোর্ড বনাম রাজ্য বনাম স্কুল নীতি)',
  'section.checklist': '6. প্রতিটি শিশুর ট্রান্সফার চেকলিস্ট',
  'ruleLayer.all': 'সব নিয়ম স্তর',
  'ruleLayer.board_rule': 'বোর্ড নিয়ম',
  'ruleLayer.state_rule': 'রাজ্য নিয়ম',
  'ruleLayer.school_policy': 'স্কুল নীতি',
  'source.status.primary_document': 'সরকারি প্রাথমিক নথি সংযুক্ত',
  'source.status.official_guidance': 'সরকারি নির্দেশিকা সংযুক্ত',
  'source.status.official_portal_reference': 'শুধু সরকারি পোর্টাল · নির্দিষ্ট নোটিশ সংযুক্ত নয়',
  'source.status.institution_confirmation_required': 'স্কুল নীতির প্রকাশিত উৎস সংযুক্ত নয় · সরাসরি নিশ্চিত করুন',
  'source.scope': 'উৎসের পরিধি',
  'source.published': 'প্রকাশিত / প্রণীত',
  'source.effective': 'কার্যকর',
  'source.checked': 'উৎস পৃষ্ঠা যাচাই',
  'source.open': 'সরকারি উৎস খুলুন',
  'draft.print': 'সক্রিয় শিশুর চেকলিস্ট প্রিন্ট করুন',
});

export const PLANNER_MESSAGES_TA = Object.freeze({
  'header.eyebrow': 'மாநிலங்களுக்கு இடையிலான கல்வித் தொடர்ச்சி',
  'header.title': 'பள்ளி மாற்றுச் சான்றிதழ் மற்றும் ஆவணத் தொடர்ச்சித் திட்டமிடுபவர்',
  'header.badge': 'உள்ளூர் வரைவுகள் மட்டும்',
  'notice.nonGuaranteeTitle': 'சேர்க்கை, சமநிலை அல்லது பாட ஏற்பு ஆகியவற்றுக்கு உத்தரவாதம் இல்லை',
  'notice.fallback':
    'தேர்ந்தெடுக்கப்பட்ட மொழியில் அனைத்து சரிபார்க்கப்பட்ட மொழிபெயர்ப்புகளும் இல்லாததால் சில லேபிள்களும் வழிகாட்டுதல்களும் ஆங்கிலத்தில் காட்டப்படுகின்றன.',
  'children.heading': 'குழந்தை சுயவிவரங்கள் (தனித்த ஆவணங்கள்)',
  'children.add': 'புதிய சுயவிவரத்தைச் சேர்க்கவும்',
  'section.rules': '2. வெளியிடப்பட்ட விதிகள் (வாரியம் vs மாநிலம் vs பள்ளி கொள்கை)',
  'section.checklist': '6. ஒவ்வொரு குழந்தைக்கான மாற்றுச் சான்றிதழ் சரிபார்ப்புப் பட்டியல்',
  'ruleLayer.all': 'அனைத்து விதி நிலைகள்',
  'ruleLayer.board_rule': 'வாரிய விதி',
  'ruleLayer.state_rule': 'மாநில விதி',
  'ruleLayer.school_policy': 'பள்ளி கொள்கை',
  'source.status.primary_document': 'அதிகாரப்பூர்வ முதன்மை ஆவணம் இணைக்கப்பட்டுள்ளது',
  'source.status.official_guidance': 'அதிகாரப்பூர்வ வழிகாட்டுதல் இணைக்கப்பட்டுள்ளது',
  'source.status.official_portal_reference': 'அதிகாரப்பூர்வ இணையதள முகப்பு மட்டும் · குறிப்பிட்ட அறிவிப்பு இணைக்கப்படவில்லை',
  'source.status.institution_confirmation_required': 'பள்ளிக் கொள்கைக்கான பொது ஆதாரம் இணைக்கப்படவில்லை · நேரடியாக உறுதிப்படுத்தவும்',
  'source.scope': 'ஆதார வரம்பு',
  'source.published': 'வெளியிடப்பட்டது / இயற்றப்பட்டது',
  'source.effective': 'செயல்படும் தேதி',
  'source.checked': 'ஆதாரப் பக்கம் சரிபார்ப்பு',
  'source.open': 'அதிகாரப்பூர்வ ஆதாரத்தைத் திற',
  'draft.print': 'தேர்ந்தெடுக்கப்பட்ட குழந்தையின் பட்டியலை அச்சிடுங்கள்',
});

export const PLANNER_DICTIONARIES = Object.freeze({
  en: PLANNER_MESSAGES_EN,
  hi: PLANNER_MESSAGES_HI,
  bn: PLANNER_MESSAGES_BN,
  ta: PLANNER_MESSAGES_TA,
});

export function translatePlannerMessage(language = 'en', key) {
  const dict = PLANNER_DICTIONARIES[language] || PLANNER_MESSAGES_EN;
  if (Object.prototype.hasOwnProperty.call(dict, key)) {
    return { text: dict[key], isFallback: false };
  }
  return {
    text: PLANNER_MESSAGES_EN[key] || key,
    isFallback: language !== 'en',
  };
}

export function getPlannerLanguageStatus(language = 'en') {
  const keys = Object.keys(PLANNER_MESSAGES_EN);
  const dict = PLANNER_DICTIONARIES[language] || PLANNER_MESSAGES_EN;
  const translatedCount = keys.filter((k) =>
    Object.prototype.hasOwnProperty.call(dict, k)
  ).length;
  return {
    language,
    translatedCount,
    totalCount: keys.length,
    usesEnglishFallback: language !== 'en' && translatedCount < keys.length,
  };
}
