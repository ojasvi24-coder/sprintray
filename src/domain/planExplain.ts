/** Plain-language plan text in English, Spanish and Hindi, from fixed templates. Nothing here diagnoses or recommends. */
export type Lang = "en" | "es" | "hi";
export type Level = "simple" | "standard";
export const LANGS: { id: Lang; label: string }[] = [{ id: "en", label: "English" }, { id: "es", label: "Español" }, { id: "hi", label: "हिन्दी" }];

interface Kind { match: RegExp; text: Record<Lang, Record<Level, string>> }
const KINDS: Kind[] = [
  { match: /crown/i, text: {
    en: { simple: "A crown is a cap that covers a tooth to protect it.", standard: "A crown is a custom cap placed over a tooth to cover and protect it. Your dentist will explain why it was planned." },
    es: { simple: "Una corona es una funda que cubre un diente para protegerlo.", standard: "Una corona es una funda hecha a medida que se coloca sobre un diente para cubrirlo y protegerlo. Su dentista le explicará por qué se planeó." },
    hi: { simple: "क्राउन एक टोपी जैसा आवरण है जो दांत को ढककर बचाता है।", standard: "क्राउन आपके दांत के नाप का एक आवरण है जो उसे ढकता और सुरक्षित रखता है। आपके दंत चिकित्सक बताएंगे कि इसे क्यों चुना गया।" } } },
  { match: /fill|restorat|composite|resin/i, text: {
    en: { simple: "A filling repairs a tooth with a tooth-colored material.", standard: "A filling repairs part of a tooth using a tooth-colored material after the damaged area is cleaned." },
    es: { simple: "Un empaste repara un diente con un material del color del diente.", standard: "Un empaste repara una parte del diente con un material del color del diente después de limpiar la zona dañada." },
    hi: { simple: "फिलिंग दांत के रंग की सामग्री से दांत की मरम्मत करती है।", standard: "प्रभावित हिस्से की सफाई के बाद दांत के रंग की सामग्री से फिलिंग दांत का हिस्सा भर देती है।" } } },
  { match: /clean|prophy|hygiene|scal/i, text: {
    en: { simple: "A cleaning removes plaque and tartar from your teeth.", standard: "A cleaning removes plaque and tartar that brushing at home does not reach." },
    es: { simple: "Una limpieza quita la placa y el sarro de sus dientes.", standard: "Una limpieza elimina la placa y el sarro que el cepillado en casa no alcanza." },
    hi: { simple: "सफाई से दांतों की प्लाक और टार्टर हटाया जाता है।", standard: "सफाई उस प्लाक और टार्टर को हटाती है जहां घर पर ब्रश करने से नहीं पहुंचा जाता।" } } },
  { match: /exam|evaluat|check/i, text: {
    en: { simple: "An exam is a check of your teeth and gums.", standard: "An exam is a careful look at your teeth, gums and mouth by your dentist." },
    es: { simple: "Un examen es una revisión de sus dientes y encías.", standard: "Un examen es una revisión cuidadosa de sus dientes, encías y boca por parte de su dentista." },
    hi: { simple: "जांच में आपके दांतों और मसूड़ों को देखा जाता है।", standard: "जांच में आपके दंत चिकित्सक आपके दांत, मसूड़े और मुंह को ध्यान से देखते हैं।" } } },
  { match: /x-?ray|radiograph|bitewing|pano/i, text: {
    en: { simple: "An X-ray is a picture of the inside of your teeth and jaw.", standard: "An X-ray is a low-dose picture that shows the parts of your teeth and jaw that cannot be seen by eye." },
    es: { simple: "Una radiografía es una imagen del interior de sus dientes y mandíbula.", standard: "Una radiografía es una imagen de baja dosis que muestra partes de los dientes y la mandíbula que no se ven a simple vista." },
    hi: { simple: "एक्स-रे आपके दांतों और जबड़े के अंदर की तस्वीर है।", standard: "एक्स-रे कम मात्रा वाली तस्वीर है जो दांतों और जबड़े के वे हिस्से दिखाती है जो आंख से नहीं दिखते।" } } },
  { match: /guard|splint/i, text: {
    en: { simple: "A night guard is a soft cover you wear while you sleep.", standard: "A night guard is a custom cover worn at night to protect your teeth." },
    es: { simple: "Un protector nocturno es una cubierta suave que se usa al dormir.", standard: "Un protector nocturno es una cubierta hecha a medida que se usa de noche para proteger los dientes." },
    hi: { simple: "नाइट गार्ड सोते समय पहनने वाला नरम कवर है।", standard: "नाइट गार्ड रात में पहना जाने वाला नाप का कवर है जो दांतों की रक्षा करता है।" } } },
  { match: /extract|removal/i, text: {
    en: { simple: "An extraction takes a tooth out.", standard: "An extraction is the removal of a tooth. Your dentist will go over aftercare with you." },
    es: { simple: "Una extracción saca un diente.", standard: "Una extracción es retirar un diente. Su dentista le explicará los cuidados posteriores." },
    hi: { simple: "एक्सट्रैक्शन में दांत निकाला जाता है।", standard: "एक्सट्रैक्शन यानी दांत निकालना। आपके दंत चिकित्सक बाद की देखभाल समझाएंगे।" } } },
  { match: /root|endo/i, text: {
    en: { simple: "A root canal cleans the inside of a tooth.", standard: "A root canal cleans the inside of a tooth so it can be sealed and kept." },
    es: { simple: "Un tratamiento de conducto limpia el interior de un diente.", standard: "Un tratamiento de conducto limpia el interior de un diente para sellarlo y conservarlo." },
    hi: { simple: "रूट कैनाल दांत के अंदर की सफाई करता है।", standard: "रूट कैनाल दांत के अंदर की सफाई करता है ताकि उसे बंद करके बचाया जा सके।" } } },
];
const FALLBACK: Record<Lang, Record<Level, string>> = {
  en: { simple: "Your dentist will explain this step.", standard: "Your dentist will explain what this step involves and why it is on your plan." },
  es: { simple: "Su dentista le explicará este paso.", standard: "Su dentista le explicará en qué consiste este paso y por qué está en su plan." },
  hi: { simple: "आपके दंत चिकित्सक यह चरण समझाएंगे।", standard: "आपके दंत चिकित्सक बताएंगे कि इस चरण में क्या होता है और यह आपकी योजना में क्यों है।" },
};
export const describeProcedure = (label: string, lang: Lang, level: Level) => (KINDS.find((k) => k.match.test(label))?.text[lang][level] ?? FALLBACK[lang][level]);

