"""Read-only production checks. No cookies, credentials, POSTs or redirects."""
import datetime as dt
import re
import json
from pathlib import Path
import subprocess
import sys
import xml.etree.ElementTree as ET
from html.parser import HTMLParser

ORIGIN = "https://unimalia.it"
PUBLIC = ("/", "/chi-siamo", "/smarrimenti", "/trovati", "/lieti-fine",
          "/adotta", "/servizi", "/prezzi", "/scopri-unimalia",
          "/rete/veterinari", "/rete/professionisti")
PRIVATE = ("/login", "/profilo", "/professionisti/login", "/identita")
ANONYMOUS_DENIED = ("/api/me", "/api/consult-requests",
                    "/api/clinic/imaging/multipart/list-drafts")
NS = {"s": "http://www.sitemaps.org/schemas/sitemap/0.9"}
BRAND_ASSETS = {
    "/favicon.ico": ("image/x-icon", "image/vnd.microsoft.icon"),
    "/favicon-96x96.png": ("image/png",),
    "/favicon-32x32.png": ("image/png",),
    "/favicon-16x16.png": ("image/png",),
    "/apple-touch-icon.png": ("image/png",),
    "/logo-512.png": ("image/png",),
    "/icon-192.png": ("image/png",),
    "/icon-512.png": ("image/png",),
}
PUBLIC_DIR = Path(__file__).resolve().parents[1] / "public"


class AuditError(Exception):
    pass


class ChallengeError(Exception):
    pass


def require(condition, message):
    if not condition:
        raise AuditError(message)


def fetch(path):
    # Fixed origin, no redirects and no stored curl configuration or credentials.
    result = subprocess.run(
        ["curl", "--disable", "--silent", "--show-error", "--include",
         "--suppress-connect-headers", "--proto", "=https", "--max-time", "25",
         "--max-filesize", "4194304", "--user-agent", "UNIMALIA-PublicAudit/1.0",
         ORIGIN + path],
        capture_output=True, timeout=30, check=False,
    )
    require(result.returncode == 0, "HTTP transport unavailable")
    raw_headers, sep, body = result.stdout.partition(b"\r\n\r\n")
    require(bool(sep), "invalid HTTP response")
    lines = raw_headers.decode("iso-8859-1").splitlines()
    status = re.match(r"HTTP/\S+ (\d{3})", lines[0])
    require(status is not None, "invalid HTTP status")
    headers = {}
    for line in lines[1:]:
        key, colon, value = line.partition(":")
        if colon:
            key = key.lower()
            headers[key] = headers.get(key, "") + (", " if key in headers else "") + value.strip()
    return int(status[1]), headers, body if path in BRAND_ASSETS else body.decode("utf-8", errors="replace")


class PageMetadata(HTMLParser):
    def __init__(self, html):
        super().__init__()
        self.canonicals = []
        self.robots = []
        self.icons = []
        self.manifests = []
        self.social_images = []
        self.title = ""
        self.in_title = False
        self.feed(html)

    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        if tag == "title":
            self.in_title = True
        if tag == "link" and "canonical" in (attrs.get("rel") or "").lower().split():
            self.canonicals.append(attrs.get("href"))
        if tag == "link":
            rel = (attrs.get("rel") or "").lower().split()
            if "icon" in rel:
                self.icons.append((attrs.get("href"), attrs.get("sizes")))
            if "manifest" in rel:
                self.manifests.append(attrs.get("href"))
        if tag == "meta" and (attrs.get("property") or attrs.get("name") or "").lower() in ("og:image", "twitter:image"):
            self.social_images.append(attrs.get("content"))
        if tag == "meta" and (attrs.get("name") or "").lower() in ("robots", "googlebot"):
            self.robots.append(attrs.get("content") or "")

    def handle_endtag(self, tag):
        if tag == "title":
            self.in_title = False

    def handle_data(self, data):
        if self.in_title:
            self.title += data


