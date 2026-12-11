import { randomUUID } from 'crypto';
import { prisma } from '../../config/prisma-client.config';
import { AppError } from '../../errors/app.error';
import { Prisma } from '../../generated/prisma/client';
import { cloudinaryUpload } from '../../lib/claudinary.lib';
import { NotificationsService as NotificationsServices } from '../feature-2/notifications/notifications.service';
import {
  TransactionsCreateSchema,
  TransactionsGetDetailSchema,
  TransactionsGetSchema,
  TransactionsUploadProofSchema,
} from '../../validatiors/transactions.validator';

const eventSelect = {
  id: true,
  title: true,
  slug: true,
  location: true,
  coverImageUrl: true,
  startsAt: true,
  endsAt: true,
  organizer: {
    select: {
      organizationName: true,
    },
  },
} satisfies Prisma.EventsSelect;

type PrismaTx = Parameters<Parameters<typeof prisma.$transaction>[0]>[0];

type TransactionToRestore = {
  id: string;
  customerId: string;
  eventId: string;
  eventVoucherId: string | null;
  userCouponId: string | null;
  quantity: number;
  pointUsed: number;
};

type TransactionToClose = TransactionToRestore & {
  transactionCode: string;
  events: {
    title: string;
    organizer: {
      userId: string;
    };
  };
};

const PAYMENT_DEADLINE_MINUTES = 10;
const CONFIRMATION_DEADLINE_DAYS = 3;
const REFUNDED_POINTS_EXPIRY_MONTHS = 3;

