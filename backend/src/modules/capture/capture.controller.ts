import { Response, NextFunction } from 'express';
import { AuthRequest } from '../../middleware/auth.middleware';
import { sendCreated, sendError, sendSuccess } from '../../utils/response';
import {
  CaptureCategorySchema,
  ConfirmCaptureSaveSchema,
  DocumentClassificationSchema,
} from './capture.schema';
import * as captureService from './capture.service';

export const uploadAndExtract = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    if (!req.file) {
      return sendError(res, 'An image or PDF file is required.', 400);
    }

    const categoryParsed = CaptureCategorySchema.safeParse(req.body.category || 'AUTO');
    if (!categoryParsed.success) {
      return sendError(res, 'Invalid capture category.', 400);
    }

    const docTypeRaw = req.body.documentType;
    const docTypeParsed = docTypeRaw
      ? DocumentClassificationSchema.safeParse(docTypeRaw)
      : null;
    if (docTypeParsed && !docTypeParsed.success) {
      return sendError(res, 'Invalid document classification.', 400);
    }

    const aiConsentGranted =
      req.body.aiConsentGranted === true || req.body.aiConsentGranted === 'true';

    const capture = await captureService.createCaptureAndExtract({
      userId: req.user!.userId,
      file: req.file,
      category: categoryParsed.data,
      aiConsentGranted,
      documentType: docTypeParsed?.data,
      ip: req.ip,
      userAgent: req.headers['user-agent'],
    });

    return sendCreated(res, capture, 'Capture processed');
  } catch (err) {
    next(err);
  }
};

export const retryExtraction = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const aiConsentGranted =
      req.body?.aiConsentGranted !== undefined
        ? req.body.aiConsentGranted === true || req.body.aiConsentGranted === 'true'
        : undefined;

    const capture = await captureService.retryCaptureExtraction(
      req.user!.userId,
      String(req.params.id),
      aiConsentGranted
    );
    return sendSuccess(res, capture, 'Capture re-processed');
  } catch (err) {
    next(err);
  }
};

export const confirmSave = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const parsed = ConfirmCaptureSaveSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({
        success: false,
        message: 'Validation failed',
        errors: parsed.error.flatten().fieldErrors,
      });
    }

    const updated = await captureService.confirmAndSaveCapture(
      req.user!.userId,
      String(req.params.id),
      parsed.data,
      req.ip,
      req.headers['user-agent']
    );

    return sendSuccess(res, updated, 'Capture saved to workspace');
  } catch (err) {
    next(err);
  }
};

export const list = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const page = Number(req.query.page || 1);
    const limit = Number(req.query.limit || 20);
    const status = typeof req.query.status === 'string' ? req.query.status : undefined;
    const data = await captureService.listCaptures(req.user!.userId, page, limit, status);
    return sendSuccess(res, data);
  } catch (err) {
    next(err);
  }
};

export const getOne = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const capture = await captureService.getCaptureById(req.user!.userId, String(req.params.id));
    return sendSuccess(res, capture);
  } catch (err) {
    next(err);
  }
};

export const streamMedia = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const media = await captureService.getCaptureMedia(req.user!.userId, String(req.params.id));
    res.setHeader('Content-Type', media.mimeType);
    res.setHeader('Cache-Control', 'private, no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader(
      'Content-Disposition',
      `inline; filename="${encodeURIComponent(media.originalName)}"`
    );
    return res.send(media.buffer);
  } catch (err) {
    next(err);
  }
};

export const remove = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    await captureService.deleteCapture(req.user!.userId, String(req.params.id));
    return sendSuccess(res, null, 'Capture deleted');
  } catch (err) {
    next(err);
  }
};
