// UI labels only: never pass clinical text, documents, identifiers or user content
// to this catalogue. A new locale must be reviewed before it is selectable.
const italian = {
  about: "Chi siamo", lost: "Smarrimenti", found: "Trovati / Avvistati",
  reunions: "Lieti Fine", adoption: "Adozioni", installApp: "Installa l’app", services: "Servizi",
  identity: "Identità animale", professionals: "Area professionisti",
  profile: "Profilo", contact: "Contattaci", language: "Lingua",
  partial: "Solo la navigazione è tradotta. Le altre sezioni sono in italiano.",
  mainNav: "Navigazione principale", navigation: "Navigazione",
  openMenu: "Apri menu", closeMenu: "Chiudi menu", menu: "Menu",
  signIn: "Accedi", signUp: "Iscriviti", signOut: "Esci",
  home: "Vai alla home UNIMALIA", explore: "Esplora", info: "Informazioni",
  privacy: "Privacy", cookies: "Cookie", terms: "Termini",
} as const;

export type MessageKey = keyof typeof italian;
type Messages = Record<MessageKey, string>;
type LocaleDefinition = { name: string; direction: "ltr" | "rtl"; messages: Messages };

// Keys are BCP 47 language tags. Regional/script variants can be registered
// without changing routes; the allowlist avoids reflecting arbitrary input.
export const localeCatalog: Readonly<Record<string, LocaleDefinition>> = {
  it: { name: "Italiano", direction: "ltr", messages: italian },
  en: { name: "English", direction: "ltr", messages: {
    about: "About us", lost: "Lost pets", found: "Found / Sighted", reunions: "Reunions",
    adoption: "Adoption", installApp: "Install the app", services: "Services", identity: "Animal identity",
    professionals: "Professional area", profile: "Profile", contact: "Contact us", language: "Language",
    partial: "Navigation is translated. Other sections are in Italian.",
    mainNav: "Main navigation", navigation: "Navigation", openMenu: "Open menu",
    closeMenu: "Close menu", menu: "Menu", signIn: "Sign in", signUp: "Sign up", signOut: "Sign out",
    home: "Go to the UNIMALIA homepage", explore: "Explore", info: "Information",
    privacy: "Privacy", cookies: "Cookies", terms: "Terms",
  }},
  fr: { name: "Français", direction: "ltr", messages: {
    about: "Qui sommes-nous", lost: "Animaux perdus", found: "Trouvés / Aperçus", reunions: "Retrouvailles",
    adoption: "Adoptions", installApp: "Installer l’application", services: "Services", identity: "Identité animale",
    professionals: "Espace professionnels", profile: "Profil", contact: "Contactez-nous", language: "Langue",
    partial: "La navigation est traduite. Les autres sections sont en italien.",
    mainNav: "Navigation principale", navigation: "Navigation", openMenu: "Ouvrir le menu",
    closeMenu: "Fermer le menu", menu: "Menu", signIn: "Connexion", signUp: "S’inscrire", signOut: "Déconnexion",
    home: "Accéder à l’accueil UNIMALIA", explore: "Explorer", info: "Informations",
    privacy: "Confidentialité", cookies: "Cookies", terms: "Conditions",
  }},
  de: { name: "Deutsch", direction: "ltr", messages: {
    about: "Über uns", lost: "Vermisste Tiere", found: "Gefunden / Gesichtet", reunions: "Wiedervereint",
    adoption: "Adoption", installApp: "App installieren", services: "Dienste", identity: "Tieridentität",
    professionals: "Fachbereich", profile: "Profil", contact: "Kontakt", language: "Sprache",
    partial: "Die Navigation ist übersetzt. Die übrigen Bereiche sind auf Italienisch.",
    mainNav: "Hauptnavigation", navigation: "Navigation", openMenu: "Menü öffnen",
    closeMenu: "Menü schließen", menu: "Menü", signIn: "Anmelden", signUp: "Registrieren", signOut: "Abmelden",
    home: "Zur UNIMALIA-Startseite", explore: "Entdecken", info: "Informationen",
    privacy: "Datenschutz", cookies: "Cookies", terms: "Bedingungen",
  }},
  es: { name: "Español", direction: "ltr", messages: {
    about: "Quiénes somos", lost: "Animales perdidos", found: "Encontrados / Avistados", reunions: "Reencuentros",
    adoption: "Adopciones", installApp: "Instalar la aplicación", services: "Servicios", identity: "Identidad animal",
    professionals: "Área profesional", profile: "Perfil", contact: "Contacto", language: "Idioma",
    partial: "La navegación está traducida. Las demás secciones están en italiano.",
    mainNav: "Navegación principal", navigation: "Navegación", openMenu: "Abrir menú",
    closeMenu: "Cerrar menú", menu: "Menú", signIn: "Acceder", signUp: "Registrarse", signOut: "Salir",
    home: "Ir al inicio de UNIMALIA", explore: "Explorar", info: "Información",
    privacy: "Privacidad", cookies: "Cookies", terms: "Condiciones",
  }},
};
export const DEFAULT_LOCALE = "it";
export const LOCALE_STORAGE_KEY = "unimalia.ui-language.v1";

function supported(tag: string) {
  return Object.prototype.hasOwnProperty.call(localeCatalog, tag);
}

export function resolveLocale(input: unknown): string {
  if (typeof input !== "string" || input.length > 80) return DEFAULT_LOCALE;
  try {
    const canonical = Intl.getCanonicalLocales(input)[0];
    if (!canonical) return DEFAULT_LOCALE;
    if (supported(canonical)) return canonical;
    const locale = new Intl.Locale(canonical);
    if (supported(locale.baseName)) return locale.baseName;
    if (locale.script && supported(locale.language + "-" + locale.script)) {
      return locale.language + "-" + locale.script;
    }
    if (supported(locale.language)) return locale.language;
  } catch {
    // Invalid tags, unsupported languages and storage corruption fall back safely.
  }
  return DEFAULT_LOCALE;
}

export function getLocale(input: unknown): LocaleDefinition {
  return localeCatalog[resolveLocale(input)];
}

export function translate(input: unknown, key: MessageKey): string {
  return getLocale(input).messages[key] || italian[key];
}
