import { Router } from 'express';
import { OrganizerDashboardController } from './organizer-dashboard.controller';
import { authenticate, authorize } from '../../../middleware/auths.middleware';

export const OrganizerDashboardRoute = Router();

// FEATURE 2 - NOMOR 3: Dashboard Overview EO
OrganizerDashboardRoute.get(
  '/overview',
  authenticate,
  authorize(['EO']),
  OrganizerDashboardController.getDashboardOverview,
);

// FEATURE 2 - NOMOR 3: Statistics Visualization EO
OrganizerDashboardRoute.get(
  '/statistics',
  authenticate,
  authorize(['EO']),
  OrganizerDashboardController.getDashboardStatistics,
);

// FEATURE 2 - NOMOR 3: Organizer Events EO
OrganizerDashboardRoute.get(
  '/events',
  authenticate,
  authorize(['EO']),
  OrganizerDashboardController.getOrganizerEvents,
);

// FEATURE 2 - NOMOR 3: Organizer Event Detail EO
OrganizerDashboardRoute.get(
  '/events/:eventId',
  authenticate,
  authorize(['EO']),
  OrganizerDashboardController.getOrganizerEventDetail,
);

// FEATURE 2 - NOMOR 3: Organizer Transactions EO
OrganizerDashboardRoute.get(
  '/transactions',
  authenticate,
  authorize(['EO']),
  OrganizerDashboardController.getOrganizerTransactions,
);

// FEATURE 2 - NOMOR 3: Organizer Attendees EO
OrganizerDashboardRoute.get(
  '/attendees',
  authenticate,
  authorize(['EO']),
  OrganizerDashboardController.getOrganizerAttendees,
);

// FEATURE 2 - NOMOR 3: Organizer Transaction Detail EO
OrganizerDashboardRoute.get(
  '/transactions/:transactionCode',
  authenticate,
  authorize(['EO']),
  OrganizerDashboardController.getOrganizerTransactionDetail,
);

// FEATURE 2 - NOMOR 3: Organizer Confirm Payment EO
OrganizerDashboardRoute.patch(
  '/transactions/:transactionCode/confirm',
  authenticate,
  authorize(['EO']),
  OrganizerDashboardController.confirmOrganizerPayment,
);
