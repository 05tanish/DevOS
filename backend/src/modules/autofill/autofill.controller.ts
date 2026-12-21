import { Response, NextFunction } from 'express';
import { ZodError } from 'zod';
import { AuthRequest } from '../../middleware/auth.middleware';
import { AppError } from '../../middleware/error.middleware';
import { sendCreated, sendSuccess, sendError } from '../../utils/response';
import * as service from './autofill.service';

function handleErr(err: unknown, next: NextFunction) {
  if (err instanceof ZodError) {
    const issue = err.issues[0];
    return next(new AppError(issue ? `${issue.path.join('.') || 'input'}: ${issue.message}` : 'Validation failed', 400));
  }
  return next(err);
}

function reqMeta(req: AuthRequest) {
  return {
    ip: req.ip,
    userAgent: req.headers['user-agent'],
  };
}

export const getProfile = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    return sendSuccess(res, await service.getApplicationProfile(req.user!.userId));
  } catch (e) {
    handleErr(e, next);
  }
};

export const saveProfile = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const profilePayload = req.body?.profile ?? req.body;
    const expectedVersion =
      typeof req.body?.expectedVersion === 'number' ? req.body.expectedVersion : undefined;
    const data = await service.upsertApplicationProfile(
      req.user!.userId,
      profilePayload,
      expectedVersion,
      reqMeta(req)
    );
    return sendSuccess(res, data, 'Application profile saved');
  } catch (e) {
    handleErr(e, next);
  }
};

export const importFromDevOS = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const data = await service.importProfileFromDevOS(req.user!.userId, reqMeta(req));
    return sendSuccess(res, data, 'Merged DevOS profile & project details');
  } catch (e) {
    handleErr(e, next);
  }
};

export const listAnswers = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    return sendSuccess(res, await service.listApplicationAnswers(req.user!.userId));
  } catch (e) {
    handleErr(e, next);
  }
};

export const upsertAnswer = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    return sendSuccess(res, await service.upsertApplicationAnswer(req.user!.userId, req.body), 'Answer saved');
  } catch (e) {
    handleErr(e, next);
  }
};

export const deleteAnswer = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    await service.deleteApplicationAnswer(req.user!.userId, req.params.id as string);
    return sendSuccess(res, null, 'Answer deleted');
  } catch (e) {
    handleErr(e, next);
  }
};

export const listMappings = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const domain = typeof req.query.domain === 'string' ? req.query.domain : undefined;
    return sendSuccess(res, await service.listFieldMappings(req.user!.userId, domain));
  } catch (e) {
    handleErr(e, next);
  }
};

export const upsertMapping = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    return sendSuccess(
      res,
      await service.upsertFieldMapping(req.user!.userId, req.body, reqMeta(req)),
      'Field mapping saved'
    );
  } catch (e) {
    handleErr(e, next);
  }
};

export const deleteMapping = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    await service.deleteFieldMapping(req.user!.userId, req.params.id as string);
    return sendSuccess(res, null, 'Field mapping deleted');
  } catch (e) {
    handleErr(e, next);
  }
};

export const listSitePolicies = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    return sendSuccess(res, await service.listSitePolicies(req.user!.userId));
  } catch (e) {
    handleErr(e, next);
  }
};

export const upsertSitePolicy = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    return sendSuccess(
      res,
      await service.upsertSitePolicy(req.user!.userId, req.body),
      'Site access policy updated'
    );
  } catch (e) {
    handleErr(e, next);
  }
};

export const deleteSitePolicy = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    await service.deleteSitePolicy(req.user!.userId, req.params.id as string);
    return sendSuccess(res, null, 'Site access policy removed');
  } catch (e) {
    handleErr(e, next);
  }
};

export const listDocuments = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    return sendSuccess(res, await service.listDocuments(req.user!.userId));
  } catch (e) {
    handleErr(e, next);
  }
};

export const uploadDocument = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    if (!req.file) {
      return sendError(res, 'No document file uploaded.', 400);
    }
    const created = await service.uploadDocument(
      req.user!.userId,
      req.file,
      req.body || {},
      reqMeta(req)
    );
    return sendCreated(res, created, 'Document uploaded to encrypted vault');
  } catch (e) {
    handleErr(e, next);
  }
};

export const setDocumentDefault = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    return sendSuccess(
      res,
      await service.setDocumentDefault(req.user!.userId, req.params.id as string),
      'Default document updated'
    );
  } catch (e) {
    handleErr(e, next);
  }
};

export const deleteDocument = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    await service.deleteDocument(req.user!.userId, req.params.id as string);
    return sendSuccess(res, null, 'Document removed');
  } catch (e) {
    handleErr(e, next);
  }
};

export const downloadDocument = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const file = await service.getDocumentDownload(
      req.user!.userId,
      req.params.id as string,
      reqMeta(req)
    );
    const safeName = file.fileName.replace(/["\r\n]/g, '_');
    res.setHeader('Content-Type', file.mimeType);
    res.setHeader('Content-Disposition', `attachment; filename="${safeName}"`);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'private, no-store');
    res.setHeader('X-Document-Sha256', file.sha256);
    return res.status(200).send(file.buffer);
  } catch (e) {
    handleErr(e, next);
  }
};

export const draftAnswer = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const data = await service.draftCompanyQuestion(req.user!.userId, req.body, reqMeta(req));
    return sendSuccess(res, data);
  } catch (e) {
    handleErr(e, next);
  }
};

export const getExtensionBundle = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const domain = typeof req.query.domain === 'string' ? req.query.domain : undefined;
    res.setHeader('Cache-Control', 'private, no-store');
    return sendSuccess(res, await service.getExtensionAutofillBundle(req.user!.userId, domain));
  } catch (e) {
    handleErr(e, next);
  }
};

export const recordFillAudit = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    return sendSuccess(
      res,
      await service.recordAutofillFillEvent(req.user!.userId, req.body, reqMeta(req))
    );
  } catch (e) {
    handleErr(e, next);
  }
};

export const listAuditHistory = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    return sendSuccess(res, await service.listAutofillAuditHistory(req.user!.userId));
  } catch (e) {
    handleErr(e, next);
  }
};

export const exportAll = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const exported = await service.exportAutofillData(req.user!.userId, reqMeta(req));
    res.setHeader('Cache-Control', 'private, no-store');
    return sendSuccess(res, exported);
  } catch (e) {
    handleErr(e, next);
  }
};

export const deleteAll = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    return sendSuccess(
      res,
      await service.deleteAllAutofillData(req.user!.userId, reqMeta(req)),
      'All autofill profile data deleted'
    );
  } catch (e) {
    handleErr(e, next);
  }
};
