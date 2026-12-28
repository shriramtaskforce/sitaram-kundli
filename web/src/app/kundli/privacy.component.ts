import { Component, ViewEncapsulation } from '@angular/core';

/** DRAFT copy, version 2026-12-v1. The Trust and its adviser must approve it before publication. */
@Component({
  selector: 'app-kundli-privacy', standalone: true, encapsulation: ViewEncapsulation.None, styleUrls: ['./kundli-tokens.css'],
  template: `
  <main class="kundli">
    <p><strong>प्रारूप — अभी प्रकाशित नहीं · DRAFT — not yet published</strong></p>

    <article lang="hi">
      <h1>कुंडली सेवा: गोपनीयता और डेटा हटाना</h1>
      <p>यह सेवा SITARAM PATHSHALA TRUST देता है।</p>
      <h2>हम क्या लेते हैं और क्यों</h2>
      <p>जन्म तिथि, समय, स्थान और (आप चाहें तो) नाम — केवल कुंडली, दशा, पंचांग और PDF बनाने के लिए। लॉग-इन होने पर आपका खाता-पहचानकर्ता भी।</p>
      <h2>क्या और कब तक रखा जाता है</h2>
      <ul>
        <li>आप लॉग-इन करके “सहेजें” चुनें तभी विवरण सहेजे जाते हैं (एन्क्रिप्टेड), जब तक आप हटाएँ नहीं।</li>
        <li>PDF के लिए विवरण बनने तक एन्क्रिप्टेड रहते हैं; PDF फ़ाइल 24 घंटे बाद हटा दी जाती है।</li>
        <li>गति के लिए परिणाम सर्वर की मेमोरी में अधिकतम 10 मिनट, और रामदूत बातचीत अधिकतम 15 मिनट की निष्क्रियता तक रहती है।</li>
        <li>आपकी सहमति का रिकॉर्ड और क्रियाओं का लॉग रखा जाता है; इनमें जन्म विवरण नहीं होते।</li>
        <li>अनुरोध-सीमा के लिए आपका IP पता थोड़ी देर मेमोरी में रहता है; वेब सर्वर सामान्य एक्सेस लॉग रख सकता है [न्यास पुष्टि करेगा]।</li>
        <li>एक आवश्यक कुकी (seva_sid) सत्र के लिए: अतिथि 24 घंटे, लॉग-इन 7 दिन।</li>
      </ul>
      <h2>बच्चे (18 वर्ष से कम)</h2>
      <p>केवल माता-पिता या विधिक अभिभावक की घोषणा पर। बच्चे का विवरण और PDF सहेजे नहीं जाते।</p>
      <h2>साझा करना</h2>
      <p>हम विवरण बेचते नहीं, और रामदूत में लिखे जन्म विवरण किसी तीसरे पक्ष की AI सेवा को नहीं भेजे जाते। स्थान की खोज हमारे ही सर्वर पर होती है (डेटा © GeoNames, CC BY 4.0)।</p>
      <h2 id="delete">अपनी जानकारी हटाना</h2>
      <p>कुंडली पृष्ठ पर “मेरी जानकारी हटाएँ” दबाएँ, या रामदूत से “मेरा डेटा हटाओ” कहें। सहेजी कुंडली और रिपोर्ट तुरंत हट जाती हैं। सहमति-रिकॉर्ड (बिना जन्म विवरण) “वापस ली गई” के रूप में रहता है। बिना लॉग-इन वाली रिपोर्ट उसी ब्राउज़र सत्र से हटाई जा सकती है, वरना वह 24 घंटे में स्वयं हट जाती है। बैकअप की प्रतियाँ: [न्यास तय करेगा]।</p>
      <h2>संपर्क</h2>
      <p><a href="mailto:seva&#64;sitarampathshala.com?cc=sitarampathshala&#64;gmail.com">seva&#64;sitarampathshala.com</a> (CC sitarampathshala&#64;gmail.com)</p>
    </article>

    <article lang="en-GB">
      <h1>Kundli service: privacy and data deletion</h1>
      <p>This service is provided by SITARAM PATHSHALA TRUST.</p>
      <h2>What we collect and why</h2>
      <p>Date, time and place of birth and, if you wish, a name, only to make your chart, dasha, panchang and PDF. If you are logged in, also your account identifier.</p>
      <h2>What is kept, and for how long</h2>
      <ul>
        <li>Details are saved (encrypted) only if you log in and choose Save, until you delete them.</li>
        <li>For a PDF, details are held encrypted until it is built; the PDF file is removed after 24 hours.</li>
        <li>For speed, results stay in server memory for up to 10 minutes, and a Ramdut conversation until 15 minutes of inactivity.</li>
        <li>We keep a record of your consent and a log of actions; neither contains birth details.</li>
        <li>Your IP address is held briefly in memory to limit request rates; the web server may keep standard access logs [to be confirmed by the Trust].</li>
        <li>One necessary cookie (seva_sid) holds your session: 24 hours for guests, 7 days when logged in.</li>
      </ul>
      <h2>Children (under 18)</h2>
      <p>Only on a parent's or legal guardian's declaration. A child's details and PDF are not saved.</p>
      <h2>Sharing</h2>
      <p>We do not sell your details, and birth details typed into Ramdut are not sent to a third-party AI service. Place search runs on our own server (data © GeoNames, CC BY 4.0).</p>
      <h2>Deleting your data</h2>
      <p>Press "Delete my data" on the Kundli page, or tell Ramdut "delete my data". Saved charts and reports are removed at once. The consent record, without birth details, is kept and marked as withdrawn. A report made without logging in can be deleted only from the same browser session; otherwise it expires within 24 hours. Backup copies: [to be decided by the Trust].</p>
      <h2>Contact</h2>
      <p><a href="mailto:seva&#64;sitarampathshala.com?cc=sitarampathshala&#64;gmail.com">seva&#64;sitarampathshala.com</a> (CC sitarampathshala&#64;gmail.com)</p>
    </article>
  </main>`,
})
export class KundliPrivacyComponent {}
