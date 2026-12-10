import { prisma } from '../../../config/prisma-client.config';
import { AppError } from '../../../errors/app.error';

export class CouponsService {
  static async getCustomerCoupons(userId: string) {
    const findUser = await prisma.users.findFirst({
      where: {
        id: userId,
        role: 'CUSTOMER',
        deletedAt: null,
      },
    });

    if (!findUser) {
      throw new AppError(404, 'Customer not found');
    }

    // ===== TAMBAHAN 1: NONAKTIFKAN COUPON KEDALUWARSA =====
    const now = new Date();

    await prisma.coupons.updateMany({
      where: {
        userId,
        deletedAt: null,
        isActive: true,
        endAt: {
          lte: now,
        },
      },
      data: {
        isActive: false,
      },
    });
    // ===== AKHIR TAMBAHAN 1 =====

    const coupons = await prisma.coupons.findMany({
      where: {
        userId,
        deletedAt: null,
      },
      orderBy: {
        startAt: 'desc',
      },
    });

    const customerCoupons = coupons.map((coupon) => {
      const { userId, ...safeCoupon } = coupon;

      return {
        ...safeCoupon,
        discountPercentage: Number(coupon.discountPercentage),
      };
    });

    return {
      coupons: customerCoupons,
    };
  }
}