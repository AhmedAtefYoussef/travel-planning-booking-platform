import {
  BarChart3,
  Building2,
  CalendarCheck,
  Flag,
  ScrollText,
  Users,
  type LucideIcon,
} from 'lucide-react';
import { ROUTES } from '@/shared/config/routes';

export type AdminSection = {
  href: string;
  title: string;
  description: string;
  icon: LucideIcon;
};

/** The cards of the admin overview. Adding an admin section is one more entry here. */
export const ADMIN_SECTIONS: readonly AdminSection[] = [
  {
    href: ROUTES.adminAccounts,
    title: 'Accounts',
    description:
      'Find accounts, create moderators, reset passwords, suspend or reactivate.',
    icon: Users,
  },
  {
    href: ROUTES.adminProviders,
    title: 'Providers',
    description:
      'Airlines and hotels: deactivate one to hide it from search, or bring it back.',
    icon: Building2,
  },
  {
    href: ROUTES.adminBookings,
    title: 'Bookings',
    description:
      'Every flight booking and hotel reservation, with filters by type, status and dates.',
    icon: CalendarCheck,
  },
  {
    href: ROUTES.adminAnalytics,
    title: 'Analytics',
    description:
      'Bookings and revenue per airline and hotel over a period, with a daily chart.',
    icon: BarChart3,
  },
  {
    href: ROUTES.adminReports,
    title: 'Reports',
    description:
      'Reported posts, comments, reviews and itineraries: dismiss, hide or delete.',
    icon: Flag,
  },
  {
    href: ROUTES.adminAuditLogs,
    title: 'Audit log',
    description:
      'Who did what and when: admin and moderator actions, newest first.',
    icon: ScrollText,
  },
];
