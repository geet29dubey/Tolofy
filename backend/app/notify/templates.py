"""Notification text in Hindi and English. Numbers first; no promises. i18n-review: Hindi copy."""


def _rupees(paise: object) -> str:
    try:
        v = int(paise) / 100  # type: ignore[arg-type]
    except (TypeError, ValueError):
        return ""
    s = f"{v:,.0f}" if v == int(v) else f"{v:,.2f}"
    return "₹" + s


TEMPLATES: dict[str, dict[str, tuple[str, str]]] = {
    "pool_invitation": {
        "en": ("Pool invitation", "{organiser} invites you to a load: {kg} kg at {rate}/kg. Join only if it suits you."),
        "hi": ("पूल का न्योता", "{organiser} ने लोड में बुलाया: {kg} किलो, {rate}/किलो। ठीक लगे तभी जुड़ें।"),
    },
    "requirement_expiring": {
        "en": ("Requirement closing soon", "Your buyer requirement closes within a day. Reconfirm to keep it open."),
        "hi": ("ज़रूरत जल्द बंद होगी", "आपकी खरीद की ज़रूरत एक दिन में बंद हो जाएगी। खुली रखने के लिए दोबारा पक्का करें।"),
    },
    "dispute_raised": {
        "en": ("Issue raised", "{counterparty} raised an issue on a {subject}. Open Tolofy to answer."),
        "hi": ("सवाल उठाया गया", "{counterparty} ने {subject} पर सवाल उठाया है। जवाब देने के लिए Tolofy खोलें।"),
    },
    "dues_reminder": {
        "en": ("Overdue dues", "{count} overdue amounts to receive, {due} in total."),
        "hi": ("पुराना बकाया", "{count} पुरानी रकमें लेनी हैं, कुल {due}।"),
    },
    "pickup_update": {
        "en": ("Pickup update", "Your pickup is now: {state}."),
        "hi": ("पिकअप अपडेट", "आपका पिकअप अब: {state}।"),
    },
    "offer_accepted": {
        "en": ("Offer accepted", "{buyer} accepted your offer: {kg} kg at {rate}/kg. Open Tolofy for their number to fix collection."),
        "hi": ("ऑफ़र माना गया", "{buyer} ने आपका ऑफ़र माना: {kg} किलो, {rate}/किलो। उठाने का दिन तय करने के लिए Tolofy में उनका नंबर देखें।"),
    },
    "subscription_renewal": {
        "en": ("Plan ending soon", "Your Tolofy plan ends soon. Collector tools stay free either way."),
        "hi": ("प्लान खत्म होने वाला है", "आपका Tolofy प्लान जल्द खत्म होगा। कलेक्टर टूल वैसे भी मुफ़्त रहेंगे।"),
    },
}


def render(kind: str, params: dict, lang: str) -> tuple[str, str]:
    lang = "en" if lang == "en" else "hi"
    title, body = TEMPLATES[kind][lang]
    values = {k: ("" if v is None else v) for k, v in params.items()}
    values.setdefault("counterparty", "Someone" if lang == "en" else "किसी")
    values["rate"] = _rupees(params.get("rate_paise"))
    values["due"] = _rupees(params.get("due_paise"))

    class _Safe(dict):
        def __missing__(self, key: str) -> str:
            return ""

    return title, body.format_map(_Safe(values))
