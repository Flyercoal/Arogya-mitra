// Demo data for the local pilot. All clinics, doctors and people are fictional.
import { one, run, all, tx, todayStr, addDays } from './db.js';
import { hashPassword, makeReferralCode } from './auth.js';

const CLINICS = [
  // name, specialty, doctor, area, lat, lng, fee, langs, insurance, video, plan, status
  ['Sushrut Clinic', 'general', 'Dr. Anil Mehrotra', 'Hazratganj, Lucknow', 26.8504, 80.9462, 300, 'en,hi,ur', 'Ayushman Bharat (PM-JAY),CGHS', 1, 'basic', 'verified'],
  ['Arogya Multi-speciality Centre', 'general', 'Dr. Sunita Rawat', 'Gomti Nagar, Lucknow', 26.8560, 81.0040, 500, 'en,hi', 'Star Health,HDFC Ergo,ICICI Lombard', 1, 'pro', 'verified'],
  ['City Dental Care', 'dental', 'Dr. Farhan Siddiqui', 'Aliganj, Lucknow', 26.8947, 80.9420, 400, 'en,hi,ur', 'Star Health', 0, 'free', 'verified'],
  ['Nanhe Kadam Child Clinic', 'pediatrics', 'Dr. Meera Tiwari', 'Indira Nagar, Lucknow', 26.8800, 80.9950, 450, 'en,hi', 'Ayushman Bharat (PM-JAY),Niva Bupa', 1, 'basic', 'verified'],
  ['Shakti Women’s Clinic', 'gynecology', 'Dr. Kavita Srivastava', 'Mahanagar, Lucknow', 26.8730, 80.9600, 600, 'en,hi,bn', 'CGHS,Star Health', 1, 'pro', 'verified'],
  ['Twacha Skin & Hair Clinic', 'dermatology', 'Dr. Rohit Kapoor', 'Gomti Nagar, Lucknow', 26.8620, 81.0100, 700, 'en,hi', 'HDFC Ergo', 1, 'free', 'verified'],
  ['Netra Eye Care', 'ophthalmology', 'Dr. Prakash Nair', 'Aminabad, Lucknow', 26.8460, 80.9230, 350, 'en,hi,ta', 'Ayushman Bharat (PM-JAY),ECHS', 0, 'free', 'verified'],
  ['Asthi Bone & Joint Clinic', 'orthopedics', 'Dr. Vikram Singh', 'Alambagh, Lucknow', 26.8150, 80.9050, 600, 'en,hi', 'CGHS,ECHS,ICICI Lombard', 0, 'basic', 'verified'],
  ['Hriday Heart Clinic', 'cardiology', 'Dr. Ramesh Iyer', 'Vikas Nagar, Lucknow', 26.8920, 80.9650, 800, 'en,hi,ta,te', 'Star Health,Niva Bupa', 1, 'pro', 'verified'],
  ['Shanti Mind Wellness', 'psychiatry', 'Dr. Ananya Ghosh', 'Hazratganj, Lucknow', 26.8530, 80.9410, 900, 'en,hi,bn', '', 1, 'basic', 'verified'],
  ['Madhu Diabetes & Thyroid Centre', 'endocrinology', 'Dr. Sanjay Gupta', 'Aliganj, Lucknow', 26.8980, 80.9380, 550, 'en,hi,mr', 'Ayushman Bharat (PM-JAY),CGHS', 1, 'free', 'verified'],
  ['Kaan Naak Gala ENT Clinic', 'ent', 'Dr. Pooja Saxena', 'Chowk, Lucknow', 26.8700, 80.9100, 400, 'en,hi,ur', 'ECHS', 0, 'free', 'verified'],
  ['Saans Chest & Asthma Clinic', 'pulmonology', 'Dr. Imran Khan', 'Rajajipuram, Lucknow', 26.8380, 80.8820, 500, 'en,hi,ur', 'Ayushman Bharat (PM-JAY)', 0, 'free', 'verified'],
  ['Pachan Gastro Clinic', 'gastroenterology', 'Dr. Neha Agarwal', 'Jankipuram, Lucknow', 26.9300, 80.9420, 650, 'en,hi', 'HDFC Ergo,Star Health', 1, 'basic', 'verified'],
  ['Sahi Jaanch Pathology Lab', 'pathology', 'Dr. Alok Verma', 'Ashiyana, Lucknow', 26.7900, 80.9300, 0, 'en,hi', 'CGHS,Ayushman Bharat (PM-JAY)', 0, 'free', 'verified'],
  ['Gati Physiotherapy', 'physiotherapy', 'Dr. Ritu Bhatia', 'Indira Nagar, Lucknow', 26.8840, 81.0010, 400, 'en,hi,te', '', 0, 'free', 'verified'],
  ['Neuro Care Clinic', 'neurology', 'Dr. Arvind Pandey', 'Gomti Nagar, Lucknow', 26.8500, 81.0200, 900, 'en,hi', 'Star Health,CGHS', 1, 'pro', 'verified'],
  ['Kalyan Family Clinic', 'general', 'Dr. Shalini Yadav', 'Chinhat, Lucknow', 26.8820, 81.0500, 200, 'en,hi', 'Ayushman Bharat (PM-JAY)', 0, 'free', 'verified'],
  ['Ganga Family Clinic', 'general', 'Dr. Ravi Shukla', 'Swaroop Nagar, Kanpur', 26.4730, 80.3220, 250, 'en,hi', 'Ayushman Bharat (PM-JAY)', 0, 'free', 'verified'],
  ['Kashi Child Care', 'pediatrics', 'Dr. Anjali Mishra', 'Lanka, Varanasi', 25.2820, 82.9990, 350, 'en,hi,bn', 'CGHS', 1, 'free', 'verified'],
  // Pending verification — appear in the admin queue, hidden from patients.
  ['New Life Clinic', 'general', 'Dr. Mohit Jain', 'Kapoorthala, Lucknow', 26.8870, 80.9480, 300, 'en,hi', '', 0, 'free', 'pending'],
  ['Smile Dental Studio', 'dental', 'Dr. Tanya Bose', 'Gomti Nagar Extn, Lucknow', 26.8300, 81.0300, 500, 'en,hi,bn', '', 0, 'free', 'pending'],
];

