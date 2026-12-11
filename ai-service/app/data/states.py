"""
app/data/states.py - Indian States and Union Territories metadata and deterministic resolution.

Contains all 28 states and 8 union territories with:
- English canonical name
- Hindi name
- 5 to 10 major cities
- Primary language codes

Provides resolve_state(text) which uses deterministic keyword/city matching.
Never uses an LLM to guess. Returns None if unrecognised or ambiguous.
"""

from __future__ import annotations

import re
from typing import Dict, List, Optional, Set, Tuple

STATES_AND_UTS: List[Dict[str, any]] = [
    # ---------------- 28 States ----------------
    {
        "name": "Andhra Pradesh",
        "hindi_name": "आंध्र प्रदेश",
        "type": "state",
        "languages": ["te"],
        "cities": [
            "Visakhapatnam", "Vijayawada", "Guntur", "Nellore", "Kurnool",
            "Tirupati", "Rajahmundry", "Kakinada", "Kadapa", "Anantapur"
        ],
    },
    {
        "name": "Arunachal Pradesh",
        "hindi_name": "अरुणाचल प्रदेश",
        "type": "state",
        "languages": ["en"],
        "cities": [
            "Itanagar", "Naharlagun", "Pasighat", "Namsai", "Tawang",
            "Ziro", "Tezu", "Bomdila"
        ],
    },
    {
        "name": "Assam",
        "hindi_name": "असम",
        "type": "state",
        "languages": ["as", "bn"],
        "cities": [
            "Guwahati", "Silchar", "Dibrugarh", "Jorhat", "Nagaon",
            "Tinsukia", "Tezpur", "Bongaigaon"
        ],
    },
    {
        "name": "Bihar",
        "hindi_name": "बिहार",
        "type": "state",
        "languages": ["hi", "bho", "mai"],
        "cities": [
            "Patna", "Gaya", "Bhagalpur", "Muzaffarpur", "Purnia",
            "Darbhanga", "Bihar Sharif", "Arrah", "Begusarai", "Katihar"
        ],
    },
    {
        "name": "Chhattisgarh",
        "hindi_name": "छत्तीसगढ़",
        "type": "state",
        "languages": ["hi"],
        "cities": [
            "Raipur", "Bhilai", "Bilaspur", "Korba", "Rajnandgaon",
            "Jagdalpur", "Durg", "Ambikapur", "Dhamtari"
        ],
    },
    {
        "name": "Goa",
        "hindi_name": "गोवा",
        "type": "state",
        "languages": ["kok", "en"],
        "cities": [
            "Panaji", "Margao", "Vasco da Gama", "Mapusa", "Ponda",
            "Bicholim", "Curchorem"
        ],
    },
    {
        "name": "Gujarat",
        "hindi_name": "गुजरात",
        "type": "state",
        "languages": ["gu"],
        "cities": [
            "Ahmedabad", "Surat", "Vadodara", "Rajkot", "Bhavnagar",
            "Jamnagar", "Gandhinagar", "Junagadh", "Anand", "Navsari"
        ],
    },
    {
        "name": "Haryana",
        "hindi_name": "हरियाणा",
        "type": "state",
        "languages": ["hi", "pa"],
        "cities": [
            "Faridabad", "Gurugram", "Panipat", "Ambala", "Yamunanagar",
            "Rohtak", "Hisar", "Karnal", "Sonipat", "Panchkula"
        ],
    },
    {
        "name": "Himachal Pradesh",
        "hindi_name": "हिमाचल प्रदेश",
        "type": "state",
        "languages": ["hi"],
        "cities": [
            "Shimla", "Dharamshala", "Solan", "Mandi", "Kullu",
            "Manali", "Baddi", "Bilaspur", "Hamirpur", "Una"
        ],
    },
    {
        "name": "Jharkhand",
        "hindi_name": "झारखंड",
        "type": "state",
        "languages": ["hi"],
        "cities": [
            "Ranchi", "Jamshedpur", "Dhanbad", "Bokaro", "Deoghar",
            "Hazaribagh", "Giridih", "Ramgarh", "Medininagar"
        ],
    },
    {
        "name": "Karnataka",
        "hindi_name": "कर्नाटक",
        "type": "state",
        "languages": ["kn"],
        "cities": [
            "Bengaluru", "Mysuru", "Hubballi", "Dharwad", "Mangaluru",
            "Belagavi", "Kalaburagi", "Davanagere", "Ballari", "Shivamogga"
        ],
    },
    {
        "name": "Kerala",
        "hindi_name": "केरल",
        "type": "state",
        "languages": ["ml"],
        "cities": [
            "Thiruvananthapuram", "Kochi", "Kozhikode", "Thrissur", "Kollam",
            "Palakkad", "Alappuzha", "Kannur", "Kottayam", "Malappuram"
        ],
    },
    {
        "name": "Madhya Pradesh",
        "hindi_name": "मध्य प्रदेश",
        "type": "state",
        "languages": ["hi"],
        "cities": [
            "Indore", "Bhopal", "Jabalpur", "Gwalior", "Ujjain",
            "Sagar", "Dewas", "Satna", "Ratlam", "Rewa"
        ],
    },
    {
        "name": "Maharashtra",
        "hindi_name": "महाराष्ट्र",
        "type": "state",
        "languages": ["mr"],
        "cities": [
            "Mumbai", "Pune", "Nagpur", "Thane", "Nashik",
            "Aurangabad", "Solapur", "Amravati", "Kolhapur", "Navi Mumbai"
        ],
    },
    {
        "name": "Manipur",
        "hindi_name": "मणिपुर",
        "type": "state",
        "languages": ["mni"],
        "cities": [
            "Imphal", "Churachandpur", "Thoubal", "Bishnupur", "Kakching",
            "Ukhrul", "Senapati"
        ],
    },
    {
        "name": "Meghalaya",
        "hindi_name": "मेघालय",
        "type": "state",
        "languages": ["en"],
        "cities": [
            "Shillong", "Tura", "Jowai", "Nongstoin", "Williamnagar",
            "Baghmara", "Cherrapunji"
        ],
    },
    {
        "name": "Mizoram",
        "hindi_name": "मिजोरम",
        "type": "state",
        "languages": ["lus", "en"],
        "cities": [
            "Aizawl", "Lunglei", "Saiha", "Champhai", "Kolasib",
            "Serchhip", "Lawngtlai"
        ],
    },
    {
        "name": "Nagaland",
        "hindi_name": "नागालैंड",
        "type": "state",
        "languages": ["en"],
        "cities": [
            "Kohima", "Dimapur", "Mokokchung", "Tuensang", "Wokha",
            "Zunheboto", "Mon"
        ],
    },
    {
        "name": "Odisha",
        "hindi_name": "ओडिशा",
        "type": "state",
        "languages": ["or"],
        "cities": [
            "Bhubaneswar", "Cuttack", "Rourkela", "Berhampur", "Sambalpur",
            "Puri", "Balasore", "Bhadrak", "Baripada", "Jharsuguda"
        ],
    },
    {
        "name": "Punjab",
        "hindi_name": "पंजाब",
        "type": "state",
        "languages": ["pa"],
        "cities": [
            "Ludhiana", "Amritsar", "Jalandhar", "Patiala", "Bathinda",
            "Mohali", "Hoshiarpur", "Pathankot", "Moga", "Abohar"
        ],
    },
    {
        "name": "Rajasthan",
        "hindi_name": "राजस्थान",
        "type": "state",
        "languages": ["hi"],
        "cities": [
            "Jaipur", "Jodhpur", "Kota", "Bikaner", "Ajmer",
            "Udaipur", "Bhilwara", "Alwar", "Sikar", "Bharatpur"
        ],
    },
    {
        "name": "Sikkim",
        "hindi_name": "सिक्किम",
        "type": "state",
        "languages": ["ne", "en"],
        "cities": [
            "Gangtok", "Namchi", "Geyzing", "Mangan", "Rangpo",
            "Jorethang", "Singtam"
        ],
    },
    {
        "name": "Tamil Nadu",
        "hindi_name": "तमिलनाडु",
        "type": "state",
        "languages": ["ta"],
        "cities": [
            "Chennai", "Coimbatore", "Madurai", "Tiruchirappalli", "Salem",
            "Tiruppur", "Erode", "Tirunelveli", "Vellore", "Thoothukudi"
        ],
    },
    {
        "name": "Telangana",
        "hindi_name": "तेलंगाना",
        "type": "state",
        "languages": ["te", "ur"],
        "cities": [
            "Hyderabad", "Warangal", "Nizamabad", "Karimnagar", "Khammam",
            "Ramagundam", "Mahbubnagar", "Nalgonda", "Adilabad", "Suryapet"
        ],
    },
    {
        "name": "Tripura",
        "hindi_name": "त्रिपुरा",
        "type": "state",
        "languages": ["bn", "en"],
        "cities": [
            "Agartala", "Dharmanagar", "Udaipur", "Kailashahar", "Belonia",
            "Khowai", "Teliamura"
        ],
    },
    {
        "name": "Uttar Pradesh",
        "hindi_name": "उत्तर प्रदेश",
        "type": "state",
        "languages": ["hi", "ur"],
        "cities": [
            "Lucknow", "Kanpur", "Varanasi", "Agra", "Prayagraj",
            "Noida", "Greater Noida", "Ghaziabad", "Meerut", "Bareilly",
            "Aligarh", "Gorakhpur", "Mathura", "Ayodhya"
        ],
    },
    {
        "name": "Uttarakhand",
        "hindi_name": "उत्तराखंड",
        "type": "state",
        "languages": ["hi"],
        "cities": [
            "Dehradun", "Haridwar", "Roorkee", "Haldwani", "Rudrapur",
            "Kashipur", "Rishikesh", "Nainital", "Pithoragarh"
        ],
    },
    {
        "name": "West Bengal",
        "hindi_name": "पश्चिम बंगाल",
        "type": "state",
        "languages": ["bn", "en"],
        "cities": [
            "Kolkata", "Howrah", "Asansol", "Siliguri", "Durgapur",
            "Bardhaman", "Malda", "Kharagpur", "Darjeeling", "Haldia"
        ],
    },

    # ---------------- 8 Union Territories ----------------
    {
        "name": "Andaman and Nicobar Islands",
        "hindi_name": "अंडमान और निकोबार",
        "type": "union_territory",
        "languages": ["en", "hi"],
        "cities": [
            "Port Blair", "Diglipur", "Mayabunder", "Garacharma", "Bambooflat"
        ],
    },
    {
        "name": "Chandigarh",
        "hindi_name": "चंडीगढ़",
        "type": "union_territory",
        "languages": ["pa", "hi", "en"],
        "cities": ["Chandigarh"],
    },
    {
        "name": "Dadra and Nagar Haveli and Daman and Diu",
        "hindi_name": "दादरा और नगर हवेली और दमन और दीव",
        "type": "union_territory",
        "languages": ["gu", "hi"],
        "cities": ["Daman", "Diu", "Silvassa"],
    },
    {
        "name": "Delhi",
        "hindi_name": "दिल्ली",
        "type": "union_territory",
        "languages": ["hi", "en"],
        "cities": [
            "New Delhi", "Delhi", "Dwarka", "Rohini", "Saket",
            "Connaught Place", "Karol Bagh", "Lajpat Nagar"
        ],
    },
    {
        "name": "Jammu and Kashmir",
        "hindi_name": "जम्मू और कश्मीर",
        "type": "union_territory",
        "languages": ["ur", "ks", "dog", "hi"],
        "cities": [
            "Srinagar", "Jammu", "Anantnag", "Baramulla", "Udhampur",
            "Kathua", "Sopore"
        ],
    },
    {
        "name": "Ladakh",
        "hindi_name": "लद्दाख",
        "type": "union_territory",
        "languages": ["en", "hi"],
        "cities": ["Leh", "Kargil", "Diskit"],
    },
    {
        "name": "Lakshadweep",
        "hindi_name": "लक्षद्वीप",
        "type": "union_territory",
        "languages": ["ml", "en"],
        "cities": ["Kavaratti", "Agatti", "Andrott", "Minicoy", "Amini"],
    },
    {
        "name": "Puducherry",
        "hindi_name": "पुदुचेरी",
        "type": "union_territory",
        "languages": ["ta", "fr", "en"],
        "cities": ["Puducherry", "Karaikal", "Mahe", "Yanam"],
    },
]