export class TransactionsServices {
  // FEATURE 1: Customer checkout tiket
  static async checkout(
    { body }: TransactionsCreateSchema,
    customerId: string,
  ) {
    const now = new Date();

    const findCustomerById = await prisma.users.findFirst({
      where: {
        id: customerId,
        deletedAt: null,
      },
    });

    if (!findCustomerById) {
      throw new AppError(404, 'Customer not found');
    }

    const findEventById = await prisma.events.findFirst({
      where: {
        id: body.eventId,
        deletedAt: null,
      },
    });

    if (!findEventById) {
      throw new AppError(404, 'Event not found');
    }

    const findActiveTransaction = await prisma.transactions.findFirst({
      where: {
        customerId,
        eventId: body.eventId,
        deletedAt: null,
        status: {
          in: ['WAITING_FOR_PAYMENT', 'WAITING_FOR_CONFIRMATION', 'PAID'],
        },
      },
    });

    if (findActiveTransaction) {
      throw new AppError(
        409,
        'You already have an active transaction for this event',
      );
    }

    if (findEventById.startsAt && findEventById.startsAt <= now) {
      throw new AppError(400, 'Event has already started');
    }

    if (findEventById.quota < body.quantity) {
      throw new AppError(400, `Only ${findEventById.quota} seats left`);
    }

    const isFreeEvent = findEventById.typePrice === 'FREE';

    if (
      isFreeEvent &&
      (body.eventVoucherId || body.userCouponId || body.pointUsed > 0)
    ) {
      throw new AppError(
        400,
        'Voucher, coupon and points cannot be used on a free event',
      );
    }

    const findBankAccountById = await prisma.organizerBankAccounts.findFirst({
      where: {
        id: body.bankAccountId,
        organizerId: findEventById.organizerId,
        isActive: true,
        deletedAt: null,
      },
    });

    if (!findBankAccountById) {
      throw new AppError(404, 'Bank account not found for this event');
    }

    const ticketPrice = Number(findEventById.price);
    const subtotal = ticketPrice * body.quantity;

    let voucherDiscount = 0;

    if (body.eventVoucherId) {
      const findVoucherById = await prisma.eventVoucher.findFirst({
        where: {
          id: body.eventVoucherId,
          eventId: body.eventId,
          isActive: true,
          deletedAt: null,
          quota: { gt: 0 },
          startAt: { lte: now },
          endAt: { gte: now },
        },
      });

      if (!findVoucherById) {
        throw new AppError(400, 'Voucher is invalid or expired');
      }

      voucherDiscount = Math.floor(
        (subtotal * Number(findVoucherById.discountPercentage)) / 100,
      );
    }

    let couponDiscount = 0;

    if (body.userCouponId) {
      const findCouponById = await prisma.coupons.findFirst({
        where: {
          id: body.userCouponId,
          userId: customerId,
          isActive: true,
          deletedAt: null,
          quota: { gt: 0 },
          startAt: { lte: now },
          endAt: { gte: now },
        },
      });

      if (!findCouponById) {
        throw new AppError(400, 'Coupon is invalid or expired');
      }

      couponDiscount = Math.floor(
        (subtotal * Number(findCouponById.discountPercentage)) / 100,
      );
    }

    const amountAfterDiscount = Math.max(
      subtotal - voucherDiscount - couponDiscount,
      0,
    );

    if (body.pointUsed > amountAfterDiscount) {
      throw new AppError(
        400,
        `Points used cannot exceed Rp${amountAfterDiscount}`,
      );
    }

    const pointDiscount = body.pointUsed;
    const finalAmount = amountAfterDiscount - pointDiscount;

    const isPaid = finalAmount === 0;

    return await prisma.$transaction(async (tx) => {
      const updateEventQuota = await tx.events.updateMany({
        where: {
          id: body.eventId,
          quota: { gte: body.quantity },
        },
        data: {
          quota: {
            decrement: body.quantity,
          },
        },
      });

      if (updateEventQuota.count === 0) {
        throw new AppError(400, 'Seats are no longer available');
      }

      if (body.eventVoucherId) {
        const updateVoucherQuota = await tx.eventVoucher.updateMany({
          where: {
            id: body.eventVoucherId,
            quota: { gt: 0 },
          },
          data: {
            quota: { decrement: 1 },
          },
        });

        if (updateVoucherQuota.count === 0) {
          throw new AppError(400, 'Voucher quota has run out');
        }
      }

      if (body.userCouponId) {
        const updateCouponQuota = await tx.coupons.updateMany({
          where: {
            id: body.userCouponId,
            quota: { gt: 0 },
          },
          data: {
            quota: { decrement: 1 },
          },
        });

        if (updateCouponQuota.count === 0) {
          throw new AppError(400, 'Coupon quota has run out');
        }
      }

      if (body.pointUsed > 0) {
        await this.usePoints(tx, customerId, body.pointUsed, now);
      }

      return await tx.transactions.create({
        data: {
          customerId,
          eventId: body.eventId,
          bankAccountId: body.bankAccountId,
          eventVoucherId: body.eventVoucherId ?? null,
          userCouponId: body.userCouponId ?? null,
          quantity: body.quantity,
          ticketPrice,
          transactionCode: this.generateTransactionCode(),
          subtotal,
          voucherDiscount,
          couponDiscount,
          pointUsed: body.pointUsed,
          pointDiscount,
          finalAmount,
          status: isPaid ? 'PAID' : 'WAITING_FOR_PAYMENT',
          paymentDeadline: isPaid
            ? null
            : new Date(now.getTime() + PAYMENT_DEADLINE_MINUTES * 60 * 1000),
          confirmedAt: isPaid ? now : null,
          tickets: isPaid
            ? {
                create: Array.from({ length: body.quantity }, () => ({
                  issuedAt: now,
                })),
              }
            : undefined,
        },
        include: {
          tickets: true,
        },
      });
    });
  }

  // FEATURE 1: Riwayat transaksi Customer
  static async getMyTransactions(
    { query }: TransactionsGetSchema,
    customerId: string,
  ) {
    const offset = (query.page - 1) * query.limit;

    const where: Prisma.TransactionsWhereInput = {
      customerId,
      deletedAt: null,
    };

    if (query.status) {
      where.status = query.status;
    }

    if (query.eventId) {
      where.eventId = query.eventId;
    }

    if (query.search) {
      where.OR = [
        {
          transactionCode: {
            contains: query.search,
            mode: 'insensitive',
          },
        },
        {
          events: {
            title: {
              contains: query.search,
              mode: 'insensitive',
            },
          },
        },
      ];
    }

    const [transactions, totalTransactions] = await Promise.all([
      prisma.transactions.findMany({
        where,
        take: query.limit,
        skip: offset,
        include: {
          events: {
            select: eventSelect,
          },
          _count: {
            select: {
              tickets: true,
            },
          },
        },
        orderBy: {
          [query.sortBy]: query.order,
        },
      }),
      prisma.transactions.count({
        where,
      }),
    ]);

    const totalPage = Math.ceil(totalTransactions / query.limit);

    return {
      page: query.page,
      totalPage,
      limit: query.limit,
      transactions,
      totalTransactions,
    };
  }

