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


def main():
    request = Request(SOURCE, headers={'User-Agent': 'PrimezNews/1.0', 'Cache-Control': 'no-cache'})
    with urlopen(request, timeout=25) as response:
        entry = parse(response.read().decode('utf-8'))
    today = datetime.now(ZoneInfo('Asia/Kolkata')).date().isoformat()
    if entry['date'] != today:
        print(f"SGPC shows {entry['date']}; waiting for Amritsar date {today}.")
        return
    DESTINATION.write_text(json.dumps(entry, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
    print(f"Verified SGPC Hukamnama for {today}, Ang {entry['ang']}.")


if __name__ == '__main__':
    main()
