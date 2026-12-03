import { Response, NextFunction } from 'express';
import { AuthRequest } from '../../middleware/auth.middleware';
import * as service from './jobs.service';
import { sendSuccess, sendCreated } from '../../utils/response';
import { resolveFileUrl } from '../../services/storage.service';
import { env } from '../../config/env';
import path from 'path';
import fs from 'fs';
import https from 'https';
import http from 'http';

function isAllowedResumeRemoteUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:' && !(env.NODE_ENV !== 'production' && parsed.protocol === 'http:')) {
      return false;
    }
    const host = parsed.hostname.toLowerCase();
    // Block loopback, link-local metadata, and RFC1918 private IPs
    if (
      host === 'localhost' ||
      host === '127.0.0.1' ||
      host === '::1' ||
      host.startsWith('169.254.') ||
      host.startsWith('10.') ||
      host.startsWith('192.168.') ||
      /^172\.(1[6-9]|2\d|3[01])\./.test(host)
    ) {
      return env.NODE_ENV !== 'production' && (host === 'localhost' || host === '127.0.0.1') && parsed.pathname.startsWith('/uploads/');
    }

    if (host.endsWith('.supabase.co') || host === 'res.cloudinary.com') {
      return true;
    }
    if (env.BACKEND_URL) {
      try {
        return host === new URL(env.BACKEND_URL).hostname.toLowerCase();
      } catch {
        return false;
      }
    }
    return false;
  } catch {
    return false;
  }
}


export const create = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try { return sendCreated(res, await service.create(req.user!.userId, req.body)); } catch (e) { next(e); }
};

export const list = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try { return sendSuccess(res, await service.list(req.user!.userId, req.query)); } catch (e) { next(e); }
};

export const getOne = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try { return sendSuccess(res, await service.getOne(req.user!.userId, req.params.id as string)); } catch (e) { next(e); }
};

export const update = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try { return sendSuccess(res, await service.update(req.user!.userId, req.params.id as string, req.body), 'Job updated'); } catch (e) { next(e); }
};

export const remove = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try { await service.remove(req.user!.userId, req.params.id as string); return sendSuccess(res, null, 'Job deleted'); } catch (e) { next(e); }
};

export const uploadResume = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    if (!req.file) return res.status(400).json({ success: false, message: 'No PDF file uploaded.' });
    const updatedJob = await service.uploadJobResume(req.user!.userId, req.params.id as string, req.file);
    // Resolve tagged URL before returning to client
    return sendSuccess(res, {
      ...updatedJob,
      resumePath: updatedJob.resumePath ? resolveFileUrl(updatedJob.resumePath) : null,
    }, 'Resume uploaded successfully');
  } catch (e) { next(e); }
};


export const deleteResume = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const updatedJob = await service.deleteJobResume(req.user!.userId, req.params.id as string);
    return sendSuccess(res, updatedJob, 'Resume deleted successfully');
  } catch (e) { next(e); }
};

export const downloadResume = async (req: AuthRequest, res: Response, next: NextFunction) => {
  try {
    const job = await service.getOne(req.user!.userId, req.params.id as string);
    if (!job.resumePath) {
      return res.status(404).json({ success: false, message: 'No resume attached to this job application.' });
    }

    const downloadFileName = job.resumeFileName || 'resume.pdf';
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${encodeURIComponent(downloadFileName)}"`);

    // Resolve provider-tagged URL (e.g. cloudinary:<id>||<url>) → actual URL
    const resolvedPath = resolveFileUrl(job.resumePath);

    if (resolvedPath.startsWith('http://') || resolvedPath.startsWith('https://')) {
      if (!isAllowedResumeRemoteUrl(resolvedPath)) {
        return res.status(403).json({ success: false, message: 'Forbidden resume source URL' });
      }
      const client = resolvedPath.startsWith('https://') ? https : http;
      client.get(resolvedPath, (fileStream) => {
        fileStream.pipe(res);
      }).on('error', (err) => {
        console.error('Download stream error:', err);
        return res.status(500).json({ success: false, message: 'Error streaming file' });
      });
    } else {
      // Local path fallback confined strictly within uploads directory
      const uploadsRoot = path.resolve(process.cwd(), 'uploads');
      const localPath = path.resolve(uploadsRoot, resolvedPath.replace(/^\/+uploads\/+/, ''));
      if (!localPath.startsWith(uploadsRoot + path.sep)) {
        return res.status(403).json({ success: false, message: 'Forbidden local resume path' });
      }

      if (!fs.existsSync(localPath)) {
        return res.status(404).json({ success: false, message: 'Resume file not found on disk.' });
      }

      fs.createReadStream(localPath).pipe(res);
    }
  } catch (e) { next(e); }
};