  // FEATURE 1: Detail transaksi Customer
  static async getTransactionDetail(
    { params }: TransactionsGetDetailSchema,
    customerId: string,
  ) {
    const transaction = await prisma.transactions.findFirst({
      where: {
        id: params.id,
        customerId,
        deletedAt: null,
      },
      include: {
        events: {
          select: eventSelect,
        },
        bankEo: {
          select: {
            bankName: true,
            accountNumber: true,
            accountHolder: true,
          },
        },
        eventVoucher: {
          select: {
            code: true,
            discountPercentage: true,
          },
        },
        coupons: {
          select: {
            code: true,
            discountPercentage: true,
          },
        },
        paymentProofs: {
          where: {
            deletedAt: null,
          },
          orderBy: {
            uploadedAt: 'desc',
          },
        },
        tickets: {
          where: {
            deletedAt: null,
          },
          select: {
            id: true,
            status: true,
            issuedAt: true,
          },
        },
      },
    });

    if (!transaction) {
      throw new AppError(404, 'Transaction not found');
    }

    return transaction;
  }

  // FEATURE 1: Customer upload bukti pembayaran
  static async uploadPaymentProof(
    { params }: TransactionsUploadProofSchema,
    file: Express.Multer.File | undefined,
    customerId: string,
  ) {
    if (!file) {
      throw new AppError(422, 'Payment proof is required');
    }

    const now = new Date();

    const findTransactionById = await prisma.transactions.findFirst({
      where: {
        id: params.id,
        deletedAt: null,
      },
      include: {
        events: {
          include: {
            organizer: {
              select: {
                userId: true,
              },
            },
          },
        },
      },
    });

    if (!findTransactionById) {
      throw new AppError(404, 'Transaction not found');
    }

    if (findTransactionById.customerId !== customerId) {
      throw new AppError(403, 'You are not the owner of this transaction');
    }

    if (findTransactionById.status !== 'WAITING_FOR_PAYMENT') {
      throw new AppError(
        400,
        `Cannot upload payment proof, transaction status is ${findTransactionById.status}`,
      );
    }

    if (
      findTransactionById.paymentDeadline &&
      findTransactionById.paymentDeadline < now
    ) {
      throw new AppError(400, 'Payment deadline has passed');
    }

    const storagePath = await cloudinaryUpload(file.buffer);

    return await prisma.$transaction(async (tx) => {
      const updateTransaction = await tx.transactions.updateMany({
        where: {
          id: params.id,
          status: 'WAITING_FOR_PAYMENT',
        },
        data: {
          status: 'WAITING_FOR_CONFIRMATION',
          submittedProofAt: now,
          confirmationDeadline: new Date(
            now.getTime() + CONFIRMATION_DEADLINE_DAYS * 24 * 60 * 60 * 1000,
          ),
        },
      });

      if (updateTransaction.count === 0) {
        throw new AppError(400, 'Transaction status has changed');
      }

      await tx.paymentProofs.create({
        data: {
          transactionId: params.id,
          storagePath: `${storagePath}`,
          uploadedAt: now,
          reviewedBy: findTransactionById.events.organizer.userId,
        },
      });

      await NotificationsServices.createNotifications(tx, [
        {
          userId: findTransactionById.events.organizer.userId,
          transactionId: params.id,
          type: 'PAYMENT_PROOF_UPLOADED',
          title: 'New payment proof',
          message: `Transaction ${findTransactionById.transactionCode} for "${findTransactionById.events.title}" is waiting for your confirmation.`,
        },
      ]);

      return await tx.transactions.findUnique({
        where: {
          id: params.id,
        },
        include: {
          paymentProofs: true,
        },
      });
    });
  }

