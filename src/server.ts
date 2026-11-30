
import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import { corsOptions } from './config/cors.config';
import { errorMiddleware } from './middleware/error.middleware';

// ==========================================
// GLENN - FEATURE 2 NOMOR 1
// Authentication & Access
// ==========================================
import { AuthsRoute } from './features/feature-2/auths/auths.route';

// ==========================================
// GLENN - FEATURE 2 NOMOR 2
// Customer & EO Profile
// ==========================================
import { ProfilesRoute } from './features/feature-2/profiles/profiles.route';
import { PointsRoute } from './features/feature-2/points/points.route';
import { CouponsRoute } from './features/feature-2/coupons/coupons.route';
import { OrganizerBankAccountsRoute } from './features/feature-2/organizer-bank-accounts/organizer-bank-accounts.route';
import { OrganizerDashboardRoute } from './features/feature-2/organizer-dashboard/organizer-dashboard.route';
import cookieParser from 'cookie-parser';

// ========================================
// JOVIN - FEATURE 1
// Events, Categories & Event Vouchers
// ========================================
import { EventsRoute } from "./features/events/events.route";
import { CategoriesRoute } from "./features/categories/categories.route";
import { VoucherRoute } from "./features/eventVoucher/voucher.route";

// ========================================
// JOVIN - FEATURE 1
// Transactions, Payment Proofs, Reviews & Notifications
// ========================================
import { BankAccountsRoute } from "./features/bankAccounts/bankAccounts.route";
import { TransactionsRoute } from "./features/transactions/transactions.route";
import { PaymentProofsRoute } from "./features/paymentProofs/paymentProofs.route";
import { OrganizerStatisticsRoute } from "./features/organizerStatistics/organizerStatistics.route";
import { ReviewsRoute } from "./features/reviews/reviews.route";
import { NotificationsRoute } from "./features/notifications/notifications.route";
import { startTransactionsJob } from "./jobs/transactions.job";

const PORT: number = parseInt(process.env.PORT!);
const API_PREFIX: string = process.env.API_PREFIX!;
const app = express();

// CORS configuration
app.use(cors(corsOptions));

// Parse JSON request body
app.use(express.json());

// Parse cookies for JWT authentication
app.use(cookieParser());

// ==========================================
// GLENN - FEATURE 2 NOMOR 1
// Authentication & Access Routes
// ==========================================
app.use(`${API_PREFIX}/auth`, AuthsRoute);

// ==========================================
// GLENN - FEATURE 2 NOMOR 2
// Customer & EO Profile Routes
// ==========================================
app.use(`${API_PREFIX}/profiles`, ProfilesRoute);

// FEATURE 2 - NOMOR 2: Organizer Bank Accounts
app.use(`${API_PREFIX}/organizer-bank-accounts`, OrganizerBankAccountsRoute);

// FEATURE 2 - NOMOR 3: Organizer Dashboard
app.use(`${API_PREFIX}/organizer-dashboard`, OrganizerDashboardRoute);

// ==========================================
// GLENN - FEATURE 2 NOMOR 1
// Referral Points & Expiration Routes
// ==========================================
app.use(`${API_PREFIX}/points`, PointsRoute);

// FEATURE 2 - NOMOR 1: System Reward Coupons
app.use(`${API_PREFIX}/coupons`, CouponsRoute);

// ========================================
// JOVIN - FEATURE 1
// Events, Categories & Event Voucher Routes
// ========================================
app.use(`${API_PREFIX}/events`, EventsRoute);
app.use(`${API_PREFIX}/categories`, CategoriesRoute);
app.use(`${API_PREFIX}/vouchers`, VoucherRoute);

// ========================================
// JOVIN - FEATURE 1
// Transactions, Payment Proofs, Reviews & Notifications Routes
// ========================================
app.use(`${API_PREFIX}/transactions`, TransactionsRoute);
app.use(`${API_PREFIX}/bank-accounts`, BankAccountsRoute);
app.use(`${API_PREFIX}/payment-proofs`, PaymentProofsRoute);
app.use(`${API_PREFIX}/organizer/statistics`, OrganizerStatisticsRoute);
app.use(`${API_PREFIX}/reviews`, ReviewsRoute);
app.use(`${API_PREFIX}/notifications`, NotificationsRoute);

// ==========================================
// GLOBAL ERROR HANDLING
// Wajib dipasang setelah semua routes
// ==========================================
app.use(errorMiddleware);

// Start server only in development
if (process.env.NODE_ENV === 'development') {
  app.listen(PORT, () => {
    console.log(`Application Running On Port ${PORT}`);
  });

  // auto-expire & auto-cancel transaksi tiap menit (production pakai POST /transactions/jobs/expire)
  startTransactionsJob();
}

export default app;
