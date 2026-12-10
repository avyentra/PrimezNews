"""Generate crawler-readable pages from the published editorial blog rows."""
import html
import json
import math
import re
import urllib.parse
import urllib.request
import xml.etree.ElementTree as ET
from pathlib import Path

import nh3

ROOT = Path(__file__).resolve().parents[1]
SITE = 'https://primeznews.com'
CATEGORIES = ('General', 'Business & Finance', 'Health & Beauty', 'Technology',
              'Insurance & Legal', 'Education', 'Lifestyle')
LANGUAGES = {'en': 'English', 'pa': 'ਪੰਜਾਬੀ', 'hi': 'हिन्दी'}
TAGS = set('p div br h2 h3 strong b em i u ul ol li blockquote table caption thead tbody tr th td a img figure figcaption span'.split())
SLUG = re.compile(r'[a-z0-9]+(?:-[a-z0-9]+)*\Z')
XMLNS = 'http://www.sitemaps.org/schemas/sitemap/0.9'
# Pages this script writes carry this marker. Pages under blogs/ without it were hand-built
# (e.g. a reviewed guide committed directly) and are never overwritten or deleted here.
GENERATOR = 'data-generator="editorial-blogs"'
LISTING_ASSETS = '<link rel="stylesheet" href="/assets/css/blog-management.css?v=public-layout-20261128">'
ARTICLE_ASSETS = ('<link rel="stylesheet" href="/assets/css/blog-detail.css?v=20261210a">'
                  '<script defer src="/assets/js/blog-detail.js?v=20261201a"></script>'
                  '<script defer src="/assets/js/article-views.js?v=20261203c"></script>')
TOC_LABEL = {'en': 'In this article', 'pa': 'ਇਸ ਲੇਖ ਵਿੱਚ', 'hi': 'इस लेख में'}
SOURCES_LABEL = {'en': 'Sources', 'pa': 'ਸਰੋਤ', 'hi': 'स्रोत'}
RELATED_LABEL = {'en': 'Related articles', 'pa': 'ਸਬੰਧਤ ਲੇਖ', 'hi': 'संबंधित लेख'}
MORE_LABEL = {'en': 'Explore more guides', 'pa': 'ਹੋਰ ਗਾਈਡਾਂ', 'hi': 'और गाइड'}
FIELDS = ('slug,title,summary,category,language,author,cover_url,cover_alt,cover_caption,'
          'body_html,seo_title,seo_description,canonical_url,social_image,sources,published_at,updated_at,status')
escape = html.escape


def https_url(value):
    try:
        parsed = urllib.parse.urlsplit(value)
        if parsed.scheme == 'https' and parsed.hostname and not parsed.username and not parsed.password:
            return value
    except ValueError:
        pass
    return ''


def sanitize(value):
    def filter_attribute(tag, attr, val):
        if attr in {'src', 'href'}:
            return https_url(val) or None
        if attr == 'align':
            return val if val in {'left', 'center', 'right'} else None
        return val

    return nh3.clean(value, tags=TAGS, attributes={
        '*': {'align'}, 'a': {'href'}, 'img': {'src', 'alt'}, 'th': {'scope'}
    }, attribute_filter=filter_attribute, url_schemes={'https'},
        set_tag_attribute_values={'img': {'loading': 'lazy', 'decoding': 'async'}})


def category_id(value):
    return re.sub(r'[^a-z]+', '-', value.lower()).strip('-')


def load_rows():
    config = (ROOT / 'assets/js/backend-config.js').read_text(encoding='utf-8')
    url = re.search(r"url: '(https://[a-z0-9-]+\.supabase\.co)'", config)[1]
    key = re.search(r"publicKey: '([^']+)'", config)[1]
    rows = []
    while True:
        query = urllib.parse.urlencode({'select': FIELDS, 'status': 'eq.published',
                                        'order': 'published_at.desc,id.asc', 'limit': 100,
                                        'offset': len(rows)})
        req = urllib.request.Request(f'{url}/rest/v1/editorial_blogs?{query}',
                                     headers={'apikey': key})
        with urllib.request.urlopen(req, timeout=30) as response:
            batch = json.load(response)
        rows.extend(batch)
        if len(batch) < 100:
            return rows


