import { BadRequestException, ServiceUnavailableException } from '@nestjs/common';
import { createHash } from 'node:crypto';
import type { Request } from 'express';
import { Input, label } from './academic-context';
import { AuthError } from './auth-store';

const MiB = 1024 * 1024;
export const workspaceQuota = 512 * MiB;
let receiving = 0;

export type Upload = { filename:string; format:string; sha256:string; content:Buffer; text?:string };

function invalid(): never {
  throw new AuthError('INVALID_FILE','文件不完整或格式不符，请检查原件。');
}
function tooLarge(): never {
  throw new AuthError('FILE_LIMIT','单个文件不能超过 12 MiB。',413);
}

async function validate(file:File): Promise<Upload> {
  if (!file.size) invalid();
  if (file.size > 12*MiB) tooLarge();
  const filename = label(file.name.normalize('NFC'),180);
  if (/[\\/:*?"<>|\u007f\u202a-\u202e\u2066-\u2069]/u.test(filename)) invalid();
  const format = /^.+\.(txt|md|png|jpe?g|pdf|docx|pptx|xlsx)$/i.exec(filename)?.[1].toLowerCase();
  if (!format) invalid();
  const content = Buffer.from(await file.arrayBuffer());
  let text: string|undefined;
  if (format === 'txt' || format === 'md') {
    try { text = new TextDecoder('utf-8',{fatal:true}).decode(content); } catch { invalid(); }
    if (!text.trim() || /[\x00-\x08\x0B\x0C\x0E-\x1F]/.test(text)) invalid();
    if (text.length>60000) throw new AuthError('TEXT_LIMIT','纯文本资料限 60000 字符，请分篇上传。');
  } else {
    // Only inspect supported containers. Never extract uploaded archives to disk.
    if (format === 'pdf' && !(content.subarray(0,5).toString() === '%PDF-' &&
        content.subarray(-1024).includes('%%EOF'))) invalid();
    if (format === 'png' && !content.subarray(-12).includes('IEND')) invalid();
    if (format.startsWith('jp') && (content.length<4 || content.readUInt16BE(content.length-2)!==0xffd9)) invalid();
    if (['docx','pptx','xlsx'].includes(format) &&
        (!content.subarray(0,4).equals(Buffer.from([80,75,3,4])) ||
        !content.subarray(-65557).includes(Buffer.from([80,75,5,6])) ||
        !content.includes('[Content_Types].xml') || content.includes('vbaProject.bin'))) invalid();
    try {
      const {fileTypeFromBuffer} = await import('file-type');
      const actual = await fileTypeFromBuffer(content);
      if (actual?.ext !== (format === 'jpeg' ? 'jpg' : format)) invalid();
    } catch { invalid(); }
  }
  return { filename, format, text, content, sha256:createHash('sha256').update(content).digest('hex') };
}

// Authorize before reading. The size and concurrency bounds apply to the whole
// multipart envelope. No on-disk staging files can survive a cancelled upload.
export async function readUpload(req:Request) {
  if (!req.is('multipart/form-data')) throw new BadRequestException();
  const size = Number(req.get('content-length'));
  if (!Number.isSafeInteger(size) || size<=0) throw new BadRequestException();
  if (size>13*MiB) tooLarge();
  if (receiving>=4) throw new ServiceUnavailableException();
  receiving++;
  try {
    const chunks:Buffer[] = [];
    let received = 0;
    for await (const chunk of req) {
      received += chunk.length;
      if (received>size) tooLarge();
      chunks.push(chunk);
    }
    if (received!==size) invalid();
    let data:FormData;
    try {
      data = await new Response(new Uint8Array(Buffer.concat(chunks)),{
        headers:{'Content-Type':req.get('content-type')!},
      }).formData();
    } catch { invalid(); }
    const file = data.get('file');
    const meta = data.get('meta');
    if (!(file instanceof File) || typeof meta!=='string' || meta.length>80000 ||
        Array.from(data.keys()).length!==2) invalid();
    let input:Input;
    try { input=JSON.parse(meta); } catch { invalid(); }
    if (!input || Array.isArray(input) || typeof input!=='object' ||
        Object.values(input).some(v=>v!==null && typeof v==='object')) throw new BadRequestException();
    return { input, file:await validate(file) };
  } finally { receiving--; }
}
