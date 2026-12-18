/**
 * User-facing labels. English only for now; every screen reads its text from
 * here so a Filipino dictionary can be added later without touching components.
 */
const en = {
  org: {
    body: "Sangguniang Bayan",
    lgu: "Municipality of Del Gallego",
    province: "Camarines Sur",
    system: "SB LegisFlow 360",
  },
  public: {
    nav: {
      home: "Home",
      browse: "Browse",
      categories: "Subjects",
      about: "About",
    },
    tagline: "Ordinances, resolutions and other public records of the Sangguniang Bayan",
    searchPlaceholder: "Search ordinances and resolutions",
    search: "Search",
    privacy: "Privacy notice",
    disclaimer:
      "This site provides copies for reference. Certified true copies and original records remain with the Office of the SB Secretary.",
  },
  console: {
    title: "Secretary Console",
    nav: {
      dashboard: "Command Board",
      newMatter: "New matter",
      registry: "Registry",
      calendar: "Calendar",
      documents: "Documents",
      actions: "Actions & deadlines",
      settings: "Settings",
    },
  },
  members: {
    title: "Members Portal",
    nav: {
      home: "My home",
      matters: "Matters",
      calendar: "Calendar & invites",
      committees: "My committees",
      notifications: "Notifications",
      board: "Management view",
    },
  },
  auth: {
    signIn: "Sign in",
    signingIn: "Signing in…",
    signOut: "Sign out",
    signedInAs: "Signed in as",
    subtitle: "Sign in to the Secretary Console or Members Portal",
    email: "Email",
    password: "Password",
    missingFields: "Enter your email and password.",
    invalid: "That email and password do not match an account.",
    inactive: "This account is not active. Please contact the Office of the SB Secretary.",
    notConfigured: "Sign-in is not available yet: no database is connected.",
    help: "Accounts are created by the Office of the SB Secretary. Contact the office if you cannot sign in.",
    backToPublic: "Back to the public site",
  },
  roles: {
    admin: "SB Secretary",
    staff: "Legislative staff",
    presiding_officer: "Presiding Officer",
    member: "SB Member",
  },
  common: {
    comingSoon: "Coming in a later step",
    skipToContent: "Skip to main content",
  },
} as const;

export type Labels = typeof en;

const dictionaries: Record<"en", Labels> = { en };

export type Locale = keyof typeof dictionaries;

export function getLabels(locale: Locale = "en"): Labels {
  return dictionaries[locale];
}

export const t = getLabels();
