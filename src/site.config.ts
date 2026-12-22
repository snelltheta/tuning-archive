// Site settings. Steve: this is the one file to edit for launch settings.
export default {
  /** Full address, used for canonical links, sitemaps and share images. */
  url: 'https://tuningarchive.com',
  name: 'Tuning Archive',
  /** Store link for the fuller app. Leave null until the app exists. */
  appLink: null as null | { url: string; label: string; badge: string; supportedTunings: string[] },
  /** Cookie-free counter. provider: null | 'goatcounter' | 'plausible' */
  analytics: {
    provider: null as null | 'goatcounter' | 'plausible',
    /** GoatCounter: your code, as in https://CODE.goatcounter.com */
    goatcounterCode: '',
    /** Plausible: the domain as entered in Plausible */
    plausibleDomain: 'tuningarchive.com',
  },
};
