"""Notification text in Hindi and English, and the WhatsApp template parameters. Numbers first; no promises.

This is the one place for notification copy. WhatsApp templates are named tolofy_<kind> in Meta Business
Manager and must be approved there with the same wording; WHATSAPP_PARAMS gives the order of the {{1}}, {{2}}…
placeholders for each. i18n-review: Hindi copy.
"""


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
    "pickup_assigned": {
        "en": ("Collector assigned", "{collector} will collect your scrap on {date}, between {window}. Open Tolofy to see their verified profile."),
        "hi": ("कलेक्टर तय हुआ", "{collector} {date} को {window} के बीच आपका कबाड़ लेने आएँगे। उनकी जाँची हुई प्रोफ़ाइल Tolofy में देखें।"),
    },
    "pickup_reminder": {
        "en": ("Pickup soon", "{collector} is due today between {window}. Keep your scrap ready and your 4-digit code handy."),
        "hi": ("पिकअप जल्द", "{collector} आज {window} के बीच आएँगे। कबाड़ तैयार रखें और 4 अंकों का कोड पास रखें।"),
    },
    "pickup_reassigned": {
        "en": ("New collector", "Your pickup now goes to {collector} on {date}, between {window}."),
        "hi": ("नया कलेक्टर", "अब आपका पिकअप {collector} करेंगे, {date} को {window} के बीच।"),
    },
    "pickup_no_show": {
        "en": ("Collector did not come", "Sorry, your collector did not come. We are finding another one and will tell you the new time."),
        "hi": ("कलेक्टर नहीं आए", "माफ़ कीजिए, आपके कलेक्टर नहीं आए। हम दूसरा कलेक्टर ढूँढ रहे हैं और नया समय बताएँगे।"),
    },
    "waitlist_slot_open": {
        "en": ("A slot opened", "A pickup slot is free on {date}, between {window}. Open Tolofy to take it."),
        "hi": ("स्लॉट खाली हुआ", "{date} को {window} के बीच पिकअप स्लॉट खाली है। लेने के लिए Tolofy खोलें।"),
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


# Order of the WhatsApp template placeholders ({{1}}, {{2}}, …) for each kind.
WHATSAPP_PARAMS: dict[str, tuple[str, ...]] = {
    "pool_invitation": ("organiser", "kg", "rate"),
    "requirement_expiring": (),
    "dispute_raised": ("counterparty", "subject"),
    "dues_reminder": ("count", "due"),
    "pickup_update": ("state",),
    "offer_accepted": ("buyer", "kg", "rate"),
    "subscription_renewal": (),
    "pickup_assigned": ("collector", "date", "window"),
    "pickup_reminder": ("collector", "window"),
    "pickup_reassigned": ("collector", "date", "window"),
    "pickup_no_show": (),
    "waitlist_slot_open": ("date", "window"),
}

PICKUP_STATE_LABELS: dict[str, dict[str, str]] = {
    "en": {"requested": "finding a collector", "assigned": "collector assigned", "confirmed": "confirmed by the collector",
           "en_route": "collector on the way", "weighed": "weighed, please check", "completed": "completed",
           "no_show": "collector did not come", "cancelled": "cancelled", "disputed": "under review"},
    "hi": {"requested": "कलेक्टर ढूँढ रहे हैं", "assigned": "कलेक्टर तय", "confirmed": "कलेक्टर ने पक्का किया",
           "en_route": "कलेक्टर रास्ते में", "weighed": "तौल हो गई, जाँच लें", "completed": "पूरा हुआ",
           "no_show": "कलेक्टर नहीं आए", "cancelled": "रद्द", "disputed": "जाँच में"},
}


def _values(params: dict, lang: str) -> dict:
    values = {k: ("" if v is None else v) for k, v in params.items()}
    values.setdefault("counterparty", "Someone" if lang == "en" else "किसी")
    values.setdefault("collector", "Your collector" if lang == "en" else "आपके कलेक्टर")
    if not values["collector"]:
        values["collector"] = "Your collector" if lang == "en" else "आपके कलेक्टर"
    values["rate"] = _rupees(params.get("rate_paise"))
    values["due"] = _rupees(params.get("due_paise"))
    if "state" in params:
        values["state"] = PICKUP_STATE_LABELS[lang].get(str(params["state"]), str(params["state"]))
    return values


def whatsapp_params(kind: str, params: dict, lang: str) -> list[str]:
    """Template parameters in placeholder order, formatted the same way as the push text."""
    lang = "en" if lang == "en" else "hi"
    values = _values(params, lang)
    return [str(values.get(k, "")) for k in WHATSAPP_PARAMS[kind]]


def render(kind: str, params: dict, lang: str) -> tuple[str, str]:
    lang = "en" if lang == "en" else "hi"
    title, body = TEMPLATES[kind][lang]
    values = _values(params, lang)

    class _Safe(dict):
        def __missing__(self, key: str) -> str:
            return ""

    return title, body.format_map(_Safe(values))
