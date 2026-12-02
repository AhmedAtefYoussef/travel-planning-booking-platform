import { CalendarCheck, ScrollText, type LucideIcon } from 'lucide-react';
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
    href: ROUTES.adminBookings,
    title: 'Bookings',
    description:
      'Every flight booking and hotel reservation, with filters by type, status and dates.',
    icon: CalendarCheck,
  },
  {
    href: ROUTES.adminAuditLogs,
    title: 'Audit log',
    description:
      'Who did what and when: admin and moderator actions, newest first.',
    icon: ScrollText,
  },
];