def blog_url(slug):
    return f'{SITE}/blogs/{slug}/'


def blog_card(url, title, summary, author, language, label, cover):
    image = (f'<span class="blog-card-cover"><img src="{escape(cover)}" alt="" '
             'width="800" height="450" loading="lazy" decoding="async"></span>') if cover else ''
    return (f'<a class="blog-card" lang="{language}" href="{escape(url)}">{image}'
            f'<span class="blog-card-copy"><h3>{escape(title)}</h3>'
            f'<span class="blog-card-summary">{escape(" ".join(summary.split()))}</span>'
            f'<small>{escape(author)} · {escape(label)}</small></span></a>')


def card(row):
    return blog_card(blog_url(row['slug']), row['title'], row['summary'], row['author'],
                     row['language'], LANGUAGES[row['language']], https_url(row['cover_url']))


def frame(root, language, title, description, canonical, content, image='', structured=None, assets=LISTING_ASSETS):
    original = (root / 'health-beauty.html').read_text(encoding='utf-8')
    pre = original[original.index('<body'):original.index('<main')]
    post = original[original.index('</main>') + len('</main>'):]
    post = re.sub(r'<script\b[^>]*src="[^"]*googlesyndication[^"]*"[^>]*></script>', '', post)
    post = re.sub(r'<script\b[^>]*src="[^"]*topic-page[^"]*"[^>]*></script>', '', post)
    scripts_and_styles = ''.join(re.findall(r'<link\b[^>]+rel="stylesheet"[^>]*>', original[:original.index('</head>')]))
    frame_scripts = ''.join(re.findall(
        r'<script\b[^>]*src="assets/js/(?:public-language|site-nav|site-language-data|news-routes|news-urls)\.js[^"]*"[^>]*></script>',
        original[:original.index('</head>')]))
    image = image or f'{SITE}/assets/images/primznews-logo-new.webp'
    metadata = {
        'description': description, 'og:title': title, 'og:description': description,
        'og:url': canonical, 'og:image': image, 'og:type': 'article' if structured else 'website',
        'twitter:card': 'summary_large_image', 'twitter:title': title,
        'twitter:description': description, 'twitter:image': image
    }
    meta = ''.join(f'<meta {"property" if name.startswith("og:") else "name"}="{name}" content="{escape(value)}">'
                   for name, value in metadata.items())
    ld = ''
    if structured:
        payload = json.dumps(structured, ensure_ascii=False).replace('<', '\\u003c')
        ld = f'<script type="application/ld+json">{payload}</script>'
    return (f'<!doctype html><html lang="{language}" data-fixed-language="{language}"><head>'
            '<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><base href="/">'
            f'<title>{escape(title)}</title><link rel="canonical" href="{escape(canonical)}">'
            f'{meta}{scripts_and_styles}{assets}{frame_scripts}<script defer src="/assets/js/analytics.js?v=20261128a"></script>{ld}</head>'
            f'{pre}{content}{post}')


def archive_cards(root):
    archive = root / 'data/health-blog.json'
    if not archive.exists():
        return ''
    cards = []
    for post in json.loads(archive.read_text(encoding='utf-8'))['posts']:
        slug = post['slug']
        if not SLUG.fullmatch(slug):
            raise ValueError(f'Invalid archived blog slug: {slug}')
        image = post.get('image', '')
        cover = https_url(image)
        if not cover and SLUG.fullmatch(image):
            cover = f'/assets/images/{image}.webp'
        translated = root / 'en' / 'health-blog' / slug / 'index.html'
        url = f'/en/health-blog/{slug}/' if translated.exists() else f'/health-blog/{slug}/'
        cards.append(blog_card(url, post['title']['en'], post['excerpt']['en'], post['author']['en'],
                               'en', 'English, ਪੰਜਾਬੀ, हिन्दी', cover))
    return ''.join(cards)


