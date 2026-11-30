/** Fluent System Icons (Iconify "fluent" set), named by what they mean in this site. */
export const ICONS = {
  home: 'fluent:home-24-regular',
  topics: 'fluent:layer-24-regular',
  book: 'fluent:book-open-24-regular',
  search: 'fluent:search-24-regular',
  info: 'fluent:info-24-regular',
  mail: 'fluent:mail-24-regular',
  heart: 'fluent:heart-24-regular',
  'arrow-left': 'fluent:arrow-left-24-regular',
  download: 'fluent:arrow-download-24-regular',
  inbox: 'fluent:mail-inbox-24-regular',
  sliders: 'fluent:options-24-regular',
  user: 'fluent:person-24-regular',
  logout: 'fluent:sign-out-24-regular',
  plus: 'fluent:add-24-regular',
  grid: 'fluent:grid-24-regular',
  list: 'fluent:text-bullet-list-ltr-24-regular',
  menu: 'fluent:navigation-24-regular',
  file: 'fluent:document-24-regular',
  collapse: 'fluent:panel-left-contract-24-regular',
  expand: 'fluent:panel-left-expand-24-regular',
  close: 'fluent:dismiss-24-regular',
  clock: 'fluent:clock-24-regular',
  lightbulb: 'fluent:lightbulb-24-regular',
  question: 'fluent:question-circle-24-regular',
  people: 'fluent:people-24-regular',
  chat: 'fluent:chat-24-regular',
  sun: 'fluent:weather-sunny-24-regular',
  warm: 'fluent:drink-coffee-24-regular',
  moon: 'fluent:weather-moon-24-regular',
  drop: 'fluent:drop-24-regular',
  /** The Let’s Gather logo, from src/icons/mark.svg. */
  mark: 'mark',
} as const;

export type IconName = keyof typeof ICONS;

/** A titled group of sidebar links. */
export interface NavGroup {
  label: string;
  links: { href: string; label: string; icon: IconName; current?: boolean; badge?: number }[];
}
