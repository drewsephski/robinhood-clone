export const navigation = {
  Investing: '/explore?topic=investing',
  Learn: '/explore?topic=learn',
  Support: '/explore?topic=support',
} as const;

export const footerLinks = {
  Disclosures: '/explore?topic=disclosures',
  Privacy: '/explore?topic=privacy',
  Support: navigation.Support,
} as const;

export const actions = {
  'Open app': '/login',
  'Learn more': navigation.Learn,
} as const;

export const signup = '/login?mode=signup';
export const description = 'Trade stocks, ETFs, and crypto in one place.';
export const notice = 'Independent paper trading app. Not affiliated with Robinhood.';