  // FEATURE 1: Customer membatalkan pesanan
  static async cancelTransaction(
    { params }: TransactionsGetDetailSchema,
    customerId: string,
  ) {
    const now = new Date();

    const transaction = await prisma.transactions.findFirst({
      where: {
        id: params.id,
        customerId,
        deletedAt: null,
      },
      include: {
        events: {
          select: {
            title: true,
            organizer: {
              select: {
                userId: true,
              },
            },
          },
        },
      },
    });

    if (!transaction) {
      throw new AppError(404, 'Transaction not found');
    }

    if (transaction.status !== 'WAITING_FOR_PAYMENT') {
      throw new AppError(
        400,
        'Only transactions waiting for payment can be cancelled',
      );
    }

    if (!transaction.paymentDeadline || transaction.paymentDeadline <= now) {
      throw new AppError(400, 'Payment deadline has passed');
    }

    const isCancelled = await this.closeTransaction(
      transaction,
      'WAITING_FOR_PAYMENT',
      'CANCELLED',
      now,
    );

    if (!isCancelled) {
      throw new AppError(409, 'Transaction status has changed');
    }

    return await this.getTransactionDetail({ params }, customerId);
  }

  // FEATURE 1: Scheduler transaksi kedaluwarsa
  static async expireOverdueTransactions() {
    const now = new Date();

    const includeEvent = {
      events: {
        select: {
          title: true,
          organizer: {
            select: {
              userId: true,
            },
          },
        },
      },
    };

    const overduePayments = await prisma.transactions.findMany({
      where: {
        status: 'WAITING_FOR_PAYMENT',
        paymentDeadline: {
          lt: now,
        },
        deletedAt: null,
      },
      include: includeEvent,
    });

    const overdueConfirmations = await prisma.transactions.findMany({
      where: {
        status: 'WAITING_FOR_CONFIRMATION',
        confirmationDeadline: {
          lt: now,
        },
        deletedAt: null,
      },
      include: includeEvent,
    });

    let expired = 0;

    for (const transaction of overduePayments) {
      const isUpdated = await this.closeTransaction(
        transaction,
        'WAITING_FOR_PAYMENT',
        'EXPIRED',
        now,
      );

      if (isUpdated) {
        expired++;
      }
    }

    let cancelled = 0;

    for (const transaction of overdueConfirmations) {
      const isUpdated = await this.closeTransaction(
        transaction,
        'WAITING_FOR_CONFIRMATION',
        'CANCELLED',
        now,
      );

      if (isUpdated) {
        cancelled++;
      }
    }

    return {
      expired,
      cancelled,
    };
  }

  // FEATURE 1: Menutup transaksi otomatis dan manual
  private static async closeTransaction(
    transaction: TransactionToClose,
    fromStatus: 'WAITING_FOR_PAYMENT' | 'WAITING_FOR_CONFIRMATION',
    toStatus: 'EXPIRED' | 'CANCELLED',
    now: Date,
  ) {
    const isCustomerCancellation =
      fromStatus === 'WAITING_FOR_PAYMENT' && toStatus === 'CANCELLED';

    return await prisma.$transaction(async (tx) => {
      const updateTransaction = await tx.transactions.updateMany({
        where: {
          id: transaction.id,
          customerId: transaction.customerId,
          deletedAt: null,
          status: fromStatus,
          ...(isCustomerCancellation
            ? {
                paymentDeadline: {
                  gt: now,
                },
              }
            : {}),
        },
        data:
          toStatus === 'EXPIRED'
            ? {
                status: 'EXPIRED',
                expiredAt: now,
              }
            : {
                status: 'CANCELLED',
                cancelledAt: now,
              },
      });

      if (updateTransaction.count === 0) {
        return false;
      }

      await this.restoreTransactionResources(tx, transaction, now);

      const { transactionCode, events } = transaction;

      // Pembatalan manual oleh Customer
      if (isCustomerCancellation) {
        await NotificationsServices.createNotifications(tx, [
          {
            userId: transaction.customerId,
            transactionId: transaction.id,
            type: 'TRANSACTION_CANCELLED',
            title: 'Transaction cancelled',
            message: `You cancelled your transaction for "${events.title}" (${transactionCode}). Your seats, voucher, coupon and points have been returned.`,
          },
          {
            userId: events.organizer.userId,
            transactionId: transaction.id,
            type: 'TRANSACTION_CANCELLED',
            title: 'Transaction cancelled by customer',
            message: `Transaction ${transactionCode} for "${events.title}" was cancelled by the customer.`,
          },
        ]);

        // Transaksi kedaluwarsa karena Customer belum membayar
      } else if (toStatus === 'EXPIRED') {
        await NotificationsServices.createNotifications(tx, [
          {
            userId: transaction.customerId,
            transactionId: transaction.id,
            type: 'TRANSACTION_EXPIRED',
            title: 'Transaction expired',
            message: `Your transaction for "${events.title}" (${transactionCode}) expired because no payment proof was uploaded within 10 minutes.`,
          },
        ]);

        // Pembatalan otomatis karena Organizer tidak merespons
      } else {
        await NotificationsServices.createNotifications(tx, [
          {
            userId: transaction.customerId,
            transactionId: transaction.id,
            type: 'TRANSACTION_CANCELLED',
            title: 'Transaction cancelled',
            message: `Your transaction for "${events.title}" (${transactionCode}) was cancelled because the organizer did not confirm it within 3 days. Your seats, voucher, coupon and points have been returned.`,
          },
          {
            userId: events.organizer.userId,
            transactionId: transaction.id,
            type: 'TRANSACTION_CANCELLED',
            title: 'Transaction cancelled',
            message: `Transaction ${transactionCode} for "${events.title}" was cancelled automatically because it was not confirmed within 3 days.`,
          },
        ]);
      }

      return true;
    });
  }

