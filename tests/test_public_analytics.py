import re
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
PRIVATE_PAGES = {
    'admin.html', 'admin-blogs.html', 'admin-citizen.html', 'superadmin.html',
    'login.html', 'reset-password.html', 'journalist.html', 'blog-management.html',
}


class PublicAnalyticsTest(unittest.TestCase):
    def test_public_pages_use_only_the_consent_gated_loader(self):
        public_pages = [page for page in ROOT.glob('*.html') if page.name not in PRIVATE_PAGES]
        for directory in ('en', 'hi', 'news', 'blogs', 'health-blog'):
            public_pages.extend((ROOT / directory).rglob('*.html'))
        for page in public_pages:
            with self.subTest(page=page.relative_to(ROOT)):
                markup = page.read_text()
                loaders = re.findall(r'<script\b[^>]*\bsrc="[^"]*/analytics\.js(?:\?[^"]*)?"', markup)
                self.assertEqual(len(loaders), 1)
                self.assertNotRegex(markup, r'googletagmanager\.com/(?:gtag/js|gtm\.js)')
                self.assertNotRegex(markup, r'''\bgtag\(\s*['"]config['"]''')

    def test_translation_sources_cannot_reintroduce_direct_tracking(self):
        for template in (ROOT / 'scripts/language-templates').glob('*.txt'):
            with self.subTest(template=template.name):
                self.assertNotRegex(template.read_text(), r'googletagmanager\.com/(?:gtag/js|gtm\.js)')