def public_page(path, status, headers, body):
    require(status == 200, f"expected HTTP 200, got {status}")
    require("text/html" in headers.get("content-type", ""), "not HTML")
    meta = PageMetadata(body)
    canonical = meta.canonicals
    # The empty path and slash identify the same origin root.
    if path == "/" and canonical == [ORIGIN]:
        canonical = [ORIGIN + "/"]
    require(canonical == [ORIGIN + path], "missing, incorrect or duplicate canonical")
    require("unimalia" in meta.title.lower(), "page title missing UNIMALIA")
    require("noindex" not in (headers.get("x-robots-tag", "") + " ".join(meta.robots)).lower(),
            "public page marked noindex")
    require(headers.get("x-content-type-options", "").lower() == "nosniff", "missing nosniff")
    require("max-age=" in headers.get("strict-transport-security", ""), "missing HSTS")
    require(headers.get("x-frame-options", "").upper() == "DENY", "missing frame protection")
    require(headers.get("referrer-policy", "") == "strict-origin-when-cross-origin", "incorrect referrer policy")
    require("permissions-policy" in headers, "missing permissions policy")
    csp = headers.get("content-security-policy", "").lower()
    for directive in ("default-src 'none'", "object-src 'none'", "frame-ancestors 'none'"):
        require(directive in csp, f"missing CSP directive: {directive}")
    require("x-powered-by" not in headers, "unnecessary framework disclosure")


def brand_metadata(path, meta):
    def local(value):
        return value[len(ORIGIN):] if value and value.startswith(ORIGIN + "/") else value

    icons = [(local(href), sizes) for href, sizes in meta.icons]
    require(("/favicon-96x96.png", "96x96") in icons, "current 96px favicon missing")
    require(all(href in BRAND_ASSETS for href, _ in icons), "unexpected favicon URL")
    require([local(href) for href in meta.manifests] == ["/manifest.webmanifest"], "incorrect manifest URL")
    if path in ("/", "/chi-siamo", "/scopri-unimalia"):
        require(bool(meta.social_images) and all(local(img) == "/logo-512.png" for img in meta.social_images),
                "incorrect social preview logo")


def brand_asset(path, status, headers, body):
    require(status == 200, f"brand asset returned {status}")
    require(headers.get("content-type", "").split(";", 1)[0].strip().lower() in BRAND_ASSETS[path],
            "incorrect brand asset content type")
    require(body == (PUBLIC_DIR / path.lstrip("/")).read_bytes(), "live brand asset differs from repository")


def brand_manifest(status, headers, body):
    require(status == 200, f"manifest returned {status}")
    require(headers.get("content-type", "").split(";", 1)[0].strip().lower() in ("application/manifest+json", "application/json"),
            "incorrect manifest content type")
    manifest = json.loads(body)
    expected = json.loads((PUBLIC_DIR / "site.webmanifest").read_text(encoding="utf-8"))
    require(manifest == expected, "live manifest differs from repository")


def generated_manifest(status, headers, body):
    require(status == 200, f"generated manifest returned {status}")
    require(headers.get("content-type", "").split(";", 1)[0].strip().lower() in ("application/manifest+json", "application/json"),
            "incorrect generated manifest content type")
    manifest = json.loads(body)
    expected = json.loads((PUBLIC_DIR / "site.webmanifest").read_text(encoding="utf-8"))
    require(all(manifest.get(key) == expected[key] for key in ("name", "short_name", "icons", "display", "theme_color", "background_color")),
            "generated manifest brand differs from static manifest")
    require(manifest.get("start_url") == "/", "incorrect generated manifest start URL")


def public_with_brand(path, status, headers, body):
    public_page(path, status, headers, body)
    brand_metadata(path, PageMetadata(body))


def private_page(path, status, headers, body):
    require(status == 200, f"expected login/private shell HTTP 200, got {status}")
    require("noindex" in headers.get("x-robots-tag", "").lower(), "missing private noindex")
    require("no-store" in headers.get("cache-control", "").lower(), "missing private no-store")