def hand_built_pages(root, slugs):
    """Guides under blogs/ that were committed by hand (no generator marker): keep them listed."""
    pages = []
    for path in sorted((root / 'blogs').glob('*/index.html')):
        slug = path.parent.name
        if slug in slugs or is_generated(path) or not SLUG.fullmatch(slug):
            continue
        text = path.read_text(encoding='utf-8')
        def first(pattern):
            match = re.search(pattern, text, flags=re.S)
            return html.unescape(re.sub(r'<[^>]+>', '', match.group(1))).strip() if match else ''
        crumbs = re.findall(r'<a href="/blogs/#([a-z-]+)">', text)
        category = next((c for c in CATEGORIES if crumbs and category_id(c) == crumbs[0]), 'General')
        cover = re.search(r'<figure class="bl-figure"><img src="([^"]+)"', text)
        cover = cover.group(1) if cover and (cover.group(1).startswith('/assets/') or https_url(cover.group(1))) else ''
        language = (re.search(r'<article class="hb-main bl-article" lang="([a-z]{2})', text) or
                    re.search(r'<html lang="([a-z]{2})', text))
        language = language.group(1) if language and language.group(1) in LANGUAGES else 'en'
        title = first(r'<h1>(.*?)</h1>')
        if not title:
            continue
        pages.append({'slug': slug, 'title': title, 'summary': first(r'<p class="bl-lede">(.*?)</p>'),
                      'author': first(r'<div class="bl-byline">.*?<b>(.*?)</b>'), 'category': category,
                      'language': language, 'cover': cover})
    return pages


def hand_card(page):
    return blog_card(blog_url(page['slug']), page['title'], page['summary'], page['author'],
                     page['language'], LANGUAGES[page['language']], page['cover'])


def listing(root, rows, hand=()):
    links, sections = [], []
    for category in CATEGORIES:
        articles = ''.join(card(row) for row in rows if row['category'] == category)
        articles += ''.join(hand_card(page) for page in hand if page['category'] == category)
        if category == 'Health & Beauty':
            articles += archive_cards(root)
        if not articles:
            continue
        anchor = category_id(category)
        links.append(f'<a href="/blogs/#{anchor}">{escape(category)}</a>')
        archive = ('<a class="blog-archive-link" href="/health-blog/">View archive →</a>'
                   if category == 'Health & Beauty' else '')
        sections.append(f'<section id="{anchor}"><div class="blog-section-heading">'
                        f'<h2>{escape(category)}</h2>{archive}</div>'
                        f'<div class="bl-grid">{articles}</div></section>')
    nav = f'<nav class="blog-category-nav" aria-label="Blog categories">{"".join(links)}</nav>' if len(links) > 1 else ''
    stories = ''.join(sections) or '<p>No published blogs yet.</p>'
    content = ('<main class="topic bl editorial-blogs blog-index"><h1>Blogs</h1>'
               f'{nav}{stories}</main>')
    return frame(root, 'en', 'Blogs | PrimezNews', 'Explore PrimezNews guides on health, fitness, beauty, nutrition and everyday wellbeing, with practical tips and articles in English, Punjabi and Hindi.', f'{SITE}/blogs/', content)


def is_generated(path):
    return path.is_file() and (GENERATOR in path.read_text(encoding='utf-8')
                               or 'class="topic bl editorial-blogs"' in path.read_text(encoding='utf-8'))


def related_card(row):
    cover = https_url(row['cover_url'])
    image = (f'<span class="bl-card-img"><img src="{escape(cover)}" alt="" width="800" height="450" '
             'loading="lazy" decoding="async"></span>') if cover else ''
    return (f'<a class="bl-card" lang="{row["language"]}" href="{escape(blog_url(row["slug"]))}">{image}'
            f'<span class="bl-card-body"><span class="bl-tag">{escape(row["category"])}</span>'
            f'<h3>{escape(row["title"])}</h3><span class="bl-meta">{escape(row["author"])} · '
            f'{escape(LANGUAGES[row["language"]])}</span></span></a>')


