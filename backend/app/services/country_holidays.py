"""
Built-in public-holiday catalogues by country code.

Each entry: (month, day, name, recurring)
Only the most widely observed *national* public holidays are included.
Managers can always delete / tweak individual entries after import.
"""

COUNTRY_HOLIDAYS: dict[str, tuple[str, list[tuple[int, int, str, bool]]]] = {
    "US": ("United States", [
        (1, 1, "New Year's Day", True),
        (1, 20, "Martin Luther King Jr. Day", False),  # 3rd Mon — approx
        (2, 17, "Presidents' Day", False),
        (5, 26, "Memorial Day", False),
        (6, 19, "Juneteenth", True),
        (7, 4, "Independence Day", True),
        (9, 1, "Labor Day", False),
        (10, 13, "Columbus Day", False),
        (11, 11, "Veterans Day", True),
        (11, 27, "Thanksgiving Day", False),
        (12, 25, "Christmas Day", True),
    ]),
    "CA": ("Canada", [
        (1, 1, "New Year's Day", True),
        (2, 17, "Family Day", False),
        (3, 29, "Good Friday", False),
        (5, 19, "Victoria Day", False),
        (7, 1, "Canada Day", True),
        (8, 4, "Civic Holiday", False),
        (9, 1, "Labour Day", False),
        (10, 13, "Thanksgiving", False),
        (11, 11, "Remembrance Day", True),
        (12, 25, "Christmas Day", True),
        (12, 26, "Boxing Day", True),
    ]),
    "GB": ("United Kingdom", [
        (1, 1, "New Year's Day", True),
        (4, 18, "Good Friday", False),
        (4, 21, "Easter Monday", False),
        (5, 5, "Early May Bank Holiday", False),
        (5, 26, "Spring Bank Holiday", False),
        (8, 25, "Summer Bank Holiday", False),
        (12, 25, "Christmas Day", True),
        (12, 26, "Boxing Day", True),
    ]),
    "AU": ("Australia", [
        (1, 1, "New Year's Day", True),
        (1, 26, "Australia Day", True),
        (4, 18, "Good Friday", False),
        (4, 21, "Easter Monday", False),
        (4, 25, "Anzac Day", True),
        (6, 9, "Queen's Birthday", False),
        (12, 25, "Christmas Day", True),
        (12, 26, "Boxing Day", True),
    ]),
    "DE": ("Germany", [
        (1, 1, "Neujahrstag", True),
        (4, 18, "Karfreitag", False),
        (4, 21, "Ostermontag", False),
        (5, 1, "Tag der Arbeit", True),
        (5, 29, "Christi Himmelfahrt", False),
        (6, 9, "Pfingstmontag", False),
        (10, 3, "Tag der Deutschen Einheit", True),
        (12, 25, "1. Weihnachtstag", True),
        (12, 26, "2. Weihnachtstag", True),
    ]),
    "FR": ("France", [
        (1, 1, "Jour de l'an", True),
        (4, 21, "Lundi de Pâques", False),
        (5, 1, "Fête du Travail", True),
        (5, 8, "Victoire 1945", True),
        (5, 29, "Ascension", False),
        (6, 9, "Lundi de Pentecôte", False),
        (7, 14, "Fête Nationale", True),
        (8, 15, "Assomption", True),
        (11, 1, "Toussaint", True),
        (11, 11, "Armistice", True),
        (12, 25, "Noël", True),
    ]),
    "IN": ("India", [
        (1, 1, "New Year's Day", True),
        (1, 26, "Republic Day", True),
        (3, 14, "Holi", False),
        (4, 14, "Dr. Ambedkar Jayanti", True),
        (5, 1, "May Day", True),
        (8, 15, "Independence Day", True),
        (10, 2, "Gandhi Jayanti", True),
        (10, 12, "Dussehra", False),
        (11, 1, "Diwali", False),
        (12, 25, "Christmas Day", True),
    ]),
    "MX": ("Mexico", [
        (1, 1, "Año Nuevo", True),
        (2, 3, "Día de la Constitución", False),
        (3, 17, "Natalicio de Benito Juárez", False),
        (5, 1, "Día del Trabajo", True),
        (9, 16, "Día de la Independencia", True),
        (11, 17, "Revolución Mexicana", False),
        (12, 25, "Navidad", True),
    ]),
    "BR": ("Brazil", [
        (1, 1, "Ano Novo", True),
        (4, 18, "Sexta-feira Santa", False),
        (4, 21, "Tiradentes", True),
        (5, 1, "Dia do Trabalhador", True),
        (9, 7, "Independência do Brasil", True),
        (10, 12, "Nossa Sra. Aparecida", True),
        (11, 2, "Finados", True),
        (11, 15, "Proclamação da República", True),
        (12, 25, "Natal", True),
    ]),
    "JP": ("Japan", [
        (1, 1, "元日 (New Year's Day)", True),
        (1, 13, "成人の日 (Coming of Age Day)", False),
        (2, 11, "建国記念の日 (National Foundation Day)", True),
        (2, 23, "天皇誕生日 (Emperor's Birthday)", True),
        (3, 20, "春分の日 (Vernal Equinox Day)", True),
        (4, 29, "昭和の日 (Shōwa Day)", True),
        (5, 3, "憲法記念日 (Constitution Day)", True),
        (5, 4, "みどりの日 (Greenery Day)", True),
        (5, 5, "こどもの日 (Children's Day)", True),
        (7, 21, "海の日 (Marine Day)", False),
        (8, 11, "山の日 (Mountain Day)", True),
        (9, 15, "敬老の日 (Respect for the Aged Day)", False),
        (9, 23, "秋分の日 (Autumnal Equinox Day)", True),
        (10, 13, "スポーツの日 (Sports Day)", False),
        (11, 3, "文化の日 (Culture Day)", True),
        (11, 23, "勤労感謝の日 (Labour Thanksgiving Day)", True),
    ]),
    "NZ": ("New Zealand", [
        (1, 1, "New Year's Day", True),
        (1, 2, "Day after New Year's", True),
        (2, 6, "Waitangi Day", True),
        (4, 18, "Good Friday", False),
        (4, 21, "Easter Monday", False),
        (4, 25, "ANZAC Day", True),
        (6, 2, "Queen's Birthday", False),
        (6, 20, "Matariki", False),
        (10, 27, "Labour Day", False),
        (12, 25, "Christmas Day", True),
        (12, 26, "Boxing Day", True),
    ]),
    "IE": ("Ireland", [
        (1, 1, "New Year's Day", True),
        (2, 3, "St Brigid's Day", False),
        (3, 17, "St Patrick's Day", True),
        (4, 21, "Easter Monday", False),
        (5, 5, "May Bank Holiday", False),
        (6, 2, "June Bank Holiday", False),
        (8, 4, "August Bank Holiday", False),
        (10, 27, "October Bank Holiday", False),
        (12, 25, "Christmas Day", True),
        (12, 26, "St Stephen's Day", True),
    ]),
    "PH": ("Philippines", [
        (1, 1, "New Year's Day", True),
        (4, 9, "Araw ng Kagitingan", True),
        (4, 17, "Maundy Thursday", False),
        (4, 18, "Good Friday", False),
        (5, 1, "Labor Day", True),
        (6, 12, "Independence Day", True),
        (8, 25, "National Heroes Day", False),
        (11, 1, "All Saints' Day", True),
        (11, 30, "Bonifacio Day", True),
        (12, 25, "Christmas Day", True),
        (12, 30, "Rizal Day", True),
    ]),
    "SG": ("Singapore", [
        (1, 1, "New Year's Day", True),
        (5, 1, "Labour Day", True),
        (8, 9, "National Day", True),
        (12, 25, "Christmas Day", True),
    ]),
    "ZA": ("South Africa", [
        (1, 1, "New Year's Day", True),
        (3, 21, "Human Rights Day", True),
        (4, 18, "Good Friday", False),
        (4, 21, "Family Day", False),
        (4, 27, "Freedom Day", True),
        (5, 1, "Workers' Day", True),
        (6, 16, "Youth Day", True),
        (8, 9, "National Women's Day", True),
        (9, 24, "Heritage Day", True),
        (12, 16, "Day of Reconciliation", True),
        (12, 25, "Christmas Day", True),
        (12, 26, "Day of Goodwill", True),
    ]),
    "IT": ("Italy", [
        (1, 1, "Capodanno", True),
        (1, 6, "Epifania", True),
        (4, 21, "Lunedì dell'Angelo", False),
        (4, 25, "Festa della Liberazione", True),
        (5, 1, "Festa dei Lavoratori", True),
        (6, 2, "Festa della Repubblica", True),
        (8, 15, "Ferragosto", True),
        (11, 1, "Ognissanti", True),
        (12, 8, "Immacolata Concezione", True),
        (12, 25, "Natale", True),
        (12, 26, "Santo Stefano", True),
    ]),
    "ES": ("Spain", [
        (1, 1, "Año Nuevo", True),
        (1, 6, "Epifanía del Señor", True),
        (4, 18, "Viernes Santo", False),
        (5, 1, "Día del Trabajador", True),
        (8, 15, "Asunción de la Virgen", True),
        (10, 12, "Fiesta Nacional de España", True),
        (11, 1, "Todos los Santos", True),
        (12, 6, "Día de la Constitución", True),
        (12, 8, "Inmaculada Concepción", True),
        (12, 25, "Navidad", True),
    ]),
    "KR": ("South Korea", [
        (1, 1, "New Year's Day", True),
        (3, 1, "Independence Movement Day", True),
        (5, 5, "Children's Day", True),
        (6, 6, "Memorial Day", True),
        (8, 15, "Liberation Day", True),
        (10, 3, "National Foundation Day", True),
        (10, 9, "Hangul Day", True),
        (12, 25, "Christmas Day", True),
    ]),
}


def get_country_list() -> list[dict]:
    """Return [{code, name, count}] sorted by name."""
    return sorted(
        [{"code": code, "name": label, "count": len(days)} for code, (label, days) in COUNTRY_HOLIDAYS.items()],
        key=lambda x: x["name"],
    )


def get_holidays_for_country(code: str, year: int) -> list[dict]:
    """Return holidays for a country adjusted to the given year."""
    entry = COUNTRY_HOLIDAYS.get(code.upper())
    if not entry:
        return []
    _, days = entry
    from datetime import date as _date

    result = []
    for month, day, name, recurring in days:
        try:
            d = _date(year, month, day)
        except ValueError:
            continue
        result.append({
            "name": name,
            "date": d.isoformat(),
            "recurring": recurring,
        })
    return result
