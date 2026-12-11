import type { Role } from '@/shared/api/types';
import { ROUTES } from '@/shared/config/routes';

export interface NavLink {
  href: string;
  label: string;
}

/** Discovery links everyone sees (guests included): search and community content. */
export const PUBLIC_LINKS: readonly NavLink[] = [
  { href: ROUTES.flights, label: 'Flights' },
  { href: ROUTES.hotels, label: 'Hotels' },
  { href: ROUTES.itineraries, label: 'Itineraries' },
  { href: ROUTES.blog, label: 'Blog' },
];

/** The signed-in user's own area, by role (GEN-14). Only links the role may open are shown. */
const ROLE_LINKS: Readonly<Record<Role, readonly NavLink[]>> = {
  USER: [
    { href: ROUTES.bookings, label: 'My bookings' },
    { href: ROUTES.myItineraries, label: 'My itineraries' },
    { href: ROUTES.favourites, label: 'Favourites' },
    { href: ROUTES.myPosts, label: 'My posts' },
    { href: ROUTES.newPost, label: 'Write a post' },
  ],
  ADMIN: [{ href: ROUTES.admin, label: 'Admin' }],
  AIRLINE_MODERATOR: [
    { href: ROUTES.airlineDashboard, label: 'Airline dashboard' },
  ],
  HOTEL_MODERATOR: [{ href: ROUTES.hotelDashboard, label: 'Hotel dashboard' }],
};

export function roleLinks(role: Role | null): readonly NavLink[] {
  return role ? ROLE_LINKS[role] : [];
}

/** Account menu entries for any signed-in user. */
export const ACCOUNT_LINKS: readonly NavLink[] = [
  { href: ROUTES.account, label: 'Profile' },
  { href: ROUTES.notifications, label: 'Notifications' },
  { href: ROUTES.changePassword, label: 'Change password' },
];

/** Whether `pathname` is `href` or a page below it (no false prefix matches like /bookingsx). */
function matches(pathname: string, href: string): boolean {
  if (href === ROUTES.home) return pathname === href;
  return pathname === href || pathname.startsWith(`${href}/`);
}

/** Every href the menus can show, so a nested section can claim its pages from its parent. */
const MENU_HREFS: readonly string[] = [
  ...PUBLIC_LINKS,
  ...Object.values(ROLE_LINKS).flat(),
  ...ACCOUNT_LINKS,
].map((link) => link.href);

/**
 * Whether a nav link is the current section (GEN-14). The most specific menu link wins, so on
 * /itineraries/mine only "My itineraries" is marked, not "Itineraries" as well.
 */
export function isActive(pathname: string, href: string): boolean {
  if (!matches(pathname, href)) return false;
  return !MENU_HREFS.some(
    (other) =>
      other.length > href.length &&
      other.startsWith(`${href}/`) &&
      matches(pathname, other),
  );
}

export interface FooterGroup {
  heading: string;
  links: readonly NavLink[];
}

const byHref = (links: readonly NavLink[], ...hrefs: string[]) =>
  links.filter((link) => hrefs.includes(link.href));

/**
 * Footer site map (GEN-14): links grouped by purpose. It is rendered without the session, so the
 * account group lists only pages every signed-in role may open; guests are sent to log in and back.
 * The notifications page is reached through the header bell (GEN-01), which only signed-in users get,
 * so the footer does not repeat it: a guest must see no Notifications link anywhere.
 */
export const FOOTER_GROUPS: readonly FooterGroup[] = [
  {
    heading: 'Plan & book',
    links: byHref(PUBLIC_LINKS, ROUTES.flights, ROUTES.hotels),
  },
  {
    heading: 'Community',
    links: byHref(PUBLIC_LINKS, ROUTES.itineraries, ROUTES.blog),
  },
  {
    heading: 'Your account',
    links: byHref(ACCOUNT_LINKS, ROUTES.account),
  },
];
