"""Build actual, crawlable headline URLs using only publicly readable articles.
No secret key. Abort on fetch failure; never replace good pages with an error response.
"""
import html, json, re, subprocess, urllib.request, shutil
from datetime import datetime, timezone
from pathlib import Path
from urllib.parse import quote
ROOT=Path(__file__).resolve().parents[1]
BASE = "https://" + (ROOT / "CNAME").read_text().strip() + "/"
def clean_title(value):
    if not isinstance(value, str): return value
    value = ' '.join(value.split())
    # Collapse only exact repeated halves, preserving legitimate headline wording.
    words = value.split()
    while len(words) >= 4 and len(words) % 2 == 0:
        mid = len(words) // 2
        if words[:mid] != words[mid:]: break
        words = words[:mid]
    return ' '.join(words)

def clean_story_titles(story):
    return {k: clean_title(v) if k in ('title', 'pa', 'hi', 'en') else v for k, v in story.items()}

def slugify(text):
    words=re.findall(r'[a-z0-9]+',text.lower())
    stop={'a','an','the','and','of','in','to','for','with','on','at'}
    return '-'.join([w for w in words if w not in stop][:9])[:100].rstrip('-') or 'punjab-news'
def escape(value):return html.escape(str(value or ''),quote=True)
def image(s):
    value=s.get('image') or ''
    return value if value.startswith('https://') else BASE+'assets/images/'+(value if re.fullmatch('[a-z0-9-]+',value) else 'news-farm')+'.webp'
def fetch():
    cfg=(ROOT/'assets/js/backend-config.js').read_text()
    url=re.search(r"url: '([^']+)'",cfg)[1]; key=re.search(r"publicKey: '([^']+)'",cfg)[1]
    req=urllib.request.Request(url+'/rest/v1/rpc/published_stories',data=b'{}',headers={'apikey':key,'Content-Type':'application/json'})
    with urllib.request.urlopen(req,timeout=45) as response: rows=json.load(response)
    if not isinstance(rows,list) or any(not s.get('slug') for s in rows): raise ValueError('Invalid public article data')
    return rows
def seeds():
    code="global.window={};require('./assets/js/news-seed.js');console.log(JSON.stringify(window.PRIMEZ_SEED_STORIES))"
    return json.loads(subprocess.check_output(['node','-e',code],cwd=ROOT))
PA_MONTHS=['ਜਨਵਰੀ','ਫ਼ਰਵਰੀ','ਮਾਰਚ','ਅਪ੍ਰੈਲ','ਮਈ','ਜੂਨ','ਜੁਲਾਈ','ਅਗਸਤ','ਸਤੰਬਰ','ਅਕਤੂਬਰ','ਨਵੰਬਰ','ਦਸੰਬਰ']
def nice_date(value):
    """'2026-11-15T16:07:34+00:00' -> '15 ਨਵੰਬਰ 2026' (India time); anything unreadable is shown as-is."""
    try:
        from datetime import timedelta
        d=datetime.fromisoformat(str(value).replace('Z','+00:00'))
        if d.tzinfo: d=d.astimezone(timezone(timedelta(hours=5,minutes=30)))
        return f'{d.day} {PA_MONTHS[d.month-1]} {d.year}'
    except (ValueError, TypeError):
        return str(value or '')
def paragraph_html(text):
    source = re.fullmatch(r"(ਸਰੋਤ|Source): ([^\n]+)\n(https?://[^\s]+)", text, re.I)
    if source:
        return '<p>' + escape(source[1]) + ': <a href="' + escape(source[3]) + '">' + escape(source[2]) + '</a></p>'
    return '<p>' + escape(text) + '</p>'


ORGANIZATION_BYLINES = {
    'news desk', 'primeznews desk', 'primeznews', 'the tribune',
    'punjabi tribune', 'punjab news express',
}

def article_author(story):
    byline = (story.get('author') or story.get('source') or 'PrimezNews').strip() or 'PrimezNews'
    byline = re.sub(r'^RSS Desk.*$', 'PrimezNews Desk', byline, flags=re.I)
    kind = 'Organization' if byline.casefold() in ORGANIZATION_BYLINES else 'Person'
    return {'@type': kind, 'name': byline}