  // HELPER BERSAMA: Pengembalian kursi, voucher, coupon, poin
  static async restoreTransactionResources(
    tx: PrismaTx,
    transaction: TransactionToRestore,
    now: Date,
  ) {
    await tx.events.update({
      where: {
        id: transaction.eventId,
      },
      data: {
        quota: {
          increment: transaction.quantity,
        },
      },
    });

    if (transaction.eventVoucherId) {
      await tx.eventVoucher.update({
        where: {
          id: transaction.eventVoucherId,
        },
        data: {
          quota: {
            increment: 1,
          },
        },
      });
    }

    if (transaction.userCouponId) {
      await tx.coupons.update({
        where: {
          id: transaction.userCouponId,
        },
        data: {
          quota: {
            increment: 1,
          },
        },
      });
    }

    if (transaction.pointUsed > 0) {
      const expiresAt = new Date(now);

      expiresAt.setMonth(expiresAt.getMonth() + REFUNDED_POINTS_EXPIRY_MONTHS);

      await tx.pointLots.create({
        data: {
          userId: transaction.customerId,
          pointsRemaining: transaction.pointUsed,
          expiresAt,
        },
      });

      await tx.users.update({
        where: {
          id: transaction.customerId,
        },
        data: {
          totalPoints: {
            increment: transaction.pointUsed,
          },
        },
      });
    }
  }

  // FEATURE 1: Menggunakan poin Customer saat checkout
  private static async usePoints(
    tx: PrismaTx,
    customerId: string,
    pointUsed: number,
    now: Date,
  ) {
    const pointLots = await tx.pointLots.findMany({
      where: {
        userId: customerId,
        status: {
          in: ['AVAILABLE', 'PARTIALLY_USED'],
        },
        pointsRemaining: {
          gt: 0,
        },
        expiresAt: {
          gt: now,
        },
        deletedAt: null,
      },
      orderBy: {
        expiresAt: 'asc',
      },
    });

    const availablePoints = pointLots.reduce(
      (total, lot) => total + lot.pointsRemaining,
      0,
    );

    if (availablePoints < pointUsed) {
      throw new AppError(
        400,
        `Not enough points, you only have ${availablePoints} points`,
      );
    }

    let remaining = pointUsed;

    for (const lot of pointLots) {
      if (remaining === 0) {
        break;
      }

      const deduct = Math.min(lot.pointsRemaining, remaining);

      const pointsRemaining = lot.pointsRemaining - deduct;

      const updatePointLot = await tx.pointLots.updateMany({
        where: {
          id: lot.id,
          pointsRemaining: lot.pointsRemaining,
        },
        data: {
          pointsRemaining,
          status: pointsRemaining === 0 ? 'FULLY_USED' : 'PARTIALLY_USED',
        },
      });

      if (updatePointLot.count === 0) {
        throw new AppError(
          409,
          'Your points have just been used in another checkout, please try again',
        );
      }

      remaining -= deduct;
    }

    await tx.users.update({
      where: {
        id: customerId,
      },
      data: {
        totalPoints: {
          decrement: pointUsed,
        },
      },
    });
  }

  // FEATURE 1: Generate kode transaksi
  private static generateTransactionCode() {
    return `TRX-${Date.now()}-${randomUUID().slice(0, 6).toUpperCase()}`;
  }
}