const A = (slug, category, specialty, keywords, read, tr) => ({ slug, category, specialty, keywords, read, tr });
const REVIEW = 'ArogyaMitra Medical Advisory Panel (demo content — pending clinical sign-off)';

const ARTICLES = [
  A('when-to-call-112', 'emergency', 'general', 'emergency chest pain breathing unconscious stroke bleeding 112 ambulance', 2, {
    en: { title: 'When to call 112 — not book an appointment', summary: 'Some signs need an ambulance, not a clinic slot. Know them.',
      body: 'Call 112 (or go to the nearest hospital emergency) straight away if someone has: chest pain or pressure, trouble breathing, sudden weakness on one side of the body, a drooping face or slurred speech, heavy bleeding that does not stop, fainting or not waking up, a seizure, a serious injury, poisoning, or thoughts of self-harm.\n\nDo not wait for a clinic appointment in these situations. Keep the person calm, do not give food or water if they are drowsy, and keep their medicines and reports ready for the doctor.\n\nArogyaMitra is for planned outpatient care. It is not an emergency service.' },
    hi: { title: '112 कब कॉल करें — अपॉइंटमेंट नहीं', summary: 'कुछ लक्षणों में क्लिनिक का इंतज़ार नहीं, एम्बुलेंस चाहिए।',
      body: 'तुरंत 112 पर कॉल करें (या नज़दीकी अस्पताल की इमरजेंसी जाएँ) अगर किसी को: सीने में दर्द या दबाव, साँस लेने में तकलीफ़, शरीर के एक तरफ़ अचानक कमज़ोरी, चेहरा टेढ़ा होना या बोलने में लड़खड़ाहट, ज़्यादा खून बहना, बेहोशी, दौरा, गंभीर चोट, ज़हर, या खुद को नुकसान पहुँचाने के विचार हों।\n\nऐसी स्थिति में क्लिनिक अपॉइंटमेंट का इंतज़ार न करें। व्यक्ति को शांत रखें, अगर वह सुस्त है तो खाना-पानी न दें, और उसकी दवाइयाँ व रिपोर्ट डॉक्टर के लिए तैयार रखें।\n\nआरोग्यमित्र सामान्य ओपीडी देखभाल के लिए है। यह इमरजेंसी सेवा नहीं है।' },
    bn: { title: 'কখন ১১২-তে ফোন করবেন', summary: 'কিছু লক্ষণে ক্লিনিক নয়, অ্যাম্বুলেন্স দরকার।',
      body: 'বুকে ব্যথা, শ্বাসকষ্ট, শরীরের একদিকে হঠাৎ দুর্বলতা, মুখ বেঁকে যাওয়া, প্রচুর রক্তপাত, অজ্ঞান হওয়া, খিঁচুনি, গুরুতর আঘাত বা বিষক্রিয়া হলে সঙ্গে সঙ্গে ১১২-তে ফোন করুন বা নিকটতম হাসপাতালের জরুরি বিভাগে যান।\n\nআরোগ্যমিত্র পরিকল্পিত বহির্বিভাগ চিকিৎসার জন্য। এটি জরুরি পরিষেবা নয়।' },
    ta: { title: '112-ஐ எப்போது அழைக்க வேண்டும்', summary: 'சில அறிகுறிகளுக்கு கிளினிக் அல்ல, ஆம்புலன்ஸ் தேவை.',
      body: 'நெஞ்சு வலி, மூச்சுத் திணறல், உடலின் ஒரு பக்கம் திடீர் பலவீனம், முகம் கோணுதல், அதிக இரத்தப்போக்கு, மயக்கம், வலிப்பு, கடுமையான காயம் அல்லது விஷம் — இவை இருந்தால் உடனே 112-ஐ அழைக்கவும் அல்லது அருகிலுள்ள மருத்துவமனை அவசரப் பிரிவுக்குச் செல்லவும்.\n\nஆரோக்யமித்ரா திட்டமிட்ட வெளிநோயாளர் சிகிச்சைக்கானது. இது அவசர சேவை அல்ல.' },
    te: { title: '112కి ఎప్పుడు కాల్ చేయాలి', summary: 'కొన్ని లక్షణాలకు క్లినిక్ కాదు, అంబులెన్స్ కావాలి.',
      body: 'ఛాతీ నొప్పి, శ్వాస తీసుకోవడంలో ఇబ్బంది, శరీరం ఒక వైపు అకస్మాత్తుగా బలహీనత, ముఖం వంకరపోవడం, ఎక్కువ రక్తస్రావం, స్పృహ కోల్పోవడం, ఫిట్స్, తీవ్రమైన గాయం లేదా విషం — ఇవి ఉంటే వెంటనే 112కి కాల్ చేయండి.\n\nఆరోగ్యమిత్ర ప్రణాళికాబద్ధ ఓపీడీ సంరక్షణ కోసం. ఇది అత్యవసర సేవ కాదు.' },
    mr: { title: '112 ला कधी फोन करावा', summary: 'काही लक्षणांसाठी क्लिनिक नव्हे, रुग्णवाहिका हवी.',
      body: 'छातीत दुखणे, श्वास घेण्यास त्रास, शरीराच्या एका बाजूला अचानक अशक्तपणा, चेहरा वाकडा होणे, जास्त रक्तस्राव, बेशुद्ध होणे, झटके, गंभीर दुखापत किंवा विषबाधा — असे असल्यास लगेच 112 ला फोन करा.\n\nआरोग्यमित्र नियोजित ओपीडी उपचारांसाठी आहे. ही आपत्कालीन सेवा नाही.' },
  }),
  A('taking-medicines-on-time', 'medicines', 'general', 'medicine dose reminder adherence missed tablet', 2, {
    en: { title: 'Taking medicines on time — small habits that work', summary: 'Why finishing the course matters, and simple tricks to remember.',
      body: 'Missing doses is one of the most common reasons treatment does not work as expected. Tie each dose to a daily habit — breakfast, brushing, or the evening news — and set a reminder in the app.\n\nNote whether the doctor said before food, after food or with food; the reminder shows this. If you miss a dose, do not double the next one unless your doctor or pharmacist told you to. Ask them what to do.\n\nDo not stop a course early because you feel better. Keep medicines away from children and check expiry dates. Elderly family members can share their reminders with a caregiver in the app.' },
    hi: { title: 'दवा समय पर लेना — छोटी आदतें, बड़ा असर', summary: 'कोर्स पूरा करना क्यों ज़रूरी है, और याद रखने के आसान तरीके।',
      body: 'दवा की खुराक छूट जाना इलाज के ठीक से काम न करने का एक आम कारण है। हर खुराक को किसी रोज़ की आदत से जोड़ें — नाश्ता, ब्रश करना या शाम की ख़बरें — और ऐप में रिमाइंडर लगाएँ।\n\nडॉक्टर ने खाने से पहले, बाद में या साथ में कहा है, यह ध्यान रखें; रिमाइंडर में यह दिखता है। अगर खुराक छूट जाए तो अगली खुराक दोगुनी न करें, जब तक डॉक्टर या फ़ार्मासिस्ट ने न कहा हो।\n\nबेहतर महसूस होने पर कोर्स बीच में न छोड़ें। दवाइयाँ बच्चों से दूर रखें और एक्सपायरी देखें। बुज़ुर्ग अपने रिमाइंडर किसी देखभाल करने वाले के साथ ऐप में साझा कर सकते हैं।' },
    mr: { title: 'औषधे वेळेवर घेणे', summary: 'कोर्स पूर्ण करणे का महत्त्वाचे आहे आणि लक्षात ठेवण्याचे सोपे मार्ग.',
      body: 'डोस चुकणे हे उपचार नीट काम न करण्याचे एक सामान्य कारण आहे. प्रत्येक डोस रोजच्या सवयीशी जोडा आणि अॅपमध्ये रिमाइंडर लावा.\n\nडोस चुकल्यास पुढचा डोस दुप्पट घेऊ नका; डॉक्टर किंवा फार्मासिस्टला विचारा. बरे वाटले तरी कोर्स मध्येच थांबवू नका.' },
    bn: { title: 'সময়মতো ওষুধ খাওয়া', summary: 'কোর্স শেষ করা কেন জরুরি এবং মনে রাখার সহজ উপায়।',
      body: 'ডোজ বাদ পড়া চিকিৎসা ঠিকমতো কাজ না করার একটি সাধারণ কারণ। প্রতিটি ডোজকে প্রতিদিনের অভ্যাসের সঙ্গে যুক্ত করুন এবং অ্যাপে রিমাইন্ডার দিন।\n\nডোজ বাদ পড়লে পরেরটা দ্বিগুণ করবেন না; ডাক্তার বা ফার্মাসিস্টকে জিজ্ঞেস করুন। ভালো লাগলেও কোর্স মাঝপথে বন্ধ করবেন না।' },
  }),
  A('fever-when-to-see-doctor', 'common-illness', 'general', 'fever bukhar temperature viral cold flu', 2, {
    en: { title: 'Fever: when to see a doctor', summary: 'Most fevers settle in a few days. These signs mean book a visit.',
      body: 'Rest, drink plenty of fluids and check the temperature twice a day. Book a general physician if the fever lasts more than 2–3 days, keeps coming back, or comes with rash, severe body pain, burning while passing urine, or ear pain.\n\nFor babies under 3 months, any fever needs a doctor the same day. Seek emergency care for fever with confusion, stiff neck, fits, breathing trouble or bleeding.\n\nAvoid starting antibiotics on your own — most fevers are viral and antibiotics do not help them.' },
    hi: { title: 'बुख़ार: डॉक्टर को कब दिखाएँ', summary: 'ज़्यादातर बुख़ार कुछ दिनों में ठीक हो जाते हैं। ये संकेत हों तो अपॉइंटमेंट लें।',
      body: 'आराम करें, खूब पानी पिएँ और दिन में दो बार तापमान देखें। अगर बुख़ार 2–3 दिन से ज़्यादा रहे, बार-बार आए, या साथ में दाने, तेज़ बदन दर्द, पेशाब में जलन या कान दर्द हो तो सामान्य चिकित्सक से मिलें।\n\n3 महीने से छोटे शिशु को कोई भी बुख़ार हो तो उसी दिन डॉक्टर को दिखाएँ। बुख़ार के साथ भ्रम, गर्दन में अकड़न, दौरे, साँस की तकलीफ़ या खून आए तो इमरजेंसी जाएँ।\n\nखुद से एंटीबायोटिक शुरू न करें — ज़्यादातर बुख़ार वायरल होते हैं।' },
  }),
  A('blood-sugar-daily', 'chronic-care', 'endocrinology', 'diabetes sugar glucose insulin madhumeh', 3, {
    en: { title: 'Living with diabetes: daily basics', summary: 'Food, movement, medicines and check-ups — the four pillars.',
      body: 'Diabetes care works best as a daily routine. Eat at regular times, fill half your plate with vegetables, and limit sweets, sugary drinks and refined flour. Walk for about 30 minutes on most days, if your doctor agrees.\n\nTake medicines or insulin exactly as prescribed and keep a log of sugar readings to show your doctor. Check your feet every day for cuts or sores.\n\nGet regular check-ups for eyes, kidneys and feet as your doctor advises. If you feel shaky, sweaty or confused, tell family members what to do and contact your doctor.' },
    hi: { title: 'मधुमेह के साथ जीना: रोज़ की बातें', summary: 'खाना, चलना-फिरना, दवा और जाँच — चार आधार।',
      body: 'मधुमेह की देखभाल रोज़ की दिनचर्या से सबसे अच्छी होती है। नियमित समय पर खाएँ, आधी थाली सब्ज़ियों से भरें, और मिठाई, मीठे पेय व मैदा कम करें। डॉक्टर की सलाह से रोज़ लगभग 30 मिनट टहलें।\n\nदवा या इंसुलिन ठीक वैसे ही लें जैसे लिखा गया है और शुगर की रीडिंग लिखकर डॉक्टर को दिखाएँ। रोज़ पैरों में कट या घाव देखें।\n\nडॉक्टर की सलाह से आँख, किडनी और पैरों की नियमित जाँच कराएँ।' },
  }),
  A('high-bp-basics', 'chronic-care', 'cardiology', 'blood pressure bp hypertension heart salt', 2, {
    en: { title: 'High blood pressure: the silent one', summary: 'BP often has no symptoms. Regular checks catch it early.',
      body: 'High blood pressure usually causes no symptoms, which is why adults should get it checked regularly. Less salt, less packaged food, regular walking, no tobacco and good sleep all help.\n\nIf your doctor has prescribed BP medicines, take them every day even when you feel fine — stopping suddenly can be risky. Use the reminder feature so doses are not missed.\n\nSevere headache with blurred vision, chest pain or weakness on one side is an emergency — call 112.' },
    hi: { title: 'हाई ब्लड प्रेशर: चुपचाप असर करने वाला', summary: 'बीपी में अक्सर कोई लक्षण नहीं होते। नियमित जाँच ज़रूरी है।',
      body: 'हाई ब्लड प्रेशर में आमतौर पर कोई लक्षण नहीं होते, इसलिए वयस्कों को नियमित जाँच करानी चाहिए। कम नमक, कम पैकेट वाला खाना, रोज़ टहलना, तंबाकू से दूरी और अच्छी नींद मदद करते हैं।\n\nअगर डॉक्टर ने बीपी की दवा दी है तो ठीक महसूस होने पर भी रोज़ लें — अचानक बंद करना जोखिम भरा हो सकता है।\n\nतेज़ सिरदर्द के साथ धुंधला दिखना, सीने में दर्द या एक तरफ़ कमज़ोरी इमरजेंसी है — 112 कॉल करें।' },
  }),
  A('child-vaccination', 'child-health', 'pediatrics', 'vaccine vaccination child baby immunisation tika', 2, {
    en: { title: 'Your child’s vaccinations', summary: 'Free vaccines are available at government centres. Keep the card safe.',
      body: 'India’s Universal Immunisation Programme provides free vaccines for children and pregnant women at government health centres. Follow the schedule printed on your child’s Mother and Child Protection (MCP) card and ask your paediatrician or ASHA worker about the next due date.\n\nMild fever or soreness after a vaccine is common. Contact a doctor if the child has a high fever, keeps crying for hours, or seems unusually drowsy.\n\nAdd each due date as a family reminder in the app so no dose is missed.' },
    hi: { title: 'आपके बच्चे के टीके', summary: 'सरकारी केंद्रों पर टीके मुफ़्त हैं। कार्ड संभालकर रखें।',
      body: 'भारत का सार्वभौमिक टीकाकरण कार्यक्रम बच्चों और गर्भवती महिलाओं को सरकारी स्वास्थ्य केंद्रों पर मुफ़्त टीके देता है। बच्चे के मातृ एवं शिशु सुरक्षा (MCP) कार्ड पर छपे शेड्यूल का पालन करें और अगली तारीख़ बाल रोग विशेषज्ञ या आशा कार्यकर्ता से पूछें।\n\nटीके के बाद हल्का बुख़ार या दर्द आम है। तेज़ बुख़ार, घंटों रोना या असामान्य सुस्ती हो तो डॉक्टर से संपर्क करें।\n\nहर अगली तारीख़ ऐप में परिवार रिमाइंडर के रूप में जोड़ें।' },
  }),
  A('dental-care-basics', 'everyday-health', 'dental', 'tooth teeth gum dental cavity brushing', 2, {
    en: { title: 'Healthy teeth in two minutes a day', summary: 'Brush twice, cut sugar, and see a dentist early for pain.',
      body: 'Brush twice a day for two minutes with a fluoride toothpaste and a soft brush. Clean between teeth and rinse after sweets. Tobacco and gutka cause gum disease and mouth cancer — help is available to quit.\n\nSee a dentist if you have tooth pain, swollen or bleeding gums, a sore in the mouth that does not heal in two weeks, or sensitivity that keeps getting worse. Early treatment is simpler and cheaper.' },
    hi: { title: 'रोज़ दो मिनट में स्वस्थ दाँत', summary: 'दो बार ब्रश, कम मीठा, और दर्द हो तो जल्दी डेंटिस्ट।',
      body: 'दिन में दो बार दो मिनट फ़्लोराइड टूथपेस्ट और नरम ब्रश से ब्रश करें। मीठा खाने के बाद कुल्ला करें। तंबाकू और गुटखा मसूड़ों की बीमारी और मुँह के कैंसर का कारण बनते हैं।\n\nदाँत दर्द, मसूड़ों में सूजन या खून, दो हफ़्ते में न भरने वाला छाला, या बढ़ती झनझनाहट हो तो डेंटिस्ट को दिखाएँ। जल्दी इलाज आसान और सस्ता होता है।' },
  }),
  A('dengue-season', 'seasonal', 'general', 'dengue mosquito fever monsoon platelet malaria', 2, {
    en: { title: 'Monsoon fevers: protect against mosquitoes', summary: 'Stop water collecting, use nets and repellents, and know the warning signs.',
      body: 'Dengue and malaria rise after the rains. Empty coolers, pots and tyres every week, cover water tanks, and use nets, screens and repellents — especially in the early morning and evening.\n\nIf you have fever with body pain, see a doctor and get tested as advised. Avoid painkillers other than what your doctor recommends. Go to a hospital urgently for severe stomach pain, repeated vomiting, bleeding gums, black stools or extreme tiredness.' },
    hi: { title: 'बरसात के बुख़ार: मच्छरों से बचाव', summary: 'पानी जमा न होने दें, मच्छरदानी और रिपेलेंट लगाएँ, चेतावनी संकेत जानें।',
      body: 'बारिश के बाद डेंगू और मलेरिया बढ़ते हैं। हर हफ़्ते कूलर, गमले और टायर ख़ाली करें, पानी की टंकी ढकें, और मच्छरदानी व रिपेलेंट इस्तेमाल करें।\n\nबदन दर्द के साथ बुख़ार हो तो डॉक्टर को दिखाएँ और सलाह के अनुसार जाँच कराएँ। डॉक्टर की बताई दवा के अलावा दर्द निवारक न लें। पेट में तेज़ दर्द, बार-बार उल्टी, मसूड़ों से खून, काला मल या बहुत ज़्यादा थकान हो तो तुरंत अस्पताल जाएँ।' },
  }),
  A('stress-and-sleep', 'mental-health', 'psychiatry', 'stress anxiety sleep insomnia tension mental depression', 3, {
    en: { title: 'Stress, sleep and when to talk to someone', summary: 'Feeling low or anxious is common — and help works.',
      body: 'Stress, worry and poor sleep affect almost everyone at some point. A fixed sleep time, less screen use before bed, daily movement and talking to someone you trust can help.\n\nSee a doctor or counsellor if low mood, worry or sleep problems last more than two weeks, or affect your work, studies or family life. Seeking help is a sign of strength.\n\nIf you have thoughts of harming yourself, call 112 or the national Tele-MANAS helpline 14416 right away.' },
    hi: { title: 'तनाव, नींद और किसी से कब बात करें', summary: 'उदासी या घबराहट आम है — और मदद असर करती है।',
      body: 'तनाव, चिंता और ख़राब नींद कभी न कभी लगभग सभी को प्रभावित करते हैं। तय समय पर सोना, सोने से पहले कम स्क्रीन, रोज़ शारीरिक गतिविधि और किसी भरोसेमंद व्यक्ति से बात करना मदद करता है।\n\nअगर उदासी, चिंता या नींद की समस्या दो हफ़्ते से ज़्यादा रहे या काम, पढ़ाई या परिवार पर असर डाले, तो डॉक्टर या काउंसलर से मिलें।\n\nअगर खुद को नुकसान पहुँचाने के विचार आएँ तो तुरंत 112 या टेली-मानस हेल्पलाइन 14416 पर कॉल करें।' },
  }),
  A('ayushman-bharat-abha', 'schemes', 'general', 'ayushman bharat pmjay abha insurance scheme card health id', 2, {
    en: { title: 'Ayushman Bharat and your ABHA health ID', summary: 'What PM-JAY covers and why an ABHA number helps.',
      body: 'Ayushman Bharat PM-JAY provides eligible families health cover of up to ₹5 lakh per year for hospital admission at empanelled hospitals. You can check eligibility at a Common Service Centre or an empanelled hospital’s Ayushman Mitra desk.\n\nABHA (Ayushman Bharat Health Account) is a 14-digit health ID that lets you link and share your health records digitally, with your consent.\n\nIn ArogyaMitra you can filter clinics by the insurance they accept, including PM-JAY.' },
    hi: { title: 'आयुष्मान भारत और आपकी ABHA हेल्थ आईडी', summary: 'PM-JAY में क्या कवर है और ABHA नंबर क्यों मददगार है।',
      body: 'आयुष्मान भारत PM-JAY पात्र परिवारों को सूचीबद्ध अस्पतालों में भर्ती के लिए हर साल ₹5 लाख तक का स्वास्थ्य कवर देता है। पात्रता कॉमन सर्विस सेंटर या अस्पताल के आयुष्मान मित्र डेस्क पर देखी जा सकती है।\n\nABHA (आयुष्मान भारत हेल्थ अकाउंट) 14 अंकों की हेल्थ आईडी है जिससे आप अपनी सहमति से स्वास्थ्य रिकॉर्ड डिजिटल रूप से जोड़ और साझा कर सकते हैं।\n\nआरोग्यमित्र में आप क्लिनिक को उनके स्वीकार किए जाने वाले बीमे, जैसे PM-JAY, से फ़िल्टर कर सकते हैं।' },
  }),
  A('eye-strain-screens', 'everyday-health', 'ophthalmology', 'eye strain screen mobile vision headache spectacles', 2, {
    en: { title: 'Screens and tired eyes', summary: 'Try the 20-20-20 rule and get your eyes checked yearly.',
      body: 'Long hours on phones and laptops can cause dry, tired eyes and headaches. Every 20 minutes, look at something 20 feet away for 20 seconds. Blink often, keep the screen at arm’s length and use good lighting.\n\nGet an eye check if you have blurred vision, frequent headaches, or if a child sits very close to the TV. See an eye doctor the same day for sudden loss of vision, eye injury or a very painful red eye.' },
    hi: { title: 'स्क्रीन और थकी आँखें', summary: '20-20-20 नियम अपनाएँ और साल में एक बार आँखें जँचवाएँ।',
      body: 'फ़ोन और लैपटॉप पर लंबे समय तक रहने से आँखें सूखी, थकी लगती हैं और सिरदर्द होता है। हर 20 मिनट में 20 सेकंड के लिए 20 फ़ुट दूर देखें। बार-बार पलकें झपकाएँ और स्क्रीन हाथ भर की दूरी पर रखें।\n\nधुंधला दिखना, बार-बार सिरदर्द, या बच्चा टीवी के बहुत पास बैठे तो आँखें जँचवाएँ। अचानक दिखना बंद होना, आँख में चोट या बहुत दर्द वाली लाल आँख हो तो उसी दिन डॉक्टर को दिखाएँ।' },
  }),
  A('back-pain-posture', 'everyday-health', 'orthopedics', 'back pain posture neck joint knee spine', 2, {
    en: { title: 'Everyday back pain and posture', summary: 'Most back pain improves with movement. Know when to get it checked.',
      body: 'Most back pain improves within a few weeks with gentle activity. Long bed rest usually makes it worse. Sit with your back supported, take breaks from sitting every 30–45 minutes, and lift by bending your knees, not your back.\n\nSee an orthopaedic doctor or physiotherapist if pain lasts more than 4–6 weeks or spreads down a leg. Seek urgent care for back pain with leg weakness, numbness around the groin, or loss of bladder or bowel control.' },
    hi: { title: 'रोज़ का कमर दर्द और बैठने का तरीका', summary: 'ज़्यादातर कमर दर्द हल्की गतिविधि से ठीक होता है।',
      body: 'ज़्यादातर कमर दर्द कुछ हफ़्तों में हल्की गतिविधि से ठीक हो जाता है। लंबे समय तक बिस्तर पर आराम अक्सर इसे बढ़ाता है। पीठ को सहारा देकर बैठें, हर 30–45 मिनट में उठें, और वज़न उठाते समय कमर नहीं, घुटने मोड़ें।\n\nदर्द 4–6 हफ़्ते से ज़्यादा रहे या पैर तक जाए तो हड्डी रोग विशेषज्ञ या फ़िज़ियोथेरेपिस्ट को दिखाएँ। पैरों में कमज़ोरी, सुन्नपन या पेशाब-शौच पर नियंत्रण न रहे तो तुरंत अस्पताल जाएँ।' },
  }),
];

