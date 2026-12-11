"""
tests/test_states.py - Tests for deterministic Indian state and UT resolution.
"""

from app.data.states import STATES_AND_UTS, resolve_state


def test_states_and_uts_count():
    assert len(STATES_AND_UTS) == 36
    states = [s for s in STATES_AND_UTS if s["type"] == "state"]
    uts = [s for s in STATES_AND_UTS if s["type"] == "union_territory"]
    assert len(states) == 28
    assert len(uts) == 8


def test_resolve_state_by_english_state_name():
    assert resolve_state("Chief Minister of Odisha announces new policy") == "Odisha"
    assert resolve_state("Election updates from Rajasthan today") == "Rajasthan"
    assert resolve_state("New metro lines planned for Tamil Nadu") == "Tamil Nadu"


def test_resolve_state_by_hindi_name():
    assert resolve_state("उत्तर प्रदेश में विकास कार्यों की समीक्षा") == "Uttar Pradesh"
    assert resolve_state("बिहार में बाढ़ का अलर्ट जारी किया गया") == "Bihar"
    assert resolve_state("मध्य प्रदेश के किसानों के लिए नई योजना") == "Madhya Pradesh"


def test_resolve_state_by_city_match():
    assert resolve_state("Tech summit takes place in Bengaluru this weekend") == "Karnataka"
    assert resolve_state("Traffic curbs imposed across Pune for festival") == "Maharashtra"
    assert resolve_state("Cleanliness drive launched in Indore") == "Madhya Pradesh"
    assert resolve_state("Heavy rain in Bhubaneswar disrupts daily life") == "Odisha"
    assert resolve_state("Ganga aarti in Varanasi draws huge crowds") == "Uttar Pradesh"


def test_resolve_state_ambiguous_returns_none():
    # Multiple states in the same headline
    assert resolve_state("Water sharing dispute between Punjab and Haryana escalates") is None
    assert resolve_state("Border talks held between Assam and Meghalaya") is None

    # Ambiguous city matching multiple states (e.g. Bilaspur is in HP and Chhattisgarh)
    assert resolve_state("Road development project begins in Bilaspur") is None


def test_resolve_state_no_match_returns_none():
    assert resolve_state("") is None
    assert resolve_state(None) is None
    assert resolve_state("Global oil prices stabilize amid international diplomatic talks") is None
    assert resolve_state("NASA spacecraft completes lunar flyby") is None