PUNJABI_META_DESCRIPTIONS = {
    'punjab-reports-distribution-over-2-07-lakh-quintals-subsidised': 'ਖੇਤੀਬਾੜੀ ਮੰਤਰੀ ਦੇ ਹਵਾਲੇ ਨਾਲ ਰਿਪੋਰਟ ਮੁਤਾਬਕ ਪੰਜਾਬ ਵਿੱਚ 2.07 ਲੱਖ ਕੁਇੰਟਲ ਤੋਂ ਵੱਧ ਸਬਸਿਡੀ ਵਾਲਾ ਕਣਕ ਦਾ ਬੀਜ ਵੰਡਿਆ ਗਿਆ।',
    'jalandhar-hosts-state-school-kurash-martial-arts-competitions': 'ਜਲੰਧਰ ਵਿੱਚ ਕਰਵਾਏ ਗਏ ਸੂਬਾ ਪੱਧਰੀ ਸਕੂਲ ਕੁਰਾਸ਼ ਮੁਕਾਬਲਿਆਂ ਅਤੇ ਵਿਦਿਆਰਥੀਆਂ ਦੀ ਭਾਗੀਦਾਰੀ ਬਾਰੇ ਪੜ੍ਹੋ।',
    'sgpc-plans-15-programmes-guru-ravidas-s-650th-birth': 'ਸ੍ਰੀ ਗੁਰੂ ਰਵਿਦਾਸ ਜੀ ਦੇ 650ਵੇਂ ਪ੍ਰਕਾਸ਼ ਪੁਰਬ ਨੂੰ ਸਮਰਪਿਤ ਸ਼੍ਰੋਮਣੀ ਕਮੇਟੀ ਵੱਲੋਂ ਉਲੀਕੇ 15 ਸਮਾਗਮਾਂ ਬਾਰੇ ਜਾਣੋ।',
    'punjab-plans-over-56-000-school-computers-by-december': 'ਪੰਜਾਬ ਦੇ ਸਰਕਾਰੀ ਸਕੂਲਾਂ ਵਿੱਚ ਦਸੰਬਰ ਤੱਕ 56 ਹਜ਼ਾਰ ਤੋਂ ਵੱਧ ਕੰਪਿਊਟਰ ਉਪਲਬਧ ਕਰਵਾਉਣ ਦੀ ਯੋਜਨਾ ਬਾਰੇ ਪੜ੍ਹੋ।',
    'mea-says-national-policy-will-guide-clearance-mann-s': 'ਵਿਦੇਸ਼ ਮੰਤਰਾਲੇ ਮੁਤਾਬਕ ਭਗਵੰਤ ਮਾਨ ਦੇ ਵਿਦੇਸ਼ ਦੌਰੇ ਦੀ ਮਨਜ਼ੂਰੀ ਬਾਰੇ ਫ਼ੈਸਲਾ ਕੌਮੀ ਨੀਤੀ ਅਨੁਸਾਰ ਹੋਵੇਗਾ।',
    'jalandhar-s-12th-yuvaa-rang-utsav-begins-november-14': 'ਜਲੰਧਰ ਵਿੱਚ 14 ਨਵੰਬਰ ਤੋਂ ਸ਼ੁਰੂ ਹੋਏ 12ਵੇਂ ਯੁਵਾ ਰੰਗ ਉਤਸਵ ਅਤੇ ਇਸ ਦੇ ਰੰਗਮੰਚ ਪ੍ਰੋਗਰਾਮ ਬਾਰੇ ਪੜ੍ਹੋ।',
    'jalandhar-literature-festival-focus-women-writers-november-29': '29 ਨਵੰਬਰ ਨੂੰ ਜਲੰਧਰ ਵਿੱਚ ਹੋਣ ਵਾਲੇ ਸਾਹਿਤ ਉਤਸਵ ਵਿੱਚ ਮਹਿਲਾ ਲੇਖਿਕਾਵਾਂ ਅਤੇ ਉਨ੍ਹਾਂ ਦੀਆਂ ਰਚਨਾਵਾਂ ਉੱਤੇ ਕੇਂਦਰਿਤ ਚਰਚਾ ਬਾਰੇ ਜਾਣੋ।',
    'machine-tipper-seized-alleged-illegal-mining-case-rasulpur': 'ਰਸੂਲਪੁਰ ਵਿੱਚ ਕਥਿਤ ਗ਼ੈਰਕਾਨੂੰਨੀ ਖਣਨ ਦੇ ਮਾਮਲੇ ਵਿੱਚ ਮਸ਼ੀਨ ਅਤੇ ਟਿੱਪਰ ਜ਼ਬਤ ਕਰਨ ਦੀ ਕਾਰਵਾਈ ਬਾਰੇ ਪੜ੍ਹੋ।',
    'nhm-staff-protest-ludhiana-ahead-november-17-meeting': '17 ਨਵੰਬਰ ਦੀ ਮੀਟਿੰਗ ਤੋਂ ਪਹਿਲਾਂ ਲੁਧਿਆਣਾ ਵਿੱਚ ਕੌਮੀ ਸਿਹਤ ਮਿਸ਼ਨ ਦੇ ਮੁਲਾਜ਼ਮਾਂ ਦੇ ਪ੍ਰਦਰਸ਼ਨ ਅਤੇ ਉਨ੍ਹਾਂ ਦੀਆਂ ਮੰਗਾਂ ਬਾਰੇ ਪੜ੍ਹੋ।',
    'punjab-recorded-515-farm-fires-november-11-report': 'ਰਿਪੋਰਟ ਮੁਤਾਬਕ 11 ਨਵੰਬਰ ਨੂੰ ਪੰਜਾਬ ਵਿੱਚ ਪਰਾਲੀ ਸਾੜਨ ਦੀਆਂ 515 ਘਟਨਾਵਾਂ ਦਰਜ ਹੋਈਆਂ। ਸੂਬੇ ਦੇ ਅੰਕੜਿਆਂ ਬਾਰੇ ਪੜ੍ਹੋ।',
    'abohar-paddy-procurement-protest-leads-case-over-highway-blockade': 'ਅਬੋਹਰ ਵਿੱਚ ਝੋਨੇ ਦੀ ਖ਼ਰੀਦ ਨੂੰ ਲੈ ਕੇ ਹੋਏ ਧਰਨੇ ਦੌਰਾਨ ਹਾਈਵੇ ਜਾਮ ਕਰਨ ਦੇ ਮਾਮਲੇ ਵਿੱਚ ਪੁਲਿਸ ਕਾਰਵਾਈ ਬਾਰੇ ਪੜ੍ਹੋ।',
    'amritsar-revisits-maharaja-ranjit-singh-s-legacy-through-books': 'ਅੰਮ੍ਰਿਤਸਰ ਦੇ ਰਾਮ ਬਾਗ ਵਿੱਚ ਵਿਦਿਆਰਥੀਆਂ ਅਤੇ ਇਤਿਹਾਸ ਪ੍ਰੇਮੀਆਂ ਨੇ ਕਲਾ ਤੇ ਪੁਸਤਕਾਂ ਰਾਹੀਂ ਮਹਾਰਾਜਾ ਰਣਜੀਤ ਸਿੰਘ ਦੀ ਵਿਰਾਸਤ ਬਾਰੇ ਵਿਚਾਰ ਕੀਤਾ।',
    'ed-arrests-former-adc-mining-businessman-laundering-case-report': 'ਰਿਪੋਰਟ ਮੁਤਾਬਕ ਈਡੀ ਨੇ ਮਨੀ ਲਾਂਡਰਿੰਗ ਮਾਮਲੇ ਵਿੱਚ ਪਠਾਨਕੋਟ ਦੇ ਸਾਬਕਾ ਏਡੀਸੀ ਕੁਲਦੀਪ ਸਿੰਘ ਅਤੇ ਖਣਨ ਕਾਰੋਬਾਰ ਨਾਲ ਜੁੜੇ ਨਿਪੁਣ ਮਹਾਜਨ ਨੂੰ ਗ੍ਰਿਫ਼ਤਾਰ ਕੀਤਾ।',
    'punjab-terminates-253-master-cadre-teachers-after-revised-merit': 'ਰਿਪੋਰਟ ਮੁਤਾਬਕ ਅਦਾਲਤੀ ਹੁਕਮਾਂ ਅਧੀਨ ਵਿਸ਼ਾਵਾਰ ਮੈਰਿਟ ਸੂਚੀਆਂ ਸੋਧਣ ਤੋਂ ਬਾਅਦ ਪੰਜਾਬ ਸਿੱਖਿਆ ਵਿਭਾਗ ਨੇ 253 ਮਾਸਟਰ ਕਾਡਰ ਅਧਿਆਪਕਾਂ ਦੀਆਂ ਸੇਵਾਵਾਂ ਖ਼ਤਮ ਕੀਤੀਆਂ।',
}


