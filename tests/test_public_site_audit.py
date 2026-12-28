import importlib.util
import pathlib
import unittest
from unittest.mock import patch

spec = importlib.util.spec_from_file_location(
    "public_audit", pathlib.Path(__file__).parents[1] / "scripts/public-site-audit.py")
audit = importlib.util.module_from_spec(spec)
spec.loader.exec_module(audit)

HEADERS = {
    "content-type": "text/html",
    "x-content-type-options": "nosniff",
    "strict-transport-security": "max-age=63072000",
    "x-frame-options": "DENY",
    "referrer-policy": "strict-origin-when-cross-origin",
    "permissions-policy": "camera=()",
    "content-security-policy": "default-src 'none'; object-src 'none'; frame-ancestors 'none'",
}


class PublicAuditTest(unittest.TestCase):
    def html(self, canonical, extra=""):
        return f'<title>UNIMALIA</title><link rel="canonical" href="{canonical}">{extra}'

    def test_root_canonical_equivalence_and_strict_other_paths(self):
        for canonical in ("https://unimalia.it", "https://unimalia.it/"):
            audit.public_page("/", 200, HEADERS, self.html(canonical))
        with self.assertRaises(audit.AuditError):
            audit.public_page("/chi-siamo", 200, HEADERS, self.html("https://unimalia.it/"))

    def test_public_noindex_and_missing_security_headers_fail(self):
        html = self.html("https://unimalia.it/chi-siamo")
        with self.assertRaises(audit.AuditError):
            audit.public_page("/chi-siamo", 200, {**HEADERS, "x-robots-tag": "noindex"}, html)
        with self.assertRaises(audit.AuditError):
            audit.public_page("/chi-siamo", 200, {**HEADERS, "content-security-policy": ""}, html)
        with self.assertRaises(audit.AuditError):
            audit.public_page("/chi-siamo", 200, HEADERS, html + '<link rel="canonical" href="https://unimalia.it/chi-siamo">')

    def test_anonymous_api_must_reject_at_application(self):
        audit.denied("/api/me", 401, {"content-type": "application/json", "x-robots-tag": "noindex"}, "")
        with self.assertRaises(audit.AuditError):
            audit.denied("/api/me", 200, {"content-type": "application/json"}, "")
        with self.assertRaises(audit.AuditError):
            audit.denied("/api/me", 403, {"content-type": "text/html"}, "")

    def test_private_sitemap_route_is_rejected(self):
        def sitemap_body(paths):
            return '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">' + "".join(
                f"<url><loc>{audit.ORIGIN}{p}</loc></url>" for p in paths) + "</urlset>"
        audit.sitemap(200, {}, sitemap_body(audit.PUBLIC))
        with self.assertRaises(audit.AuditError):
            audit.sitemap(200, {}, sitemap_body((*audit.PUBLIC, "/professionisti/dashboard")))

    def test_brand_metadata_accepts_current_and_rejects_stale(self):
        html = ('<link rel="icon" href="/favicon-96x96.png" sizes="96x96">'
                '<link rel="manifest" href="/manifest.webmanifest">'
                '<meta property="og:image" content="https://unimalia.it/logo-512.png">')
        audit.brand_metadata("/", audit.PageMetadata(html))
        for stale in (html.replace("96x96", "32x32"), html + '<link rel="icon" href="/old.ico">',
                      html.replace("logo-512.png", "old.png"), html.replace("manifest.webmanifest", "old.webmanifest")):
            with self.assertRaises(audit.AuditError):
                audit.brand_metadata("/", audit.PageMetadata(stale))

    def test_brand_assets_match_repository_bytes(self):
        for path, mime in audit.BRAND_ASSETS.items():
            expected = (audit.PUBLIC_DIR / path.lstrip("/")).read_bytes()
            headers = {"content-type": mime[0]}
            audit.brand_asset(path, 200, headers, expected)
            with self.assertRaises(audit.AuditError):
                audit.brand_asset(path, 200, headers, b"old image")
            with self.assertRaises(audit.AuditError):
                audit.brand_asset(path, 200, {"content-type": "text/html"}, expected)

    def test_brand_manifest_matches_repository(self):
        body = (audit.PUBLIC_DIR / "site.webmanifest").read_text()
        audit.brand_manifest(200, {"content-type": "application/manifest+json"}, body)
        with self.assertRaises(audit.AuditError):
            audit.brand_manifest(200, {"content-type": "application/json"}, "{}")

    def test_generated_manifest_has_current_brand(self):
        import json
        obj = json.loads((audit.PUBLIC_DIR / "site.webmanifest").read_text())
        headers = {"content-type": "application/manifest+json"}
        obj["start_url"] = "/"
        audit.generated_manifest(200, headers, json.dumps(obj))
        obj["icons"] = []
        with self.assertRaises(audit.AuditError):
            audit.generated_manifest(200, headers, json.dumps(obj))

    def test_cloudflare_challenge_never_counts_as_success(self):
        with patch.object(audit, "fetch", return_value=(403, {"cf-mitigated": "challenge"}, "")), patch("builtins.print"):
            self.assertEqual(audit.run(), 2)


if __name__ == "__main__":
    unittest.main()