def article(root, row, rows):
    url = blog_url(row['slug'])
    canonical = https_url(row.get('canonical_url', '')) or url
    cover = https_url(row['cover_url'])
    share = https_url(row['social_image']) or cover
    lang = row['language']
    anchor = category_id(row['category'])
    source_urls = [url for url in map(https_url, row['sources']) if url]
    sources = ''.join(f'<li><a href="{escape(link)}" target="_blank" rel="noopener noreferrer">{escape(link)}</a></li>'
                      for link in source_urls)
    refs = f'<section class="bl-sources"><h2>{SOURCES_LABEL[lang]}</h2><ul>{sources}</ul></section>' if sources else ''
    caption = f'<figcaption>{escape(row["cover_caption"])}</figcaption>' if row['cover_caption'] else ''
    related = [other for other in rows if other['slug'] != row['slug'] and other['category'] == row['category']]
    related.sort(key=lambda other: other['language'] != lang)
    cards = ''.join(related_card(other) for other in related[:3])
    related_html = (f'<section class="bl-related"><h2>{RELATED_LABEL[lang]}</h2><div class="bl-grid">{cards}</div></section>'
                    if cards else '')
    body = sanitize(row['body_html'])
    words = len(html.unescape(re.sub(r'<[^>]+>', ' ', body)).split())
    headings = []

    def number_heading(match):
        headings.append(html.unescape(re.sub(r'<[^>]+>', '', match.group(1))).strip())
        return f'<h2 id="s{len(headings)}">{match.group(1)}</h2>'

    body = re.sub(r'<h2>(.*?)</h2>', number_heading, body, flags=re.S)
    toc = ''
    if len(headings) > 1:
        items = ''.join(f'<li><a href="{escape(url)}#s{i}">{escape(text)}</a></li>'
                        for i, text in enumerate(headings, 1) if text)
        toc = (f'<nav class="bl-toc" aria-label="Contents"><details open><summary>{TOC_LABEL[lang]}</summary>'
               f'<ol>{items}</ol></details></nav>')
    date = row['published_at'][:10]
    quoted = urllib.parse.quote(canonical, safe='')
    share_bar = (f'<div class="bl-share" data-url="{escape(canonical)}" data-title="{escape(row["title"])}"><span>Share</span>'
                 f'<a class="wa" href="https://wa.me/?text={quoted}" target="_blank" rel="noopener">WhatsApp</a>'
                 f'<a class="fb" href="https://www.facebook.com/sharer/sharer.php?u={quoted}" target="_blank" rel="noopener">Facebook</a>'
                 f'<a class="x" href="https://twitter.com/intent/tweet?url={quoted}" target="_blank" rel="noopener">X</a>'
                 '<button type="button" class="bl-copy">Copy link</button></div>')
    side = (f'<aside class="topic-side"><section class="topic-box"><h2>{MORE_LABEL[lang]}</h2><div class="bl-side-tags">'
            '<a class="bl-side-tag" href="/blogs/">All blogs</a>'
            f'<a class="bl-side-tag" href="/blogs/#{anchor}">{escape(row["category"])}</a>'
            '<a class="bl-side-tag" href="/health-blog/">Health &amp; Beauty</a></div></section></aside>')
    initials = ''.join(part[0] for part in row['author'].split()[:2]).upper() or 'PN'
    content = (
        f'<main class="topic hb bl bl-post bl-v2" {GENERATOR}><div class="hb-grid">'
        f'<article class="hb-main bl-article" lang="{lang}">'
        f'<nav class="bl-crumbs" aria-label="Breadcrumb"><a href="/">Home</a> / <a href="/blogs/">Blogs</a> / '
        f'<a href="/blogs/#{anchor}">{escape(row["category"])}</a></nav>'
        f'<div class="bl-hero-v2"><div class="bl-hero-copy"><a class="bl-tag" href="/blogs/#{anchor}">{escape(row["category"])}</a>'
        f'<h1>{escape(row["title"])}</h1><p class="bl-lede">{escape(row["summary"])}</p>'
        f'<div class="bl-byline"><span class="bl-avatar" aria-hidden="true">{escape(initials)}</span>'
        f'<span><b>{escape(row["author"])}</b><small><time datetime="{escape(date)}">{escape(date)}</time> · '
        f'{math.ceil(words / 220)} min read</small></span></div></div>'
        f'<figure class="bl-figure"><img src="{escape(cover)}" alt="{escape(row["cover_alt"])}" '
        'width="1672" height="941" fetchpriority="high" decoding="async">'
        f'{caption}</figure></div>{toc}<div class="bl-body">{body}</div>{refs}{related_html}{share_bar}</article>'
        f'{side}</div></main>'
    )
    structured = {'@context': 'https://schema.org', '@type': 'BlogPosting', 'headline': row['title'],
                  'description': row['summary'], 'image': share, 'datePublished': row['published_at'],
                  'dateModified': row['updated_at'], 'url': canonical, 'mainEntityOfPage': canonical,
                  'articleSection': row['category'], 'inLanguage': lang, 'wordCount': words,
                  'author': {'@type': 'Person', 'name': row['author']},
                  'publisher': {'@type': 'Organization', 'name': 'PrimezNews'}}
    faq_items = []
    for question, answer in re.findall(r'<h3>(.*?)</h3>\s*<p>(.*?)</p>', body, flags=re.I | re.S):
        question_text = html.unescape(re.sub(r'<[^>]+>', '', question)).strip()
        answer_text = html.unescape(re.sub(r'<[^>]+>', '', answer)).strip()
        if question_text.endswith('?') and answer_text:
            faq_items.append({'@type': 'Question', 'name': question_text,
                              'acceptedAnswer': {'@type': 'Answer', 'text': answer_text}})
    if faq_items:
        structured = [structured, {'@context': 'https://schema.org', '@type': 'FAQPage',
                                   'mainEntity': faq_items}]
    return frame(root, lang, row['seo_title'], row['seo_description'], canonical, content, share, structured,
                 ARTICLE_ASSETS)