def page(template,s,share_image=None):
    # The listing's visually hidden heading must not duplicate the article headline.
    template = re.sub(r'<h1 style="position:absolute;width:1px;height:1px;overflow:hidden;clip:rect\(0 0 0 0\);white-space:nowrap">ਤਾਜ਼ਾ ਖ਼ਬਰਾਂ — PrimezNews</h1>', '', template, count=1)
    title=clean_title(s.get('pa') or s['title']);url=BASE+'news/'+quote(s['slug'])+'/'
    photo=image(s)
    share_image = share_image or photo
    summary = ' '.join((s.get('summary') or '').split())
    excerpt = ' '.join((s.get('body') or '').split())
    desc = (excerpt if excerpt and summary.strip('* ') in ('', title.strip('* ')) else summary) or title
    desc = PUNJABI_META_DESCRIPTIONS.get(s['slug'], desc)
    if len(desc) > 200:
        desc = desc[:200].rsplit(' ', 1)[0] + '…'
    metadata='<link rel="canonical" href="'+url+'">'
    for key,value in [('og:type','article'),('og:title',title),('og:description',desc),('og:url',url),('og:image',share_image),('og:image:secure_url',share_image),('og:image:type','image/jpeg'),('og:image:width','1200'),('og:image:height','630'),('og:image:alt',title),('og:locale','pa_IN'),('og:site_name','PrimezNews'),('twitter:card','summary_large_image'),('twitter:title',title),('twitter:description',desc),('twitter:image',share_image),('twitter:image:alt',title)]:
        metadata+='<meta '+('name' if key.startswith('twitter:') else 'property')+'="'+key+'" content="'+escape(value)+'">'
    author = article_author(s)
    data={'@context':'https://schema.org','@type':'NewsArticle','headline':title,'description':desc,'url':url,'mainEntityOfPage':url,'image':[share_image],'datePublished':s.get('publish_at') or s.get('published'),'dateModified':s.get('updated_at') or s.get('publish_at') or s.get('published'),'author':author,'publisher':{'@type':'NewsMediaOrganization','name':'PrimezNews','url':BASE,'logo':{'@type':'ImageObject','url':BASE+'assets/images/primznews-logo-new.webp'}},'inLanguage':'pa'}
    metadata+='<script type="application/ld+json">'+json.dumps({'@context':'https://schema.org','@graph':[data,{'@type':'BreadcrumbList','itemListElement':[{'@type':'ListItem','position':1,'name':'PrimezNews','item':BASE},{'@type':'ListItem','position':2,'name':'News','item':BASE+'news/'},{'@type':'ListItem','position':3,'name':title,'item':url}]}]},ensure_ascii=False).replace('<','\\u003c')+'</script>'
    template=re.sub(r'<link rel="canonical"[^>]*>|<meta (?:property="og:[^"]+"|name="twitter:[^"]+")[^>]*>','',template)
    template=template.replace('<meta charset="utf-8">','')
    out=template.replace('<html lang="pa">','<html lang="pa" data-story-id="'+escape(s['id'])+'">').replace('<head>','<head><meta charset="utf-8"><base href="../../">'+metadata)
    out=re.sub(r'<title>.*?</title>',lambda _: '<title>'+escape(title)+' | PrimezNews</title>',out,count=1)
    out=re.sub(r'<meta name="description" content="[^"]*">',lambda _: '<meta name="description" content="'+escape(desc)+'">',out,count=1)
    body='<header class="reader-article-header"><nav class="reader-breadcrumb"><a href="./">ਮੁੱਖ ਪੰਨਾ</a> / <a href="news/">ਤਾਜ਼ਾ ਖ਼ਬਰਾਂ</a></nav><h1>'+escape(title)+'</h1>'
    if summary.strip('* ')!=title.strip('* '):body+='<p class="reader-deck">'+escape(s.get('summary',''))+'</p>'
    body+='</header>'
    body+='<figure class="reader-figure"><img class="reader-hero-image" fetchpriority="high" decoding="async" src="'+escape(photo)+'" alt="'+escape(title)+'"></figure>'
    body+='<p class="reader-meta">'+escape(author['name'])+(' · '+escape(s['district']) if s.get('district') and s['district'] != 'District unconfirmed' else '')+' · '+escape(nice_date(s.get('publish_at') or s.get('published')))+'</p><div class="reader-body">'
    body+=''.join(paragraph_html(p) for p in s.get('body','').split('\n\n') if p.strip())+'</div>'
    source_url = s.get('source_url') or s.get('sourceUrl')
    source_name = s.get('source_name') or s.get('source') or 'Source report'
    if isinstance(source_url, str) and re.fullmatch(r'https?://[^\s]+', source_url):
        body += '<p>Source: <a rel="noopener noreferrer" href="' + escape(source_url) + '">' + escape(source_name) + '</a> · Curated news brief.</p>'
    out=out.replace('<section id="newsContent" aria-label="ਖ਼ਬਰਾਂ"></section>','<section id="newsContent" class="reader-article" aria-label="ਖ਼ਬਰਾਂ">'+body+'</section>').replace('ਖ਼ਬਰਾਂ ਲੋਡ ਹੋ ਰਹੀਆਂ ਹਨ…','')
    return out.replace('<use href="#', '<use href="assets/images/reader-icons.svg#')