function upsertUser(name, phone, password, role, extra = {}) {
  const ex = one('SELECT id FROM users WHERE phone = ?', phone);
  if (ex) return ex.id;
  const r = run(
    `INSERT INTO users (name, phone, password_hash, role, lang, referral_code, premium_until, sms_reminders)
     VALUES (?,?,?,?,?,?,?,?)`,
    name, phone, hashPassword(password), role, extra.lang || 'en', makeReferralCode(name), extra.premium_until || null, extra.sms_reminders ? 1 : 0
  );
  return Number(r.lastInsertRowid);
}

export function seedIfEmpty() {
  const count = one('SELECT COUNT(*) c FROM clinics').c;
  if (count > 0) return false;

  tx(() => {
    const today = todayStr();
    upsertUser('Admin (Ops Team)', '9000000001', 'admin123', 'admin');
    const patient = upsertUser('Riya Verma', '9000000002', 'patient123', 'patient', { premium_until: addDays(today, 365), sms_reminders: true });
    const clinicOwner = upsertUser('Dr. Anil Mehrotra', '9000000003', 'clinic123', 'clinic');
    const caregiver = upsertUser('Aman Verma', '9000000004', 'care123', 'patient', { lang: 'hi' });
    const pendingOwner = upsertUser('Dr. Mohit Jain', '9000000005', 'clinic123', 'clinic');

    const stmt = `INSERT INTO clinics (owner_user_id, name, specialty, doctor_name, qualifications, registration_no, languages, insurance,
      address, city, lat, lng, phone, fee, open_time, close_time, slot_minutes, days, video_consult, about, status, verified_at, plan, plan_until, rating_sum, rating_count)
      VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`;
    CLINICS.forEach((c, i) => {
      const [name, spec, doc, area, lat, lng, fee, langs, ins, video, plan, status] = c;
      const owner = i === 0 ? clinicOwner : name === 'New Life Clinic' ? pendingOwner : null;
      const city = area.split(',').pop().trim();
      const rc = 3 + ((i * 7) % 20);
      run(stmt, owner, name, spec, doc, 'MBBS' + (spec === 'general' ? '' : ', MD/MS'), `UPMC-${10000 + i * 37}`, langs, ins,
        area, city, lat, lng, `98${String(10000000 + i * 1234567).slice(0, 8)}`, fee,
        spec === 'pathology' ? '07:00' : '10:00', spec === 'pathology' ? '14:00' : '19:00', spec === 'psychiatry' ? 30 : 15,
        i % 4 === 0 ? '1,2,3,4,5,6,0' : '1,2,3,4,5,6', video,
        `${name} is an independent neighbourhood ${spec} practice serving ${area}.`,
        status, status === 'verified' ? new Date().toISOString() : null, plan, plan === 'free' ? null : addDays(today, 30),
        Math.round(rc * (3.9 + (i % 10) / 10)), rc);
    });

    for (const a of ARTICLES) {
      run('INSERT INTO articles (slug, category, specialty, reviewed_by, read_minutes, translations, keywords) VALUES (?,?,?,?,?,?,?)',
        a.slug, a.category, a.specialty, REVIEW, a.read, JSON.stringify(a.tr), a.keywords);
    }

    // Demo family for the patient
    const self = Number(run('INSERT INTO family_members (user_id, name, relation, age, gender) VALUES (?,?,?,?,?)', patient, 'Riya Verma', 'self', 29, 'female').lastInsertRowid);
    const mother = Number(run('INSERT INTO family_members (user_id, name, relation, age, gender) VALUES (?,?,?,?,?)', patient, 'Kamla Verma', 'mother', 62, 'female').lastInsertRowid);
    run('INSERT INTO family_members (user_id, name, relation, age, gender) VALUES (?,?,?,?,?)', patient, 'Aarav Verma', 'son', 6, 'male');
    run('INSERT INTO family_members (user_id, name, relation, age, gender) VALUES (?,?,?,?,?)', caregiver, 'Aman Verma', 'self', 33, 'male');

    run(`INSERT INTO reminders (user_id, member_id, medicine, dose, meal, times, start_date, end_date, notes) VALUES (?,?,?,?,?,?,?,?,?)`,
      patient, mother, 'Metformin', '500 mg', 'after', JSON.stringify(['08:30', '20:30']), addDays(today, -6), null, 'Prescribed by Dr. Sanjay Gupta');
    run(`INSERT INTO reminders (user_id, member_id, medicine, dose, meal, times, start_date, end_date, notes) VALUES (?,?,?,?,?,?,?,?,?)`,
      patient, mother, 'Amlodipine', '5 mg', 'any', JSON.stringify(['09:00']), addDays(today, -6), null, null);
    run(`INSERT INTO reminders (user_id, member_id, medicine, dose, meal, times, start_date, end_date, notes) VALUES (?,?,?,?,?,?,?,?,?)`,
      patient, self, 'Vitamin D3', '1 sachet', 'with', JSON.stringify(['13:30']), addDays(today, -3), addDays(today, 60), 'Weekly on Sundays per doctor; demo shows daily');

    // A week of adherence history for the demo
    const rems = all('SELECT id, times FROM reminders WHERE user_id = ?', patient);
    for (let d = 1; d <= 6; d++) {
      const date = addDays(today, -d);
      for (const r of rems) for (const t of JSON.parse(r.times)) {
        const status = (d + t.length + r.id) % 5 === 0 ? 'skipped' : 'taken';
        try { run('INSERT INTO dose_logs (reminder_id, date, time, status) VALUES (?,?,?,?)', r.id, date, t, status); } catch {}
      }
    }

    // Upcoming + past bookings
    run(`INSERT INTO bookings (clinic_id, user_id, member_id, patient_name, date, time, mode, reason, status, booking_fee) VALUES (?,?,?,?,?,?,?,?,?,?)`,
      11, patient, mother, 'Kamla Verma', addDays(today, 2), '11:00', 'in_person', 'Diabetes follow-up', 'confirmed', 25);
    run(`INSERT INTO bookings (clinic_id, user_id, member_id, patient_name, date, time, mode, reason, status, booking_fee) VALUES (?,?,?,?,?,?,?,?,?,?)`,
      1, patient, self, 'Riya Verma', addDays(today, -10), '17:30', 'in_person', 'Fever', 'completed', 15);
    // Some activity for the demo clinic dashboard (clinic #1)
    const names = ['Rahul Mishra', 'Sana Fatima', 'Deepak Yadav', 'Priya Singh', 'Mohd. Arif', 'Geeta Devi'];
    names.forEach((n, i) => {
      const date = addDays(today, i < 3 ? 0 : i - 2);
      run(`INSERT INTO bookings (clinic_id, user_id, patient_name, date, time, mode, reason, status, booking_fee) VALUES (?,?,?,?,?,?,?,?,?)`,
        1, caregiver, n, date, ['10:30', '11:15', '12:00', '16:45', '18:00', '10:00'][i], i === 4 ? 'video' : 'in_person',
        ['Cough & cold', 'BP check', 'Fever', 'Follow-up', 'Headache', 'Body ache'][i], 'confirmed', 15);
    });
    for (let d = 3; d <= 40; d += 3) {
      run(`INSERT INTO bookings (clinic_id, user_id, patient_name, date, time, mode, reason, status, booking_fee) VALUES (?,?,?,?,?,?,?,?,?)`,
        1, caregiver, names[d % names.length], addDays(today, -d), '11:30', 'in_person', 'Visit', d % 9 === 0 ? 'no_show' : 'completed', 15);
    }

    // Light history across other clinics (so pilot impact metrics are meaningful)
    for (let cid = 2; cid <= 20; cid++) {
      for (let k = 0; k < 1 + (cid % 3); k++) {
        const d = addDays(today, -(5 + ((cid * 7 + k * 11) % 80)));
        run(`INSERT INTO bookings (clinic_id, user_id, patient_name, date, time, mode, reason, status, booking_fee) VALUES (?,?,?,?,?,?,?,?,?)`,
          cid, caregiver, names[(cid + k) % names.length], d, ['10:00', '11:00', '12:30'][k % 3], 'in_person', 'Visit', (cid + k) % 6 === 0 ? 'no_show' : 'completed', 25);
      }
    }
    // Mock subscription payments for the clinics on paid plans
    for (const c of all(`SELECT id, owner_user_id, plan FROM clinics WHERE plan != 'free'`)) {
      run('INSERT INTO payments (user_id, clinic_id, kind, item, amount_inr, ref) VALUES (?,?,?,?,?,?)',
        c.owner_user_id, c.id, 'clinic_plan', `${c.plan === 'pro' ? 'Pro' : 'Basic'} plan (1 month)`, c.plan === 'pro' ? 2499 : 999, `MOCK-SEED-${c.id}`);
    }
    run('INSERT INTO payments (user_id, kind, item, amount_inr, ref) VALUES (?,?,?,?,?)', patient, 'premium', 'Family Premium (1 year)', 149, 'MOCK-SEED-P');

    run('INSERT INTO caregivers (owner_id, caregiver_id) VALUES (?,?)', patient, caregiver);
    run('INSERT INTO health_records (user_id, member_id, title, kind, date, notes) VALUES (?,?,?,?,?,?)',
      patient, mother, 'HbA1c report', 'lab', addDays(today, -20), 'HbA1c 7.4% — discuss at follow-up');
    [9, 10, 8, 7, 10, 6, 9].forEach((s, i) => run('INSERT INTO nps (user_id, role, score) VALUES (?,?,?)', i % 2 ? caregiver : patient, i === 3 ? 'clinic' : 'patient', s));
  });
  return true;
}