def build(rows, root=ROOT):
    rows = [row for row in rows if row['status'] == 'published']
    slugs = set()
    for row in rows:
        slug = row['slug']
        if not slug or not SLUG.fullmatch(slug) or len(slug) > 100 or slug in slugs:
            raise ValueError('Invalid or duplicate published blog slug')
        if row['language'] not in LANGUAGES or row['category'] not in CATEGORIES or not https_url(row['cover_url']):
            raise ValueError(f'Invalid public metadata for {slug}')
        slugs.add(slug)
    hand = hand_built_pages(root, slugs)
    pages = {Path('blogs/index.html'): listing(root, rows, hand)}
    sitemap = ET.Element('urlset', xmlns=XMLNS)
    ET.SubElement(ET.SubElement(sitemap, 'url'), 'loc').text = f'{SITE}/blogs/'
    # Include the existing health archive and its canonical published articles.
    archive = root / 'data/health-blog.json'
    if archive.exists():
        if (root / 'health-blog/index.html').is_file():
            ET.SubElement(ET.SubElement(sitemap, 'url'), 'loc').text = f'{SITE}/health-blog/'
        for post in json.loads(archive.read_text(encoding='utf-8'))['posts']:
            slug = post['slug']
            if not SLUG.fullmatch(slug):
                raise ValueError(f'Invalid archived blog slug: {slug}')
            if (root / 'health-blog' / slug / 'index.html').is_file():
                ET.SubElement(ET.SubElement(sitemap, 'url'), 'loc').text = f'{SITE}/health-blog/{slug}/'
    for page in hand:
        ET.SubElement(ET.SubElement(sitemap, 'url'), 'loc').text = blog_url(page['slug'])
    for row in rows:
        target = root / 'blogs' / row['slug'] / 'index.html'
        if target.is_file() and not is_generated(target):
            print(f"Keeping hand-built page blogs/{row['slug']}/ (not overwritten)")
        else:
            pages[Path('blogs', row['slug'], 'index.html')] = article(root, row, rows)
        url = blog_url(row['slug'])
        if not row.get('canonical_url') or row['canonical_url'] == url:
            entry = ET.SubElement(sitemap, 'url')
            ET.SubElement(entry, 'loc').text = url
            ET.SubElement(entry, 'lastmod').text = row['updated_at'][:10]
    pages[Path('blog-sitemap.xml')] = ET.tostring(sitemap, encoding='unicode', xml_declaration=True) + '\n'
    for name, text in pages.items():
        path = root / name
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(text, encoding='utf-8')
    for path in (root / 'blogs').glob('*/index.html'):
        if path.parent.name not in slugs and is_generated(path):
            path.unlink()


if __name__ == '__main__':
    build(load_rows())
