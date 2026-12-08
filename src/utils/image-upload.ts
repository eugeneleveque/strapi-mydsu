/**
 * Images sent through the API (partner photos, blog article images): checked
 * against their real content, renamed, then stored by the upload plugin
 * (public/uploads locally, the Supabase bucket in production).
 */

import crypto from 'crypto';
import fs from 'fs/promises';
import { errors } from '@strapi/utils';

const { ValidationError } = errors;

export const MAX_IMAGE_SIZE = 5 * 1024 * 1024;

/** Image type read from the file content, whatever the declared one. */
const imageType = (bytes: Buffer): { mime: string; ext: string } | null => {
  if (bytes.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff]))) {
    return { mime: 'image/jpeg', ext: 'jpg' };
  }
  if (bytes.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) {
    return { mime: 'image/png', ext: 'png' };
  }
  if (bytes.toString('latin1', 0, 4) === 'RIFF' && bytes.toString('latin1', 8, 12) === 'WEBP') {
    return { mime: 'image/webp', ext: 'webp' };
  }
  return null;
};

/**
 * Checks and stores one image (JPEG, PNG or WebP, 5 MB at most), named
 * `<prefix><random>.<ext>`. Returns the upload plugin's file entry.
 */
export const uploadImage = async (file: any, prefix: string, alternativeText: string) => {
  if (!file || Array.isArray(file)) {
    throw new ValidationError('Envoyez une image à la fois.');
  }
  if (file.size > MAX_IMAGE_SIZE) {
    throw new ValidationError('L’image ne doit pas dépasser 5 Mo.');
  }
  const type = imageType((await fs.readFile(file.filepath)).subarray(0, 12));
  if (!type) {
    throw new ValidationError('Formats acceptés : JPEG, PNG ou WebP.');
  }

  const name = `${prefix}${crypto.randomBytes(6).toString('hex')}.${type.ext}`;
  file.originalFilename = name;
  file.mimetype = type.mime;
  const [uploaded] = await strapi.plugin('upload').service('upload').upload({
    data: { fileInfo: { name, alternativeText } },
    files: file,
  });
  return uploaded;
};
