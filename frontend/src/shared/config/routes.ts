/**
 * Every page path in one place (GEN-14), so links, redirects and the route guard never drift apart.
 * Teammates add their pages here when they create them. Section ownership follows the Jira stories.
 */
export const ROUTES = {
  home: '/',
  login: '/login',
  register: '/register',
  // ACC-07
  forgotPassword: '/forgot-password',
  resetPassword: '/reset-password',
  // ACC-02
  verifyEmail: '/verify-email',
  sessionRefresh: '/session/refresh',
  busy: '/busy',

  flights: '/flights',
  hotels: '/hotels',
  itineraries: '/itineraries',
  blog: '/blog',

  account: '/account',
  changePassword: '/account/change-password',
  notifications: '/account/notifications',
  // BON-02
  favourites: '/account/favourites',

  bookings: '/bookings',
  myItineraries: '/itineraries/mine',
  newItinerary: '/itineraries/mine/new',
  myPosts: '/blog/mine',
  newPost: '/blog/mine/new',
  checkoutFlight: '/checkout/flight',
  checkoutHotel: '/checkout/hotel',

  admin: '/admin',
  airlineDashboard: '/moderator/airline',
  hotelDashboard: '/moderator/hotel',

  designSystem: '/design-system',

  // FE-05
  adminBookings: '/admin/bookings',
  adminAnalytics: '/admin/analytics',
  adminAuditLogs: '/admin/audit-logs',
  adminAccounts: '/admin/accounts',
  adminProviders: '/admin/providers',
  // FE-15
  adminReports: '/admin/reports',
  // FE-10
  bookingFlights: '/bookings/flights',
  bookingHotels: '/bookings/hotels',
} as const;
