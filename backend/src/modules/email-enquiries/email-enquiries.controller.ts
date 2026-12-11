import { Response, NextFunction } from 'express';
import { AuthRequest } from '../../middleware/auth.middleware';
import { sendCreated, sendError, sendSuccess } from '../../utils/response';
import {
  convertEnquirySchema,
  createEnquirySchema,
  listEnquiriesQuerySchema,
  updateEnquirySchema,
} from './email-enquiries.schema';
import * as service from './email-enquiries.service';

export const list = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const parsed = listEnquiriesQuerySchema.safeParse(req.query);
    if (!parsed.success) {
      return sendError(res, parsed.error.issues[0]?.message || 'Invalid query parameters', 400, parsed.error.issues);
    }
    const result = await service.list(req.user!.userId, parsed.data);
    return sendSuccess(res, result);
  } catch (e) {
    return next(e);
  }
};

export const getOne = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const enquiry = await service.getOne(req.user!.userId, String(req.params.id));
    return sendSuccess(res, enquiry);
  } catch (e) {
    return next(e);
  }
};

export const create = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const parsed = createEnquirySchema.safeParse(req.body);
    if (!parsed.success) {
      return sendError(res, parsed.error.issues[0]?.message || 'Invalid enquiry data', 400, parsed.error.issues);
    }
    const enquiry = await service.create(req.user!.userId, parsed.data);
    return sendCreated(res, enquiry, 'Email enquiry created');
  } catch (e) {
    return next(e);
  }
};

export const update = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const parsed = updateEnquirySchema.safeParse(req.body);
    if (!parsed.success) {
      return sendError(res, parsed.error.issues[0]?.message || 'Invalid enquiry update data', 400, parsed.error.issues);
    }
    const enquiry = await service.update(req.user!.userId, String(req.params.id), parsed.data);
    return sendSuccess(res, enquiry, 'Email enquiry updated');
  } catch (e) {
    return next(e);
  }
};

export const remove = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    await service.remove(req.user!.userId, String(req.params.id));
    return sendSuccess(res, null, 'Email enquiry deleted');
  } catch (e) {
    return next(e);
  }
};

export const convert = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const parsed = convertEnquirySchema.safeParse(req.body);
    if (!parsed.success) {
      return sendError(res, parsed.error.issues[0]?.message || 'Invalid conversion data', 400, parsed.error.issues);
    }
    const result = await service.convertToJob(req.user!.userId, String(req.params.id), parsed.data);
    return sendCreated(res, result, 'Email enquiry converted to job application');
  } catch (e) {
    return next(e);
  }
};