def recovery_script_version(markup):
    return re.sub(r'public-news\.js\?v=[^"]+', 'public-news.js?v=20261129-task18', markup)


def write_news_index(template, rows):
    """Render published news links before the live feed loads."""
    links = ''.join(
        f'<li><a href="news/{row["slug"]}/">{escape(row.get("pa") or row["title"])}</a></li>'
        for row in rows
    )
    page_html = template.replace('<head>', '<head><base href="../">', 1)
    page_html = re.sub(r'<h1 style="[^"]+">.*?</h1>', '', page_html, count=1)
    page_html = page_html.replace('ਖ਼ਬਰਾਂ ਲੋਡ ਹੋ ਰਹੀਆਂ ਹਨ…', '', 1)
    page_html = page_html.replace(
        '<section id="newsContent" aria-label="ਖ਼ਬਰਾਂ"></section>',
        '<section id="newsContent" class="reader-news-list" aria-label="ਖ਼ਬਰਾਂ">'
        '<h1>ਤਾਜ਼ਾ ਖ਼ਬਰਾਂ</h1><ul id="staticNewsList">' + links + '</ul></section>',
        1,
    )
    (ROOT/'news'/'index.html').write_text(
        recovery_script_version(page_html).replace('<use href="#', '<use href="assets/images/reader-icons.svg#')
    )

