import html
import json
import sys
import tempfile
import unittest
import xml.etree.ElementTree as ET
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'scripts'))

from build_editorial_blogs import CATEGORIES, SITE, build, sanitize


def post(slug='test-post', **overrides):
    row = dict(slug=slug, title='A test article', summary='A public summary', category='General',
               language='pa', author='Editorial Desk', cover_url='https://example.com/photo.webp',
               cover_alt='Example photo', cover_caption='Photo caption', body_html='<h2>Heading</h2><p>Example text.</p>',
               seo_title='Search title', seo_description='Search description', canonical_url='',
               social_image='', sources=['https://example.com/source'], published_at='2026-11-26T12:00:00Z',
               updated_at='2026-11-26T12:00:00Z', status='published')
    return row | overrides


class EditorialBlogsTests(unittest.TestCase):
    def test_sanitizer_removes_active_content(self):
        output = sanitize('<h2>Safe</h2><script>alert(1)</script><img src="javascript:x" onerror="x">'
                          '<a href="//example.com">No relative URL</a><svg onload="x"></svg>'
                          '<figure><img src="https://example.com/x.png" alt="Photo"><figcaption>Caption</figcaption></figure>')
        for value in ('<script', 'alert(1)', 'onerror', 'javascript:', '<svg', 'href="//'):
            self.assertNotIn(value, output)
        self.assertIn('<h2>Safe</h2>', output)
        self.assertIn('alt="Photo"', output)
        self.assertIn('loading="lazy"', output)
        self.assertIn('<figcaption>Caption</figcaption>', output)

    def test_publication_and_unpublication(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            (root / 'health-beauty.html').write_bytes((ROOT / 'health-beauty.html').read_bytes())
            rows = [post('member-' + str(index), category=category, title=category) for index, category in enumerate(CATEGORIES)]
            rows += [post('retained', title='Related story'), post('private', status='draft', title='Secret draft')]
            build(rows, root)
            page = root / 'blogs/member-0/index.html'
            content = page.read_text()
            self.assertIn('html lang="pa"', content)
            self.assertIn('type="application/ld+json"', content)
            self.assertIn('"@type": "BlogPosting"', content)
            self.assertIn('name="twitter:card"', content)
            self.assertIn('property="og:image"', content)
            self.assertIn('content="Search title"', content)
            self.assertIn('href="https://example.com/source"', content)
            self.assertIn('href="https://primeznews.com/blogs/retained/"', content)
            self.assertNotIn('adsbygoogle.js', content)
            self.assertNotIn('Secret draft', (root / 'blogs/index.html').read_text())
            self.assertFalse((root / 'blogs/private').exists())
            xml = ET.parse(root / 'blog-sitemap.xml')
            self.assertEqual(len(xml.findall('.//{*}loc')), 9)
            self.assertTrue(all((root / f'blogs/member-{i}/index.html').exists() for i in range(7)))
            rows[0]['status'] = 'draft'
            build(rows, root)
            self.assertFalse(page.exists())
            self.assertNotIn(f'{SITE}/blogs/member-0/', (root / 'blog-sitemap.xml').read_text())

    def test_archive_uses_original_public_urls(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            (root / 'health-beauty.html').write_bytes((ROOT / 'health-beauty.html').read_bytes())
            (root / 'data').mkdir()
            (root / 'data/health-blog.json').write_bytes((ROOT / 'data/health-blog.json').read_bytes())
            build([post()], root)
            listing = (root / 'blogs/index.html').read_text()
            self.assertIn('href="/health-blog/how-to-compare-gym-memberships/"', listing)
            archived = json.loads((ROOT / 'data/health-blog.json').read_text(encoding='utf-8'))['posts']
            gym = next(p for p in archived if p['slug'] == 'how-to-compare-gym-memberships')
            self.assertIn(html.escape(gym['title']['en']), listing)
            self.assertIn('class="blog-card-cover"', listing)
            self.assertIn('site-nav.js', listing)
            self.assertNotIn('id="business-finance"', listing)
            self.assertIn(f'href="{SITE}/blogs/test-post/"', listing)
            self.assertFalse((root / 'blogs/how-to-compare-gym-memberships').exists())

    def test_article_uses_sidebar_layout(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            (root / 'health-beauty.html').write_bytes((ROOT / 'health-beauty.html').read_bytes())
            body = '<h2>First part</h2><p>One.</p><h2>Second part</h2><p>Two.</p><h3>Is this a question?</h3><p>Yes.</p>'
            build([post(body_html=body), post('other', title='Other story')], root)
            page = (root / 'blogs/test-post/index.html').read_text()
            for value in ('class="topic hb bl bl-post bl-v2" data-generator="editorial-blogs"', 'class="bl-hero-v2"',
                          'class="bl-byline"', 'class="bl-toc"', '<h2 id="s1">First part</h2>',
                          'href="https://primeznews.com/blogs/test-post/#s2"', 'class="bl-share"',
                          'aside class="topic-side"', 'class="bl-related"', 'blog-detail.css', 'blog-detail.js',
                          '"@type": "FAQPage"'):
                self.assertIn(value, page)
            self.assertNotIn('blog-management.css', page)

    def test_hand_built_pages_are_kept_and_listed(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            (root / 'health-beauty.html').write_bytes((ROOT / 'health-beauty.html').read_bytes())
            hand = (ROOT / 'blogs/uk-energy-bills-2027-london-uk/index.html').read_bytes()
            for slug in ('uk-energy-bills-2027-london-uk', 'test-post'):
                (root / 'blogs' / slug).mkdir(parents=True)
                (root / 'blogs' / slug / 'index.html').write_bytes(hand)
            build([post()], root)
            # never deleted, never overwritten, even when a published row has the same slug
            for slug in ('uk-energy-bills-2027-london-uk', 'test-post'):
                self.assertEqual((root / 'blogs' / slug / 'index.html').read_bytes(), hand)
            listing = (root / 'blogs/index.html').read_text()
            self.assertIn('href="https://primeznews.com/blogs/uk-energy-bills-2027-london-uk/"', listing)
            self.assertIn('UK Energy Bills 2027', listing)
            self.assertIn('id="business-finance"', listing)
            locs = [e.text for e in ET.parse(root / 'blog-sitemap.xml').findall('.//{*}loc')]
            self.assertIn('https://primeznews.com/blogs/uk-energy-bills-2027-london-uk/', locs)

    def test_rejects_invalid_slug(self):
        with self.assertRaisesRegex(ValueError, 'slug'):
            build([post('../draft')], Path('/unused'))


if __name__ == '__main__':
    unittest.main()