def sitemap(status, headers, body):
    require(status == 200, f"sitemap returned {status}")
    root = ET.fromstring(body)
    urls = [node.text for node in root.findall("s:url/s:loc", NS)]
    require(len(urls) == len(set(urls)), "duplicate sitemap URL")
    require(all(ORIGIN + p in urls for p in PUBLIC), "required public page missing from sitemap")
    require(all(u and u.startswith(ORIGIN + "/") for u in urls), "noncanonical sitemap host")
    forbidden = ("/api/", "/profilo", "/login", "/superadmin", "/claim/", "/identita/",
                 "/professionisti/dashboard", "/professionisti/animali", "/professionisti/login")
    require(not any(u[len(ORIGIN):].startswith(forbidden) for u in urls), "private route in sitemap")


def robots(status, headers, body):
    require(status == 200, f"robots.txt returned {status}")
    rules = {line.strip().lower() for line in body.splitlines() if not line.lstrip().startswith("#")}
    require("sitemap: " + ORIGIN + "/sitemap.xml" in rules, "missing sitemap declaration")
    require("disallow: /" not in rules, "production crawl blocked")
    for path in ("/api/", "/superadmin/", "/professionisti/dashboard"):
        require("disallow: " + path in rules, f"missing robots rule for {path}")


def security_txt(status, headers, body):
    require(status == 200, f"security.txt returned {status}")
    require("text/plain" in headers.get("content-type", ""), "security.txt not text/plain")
    fields = dict(line.split(":", 1) for line in body.splitlines() if ":" in line)
    require(fields.get("Contact", "").strip().startswith(("mailto:", "https://")), "invalid contact")
    require(fields.get("Canonical", "").strip() == ORIGIN + "/.well-known/security.txt", "incorrect canonical")
    expiry = dt.datetime.fromisoformat(fields.get("Expires", "").strip().replace("Z", "+00:00"))
    require(expiry.tzinfo is not None, "security.txt expiry missing timezone")
    require(expiry > dt.datetime.now(dt.timezone.utc) + dt.timedelta(days=30),
            "security.txt expired or renewal due within 30 days")


def denied(path, status, headers, body):
    require(status in (401, 403), f"anonymous request not rejected (HTTP {status})")
    require("application/json" in headers.get("content-type", ""),
            "blocked outside application; anonymous API authorization not verified")
    require("noindex" in headers.get("x-robots-tag", "").lower(), "missing API noindex")


def debug(status, headers, body):
    require(status == 404, f"debug route must return 404 (got {status})")


def run():
    checks = [(p, lambda s, h, b, p=p: public_with_brand(p, s, h, b)) for p in PUBLIC]
    checks += [(p, lambda s, h, b, p=p: private_page(p, s, h, b)) for p in PRIVATE]
    checks += [(p, lambda s, h, b, p=p: denied(p, s, h, b)) for p in ANONYMOUS_DENIED]
    checks += [("/sitemap.xml", sitemap), ("/robots.txt", robots),
               ("/.well-known/security.txt", security_txt), ("/api/debug/status", debug)]
    checks += [(p, lambda s, h, b, p=p: brand_asset(p, s, h, b)) for p in BRAND_ASSETS]
    checks += [("/site.webmanifest", brand_manifest), ("/manifest.webmanifest", generated_manifest)]
    failed = blocked = 0
    for path, validate in checks:
        try:
            response = fetch(path)
            if response[1].get("cf-mitigated", "").lower() == "challenge":
                raise ChallengeError()
            validate(*response)
            print(f"PASS {path}", flush=True)
        except ChallengeError:
            blocked += 1
            print(f"BLOCKED {path}: Cloudflare challenge; application not verified", flush=True)
        except AuditError as exc:
            failed += 1
            print(f"FAIL {path}: {exc}", flush=True)
        except (ValueError, ET.ParseError, OSError, subprocess.SubprocessError):
            failed += 1
            print(f"FAIL {path}: invalid response or transport error", flush=True)
    print(f"{len(checks) - failed - blocked}/{len(checks)} passed; {failed} failed; {blocked} blocked")
    # Nonzero if incomplete, so an edge challenge is never counted as a pass.
    return 1 if failed else 2 if blocked else 0


if __name__ == "__main__":
    sys.exit(run())