/**
 * Two weeks of demo vitals for the demo patient (Riya) and her mother.
 * Runs separately from seedIfEmpty so databases created before the vitals
 * tracker existed also get demo readings. Only runs while the table is empty.
 */
export function seedVitalsIfEmpty() {
  if (one('SELECT COUNT(*) c FROM vitals').c > 0) return false;
  const patient = one(`SELECT id FROM users WHERE phone = '9000000002'`);
  if (!patient) return false;
  const self = one(`SELECT id FROM family_members WHERE user_id = ? AND relation = 'self'`, patient.id);
  const mother = one(`SELECT id FROM family_members WHERE user_id = ? AND relation = 'mother'`, patient.id);
  const today = todayStr();
  const ins = (member, kind, v1, v2, context, date, time) =>
    run('INSERT INTO vitals (user_id, member_id, kind, value1, value2, context, measured_at) VALUES (?,?,?,?,?,?,?)',
      patient.id, member?.id ?? null, kind, v1, v2, context, `${date} ${time}`);
  tx(() => {
    // Mother: diabetic + on BP medicine, slowly improving over two weeks.
    const sys = [148, 146, 150, 144, 142, 145, 140, 138, 141, 136, 134, 137, 132, 130];
    const dia = [94, 92, 95, 90, 89, 91, 88, 86, 88, 85, 84, 85, 82, 82];
    const fast = [142, 138, 145, 135, 131, 128, 133, 126, 122, 125, 118, 120, 115, 112];
    sys.forEach((s, i) => {
      const date = addDays(today, -(13 - i));
      ins(mother, 'bp', s, dia[i], null, date, '08:15');
      ins(mother, 'sugar', fast[i], null, 'fasting', date, '07:45');
      if (i % 3 === 0) ins(mother, 'sugar', 190 - i * 3, null, 'after_meal', date, '14:30');
      if (i % 2 === 0) ins(mother, 'pulse', 78 + (i % 5), null, null, date, '08:15');
    });
    // Riya: weekly weight and an occasional BP check.
    [62.4, 62.1, 61.8].forEach((w, i) => ins(self, 'weight', w, null, null, addDays(today, -(14 - i * 7)), '07:30'));
    ins(self, 'bp', 118, 76, null, addDays(today, -3), '19:00');
    ins(self, 'spo2', 98, null, null, addDays(today, -3), '19:00');
  });
  return true;
}