export const UI: Record<Lang, { title: string; intro: string; tooth: string; fee: string; plan: string; you: string; total: string; planPays: string; youPay: string; note: string; consent: string; consented: string; level: string; simple: string; standard: string; lang: string; check: string; empty: string; share: string; copied: string }> = {
  en: { title: "Your treatment plan", intro: "This page explains each step in plain words. Your dentist will go over it with you and answer questions.", tooth: "Tooth", fee: "Fee", plan: "Insurance estimate", you: "Your share", total: "Total", planPays: "Insurance is estimated to pay {amt}.", youPay: "You are estimated to pay {amt}.", note: "Amounts are estimates, not a bill. Your insurance decides the final amount.", consent: "I have read this and want to continue (demo)", consented: "Thank you. Your agreement is saved (demo only, not a real consent form).", level: "Reading level", simple: "Simple", standard: "Standard", lang: "Language", check: "Translations are template text. Ask staff who speak the language to check them.", empty: "There are no steps on this plan yet.", share: "Copy link", copied: "Link copied" },
  es: { title: "Su plan de tratamiento", intro: "Esta página explica cada paso con palabras sencillas. Su dentista lo revisará con usted y responderá sus preguntas.", tooth: "Diente", fee: "Costo", plan: "Estimado del seguro", you: "Su parte", total: "Total", planPays: "Se estima que el seguro pague {amt}.", youPay: "Se estima que usted pague {amt}.", note: "Los montos son estimados, no una factura. Su seguro decide el monto final.", consent: "He leído esto y quiero continuar (demostración)", consented: "Gracias. Su acuerdo quedó guardado (solo demostración, no es un consentimiento real).", level: "Nivel de lectura", simple: "Sencillo", standard: "Estándar", lang: "Idioma", check: "Las traducciones son texto de plantilla. Pida a personal que hable el idioma que las revise.", empty: "Todavía no hay pasos en este plan.", share: "Copiar enlace", copied: "Enlace copiado" },
  hi: { title: "आपकी उपचार योजना", intro: "यह पृष्ठ हर चरण को सरल शब्दों में समझाता है। आपके दंत चिकित्सक इसे आपके साथ देखेंगे और सवालों के जवाब देंगे।", tooth: "दांत", fee: "शुल्क", plan: "बीमा अनुमान", you: "आपका हिस्सा", total: "कुल", planPays: "बीमा लगभग {amt} देगा।", youPay: "आपको लगभग {amt} देना होगा।", note: "ये राशियां अनुमान हैं, बिल नहीं। अंतिम राशि आपका बीमा तय करता है।", consent: "मैंने यह पढ़ लिया है और आगे बढ़ना चाहता/चाहती हूँ (डेमो)", consented: "धन्यवाद। आपकी सहमति सहेजी गई (केवल डेमो, असली सहमति पत्र नहीं)।", level: "पढ़ने का स्तर", simple: "सरल", standard: "सामान्य", lang: "भाषा", check: "अनुवाद टेम्पलेट पाठ हैं। उस भाषा के जानकार कर्मचारी से जांच करवाएं।", empty: "इस योजना में अभी कोई चरण नहीं है।", share: "लिंक कॉपी करें", copied: "लिंक कॉपी हो गया" },
};