# Cities that appear in multiple states or UTs (ambiguous on their own unless qualified)
# e.g., Bilaspur (HP vs Chhattisgarh), Hamirpur (HP vs UP)
_CITY_TO_STATES: Dict[str, Set[str]] = {}
for _item in STATES_AND_UTS:
    _st_name = _item["name"]
    for _city in _item["cities"]:
        _norm_city = _city.lower()
        if _norm_city not in _CITY_TO_STATES:
            _CITY_TO_STATES[_norm_city] = set()
        _CITY_TO_STATES[_norm_city].add(_st_name)


def resolve_state(text: Optional[str]) -> Optional[str]:
    """
    Deterministic matching for an Indian State or Union Territory from text.
    Matches English state names, Hindi state names, and unique cities.
    Returns:
        - The canonical English state/UT name if uniquely identified.
        - None if nothing matches or if the text is ambiguous (mentions multiple states or an ambiguous city).
    Never uses an LLM.
    """
    if not text or not isinstance(text, str):
        return None

    cleaned_text = text.strip()
    if not cleaned_text:
        return None

    matched_states: Set[str] = set()

    # 1. Match State/UT full names (English & Hindi)
    for item in STATES_AND_UTS:
        st_name = item["name"]
        hi_name = item["hindi_name"]

        # English state name with word boundaries
        pattern = r"\b" + re.escape(st_name) + r"\b"
        if re.search(pattern, cleaned_text, re.IGNORECASE):
            matched_states.add(st_name)

        # Hindi state name
        if hi_name in cleaned_text:
            matched_states.add(st_name)

    # 2. Match city names
    # Sort cities by length descending so multi-word cities match first
    sorted_cities = sorted(_CITY_TO_STATES.keys(), key=lambda c: len(c), reverse=True)
    for city_lower in sorted_cities:
        pattern = r"\b" + re.escape(city_lower) + r"\b"
        if re.search(pattern, cleaned_text, re.IGNORECASE):
            candidates = _CITY_TO_STATES[city_lower]
            if len(candidates) == 1:
                matched_states.add(next(iter(candidates)))
            else:
                # Ambiguous city (e.g. Bilaspur in HP and CG)
                # If neither or both states are in matched_states, this introduces ambiguity
                matching_in_candidates = matched_states.intersection(candidates)
                if not matching_in_candidates:
                    # Ambiguous city found without explicit state qualification
                    matched_states.update(candidates)

    # 3. Deterministic ambiguity check
    if len(matched_states) == 1:
        return next(iter(matched_states))

    # None if 0 matches, or None if > 1 matches (ambiguous)
    return None

