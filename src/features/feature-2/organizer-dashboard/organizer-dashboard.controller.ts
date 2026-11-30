import { Request, Response } from 'express';
import { OrganizerDashboardService } from './organizer-dashboard.service';
import { AppError } from '../../../errors/app.error';

export class OrganizerDashboardController {
  // FEATURE 2 - NOMOR 3: Dashboard Overview EO
  static async getDashboardOverview(req: Request, res: Response) {
    // Ambil ID EO dari JWT yang sudah diverifikasi
    const { id } = res.locals.payload;

    // Panggil Service untuk mengambil statistik dashboard
    const dashboardOverview =
      await OrganizerDashboardService.getDashboardOverview(id);

    res.status(200).json({
      success: true,
      message: 'Organizer dashboard overview retrieved successfully',
      data: dashboardOverview,
    });
  }

  // FEATURE 2 - NOMOR 3: Statistics Visualization EO
  static async getDashboardStatistics(req: Request, res: Response) {
    // 1. Ambil ID EO dari JWT
    const { id } = res.locals.payload;

    // 2. Ambil periode dari query parameter
    const period = req.query.period ?? 'month';

    // 3. Validasi periode
    if (period !== 'day' && period !== 'month' && period !== 'year') {
      throw new AppError(400, 'Period must be day, month, or year');
    }

    // 4. Panggil Service untuk mengambil statistik
    const dashboardStatistics =
      await OrganizerDashboardService.getDashboardStatistics(id, period);

    // 5. Kirim response
    res.status(200).json({
      success: true,
      message: 'Organizer dashboard statistics retrieved successfully',
      data: dashboardStatistics,
    });
  }

  // ======================================================================

  // FEATURE 2 - NOMOR 3: Organizer Events EO
  static async getOrganizerEvents(req: Request, res: Response) {
    // 1. Ambil ID EO dari JWT yang sudah diverifikasi
    const { id } = res.locals.payload;

    // 2. Panggil service untuk mengambil event milik EO
    const organizerEvents =
      await OrganizerDashboardService.getOrganizerEvents(id);

    // 3. Kirim response
    res.status(200).json({
      success: true,
      message: 'Organizer events retrieved successfully',
      data: organizerEvents,
    });
  }

  
  // ====================================================================

  // FEATURE 2 - NOMOR 3: Organizer Event Detail EO
  static async getOrganizerEventDetail(req: Request, res: Response) {
    // 1. Ambil ID EO dari JWT
    const { id } = res.locals.payload;

    // 2. Ambil eventId dari URL
    const { eventId } = req.params;

    if (typeof eventId !== 'string' || !eventId) {
      throw new AppError(400, 'Event ID is required');
    }

    // 3. Panggil service
    const organizerEvent =
      await OrganizerDashboardService.getOrganizerEventDetail(id, eventId);

    // 4. Kirim response
    res.status(200).json({
      success: true,
      message: 'Organizer event detail retrieved successfully',
      data: organizerEvent,
    });
  }


  // ====================================================================
  // FEATURE 2 - NOMOR 3: Organizer Transactions EO
  static async getOrganizerTransactions(req: Request, res: Response) {
    // 1. Ambil ID EO dari JWT yang sudah diverifikasi
    const { id } = res.locals.payload;

    // 2. Panggil service untuk mengambil transaksi milik EO
    const organizerTransactions =
      await OrganizerDashboardService.getOrganizerTransactions(id);

    // 3. Kirim response
    res.status(200).json({
      success: true,
      message: 'Organizer transactions retrieved successfully',
      data: organizerTransactions,
    });
  }

  // ====================================================================

  // FEATURE 2 - NOMOR 3: Organizer Attendees EO
  static async getOrganizerAttendees(req: Request, res: Response) {
    // 1. Ambil ID EO dari JWT yang sudah diverifikasi
    const { id } = res.locals.payload;

    // 2. Panggil service untuk mengambil peserta event milik EO
    const organizerAttendees =
      await OrganizerDashboardService.getOrganizerAttendees(id);

    // 3. Kirim response
    res.status(200).json({
      success: true,
      message: 'Organizer attendees retrieved successfully',
      data: organizerAttendees,
    });
  }

  // ====================================================================

  // FEATURE 2 - NOMOR 3: Organizer Transaction Detail EO
  static async getOrganizerTransactionDetail(req: Request, res: Response) {
    // 1. Ambil ID EO dari JWT
    const { id } = res.locals.payload;

    // 2. Ambil transactionCode dari URL
    const { transactionCode } = req.params;

    if (typeof transactionCode !== 'string' || !transactionCode) {
      throw new AppError(400, 'Transaction code is required');
    }

    // 3. Panggil service untuk mengambil detail transaksi
    const organizerTransaction =
      await OrganizerDashboardService.getOrganizerTransactionDetail(
        id,
        transactionCode,
      );

    // 4. Kirim response
    res.status(200).json({
      success: true,
      message: 'Organizer transaction detail retrieved successfully',
      data: organizerTransaction,
    });
  }

  // ====================================================================

// FEATURE 2 - NOMOR 3: Organizer Confirm Payment EO
static async confirmOrganizerPayment(req: Request, res: Response) {
  // 1. Ambil ID EO dari JWT
  const { id } = res.locals.payload;

  // 2. Ambil kode transaksi dari URL
  const { transactionCode } = req.params;

  if (typeof transactionCode !== 'string' || !transactionCode) {
    throw new AppError(400, 'Transaction code is required');
  }

  // 3. Validasi keputusan pembayaran
  const { decision } = req.body;

  if (decision !== 'ACCEPTED' && decision !== 'REJECTED') {
    throw new AppError(400, 'Decision must be ACCEPTED or REJECTED');
  }

  // 4. Panggil service
  const result =
    await OrganizerDashboardService.confirmOrganizerPayment(
      id,
      transactionCode,
      decision,
    );

  // 5. Kirim response
  res.status(200).json({
    success: true,
    message: 'Organizer payment confirmation processed successfully',
    data: result,
  });
}
}
