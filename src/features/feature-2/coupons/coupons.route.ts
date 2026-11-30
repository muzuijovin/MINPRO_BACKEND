import { CouponsController } from './coupons.controller';
import { Router } from 'express';

import {
  authenticate,
  authorize,
} from '../../../middleware/auths.middleware';


export const CouponsRoute = Router();

CouponsRoute.get(
  '/customer',
  authenticate,
  authorize(['CUSTOMER']),
  CouponsController.getCustomerCoupons,
);
