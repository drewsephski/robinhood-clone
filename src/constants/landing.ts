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
export const description = 'Explore stocks, ETFs, and crypto in one place.';
export const notice = 'Independent investing demo. Not affiliated with Robinhood.';
