"""Publish the verified date, Ang and heading of the day's SGPC Hukamnama."""
import json
import re
from datetime import date, datetime
from html import unescape
from pathlib import Path
from urllib.request import Request, urlopen
from zoneinfo import ZoneInfo

SOURCE = 'https://sgpc.net/hukamnama/'
MONTHS = 'ਜਨਵਰੀ ਫਰਵਰੀ ਮਾਰਚ ਅਪ੍ਰੈਲ ਮਈ ਜੂਨ ਜੁਲਾਈ ਅਗਸਤ ਸਤੰਬਰ ਅਕਤੂਬਰ ਨਵੰਬਰ ਦਸੰਬਰ'.split()
DIGITS = str.maketrans('੦੧੨੩੪੫੬੭੮੯', '0123456789')
DESTINATION = Path(__file__).resolve().parents[1] / 'data' / 'hukamnama.json'


def parse(source_html):
    for ticker in re.findall(r'<marquee\b[^>]*>(.*?)</marquee>', source_html, flags=re.I | re.S):
        marker = re.search(r'<img\b[^>]*arrow-right[^>]*>', ticker, flags=re.I)
        if not marker or 'ਮੁੱਖਵਾਕ' not in ticker[:marker.start()]:
            continue
        excerpt = unescape(re.sub(r'<[^>]*>', ' ', ticker[marker.end():]))
        text = ' '.join(excerpt.split())
        match = re.search(
            r'(\d{1,2})\s+(' + '|'.join(MONTHS) + r'),?\s+(\d{4})\s*\(ਅੰਗ\s*[:：]?\s*(\d{1,4})\s*\)',
            text.translate(DIGITS),
        )
        heading = re.split(r'ੴ|॥', next(iter(excerpt.strip().splitlines()), ''), maxsplit=1)[0].strip()
        if not match:
            continue
        day, month, year, ang = match.groups()
        ang = int(ang)
        if not 1 <= ang <= 1430:
            continue
        return {
            'date': date(int(year), MONTHS.index(month) + 1, int(day)).isoformat(),
            'ang': ang,
            'heading': heading if len(heading.split()) <= 8 and re.search(r'[\u0a00-\u0a7f]', heading) else '',
            'source': SOURCE,
        }
    raise ValueError('SGPC page did not contain a recognizable Hukamnama heading, date and Ang')


def heading_key(text):
    # SGPC's ticker parser omits the final double danda; BaniDB may retain it.
    # Preserve every Gurmukhi character and any punctuation inside the heading.
    compact = ''.join(text.split())
    return re.sub(r'(?<!॥)॥$', '', compact)


def get_lines(payload, entry):
    day = date.fromisoformat(entry['date'])
    gregorian = payload['date']['gregorian']
    if (gregorian['year'], gregorian['month'], gregorian['date']) != (day.year, day.month, day.day):
        raise ValueError('BaniDB and SGPC dates differ')
    shabads = payload['shabads']
    if not shabads or shabads[0]['shabadInfo']['pageNo'] != entry['ang']:
        raise ValueError('BaniDB and SGPC starting Ang differ')
    lines = [verse['verse']['unicode'] for shabad in shabads for verse in shabad['verses']]
    if not lines or len(lines) > 200 or any(not re.search(r'[\u0a00-\u0a7f]', line) for line in lines):
        raise ValueError('BaniDB returned invalid Gurmukhi lines')
    heading = heading_key(entry['heading'])
    if not heading or not any(heading == heading_key(line) for line in lines[:3]):
        raise ValueError('BaniDB and SGPC opening headings differ')
    return lines


def main():
    request = Request(SOURCE, headers={'User-Agent': 'PrimezNews/1.0', 'Cache-Control': 'no-cache'})
    with urlopen(request, timeout=25) as response:
        entry = parse(response.read().decode('utf-8'))
    today = datetime.now(ZoneInfo('Asia/Kolkata')).date().isoformat()
    if entry['date'] != today:
        print(f"SGPC shows {entry['date']}; waiting for Amritsar date {today}.")
        return
    previous = json.loads(DESTINATION.read_text(encoding='utf-8')) if DESTINATION.exists() else {}
    path = date.fromisoformat(today).strftime('%Y/%m/%d')
    with urlopen(f'https://api.banidb.com/v2/hukamnamas/{path}', timeout=25) as response:
        entry['lines'] = get_lines(json.load(response), entry)
    if previous.get('date') == today and previous.get('lines') == entry['lines']:
        for field in ('meanings', 'punjabi_meanings'):
            if field in previous:
                entry[field] = previous[field]
    DESTINATION.write_text(json.dumps(entry, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
    print(f"Verified SGPC Hukamnama for {today}, Ang {entry['ang']}.")


if __name__ == '__main__':
    main()
