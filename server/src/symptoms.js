// Rule-based symptom → specialty routing. Used (a) for symptom search in clinic
// discovery and (b) as the offline fallback for the optional AI routing helper.
// It suggests a SPECIALTY to visit — it never names a disease or a medicine.

export const SPECIALTIES = [
  'general', 'pediatrics', 'gynecology', 'dermatology', 'dental', 'ent',
  'ophthalmology', 'orthopedics', 'cardiology', 'psychiatry', 'endocrinology',
  'gastroenterology', 'pulmonology', 'neurology', 'pathology', 'physiotherapy',
];

export const LANGUAGES = ['en', 'hi', 'bn', 'ta', 'te', 'mr', 'ur'];
export const INSURANCE = ['Ayushman Bharat (PM-JAY)', 'CGHS', 'ECHS', 'Star Health', 'HDFC Ergo', 'ICICI Lombard', 'Niva Bupa'];

// Keyword lists include English, Hindi (Devanagari + romanised) and a few
// common regional words. Matching is case-insensitive substring.
const RULES = {
  dental: ['tooth', 'teeth', 'gum', 'cavity', 'dant', 'daant', 'दांत', 'दाँत', 'मसूड़', 'toothache', 'braces', 'jaw pain'],
  ent: ['ear', 'throat', 'tonsil', 'sinus', 'nose bleed', 'hearing', 'kaan', 'gala', 'कान', 'गला', 'नाक', 'hoarse', 'sore throat'],
  ophthalmology: ['eye', 'vision', 'blurry', 'aankh', 'आंख', 'आँख', 'spectacles', 'red eye', 'cataract', 'chashma'],
  dermatology: ['skin', 'rash', 'itch', 'acne', 'pimple', 'hair fall', 'dandruff', 'khujli', 'खुजली', 'त्वचा', 'दाने', 'eczema', 'fungal'],
  orthopedics: ['bone', 'joint', 'knee', 'back pain', 'fracture', 'sprain', 'shoulder', 'haddi', 'घुटन', 'जोड़', 'कमर', 'हड्डी', 'neck pain', 'ankle'],
  cardiology: ['palpitation', 'heart', 'blood pressure', ' bp', 'high bp', 'dil', 'दिल', 'धड़कन', 'hypertension'],
  pulmonology: ['cough', 'asthma', 'wheez', 'breath', 'khansi', 'खांसी', 'सांस', 'phlegm', 'tb'],
  gastroenterology: ['stomach', 'acidity', 'gas', 'vomit', 'diarrhoea', 'diarrhea', 'loose motion', 'constipation', 'pet', 'पेट', 'उल्टी', 'दस्त', 'kabj', 'kabz', 'liver', 'jaundice', 'piliya'],
  endocrinology: ['diabetes', 'sugar', 'thyroid', 'insulin', 'मधुमेह', 'शुगर', 'थायराइड', 'weight gain'],
  gynecology: ['period', 'pregnan', 'menstru', 'pcos', 'pcod', 'white discharge', 'mahavari', 'माहवारी', 'गर्भ', 'periods'],
  pediatrics: ['child', 'baby', 'infant', 'kid', 'vaccin', 'bachcha', 'बच्च', 'शिशु', 'teething'],
  psychiatry: ['anxiety', 'stress', 'depress', 'sleep', 'insomnia', 'panic', 'tension', 'chinta', 'चिंता', 'नींद', 'उदास', 'mental'],
  neurology: ['headache', 'migraine', 'seizure', 'fits', 'numb', 'tingling', 'dizzy', 'vertigo', 'sir dard', 'सिरदर्द', 'सिर दर्द', 'चक्कर'],
  physiotherapy: ['physio', 'rehab', 'stiffness', 'posture', 'exercise injury'],
  pathology: ['blood test', 'lab test', 'test report', 'cbc', 'जांच', 'checkup'],
  general: ['fever', 'cold', 'flu', 'body ache', 'weakness', 'fatigue', 'bukhar', 'बुखार', 'जुकाम', 'sardi', 'कमजोरी', 'viral'],
};

// Red-flag phrases → never route to a booking; tell the user to call 112.
const EMERGENCY = [
  'chest pain', 'severe chest', 'not breathing', "can't breathe", 'cannot breathe', 'difficulty breathing',
  'unconscious', 'fainted', 'not waking', 'seizure now', 'severe bleeding', 'heavy bleeding',
  'stroke', 'face drooping', 'slurred speech', 'one side weak', 'paralysis', 'suicide', 'kill myself',
  'poison', 'overdose', 'snake bite', 'burns', 'accident', 'head injury', 'choking',
  'सीने में दर्द', 'छाती में दर्द', 'सांस नहीं', 'बेहोश', 'खून बह', 'लकवा', 'आत्महत्या', 'ज़हर', 'जहर', 'सांप',
  'seene mein dard', 'behosh', 'saans nahi',
];

export function isEmergency(text) {
  const t = ` ${String(text || '').toLowerCase()} `;
  return EMERGENCY.some((k) => t.includes(k.toLowerCase()));
}

/** Returns specialties ranked by keyword hits, e.g. [{specialty:'dental', score:2}] */
export function matchSpecialties(text) {
  const t = ` ${String(text || '').toLowerCase()} `;
  const scores = [];
  for (const [spec, words] of Object.entries(RULES)) {
    const hits = words.filter((w) => t.includes(w.toLowerCase()));
    if (hits.length) scores.push({ specialty: spec, score: hits.length, hits });
  }
  // A child's or a pregnancy-related complaint goes to that specialist first,
  // whatever the symptom (paediatricians / gynaecologists see these first).
  const PRIORITY = { pediatrics: 2, gynecology: 1 };
  return scores.sort((a, b) => (PRIORITY[b.specialty] || 0) - (PRIORITY[a.specialty] || 0) || b.score - a.score);
}

const LABEL = {
  general: 'general physician', pediatrics: 'child specialist (paediatrician)', gynecology: 'gynaecologist', dermatology: 'skin specialist (dermatologist)',
  dental: 'dentist', ent: 'ENT (ear, nose, throat) specialist', ophthalmology: 'eye specialist', orthopedics: 'bone & joint specialist (orthopaedic)',
  cardiology: 'heart specialist (cardiologist)', psychiatry: 'mental-health specialist', endocrinology: 'diabetes & thyroid specialist',
  gastroenterology: 'stomach & liver specialist', pulmonology: 'chest & lung specialist', neurology: 'neurologist', pathology: 'diagnostic lab', physiotherapy: 'physiotherapist',
};

export function ruleRoute(text) {
  const ranked = matchSpecialties(text);
  const top = ranked[0]?.specialty || 'general';
  const label = LABEL[top];
  return {
    specialty: top,
    alternatives: ranked.slice(1, 3).map((r) => r.specialty),
    urgency: 'routine',
    explanation: ranked.length
      ? `You mentioned "${ranked[0].hits.slice(0, 3).join('", "')}". ${/^[aeiou]/i.test(label) ? 'An' : 'A'} ${label} usually sees this first and can refer you onward if needed.`
      : 'A general physician is the best first stop; they can refer you to a specialist if needed.',
  };
}

export function haversineKm(lat1, lng1, lat2, lng2) {
  const R = 6371;
  const toRad = (x) => (x * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(a));
}
