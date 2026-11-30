import { prisma } from '../../../config/prisma-client.config';
import { AppError } from '../../../errors/app.error';
import { TransactionsServices } from '../../transactions/transactions.services';
import { NotificationsService } from '../notifications/notifications.service';

export class OrganizerDashboardService {
  // FEATURE 2 - NOMOR 3: Dashboard Overview EO
  static async getDashboardOverview(userId: string) {
    // 1. Cari profil EO yang sedang login
    const findProfile = await prisma.organizerProfiles.findFirst({
      where: {
        userId,
        deletedAt: null,
        users: {
          role: 'EO',
          deletedAt: null,
        },
      },
    });

    if (!findProfile) {
      throw new AppError(404, 'Organizer profile not found');
    }

    // 2. Hitung total event milik EO
    const totalEvents = await prisma.events.count({
      where: {
        organizerId: findProfile.id,
        deletedAt: null,
      },
    });

    // 3. Ambil transaksi PAID dari event milik EO
    const paidTransactions = await prisma.transactions.findMany({
      where: {
        status: 'PAID',
        deletedAt: null,
        events: {
          organizerId: findProfile.id,
          deletedAt: null,
        },
      },
      select: {
        customerId: true,
        quantity: true,
        finalAmount: true,
      },
    });

    // 4. Hitung total tiket terjual
    const totalTicketsSold = paidTransactions.reduce(
      (total, transaction) => total + transaction.quantity,
      0,
    );

    // 5. Hitung total pendapatan
    const totalRevenue = paidTransactions.reduce(
      (total, transaction) => total + Number(transaction.finalAmount),
      0,
    );

    // 6. Hitung jumlah pelanggan unik
    const totalAttendees = new Set(
      paidTransactions.map((transaction) => transaction.customerId),
    ).size;

    return {
      totalEvents,
      totalTicketsSold,
      totalRevenue,
      totalAttendees,
    };
  }

  // =================================================================================

