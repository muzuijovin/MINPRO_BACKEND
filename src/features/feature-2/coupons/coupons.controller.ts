
import { Request, Response } from 'express';
import { CouponsService } from './coupons.service';

export class CouponsController {
  static async getCustomerCoupons(req: Request, res: Response) {
    const { id } = res.locals.payload;

    const { coupons } =
      await CouponsService.getCustomerCoupons(id);

    res.status(200).json({
      success: true,
      message: 'Customer coupons retrieved successfully',
      data: {
        coupons,
      },
    });
  }
}