def write_home_headlines(rows):
    """Give readers real article links before the interactive homepage loads."""
    def headline(row):
        slug = row["slug"]
        if not re.fullmatch(r"[a-z0-9]+(?:-[a-z0-9]+)*", slug):
            raise ValueError("Invalid homepage headline slug")
        title = escape(row.get("pa") or row["title"])
        return f'<a href="news/{slug}/">{title}</a>'

    if not rows:
        return
    lead = rows[0]
    photo = escape(image(lead))
    hero = (f'<article class="lead-story"><a class="lead-image" href="news/{lead["slug"]}/">'
            f'<img fetchpriority="high" width="1200" height="675" src="{photo}" alt=""></a>'
            f'<h2>{headline(lead)}</h2></article><div class="secondary-stories">'
            + "".join(f'<article class="secondary-card"><h3>{headline(row)}</h3></article>' for row in rows[1:3]) + '</div>')
    features = "".join(f'<article><h3>{headline(row)}</h3></article>' for row in rows[3:6])
    if features:
        features = '<section class="wrap pn-featured"><h2>ਹੋਰ ਪ੍ਰਕਾਸ਼ਿਤ ਖ਼ਬਰਾਂ</h2><div>' + features + '</div></section>'
    for filename in ("index.html", "home-v2.html"):
        path = ROOT / filename
        text = path.read_text()
        for marker, block in (("published-headlines", hero), ("published-features", features)):
            text = re.sub(f'<!--{marker}-->.*?<!--/{marker}-->',
                          lambda _: f'<!--{marker}-->{block}<!--/{marker}-->', text, count=1, flags=re.S)
        if text != path.read_text():
            path.write_text(text)

