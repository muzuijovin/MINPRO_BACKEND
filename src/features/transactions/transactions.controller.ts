import { Request, Response } from "express";
import { AppError } from "../../errors/app.error";
import { validate } from "../../validators/validate";
import {
  transactionsCreateSchema,
  transactionsGetDetailSchema,
  transactionsGetSchema,
  transactionsUploadProofSchema,
} from "../../validatiors/transactions.validator";
import { TransactionsServices } from "./transactions.services";

export class TransactionsController {
  // FEATURE 1: Customer checkout tiket
  static async checkout(req: Request, res: Response) {
    const { body } = validate(transactionsCreateSchema, {
      body: req?.body,
    });

    const { payload } = res.locals;

    const checkout = await TransactionsServices.checkout(
      { body },
      payload?.id,
    );

    res.status(201).json({
      success: true,
      message: "checkout successfully",
      data: checkout,
    });
  }

  // FEATURE 1: Riwayat transaksi Customer
  static async getMyTransactions(req: Request, res: Response) {
    const { query } = validate(transactionsGetSchema, {
      query: req?.query,
    });

    const { payload } = res.locals;

    const {
      page,
      totalPage,
      limit,
      transactions,
      totalTransactions,
    } = await TransactionsServices.getMyTransactions(
      { query },
      payload?.id,
    );

    res.status(200).json({
      success: true,
      message: "get transactions successfully",
      data: transactions,
      meta: {
        page,
        totalPage,
        limit,
        totalTransactions,
      },
    });
  }

  // FEATURE 1: Detail transaksi milik Customer
  static async getTransactionDetail(req: Request, res: Response) {
    const { params } = validate(transactionsGetDetailSchema, {
      params: req?.params,
    });

    const { payload } = res.locals;

    const transaction = await TransactionsServices.getTransactionDetail(
      { params },
      payload?.id,
    );

    res.status(200).json({
      success: true,
      message: "get transaction detail successfully",
      data: transaction,
    });
  }

  // FEATURE 1: Customer upload bukti pembayaran
  static async uploadPaymentProof(req: Request, res: Response) {
    const { params } = validate(transactionsUploadProofSchema, {
      params: req?.params,
    });

    const file = (
      req.files as {
        [fieldname: string]: Express.Multer.File[];
      } | undefined
    )?.["paymentProof"]?.[0];

    const { payload } = res.locals;

    const uploadPaymentProof =
      await TransactionsServices.uploadPaymentProof(
        { params },
        file,
        payload?.id,
      );

    res.status(200).json({
      success: true,
      message: "upload payment proof successfully",
      data: uploadPaymentProof,
    });
  }

  // FEATURE 1: Customer membatalkan pesanan
  static async cancelTransaction(req: Request, res: Response) {
    const { params } = validate(transactionsGetDetailSchema, {
      params: req?.params,
    });

    const { payload } = res.locals;

    const transaction = await TransactionsServices.cancelTransaction(
      { params },
      payload?.id,
    );

    res.status(200).json({
      success: true,
      message: "cancel transaction successfully",
      data: transaction,
    });
  }

  // FEATURE 1: Menangani transaksi kedaluwarsa
  static async expireOverdueTransactions(
    req: Request,
    res: Response,
  ) {
    if (
      !process.env.CRON_SECRET ||
      req.headers["x-cron-secret"] !== process.env.CRON_SECRET
    ) {
      throw new AppError(401, "Invalid cron secret");
    }

    const result =
      await TransactionsServices.expireOverdueTransactions();

    res.status(200).json({
      success: true,
      message: "expire overdue transactions successfully",
      data: result,
    });
  }
}