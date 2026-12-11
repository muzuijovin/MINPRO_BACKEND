import { Router } from 'express';
import { authenticate, authorize } from '../../middleware/auths.middleware';
import { uploadMiddleware } from '../../middleware/upload.middleware';
import { TransactionsController } from './transactions.controller';

export const TransactionsRoute = Router();

// FEATURE 1: Customer checkout tiket
TransactionsRoute.post(
  '/',
  authenticate,
  authorize(['CUSTOMER']),
  TransactionsController.checkout,
);

// FEATURE 1: Riwayat transaksi Customer
TransactionsRoute.get(
  '/',
  authenticate,
  authorize(['CUSTOMER']),
  TransactionsController.getMyTransactions,
);

// FEATURE 1: Scheduler transaksi kedaluwarsa
TransactionsRoute.post(
  '/jobs/expire',
  TransactionsController.expireOverdueTransactions,
);

// FEATURE 1: Detail transaksi Customer
TransactionsRoute.get(
  '/:id',
  authenticate,
  authorize(['CUSTOMER']),
  TransactionsController.getTransactionDetail,
);

// FEATURE 1: Customer upload bukti pembayaran
TransactionsRoute.patch(
  '/:id/payment-proof',
  authenticate,
  authorize(['CUSTOMER']),
  uploadMiddleware(['jpg', 'jpeg', 'png', 'webp'], 'MEMORY').fields([
    { name: 'paymentProof', maxCount: 1 },
  ]),
  TransactionsController.uploadPaymentProof,
);

// FEATURE 1: Customer membatalkan pesanan
TransactionsRoute.patch(
  '/:id/cancel',
  authenticate,
  authorize(['CUSTOMER']),
  TransactionsController.cancelTransaction,
);