def write_lead_preload(rows):
    """Speed (LCP): tell the browser the home page's top-story photo before any JavaScript runs."""
    now=datetime.now(timezone.utc)
    def when(s):
        try: return datetime.fromisoformat(str(s.get('publish_at','')).replace('Z','+00:00'))
        except ValueError: return None
    live=[s for s in rows if s.get('status') in ('published','scheduled') and when(s) and when(s)<=now]
    live.sort(key=lambda s:when(s),reverse=True)
    lead=live[0] if live else None
    if lead is None:
        seed=[s for s in seeds() if s.get('id')!='video']
        lead=seed[0] if seed else {}
    value=str(lead.get('image') or '')
    url=value if value.startswith('https://') else ('assets/images/'+value+'.webp' if re.fullmatch(r'[a-z0-9-]+',value,re.I) else 'assets/images/news-farm.webp')
    home=ROOT/'index.html'; text=home.read_text()
    tag='<!--lead-image--><link rel="preload" as="image" href="'+html.escape(url,quote=True)+'" fetchpriority="high"><!--/lead-image-->'
    new=re.sub(r'<!--lead-image-->.*?<!--/lead-image-->',lambda m:tag,text,count=1,flags=re.S)
    if new!=text: home.write_text(new)

def build():
    from social_preview import preview
    cfg = (ROOT/'assets/js/backend-config.js').read_text()
    storage_origin = re.search(r"url: '([^']+)'", cfg)[1]
    rows=[clean_story_titles(s) for s in fetch()]; seen={s['slug'] for s in rows}
    route_file=ROOT/'assets/js/news-routes.js'
    previous=json.loads(route_file.read_text().splitlines()[0].removeprefix('window.PRIMEZ_NEWS_ROUTES=').rstrip().removesuffix(';')) if route_file.exists() else {}
    # fetch() reads the public-only RPC, before the offline seed rows are appended.
    write_home_headlines(rows)
    for s in seeds():
        s=clean_story_titles(s)
        if s.get('id')=='video':continue
        slug=previous.get(s['id']) or slugify(s.get('en') or s['title'])
        if slug in seen:slug+='-brief'
        seen.add(slug);rows.append({**s,'slug':slug})
    template=(ROOT/'news.html').read_text(); routes={};paths=[]
    for s in rows:
        slug=s['slug']
        if not re.fullmatch(r'[a-z0-9]+(?:-[a-z0-9]+)*',slug):raise ValueError('Article slug must use English letters, numbers and hyphens')
        path=ROOT/'news'/slug/'index.html';path.parent.mkdir(parents=True,exist_ok=True);share_image=preview(ROOT,path.parent,image(s),BASE,storage_origin);path.write_text(page(template,s,share_image));paths.append(str(path.relative_to(ROOT)));routes[s['id']]=slug
        for alias in s.get('slug_aliases',[]):
            if '/' in alias or '\\' in alias or alias in ('.','..'):raise ValueError('Unsafe alias')
            legacy=ROOT/'news'/alias/'index.html';legacy.parent.mkdir(parents=True,exist_ok=True);legacy.write_text(page(template,s,share_image));paths.append(str(legacy.relative_to(ROOT)))
    headlines = [{key: row.get(key) for key in ('slug', 'title', 'pa', 'hi', 'en')} for row in rows[:4]]
    (ROOT/'data/header-news.json').write_text(json.dumps(headlines, ensure_ascii=False) + '\n')
    manifest=ROOT/'data/news-pages.json'
    old=json.loads(manifest.read_text()) if manifest.exists() else []
    for stale in set(old)-set(paths):
        p=ROOT/stale
        if p.parent.parent==ROOT/'news':shutil.rmtree(p.parent)
    manifest.write_text(json.dumps(paths,ensure_ascii=False,indent=2)+'\n')
    (ROOT/'assets/js/news-routes.js').write_text('window.PRIMEZ_NEWS_ROUTES='+json.dumps(routes,ensure_ascii=False,separators=(',',':'))+';\nwindow.PRIMEZ_PUBLIC_BASE='+json.dumps(BASE)+';\n')
    fallback_template=re.sub(r'<script>\(function\(l\).*?</script>', '', template, count=1)
    fallback_template=re.sub(r'<meta name="robots"[^>]*>','',fallback_template)
    fallback_template=re.sub(r'<script\b[^>]*\bsrc="https://pagead2\.googlesyndication\.com/pagead/js/adsbygoogle\.js[^"]*"[^>]*></script>','',fallback_template)
    fallback=fallback_template.replace('<html lang="pa">','<html lang="pa" data-news-fallback="true">').replace('<head>','<head><base href="/"><script>if(location.hostname==="avyentra.github.io")document.querySelector("base").href="/PrimezNews/";</script><meta name="robots" content="noindex">')
    fallback=re.sub(r'<link rel="canonical"[^>]*>', '', fallback)
    fallback=re.sub(r'<title>.*?</title>', '<title>Page not found | PrimezNews</title>', fallback, count=1)
    fallback=fallback.replace('<section id="newsContent" aria-label="ਖ਼ਬਰਾਂ"></section>', '<section id="newsContent" aria-label="ਖ਼ਬਰਾਂ"><h1>ਪੰਨਾ ਨਹੀਂ ਮਿਲਿਆ / Page not found</h1><p><a href="./">ਮੁੱਖ ਪੰਨਾ / Home</a> · <a href="news/">ਤਾਜ਼ਾ ਖ਼ਬਰਾਂ / Latest news</a></p></section>')
    fallback=re.sub(r'<h1 style="[^"]+">.*?</h1>', '', fallback, count=1)
    fallback=re.sub(r'(<p id="newsMessage" role="status">).*?(</p>)', r'\1\2', fallback, count=1)
    (ROOT/'404.html').write_text(recovery_script_version(fallback).replace('<use href="#', '<use href="assets/images/reader-icons.svg#'))
    write_news_index(template, rows)
    write_lead_preload(rows)
    # Only genuine public articles and established public pages enter the sitemap.
    # Clean URLs (no .html): GitHub Pages serves about-us.html at /about-us
    pages=['','news/','rashi','dharm','health-beauty','health-blog/','nri','videos','mandi-bhav','hukamnama','sarkari-yojana','about-us','editorial-policy','privacy-policy','grievance-redressal','contact','advertise','join-newsroom']
    try: pages+=['health-blog/'+p['slug']+'/' for p in json.loads((ROOT/'data'/'health-blog.json').read_text())['posts']]
    except (OSError, ValueError, KeyError): pass
    # Keep only existing destinations and deduplicate without changing URL order.
    def exists(p):
        return (ROOT / (p+'index.html' if not p or p.endswith('/') else p+'.html')).is_file()
    urls=list(dict.fromkeys([BASE+p for p in pages if exists(p)]+[BASE+'news/'+quote(s['slug'])+'/' for s in rows if exists('news/'+s['slug']+'/')]))
    (ROOT/'sitemap.xml').write_text('<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">'+''.join('<url><loc>'+escape(u)+'</loc></url>' for u in urls)+'</urlset>\n')
    print(f'Built {len(rows)} public headline pages')
if __name__=='__main__':build()