  // FEATURE 2 - NOMOR 3: Statistics Visualization EO
  static async getDashboardStatistics(
    userId: string,
    period: 'day' | 'month' | 'year',
  ) {
    // 1. Cari profil EO yang sedang login
    const findProfile = await prisma.organizerProfiles.findFirst({
      where: {
        userId,
        deletedAt: null,
        users: {
          role: 'EO',
          deletedAt: null,
        },
      },
    });

    if (!findProfile) {
      throw new AppError(404, 'Organizer profile not found');
    }

    // 2. Tentukan rentang waktu statistik (UTC)
    const now = new Date();
    let startDate: Date;
    let endDate: Date;

    if (period === 'day') {
      startDate = new Date(
        Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()),
      );
      endDate = new Date(startDate);
      endDate.setUTCDate(endDate.getUTCDate() + 1);
    } else if (period === 'month') {
      startDate = new Date(
        Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1),
      );
      endDate = new Date(
        Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1),
      );
    } else {
      startDate = new Date(Date.UTC(now.getUTCFullYear(), 0, 1));
      endDate = new Date(Date.UTC(now.getUTCFullYear() + 1, 0, 1));
    }

    // 3. Ambil transaksi PAID milik EO
    const paidTransactions = await prisma.transactions.findMany({
      where: {
        status: 'PAID',
        deletedAt: null,
        confirmedAt: {
          gte: startDate,
          lt: endDate,
        },
        events: {
          organizerId: findProfile.id,
          deletedAt: null,
        },
      },
      select: {
        quantity: true,
        finalAmount: true,
        confirmedAt: true,
      },
    });

    // 4. Siapkan kelompok data berdasarkan periode
    const statistics: {
      label: string;
      ticketsSold: number;
      revenue: number;
    }[] = [];

    const totalBuckets =
      period === 'day'
        ? 24
        : period === 'month'
          ? new Date(
              Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 0),
            ).getUTCDate()
          : 12;

    for (let i = 0; i < totalBuckets; i++) {
      const label =
        period === 'day'
          ? `${String(i).padStart(2, '0')}:00`
          : period === 'month'
            ? String(i + 1)
            : new Date(Date.UTC(2000, i, 1)).toLocaleString('en-US', {
                month: 'short',
                timeZone: 'UTC',
              });

      statistics.push({
        label,
        ticketsSold: 0,
        revenue: 0,
      });
    }

    // 5. Hitung Tickets Sold dan Revenue setiap periode
    paidTransactions.forEach((transaction) => {
      if (!transaction.confirmedAt) return;

      const date = transaction.confirmedAt;

      const index =
        period === 'day'
          ? date.getUTCHours()
          : period === 'month'
            ? date.getUTCDate() - 1
            : date.getUTCMonth();

      statistics[index].ticketsSold += transaction.quantity;
      statistics[index].revenue += Number(transaction.finalAmount);
    });

    // 6. Kembalikan hasil statistik
    return {
      period,
      statistics,
    };
  }

  // =====================================================================

  // FEATURE 2 - NOMOR 3: Organizer Events EO
  static async getOrganizerEvents(userId: string) {
    // 1. Cari profil EO yang sedang login
    const findProfile = await prisma.organizerProfiles.findFirst({
      where: {
        userId,
        deletedAt: null,
        users: {
          role: 'EO',
          deletedAt: null,
        },
      },
    });

    if (!findProfile) {
      throw new AppError(404, 'Organizer profile not found');
    }

    // 2. Ambil semua event milik EO
    const events = await prisma.events.findMany({
      where: {
        organizerId: findProfile.id,
        deletedAt: null,
      },
      include: {
        categories: {
          select: {
            id: true,
            name: true,
            slug: true,
          },
        },
      },
      orderBy: {
        createdAt: 'desc',
      },
    });

    // 3. Hitung tiket terjual dari transaksi PAID
    const paidTransactions = await prisma.transactions.groupBy({
      by: ['eventId'],
      where: {
        status: 'PAID',
        deletedAt: null,
        events: {
          organizerId: findProfile.id,
          deletedAt: null,
        },
      },
      _sum: {
        quantity: true,
      },
    });

    // 4. Gabungkan event dengan jumlah tiket terjual
    const organizerEvents = events.map(({ organizerId, ...event }) => {
      const sold = paidTransactions.find(
        (transaction) => transaction.eventId === event.id,
      );

      return {
        ...event,
        ticketsSold: sold?._sum.quantity ?? 0,
      };
    });

    // 5. Hitung jumlah event
    const totalEvents = events.length;

    // 6. Kembalikan data
    return {
      events: organizerEvents,
      totalEvents,
    };
  }

  // =====================================================================

  // FEATURE 2 - NOMOR 3: Organizer Event Detail EO
  static async getOrganizerEventDetail(userId: string, eventId: string) {
    // 1. Cari profil EO yang sedang login
    const findProfile = await prisma.organizerProfiles.findFirst({
      where: {
        userId,
        deletedAt: null,
        users: {
          role: 'EO',
          deletedAt: null,
        },
      },
    });

    if (!findProfile) {
      throw new AppError(404, 'Organizer profile not found');
    }

    // 2. Ambil detail event berdasarkan ID
    const event = await prisma.events.findFirst({
      where: {
        id: eventId,
        organizerId: findProfile.id,
        deletedAt: null,
      },
      include: {
        categories: {
          select: {
            id: true,
            name: true,
            slug: true,
            parentId: true,
          },
        },
        eventVoucher: {
          where: {
            deletedAt: null,
          },
        },
      },
    });

    if (!event) {
      throw new AppError(404, 'Organizer event not found');
    }

    // 3. Kembalikan detail event
    return {
      event,
    };
  }
  

  // =====================================================================

  // FEATURE 2 - NOMOR 3: Organizer Transactions EO
  static async getOrganizerTransactions(userId: string) {
    // 1. Cari profil EO yang sedang login
    const findProfile = await prisma.organizerProfiles.findFirst({
      where: {
        userId,
        deletedAt: null,
        users: {
          role: 'EO',
          deletedAt: null,
        },
      },
    });

    if (!findProfile) {
      throw new AppError(404, 'Organizer profile not found');
    }

    // 2. Ambil transaksi dari event milik EO
    const transactions = await prisma.transactions.findMany({
      where: {
        deletedAt: null,
        events: {
          organizerId: findProfile.id,
          deletedAt: null,
        },
      },
      select: {
        transactionCode: true,
        quantity: true,
        ticketPrice: true,
        finalAmount: true,
        status: true,
        createdAt: true,
        submittedProofAt: true,
        events: {
          select: {
            title: true,
            slug: true,
          },
        },
        users: {
          select: {
            username: true,
            email: true,
          },
        },
      },
      orderBy: {
        createdAt: 'desc',
      },
    });

    // 3. Hitung jumlah transaksi
    const totalTransactions = transactions.length;

    // 4. Kembalikan data transaksi
    return {
      transactions,
      totalTransactions,
    };
  }

  // =====================================================================

  // FEATURE 2 - NOMOR 3: Organizer Attendees EO
  static async getOrganizerAttendees(userId: string) {
    // 1. Cari profil EO yang sedang login
    const findProfile = await prisma.organizerProfiles.findFirst({
      where: {
        userId,
        deletedAt: null,
        users: {
          role: 'EO',
          deletedAt: null,
        },
      },
    });

    if (!findProfile) {
      throw new AppError(404, 'Organizer profile not found');
    }

    // 2. Ambil transaksi PAID dari event milik EO
    const transactions = await prisma.transactions.findMany({
      where: {
        status: 'PAID',
        deletedAt: null,
        events: {
          organizerId: findProfile.id,
          deletedAt: null,
        },
      },
      select: {
        transactionCode: true,
        quantity: true,
        finalAmount: true,
        createdAt: true,
        users: {
          select: {
            username: true,
            email: true,
            customerProfile: {
              select: {
                fullname: true,
              },
            },
          },
        },
        events: {
          select: {
            title: true,
            slug: true,
          },
        },
        tickets: {
          where: {
            deletedAt: null,
          },
          select: {
            status: true,
            issuedAt: true,
          },
        },
      },
      orderBy: {
        createdAt: 'desc',
      },
    });

    // 3. Hitung jumlah transaksi peserta
    const totalTransactions = transactions.length;

    // 4. Hitung jumlah tiket peserta
    const totalTickets = transactions.reduce(
      (total, transaction) => total + transaction.quantity,
      0,
    );

    // 5. Hitung jumlah customer unik
    const totalAttendees = new Set(
      transactions.map((transaction) => transaction.users.email),
    ).size;

    // 6. Kembalikan daftar peserta
    return {
      attendees: transactions,
      totalTransactions,
      totalTickets,
      totalAttendees,
    };
  }

  // =====================================================================

  // FEATURE 2 - NOMOR 3: Organizer Transaction Detail EO
  static async getOrganizerTransactionDetail(
    userId: string,
    transactionCode: string,
  ) {
    // 1. Cari profil EO yang sedang login
    const findProfile = await prisma.organizerProfiles.findFirst({
      where: {
        userId,
        deletedAt: null,
        users: {
          role: 'EO',
          deletedAt: null,
        },
      },
    });

    if (!findProfile) {
      throw new AppError(404, 'Organizer profile not found');
    }

    // 2. Ambil detail transaksi milik event EO tersebut
    const transaction = await prisma.transactions.findFirst({
      where: {
        transactionCode,
        deletedAt: null,
        events: {
          organizerId: findProfile.id,
          deletedAt: null,
        },
      },
      select: {
        transactionCode: true,
        quantity: true,
        ticketPrice: true,
        subtotal: true,
        voucherDiscount: true,
        couponDiscount: true,
        pointUsed: true,
        pointDiscount: true,
        finalAmount: true,
        status: true,
        createdAt: true,
        paymentDeadline: true,
        confirmationDeadline: true,
        submittedProofAt: true,
        confirmedAt: true,
        rejectedAt: true,
        events: {
          select: {
            title: true,
            slug: true,
            location: true,
            startsAt: true,
            endsAt: true,
          },
        },
        users: {
          select: {
            username: true,
            email: true,
            customerProfile: {
              select: {
                fullname: true,
                phoneNumber: true,
              },
            },
          },
        },
        paymentProofs: {
          where: {
            deletedAt: null,
          },
          select: {
            storagePath: true,
            uploadedAt: true,
            decision: true,
            reviewedAt: true,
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
            status: true,
            issuedAt: true,
          },
        },
      },
    });

    // 3. Pastikan transaksi ditemukan dan milik EO yang login
    if (!transaction) {
      throw new AppError(404, 'Organizer transaction not found');
    }

    // 4. Kembalikan detail transaksi
    return {
      transaction,
    };
  }

  // =====================================================================

  // FEATURE 2 - NOMOR 3: Organizer Confirm Payment EO
  static async confirmOrganizerPayment(
    userId: string,
    transactionCode: string,
    decision: 'ACCEPTED' | 'REJECTED',
  ) {
    const findProfile = await prisma.organizerProfiles.findFirst({
      where: {
        userId,
        deletedAt: null,
        users: {
          role: 'EO',
          deletedAt: null,
        },
      },
    });

    if (!findProfile) throw new AppError(404, 'Organizer profile not found');

    const findTransaction = await prisma.transactions.findFirst({
      where: {
        transactionCode,
        deletedAt: null,
        events: {
          organizerId: findProfile.id,
          deletedAt: null,
        },
      },
      include: {
        events: {
          select: {
            title: true,
          },
        },
        users: {
          select: {
            email: true,
          },
        },
      },
    });

    if (!findTransaction)
      throw new AppError(404, 'Organizer transaction not found');

    if (findTransaction.status !== 'WAITING_FOR_CONFIRMATION')
      throw new AppError(
        400,
        `Cannot confirm payment, transaction status is ${findTransaction.status}`,
      );

    if (decision !== 'ACCEPTED' && decision !== 'REJECTED')
      throw new AppError(400, 'Invalid payment decision');

    const now = new Date();
    const isAccepted = decision === 'ACCEPTED';

    const result = await prisma.$transaction(async (tx) => {
      const updateTransaction = await tx.transactions.updateMany({
        where: {
          id: findTransaction.id,
          status: 'WAITING_FOR_CONFIRMATION',
          deletedAt: null,
        },
        data: isAccepted
          ? {
              status: 'PAID',
              confirmedAt: now,
            }
          : {
              status: 'REJECTED',
              rejectedAt: now,
            },
      });

      if (updateTransaction.count === 0)
        throw new AppError(400, 'Transaction status has changed');

      await tx.paymentProofs.updateMany({
        where: {
          transactionId: findTransaction.id,
          decision: 'PENDING',
          deletedAt: null,
        },
        data: {
          decision,
          reviewedBy: userId,
          reviewedAt: now,
        },
      });

      if (isAccepted) {
        await tx.tickets.createMany({
          data: Array.from({ length: findTransaction.quantity }, () => ({
            transactionsId: findTransaction.id,
            issuedAt: now,
          })),
        });
      } else {
        await TransactionsServices.restoreTransactionResources(
          tx,
          findTransaction,
          now,
        );
      }

      await NotificationsService.createNotifications(tx, [
        {
          userId: findTransaction.customerId,
          transactionId: findTransaction.id,
          type: isAccepted ? 'PAYMENT_ACCEPTED' : 'PAYMENT_REJECTED',
          title: isAccepted ? 'Payment accepted' : 'Payment rejected',
          message: isAccepted
            ? `Your payment for "${findTransaction.events.title}" (${findTransaction.transactionCode}) has been accepted. Your tickets are ready.`
            : `Your payment for "${findTransaction.events.title}" (${findTransaction.transactionCode}) was rejected. Your seats, voucher, coupon and points have been returned.`,
        },
      ]);

      return await tx.transactions.findUnique({
        where: {
          id: findTransaction.id,
        },
        include: {
          paymentProofs: true,
          tickets: true,
        },
      });
    });

    if (isAccepted) {
      await NotificationsService.sendPaymentAccepted(
        findTransaction.users.email,
      );
    } else {
      await NotificationsService.sendPaymentRejected(
        findTransaction.users.email,
      );
    }

    return result;
  }
}
