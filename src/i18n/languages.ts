/** The supported UI languages (kept apart from i18n so data formats can use them without loading the texts). */
export const LANGUAGES = ['de', 'en'] as const;
export type Language = (typeof LANGUAGES)[number];
export type Localized = Record<Language, string>;
