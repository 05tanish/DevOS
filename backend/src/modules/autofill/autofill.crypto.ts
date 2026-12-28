import crypto from 'crypto';
import { env } from '../../config/env';

const KEY_INFO_V1 = Buffer.from('devos-autofill-aes256gcm-v1', 'utf8');
const KEY_SALT_V1 = Buffer.from('devos-autofill-salt-v1', 'utf8');
const KEY_INFO_V2 = Buffer.from('devos-autofill-aes256gcm-v2', 'utf8');
const KEY_SALT_V2 = Buffer.from('devos-autofill-salt-v2', 'utf8');

const PREFIX_V1 = 'v1';
const PREFIX_V2 = 'v2';
const BINARY_MAGIC_V2 = Buffer.from('DEV2', 'ascii');
const DEV_FALLBACK_KEY = 'devos-local-dev-autofill-encryption-key-not-for-prod';

function deriveKeyV2(secret: string): Buffer {
  return Buffer.from(
    crypto.hkdfSync('sha256', Buffer.from(secret, 'utf8'), KEY_SALT_V2, KEY_INFO_V2, 32)
  );
}

function deriveKeyV1(secret: string): Buffer {
  return Buffer.from(
    crypto.hkdfSync('sha256', Buffer.from(secret, 'utf8'), KEY_SALT_V1, KEY_INFO_V1, 32)
  );
}

function getActiveKeyConfig(): { keyId: string; key: Buffer } {
  const configured = env.AUTOFILL_ENCRYPTION_KEY?.trim();
  if (env.NODE_ENV === 'production') {
    if (!configured || configured.length < 32) {
      throw new Error(
        'AUTOFILL_ENCRYPTION_KEY (>= 32 chars) is required in production. Refusing JWT_SECRET fallback.'
      );
    }
    return {
      keyId: env.AUTOFILL_KEY_ID || 'k2',
      key: deriveKeyV2(configured),
    };
  }

  const secret = configured && configured.length >= 16 ? configured : DEV_FALLBACK_KEY;
  return {
    keyId: env.AUTOFILL_KEY_ID || 'k2',
    key: deriveKeyV2(secret),
  };
}

function parsePreviousKeys(): Array<{ id: string; key: Buffer }> {
  const entries: Array<{ id: string; key: Buffer }> = [];
  const raw = env.AUTOFILL_PREVIOUS_ENCRYPTION_KEYS?.trim();
  if (raw) {
    for (const token of raw.split(',').map((s) => s.trim()).filter(Boolean)) {
      const idx = token.indexOf(':');
      if (idx > 0 && idx < 16) {
        const id = token.slice(0, idx);
        const secret = token.slice(idx + 1);
        if (secret) {
          entries.push({ id, key: deriveKeyV2(secret) });
          entries.push({ id: `${id}-v1`, key: deriveKeyV1(secret) });
        }
      } else {
        entries.push({ id: 'prev', key: deriveKeyV2(token) });
        entries.push({ id: 'prev-v1', key: deriveKeyV1(token) });
      }
    }
  }
  // Backward compatibility during migration: allow decrypting pre-v2 ciphertexts
  // encrypted with current AUTOFILL_ENCRYPTION_KEY (v1 KDF) or historical JWT_SECRET v1.
  if (env.AUTOFILL_ENCRYPTION_KEY?.trim()) {
    entries.push({ id: 'current-v1', key: deriveKeyV1(env.AUTOFILL_ENCRYPTION_KEY.trim()) });
  }
  if (env.JWT_SECRET) {
    entries.push({ id: 'legacy-jwt-v1', key: deriveKeyV1(env.JWT_SECRET) });
  }
  if (env.NODE_ENV !== 'production') {
    entries.push({ id: 'dev-v1', key: deriveKeyV1(DEV_FALLBACK_KEY) });
  }
  return entries;
}

function getAllCandidateDecryptionKeys(preferredKeyId?: string): Buffer[] {
  const active = getActiveKeyConfig();
  const prev = parsePreviousKeys();
  const ordered: Buffer[] = [];

  if (!preferredKeyId || preferredKeyId === active.keyId) {
    ordered.push(active.key);
  }
  for (const item of prev) {
    if (preferredKeyId && item.id === preferredKeyId) {
      ordered.unshift(item.key);
    } else {
      ordered.push(item.key);
    }
  }
  if (preferredKeyId && preferredKeyId !== active.keyId) {
    ordered.push(active.key);
  }
  return ordered;
}

export function getActiveAutofillKeyId(): string {
  return getActiveKeyConfig().keyId;
}

/**
 * Encrypt UTF-8 text using authenticated AES-256-GCM with explicit key version metadata.
 * Format: v2:<keyId>:<ivB64>:<tagB64>:<cipherB64>
 */
