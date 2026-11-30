import transporter from "../../../lib/transporter.lib";
import { Prisma, NotificationType } from "../../../generated/prisma/client";

export class NotificationsService {
  static async sendPaymentAccepted(email: string) {
    await transporter.sendMail({
      from: process.env.NODEMAILER_EMAIL,
      to: email,
      subject: "Payment Accepted - Jövlen",
      text: "Your payment has been accepted. Thank you for purchasing a ticket on Jövlen.",
    });
  }

  static async sendPaymentRejected(email: string) {
    await transporter.sendMail({
      from: process.env.NODEMAILER_EMAIL,
      to: email,
      subject: "Payment Rejected - Jövlen",
      text: "Your payment has been rejected. Please check your transaction details on Jövlen.",
    });
  }

  static async createNotifications(
    tx: Prisma.TransactionClient,
    notifications: {
      userId: string;
      transactionId?: string;
      type: NotificationType;
      title: string;
      message: string;
    }[],
  ) {
    if (notifications.length === 0) return;

    await tx.notifications.createMany({
      data: notifications,
    });
  }
}
