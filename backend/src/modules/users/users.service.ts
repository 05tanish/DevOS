import crypto from 'crypto';
import prisma from '../../config/database';
import { AppError } from '../../middleware/error.middleware';
import { hashPassword } from '../../utils/hash';
import { Role } from '@prisma/client';
import { deleteFile } from '../../services/storage.service';
import { deletePrivateCaptureFile } from '../../services/private-storage.service';
import { deleteVaultDocument } from '../autofill/autofill.vault';

export const listUsers = async () => {
  const users = await prisma.user.findMany({
    select: {
      id: true,
      email: true,
      role: true,
      emailVerified: true,
      createdAt: true,
      profile: {
        select: {
          name: true,
          bio: true,
          avatarUrl: true,
          logoUrl: true,
        },
      },
    },
    orderBy: { createdAt: 'desc' },
  });
  return users;
};

export const createUser = async (data: {
  email: string;
  password?: string;
  role?: Role;
  name: string;
}) => {
  const email = data.email.toLowerCase().trim();

  const existing = await prisma.user.findUnique({ where: { email } });
  if (existing) {
    throw new AppError('A user with this email already exists.', 409);
  }

  if (data.password && data.password.length < 8) {
    throw new AppError('Password must be at least 8 characters long.', 400);
  }
  const passwordText = data.password || crypto.randomBytes(16).toString('hex');
  const hashedPassword = await hashPassword(passwordText);

  const user = await prisma.user.create({
    data: {
      email,
      password: hashedPassword,
      role: data.role || Role.USER,
      emailVerified: true, // Auto verified when admin creates
      profile: {
        create: {
          name: data.name,
          bio: 'Personal Developer OS user',
        },
      },
    },
    select: {
      id: true,
      email: true,
      role: true,
      createdAt: true,
    },
  });

  return user;
};

export const updateUser = async (
  id: string,
  data: {
    password?: string;
    role?: Role;
    name?: string;
  }
) => {
  const user = await prisma.user.findUnique({ where: { id } });
  if (!user) {
    throw new AppError('User not found.', 404);
  }

  const updateData: any = {};
  if (data.role) {
    updateData.role = data.role;
  }
  if (data.password) {
    updateData.password = await hashPassword(data.password);
  }

  // Update profile if name is updated
  if (data.name) {
    await prisma.profile.update({
      where: { userId: id },
      data: { name: data.name },
    });
  }

  const updatedUser = await prisma.user.update({
    where: { id },
    data: updateData,
    select: {
      id: true,
      email: true,
      role: true,
      updatedAt: true,
    },
  });

  return updatedUser;
};

export const deleteUser = async (id: string, adminUserId: string) => {
  if (id === adminUserId) {
    throw new AppError('You cannot delete your own account.', 400);
  }

  const user = await prisma.user.findUnique({ where: { id } });
  if (!user) {
    throw new AppError('User not found.', 404);
  }

  // Remove provider and local-storage objects before the cascading DB delete,
  // while their storage references are still available for retries.
  const [profile, captures, resumes, jobs, books, resources, placementNotes, learningEntries, vaultDocs] = await Promise.all([
    prisma.profile.findUnique({ where: { userId: id }, select: { avatarUrl: true, logoUrl: true } }),
    prisma.captureAttachment.findMany({ where: { userId: id }, select: { storageProvider: true, storageKey: true } }),
    prisma.resume.findMany({ where: { userId: id }, select: { fileUrl: true } }),
    prisma.job.findMany({ where: { userId: id }, select: { resumePath: true, screenshotUrl: true } }),
    prisma.book.findMany({ where: { userId: id }, select: { coverUrl: true, fileUrl: true } }),
    prisma.resource.findMany({ where: { userId: id }, select: { fileUrl: true } }),
    prisma.placementNote.findMany({ where: { userId: id }, select: { fileUrl: true } }),
    prisma.learningEntry.findMany({ where: { userId: id }, select: { fileUrl: true } }),
    prisma.autofillDocument.findMany({ where: { userId: id }, select: { storageProvider: true, storageKey: true } }),
  ]);

  const publicFileUrls = [
    profile?.avatarUrl, profile?.logoUrl,
    ...resumes.map((row) => row.fileUrl),
    ...jobs.flatMap((row) => [row.resumePath, row.screenshotUrl]),
    ...books.flatMap((row) => [row.coverUrl, row.fileUrl]),
    ...resources.map((row) => row.fileUrl),
    ...placementNotes.map((row) => row.fileUrl),
    ...learningEntries.map((row) => row.fileUrl),
  ].filter((value): value is string => Boolean(value));

  await Promise.all([
    ...Array.from(new Set(publicFileUrls)).map((fileUrl) => deleteFile(fileUrl)),
    ...captures.map((file) => deletePrivateCaptureFile(file.storageProvider, file.storageKey)),
    ...vaultDocs.map((file) => deleteVaultDocument(file.storageProvider, file.storageKey)),
  ]);

  await prisma.user.delete({ where: { id } });
};