export function encryptText(plainText: string): string {
  const { keyId, key } = getActiveKeyConfig();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const encrypted = Buffer.concat([cipher.update(plainText, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${PREFIX_V2}:${keyId}:${iv.toString('base64')}:${tag.toString('base64')}:${encrypted.toString('base64')}`;
}

export function decryptTextWithMeta(payload: string): {
  value: string;
  keyVersion: number;
  needsReencrypt: boolean;
} {
  const parts = payload.split(':');
  if (parts.length === 5 && parts[0] === PREFIX_V2) {
    const [, keyId, ivB64, tagB64, dataB64] = parts;
    const iv = Buffer.from(ivB64, 'base64');
    const tag = Buffer.from(tagB64, 'base64');
    const data = Buffer.from(dataB64, 'base64');
    if (iv.length !== 12 || tag.length !== 16) {
      throw new Error('Malformed v2 encrypted payload');
    }

    const active = getActiveKeyConfig();
    for (const key of getAllCandidateDecryptionKeys(keyId)) {
      try {
        const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
        decipher.setAuthTag(tag);
        const decrypted = Buffer.concat([decipher.update(data), decipher.final()]).toString('utf8');
        return {
          value: decrypted,
          keyVersion: 2,
          needsReencrypt: keyId !== active.keyId,
        };
      } catch {
        // try next candidate key
      }
    }
    throw new Error('Failed to authenticate encrypted v2 payload');
  }

  // Backward-compatible read of legacy v1:<iv>:<tag>:<cipher>
  if (parts.length === 4 && parts[0] === PREFIX_V1) {
    const iv = Buffer.from(parts[1], 'base64');
    const tag = Buffer.from(parts[2], 'base64');
    const data = Buffer.from(parts[3], 'base64');
    if (iv.length !== 12 || tag.length !== 16) {
      throw new Error('Malformed v1 encrypted payload');
    }
    for (const key of getAllCandidateDecryptionKeys()) {
      try {
        const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
        decipher.setAuthTag(tag);
        const decrypted = Buffer.concat([decipher.update(data), decipher.final()]).toString('utf8');
        return {
          value: decrypted,
          keyVersion: 1,
          needsReencrypt: true,
        };
      } catch {
        // try next key
      }
    }
    throw new Error('Failed to authenticate legacy encrypted payload');
  }

  throw new Error('Unsupported or malformed encrypted payload');
}

/**
 * Decrypt AES-256-GCM text and verify integrity tag.
 */
export function decryptText(payload: string): string {
  return decryptTextWithMeta(payload).value;
}

export function encryptJson(value: unknown): string {
  return encryptText(JSON.stringify(value));
}

export function decryptJson<T>(payload: string): T {
  return JSON.parse(decryptText(payload)) as T;
}

/**
 * Encrypt binary document buffers at rest.
 * Versioned v2 layout: "DEV2" (4B) || keyIdLen (1B) || keyId || 12B IV || 16B GCM auth tag || ciphertext
 */
export function encryptBuffer(plainBuffer: Buffer): Buffer {
  const { keyId, key } = getActiveKeyConfig();
  const keyIdBuf = Buffer.from(keyId.slice(0, 64), 'utf8');
  const lenBuf = Buffer.from([keyIdBuf.length]);
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const encrypted = Buffer.concat([cipher.update(plainBuffer), cipher.final()]);
  const tag = cipher.getAuthTag();
  return Buffer.concat([BINARY_MAGIC_V2, lenBuf, keyIdBuf, iv, tag, encrypted]);
}

export function decryptBufferWithMeta(storedBuffer: Buffer): {
  buffer: Buffer;
  keyVersion: number;
  needsReencrypt: boolean;
} {
  if (
    storedBuffer.length >= 34 &&
    storedBuffer.subarray(0, 4).equals(BINARY_MAGIC_V2)
  ) {
    const keyIdLen = storedBuffer[4];
    const headerEnd = 5 + keyIdLen;
    if (storedBuffer.length < headerEnd + 28) {
      throw new Error('Corrupted v2 encrypted document buffer');
    }
    const keyId = storedBuffer.subarray(5, headerEnd).toString('utf8');
    const iv = storedBuffer.subarray(headerEnd, headerEnd + 12);
    const tag = storedBuffer.subarray(headerEnd + 12, headerEnd + 28);
    const ciphertext = storedBuffer.subarray(headerEnd + 28);
    const active = getActiveKeyConfig();

    for (const key of getAllCandidateDecryptionKeys(keyId)) {
      try {
        const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
        decipher.setAuthTag(tag);
        return {
          buffer: Buffer.concat([decipher.update(ciphertext), decipher.final()]),
          keyVersion: 2,
          needsReencrypt: keyId !== active.keyId,
        };
      } catch {
        // try next key
      }
    }
    throw new Error('Failed to authenticate encrypted v2 document buffer');
  }

  // Backward-compatible legacy binary format (12B IV || 16B tag || ciphertext)
  if (storedBuffer.length < 28) {
    throw new Error('Corrupted encrypted document buffer');
  }
  const iv = storedBuffer.subarray(0, 12);
  const tag = storedBuffer.subarray(12, 28);
  const ciphertext = storedBuffer.subarray(28);
  for (const key of getAllCandidateDecryptionKeys()) {
    try {
      const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
      decipher.setAuthTag(tag);
      return {
        buffer: Buffer.concat([decipher.update(ciphertext), decipher.final()]),
        keyVersion: 1,
        needsReencrypt: true,
      };
    } catch {
      // try next key
    }
  }
  throw new Error('Failed to authenticate encrypted document buffer');
}

export function decryptBuffer(storedBuffer: Buffer): Buffer {
  return decryptBufferWithMeta(storedBuffer).buffer;
}
