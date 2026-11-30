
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

    const coupons = await prisma.coupons.findMany({
      where: {
        userId,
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
