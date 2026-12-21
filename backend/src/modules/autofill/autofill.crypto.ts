import crypto from 'crypto';
import { env } from '../../config/env';

const KEY_INFO = Buffer.from('devos-autofill-aes256gcm-v1', 'utf8');
const KEY_SALT = Buffer.from('devos-autofill-salt-v1', 'utf8');
const PREFIX = 'v1';

function getEncryptionKey(): Buffer {
  const source = env.AUTOFILL_ENCRYPTION_KEY?.trim() || env.JWT_SECRET;
  const raw = crypto.hkdfSync('sha256', Buffer.from(source, 'utf8'), KEY_SALT, KEY_INFO, 32);
  return Buffer.from(raw);
}

/**
 * Encrypt UTF-8 text using authenticated AES-256-GCM.
 */
export function encryptText(plainText: string): string {
  const key = getEncryptionKey();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const encrypted = Buffer.concat([cipher.update(plainText, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${PREFIX}:${iv.toString('base64')}:${tag.toString('base64')}:${encrypted.toString('base64')}`;
}

/**
 * Decrypt AES-256-GCM text and verify integrity tag.
 */
export function decryptText(payload: string): string {
  const parts = payload.split(':');
  if (parts.length !== 4 || parts[0] !== PREFIX) {
    throw new Error('Unsupported or malformed encrypted payload');
  }
  const key = getEncryptionKey();
  const iv = Buffer.from(parts[1], 'base64');
  const tag = Buffer.from(parts[2], 'base64');
  const data = Buffer.from(parts[3], 'base64');

  const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
  decipher.setAuthTag(tag);
  const decrypted = Buffer.concat([decipher.update(data), decipher.final()]);
  return decrypted.toString('utf8');
}

export function encryptJson(value: unknown): string {
  return encryptText(JSON.stringify(value));
}

export function decryptJson<T>(payload: string): T {
  return JSON.parse(decryptText(payload)) as T;
}

/**
 * Encrypt binary document buffers at rest (12B IV || 16B GCM auth tag || ciphertext).
 */
export function encryptBuffer(plainBuffer: Buffer): Buffer {
  const key = getEncryptionKey();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const encrypted = Buffer.concat([cipher.update(plainBuffer), cipher.final()]);
  const tag = cipher.getAuthTag();
  return Buffer.concat([iv, tag, encrypted]);
}

export function decryptBuffer(storedBuffer: Buffer): Buffer {
  if (storedBuffer.length < 28) {
    throw new Error('Corrupted encrypted document buffer');
  }
  const key = getEncryptionKey();
  const iv = storedBuffer.subarray(0, 12);
  const tag = storedBuffer.subarray(12, 28);
  const ciphertext = storedBuffer.subarray(28);
  const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(ciphertext), decipher.final()]);
}
