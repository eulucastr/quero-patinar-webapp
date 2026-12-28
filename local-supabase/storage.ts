import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';

import { Hono, type Context } from 'hono';

import { STORAGE_DIR } from './config.ts';
import { asRole, sql, type Claims } from './db.ts';
import { AuthError, claimsFrom } from './jwt.ts';

// Imitação do Storage do Supabase em /storage/v1. Os metadados ficam em storage.objects
// (com as regras de acesso das migrations) e os arquivos em supabase/.local-storage.

class StorageError extends Error {
  constructor(
    public statusCode: string,
    public error: string,
    message: string,
    public status = 400,
  ) {
    super(message);
  }
}

function fail(c: Context, cause: unknown) {
  if (cause instanceof StorageError) {
    return c.json({ statusCode: cause.statusCode, error: cause.error, message: cause.message }, cause.status as 400);
  }
  if (cause instanceof AuthError) {
    return c.json({ statusCode: String(cause.status), error: cause.code, message: cause.message }, 400);
  }
  const code = (cause as { code?: string }).code;
  if (code === '42501') {
    return c.json({ statusCode: '403', error: 'Unauthorized', message: 'new row violates row-level security policy' }, 400);
  }
  if (code === '23505') {
    return c.json({ statusCode: '409', error: 'Duplicate', message: 'The resource already exists' }, 400);
  }
  console.error('[storage]', cause);
  return c.json({ statusCode: '500', error: 'internal', message: 'Internal Server Error' }, 500);
}

/** Caminho do arquivo no disco, sem deixar sair da pasta do Storage. */
function filePath(bucket: string, name: string) {
  const segments = [bucket, ...name.split('/')];
  if (segments.some((part) => part === '' || part === '.' || part === '..' || part.includes('\\'))) {
    throw new StorageError('400', 'InvalidKey', `Invalid key: ${name}`);
  }
  const target = path.resolve(STORAGE_DIR, ...segments);
  if (!target.startsWith(STORAGE_DIR + path.sep)) throw new StorageError('400', 'InvalidKey', `Invalid key: ${name}`);
  return target;
}

/** O que vem depois de /object/:bucket/ (o nome pode ter barras). */
function objectName(c: Context, prefix: string) {
  const pathname = decodeURIComponent(new URL(c.req.url).pathname);
  const start = pathname.indexOf(prefix);
  return pathname.slice(start + prefix.length);
}

function mimeAllowed(mime: string, allowed: string[] | null) {
  if (!allowed || allowed.length === 0) return true;
  return allowed.some((rule) => (rule.endsWith('/*') ? mime.startsWith(rule.slice(0, -1)) : rule === mime));
}

async function readUpload(c: Context) {
  const type = c.req.header('content-type') ?? '';
  if (type.startsWith('multipart/form-data')) {
    const form = await c.req.formData();
    let file: File | null = null;
    form.forEach((value) => {
      if (!file && typeof value !== 'string') file = value;
    });
    if (!file) throw new StorageError('400', 'InvalidRequest', 'No file in the request');
    const upload = file as File;
    const cacheControl = form.get('cacheControl');
    return {
      bytes: Buffer.from(await upload.arrayBuffer()),
      mime: upload.type || 'application/octet-stream',
      cacheControl: typeof cacheControl === 'string' ? `max-age=${cacheControl}` : 'no-cache',
    };
  }
  return {
    bytes: Buffer.from(await c.req.arrayBuffer()),
    mime: type || 'application/octet-stream',
    cacheControl: c.req.header('cache-control') ?? 'no-cache',
  };
}

export const storage = new Hono();

storage.get('/object/public/:bucket/*', async (c) => {
  try {
    const bucket = c.req.param('bucket');
    const name = objectName(c, `/object/public/${bucket}/`);
    const [object] = await sql<{ metadata: { mimetype?: string; cacheControl?: string } | null }[]>`
      select o.metadata from storage.objects o join storage.buckets b on b.id = o.bucket_id
      where b.public and o.bucket_id = ${bucket} and o.name = ${name}
    `;
    if (!object) throw new StorageError('404', 'not_found', 'Object not found', 400);
    const bytes = await readFile(filePath(bucket, name));
    return c.body(bytes, 200, {
      'Content-Type': object.metadata?.mimetype ?? 'application/octet-stream',
      'Cache-Control': object.metadata?.cacheControl ?? 'no-cache',
    });
  } catch (cause) {
    return fail(c, cause);
  }
});

storage.post('/object/:bucket/*', async (c) => {
  try {
    const claims: Claims = await claimsFrom(c.req.raw.headers);
    const bucketId = c.req.param('bucket');
    const name = objectName(c, `/object/${bucketId}/`);
    const target = filePath(bucketId, name);
    const [bucket] = await sql<{ file_size_limit: string | null; allowed_mime_types: string[] | null }[]>`
      select file_size_limit, allowed_mime_types from storage.buckets where id = ${bucketId}
    `;
    if (!bucket) throw new StorageError('404', 'Bucket not found', 'Bucket not found');

    const upload = await readUpload(c);
    if (bucket.file_size_limit && upload.bytes.length > Number(bucket.file_size_limit)) {
      throw new StorageError('413', 'Payload too large', 'The object exceeded the maximum allowed size', 413);
    }
    if (!mimeAllowed(upload.mime, bucket.allowed_mime_types)) {
      throw new StorageError('415', 'invalid_mime_type', `mime type ${upload.mime} is not supported`);
    }

    const metadata = {
      mimetype: upload.mime,
      size: upload.bytes.length,
      cacheControl: upload.cacheControl,
      lastModified: new Date().toISOString(),
    };
    // A regra de acesso de storage.objects decide; o arquivo só é gravado se o insert passar.
    const id = await asRole(claims, async (tx) => {
      const [row] = await tx<{ id: string }[]>`
        insert into storage.objects (bucket_id, name, owner, owner_id, metadata)
        values (${bucketId}, ${name}, ${claims.sub ?? null}, ${claims.sub ?? null}, ${tx.json(metadata)})
        returning id
      `;
      await mkdir(path.dirname(target), { recursive: true });
      await writeFile(target, upload.bytes);
      return row.id;
    });
    return c.json({ Key: `${bucketId}/${name}`, Id: id });
  } catch (cause) {
    return fail(c, cause);
  }
});

storage.delete('/object/:bucket', async (c) => {
  try {
    const claims = await claimsFrom(c.req.raw.headers);
    const bucketId = c.req.param('bucket');
    const { prefixes } = (await c.req.json()) as { prefixes?: string[] };
    if (!Array.isArray(prefixes)) throw new StorageError('400', 'InvalidRequest', 'prefixes is required');
    // Só apaga o que a regra de acesso de delete permite.
    const deleted = await asRole(claims, (tx) => tx<{ name: string; id: string; bucket_id: string }[]>`
      delete from storage.objects where bucket_id = ${bucketId} and name = any(${prefixes})
      returning name, id, bucket_id
    `);
    await Promise.all(deleted.map((row) => rm(filePath(bucketId, row.name), { force: true })));
    return c.json(deleted);
  } catch (cause) {
    return fail(c, cause);
  }
});
