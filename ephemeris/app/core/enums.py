"""Rashi, graha, nakshatra and panchang names (English key + Hindi)."""
RASHI = [("mesha", "Aries", "मेष"), ("vrishabha", "Taurus", "वृषभ"), ("mithuna", "Gemini", "मिथुन"),
         ("karka", "Cancer", "कर्क"), ("simha", "Leo", "सिंह"), ("kanya", "Virgo", "कन्या"),
         ("tula", "Libra", "तुला"), ("vrishchika", "Scorpio", "वृश्चिक"), ("dhanu", "Sagittarius", "धनु"),
         ("makara", "Capricorn", "मकर"), ("kumbha", "Aquarius", "कुम्भ"), ("meena", "Pisces", "मीन")]

GRAHA = {"sun": ("Surya", "सूर्य"), "moon": ("Chandra", "चन्द्र"), "mars": ("Mangal", "मंगल"),
         "mercury": ("Budh", "बुध"), "jupiter": ("Guru", "गुरु"), "venus": ("Shukra", "शुक्र"),
         "saturn": ("Shani", "शनि"), "rahu": ("Rahu", "राहु"), "ketu": ("Ketu", "केतु")}

NAKSHATRA = [("Ashwini", "अश्विनी"), ("Bharani", "भरणी"), ("Krittika", "कृत्तिका"), ("Rohini", "रोहिणी"),
             ("Mrigashira", "मृगशिरा"), ("Ardra", "आर्द्रा"), ("Punarvasu", "पुनर्वसु"), ("Pushya", "पुष्य"),
             ("Ashlesha", "आश्लेषा"), ("Magha", "मघा"), ("Purva Phalguni", "पूर्वा फाल्गुनी"),
             ("Uttara Phalguni", "उत्तरा फाल्गुनी"), ("Hasta", "हस्त"), ("Chitra", "चित्रा"), ("Swati", "स्वाति"),
             ("Vishakha", "विशाखा"), ("Anuradha", "अनुराधा"), ("Jyeshtha", "ज्येष्ठा"), ("Mula", "मूल"),
             ("Purva Ashadha", "पूर्वाषाढ़ा"), ("Uttara Ashadha", "उत्तराषाढ़ा"), ("Shravana", "श्रवण"),
             ("Dhanishtha", "धनिष्ठा"), ("Shatabhisha", "शतभिषा"), ("Purva Bhadrapada", "पूर्व भाद्रपद"),
             ("Uttara Bhadrapada", "उत्तर भाद्रपद"), ("Revati", "रेवती")]

TITHI = ["Pratipada", "Dwitiya", "Tritiya", "Chaturthi", "Panchami", "Shashthi", "Saptami", "Ashtami",
         "Navami", "Dashami", "Ekadashi", "Dwadashi", "Trayodashi", "Chaturdashi"]
YOGA = ["Vishkambha", "Priti", "Ayushman", "Saubhagya", "Shobhana", "Atiganda", "Sukarma", "Dhriti", "Shula",
        "Ganda", "Vriddhi", "Dhruva", "Vyaghata", "Harshana", "Vajra", "Siddhi", "Vyatipata", "Variyana",
        "Parigha", "Shiva", "Siddha", "Sadhya", "Shubha", "Shukla", "Brahma", "Indra", "Vaidhriti"]
KARANA_MOVABLE = ["Bava", "Balava", "Kaulava", "Taitila", "Gara", "Vanija", "Vishti"]
VARA = [("Somavara", "सोमवार"), ("Mangalavara", "मंगलवार"), ("Budhavara", "बुधवार"), ("Guruvara", "गुरुवार"),
        ("Shukravara", "शुक्रवार"), ("Shanivara", "शनिवार"), ("Ravivara", "रविवार")]  # Monday first


def rashi(i: int) -> dict:
    key, en, hi = RASHI[i % 12]
    return {"index": i % 12, "key": key, "name_en": en, "name_hi": hi}


def nakshatra(i: int) -> dict:
    en, hi = NAKSHATRA[i % 27]
    return {"index": i % 27, "name_en": en, "name_hi": hi}
