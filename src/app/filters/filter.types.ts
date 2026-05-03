export type AgeBracket =
  | 'age_pop55plus'
  | 'age_pop60plus'
  | 'age_pop65plus'
  | 'age_pop70plus'
  | 'age_pop75plus'
  | 'age_pop80plus'
  | 'age_pop85plus';

export type RaceKey =
  | 'race_whiteNonHispanic'
  | 'race_blackNonHispanic'
  | 'race_asianNonHispanic'
  | 'race_hispanicLatino';

export type LanguageKey =
  | 'language_spanish'
  | 'language_frenchHaitianCajun'
  | 'language_russianPolishSlavic'
  | 'language_otherIndoEuropean'
  | 'language_chinese'
  | 'language_vietnamese'
  | 'language_tagalog'
  | 'language_otherAsianPacific'
  | 'language_arabic';

export type IncomeBracket = 'well-below' | 'below' | 'at' | 'above' | 'well-above';

export type LayerMode = 'population' | 'homecareEligible' | 'homecareReceiving' | 'homecareGap';

export const LAYER_MODE_OPTIONS: { value: LayerMode; label: string; property: string }[] = [
  { value: 'population', label: 'Population', property: '' },
  { value: 'homecareEligible', label: 'HC Eligible', property: 'homecareEligible' },
  { value: 'homecareReceiving', label: 'HC Receiving', property: 'homecareReceiving' },
  { value: 'homecareGap', label: 'HC Gap', property: 'homecareGap' },
];

export const AGE_OPTIONS: { value: AgeBracket; label: string }[] = [
  { value: 'age_pop55plus', label: '55+' },
  { value: 'age_pop60plus', label: '60+' },
  { value: 'age_pop65plus', label: '65+' },
  { value: 'age_pop70plus', label: '70+' },
  { value: 'age_pop75plus', label: '75+' },
  { value: 'age_pop80plus', label: '80+' },
  { value: 'age_pop85plus', label: '85+' },
];

export const RACE_OPTIONS: { value: RaceKey; label: string }[] = [
  { value: 'race_whiteNonHispanic', label: 'White (non-Hispanic)' },
  { value: 'race_blackNonHispanic', label: 'Black (non-Hispanic)' },
  { value: 'race_asianNonHispanic', label: 'Asian (non-Hispanic)' },
  { value: 'race_hispanicLatino', label: 'Hispanic / Latino' },
];

export const LANGUAGE_OPTIONS: { value: LanguageKey; label: string }[] = [
  { value: 'language_spanish', label: 'Spanish' },
  { value: 'language_chinese', label: 'Chinese' },
  { value: 'language_vietnamese', label: 'Vietnamese' },
  { value: 'language_frenchHaitianCajun', label: 'French / Haitian Creole' },
  { value: 'language_russianPolishSlavic', label: 'Russian / Polish / Slavic' },
  { value: 'language_otherIndoEuropean', label: 'Other Indo-European' },
  { value: 'language_tagalog', label: 'Tagalog' },
  { value: 'language_otherAsianPacific', label: 'Other Asian / Pacific' },
  { value: 'language_arabic', label: 'Arabic' },
];

export const RADIUS_OPTIONS: { value: string; label: string }[] = [
  { value: '5', label: '5 mi' },
  { value: '10', label: '10 mi' },
  { value: '15', label: '15 mi' },
];

export const MA_MEDIAN_INCOME = 89_026;

export const INCOME_OPTIONS: { value: IncomeBracket; label: string; min: number; max: number }[] = [
  { value: 'well-below', label: '< $53k', min: 0, max: 53_400 },
  { value: 'below', label: '$53k–$76k', min: 53_401, max: 75_650 },
  { value: 'at', label: '$76k–$102k', min: 75_651, max: 102_350 },
  { value: 'above', label: '$102k–$134k', min: 102_351, max: 133_500 },
  { value: 'well-above', label: '> $134k', min: 133_501, max: 999_999 },
];
