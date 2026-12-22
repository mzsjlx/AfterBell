import React from 'react';
import { ResourceFileType } from '../../types';

export function getDisplayExt(fileType: ResourceFileType, attachmentName?: string): string {
  const ext = attachmentName?.match(/\.([a-z0-9]{1,8})$/i)?.[1]?.toUpperCase();
  if (ext) return ext;
  switch (fileType) {
    case 'PPT':
      return 'PPTX';
    case 'PDF':
      return 'PDF';
    case 'DOC':
    case 'MD':
      return 'DOCX';
    case '实践案例':
      return 'XLSX';
    case '演示视频':
      return 'MP4';
    default:
      return 'FILE';
  }
}

export const MuseFileTypeIcon: React.FC<{
  fileType: ResourceFileType;
  attachmentName?: string;
  size?: number;
}> = ({
  fileType,
  size = 32,
}) => {
  if (fileType === 'PDF') {
    return (
      <svg width={size} height={size} viewBox="0 0 32 32" fill="none" aria-hidden="true" className="shrink-0">
        <rect x="2" y="2" width="28" height="28" rx="7" fill="#D95040" />
        <path
          d="M16.1 9.5c-.5 0-.8.5-.7 1.3.2 1.2.9 2.9 1.8 4.4-1.3 2.3-2.9 4.5-4.3 5.5-.9.6-1.7.7-2.1.3-.4-.4-.1-1.3.8-1.9 1.1-.8 2.8-1.3 4.8-1.7 1.8-.3 3.5-.3 4.6 0 .8.2 1.2.7 1 1.2-.2.5-.9.6-1.7.3-1.2-.5-2.7-1.8-3.8-3.5-.7-1.1-1.3-2.4-1.4-3.7-.1-1.2.3-2.2 1-2.2Z"
          stroke="#FFFFFF"
          strokeWidth="1.65"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    );
  }

  if (fileType === 'PPT') {
    return (
      <svg width={size} height={size} viewBox="0 0 32 32" fill="none" aria-hidden="true" className="shrink-0">
        <rect x="9" y="4" width="20" height="24" rx="5.5" fill="#E98657" />
        <path d="M19 4v9h10A10 10 0 0 0 19 4Z" fill="#F3AE86" />
        <rect x="3" y="9" width="16" height="14" rx="4" fill="#C9522B" />
        <text
          x="11"
          y="19.5"
          textAnchor="middle"
          fill="#FFFFFF"
          fontSize="10.5"
          fontWeight="700"
          fontFamily="Inter, -apple-system, sans-serif"
        >
          P
        </text>
      </svg>
    );
  }

  if (fileType === 'DOC' || fileType === 'MD') {
    return (
      <svg width={size} height={size} viewBox="0 0 32 32" fill="none" aria-hidden="true" className="shrink-0">
        <rect x="3" y="3" width="26" height="26" rx="7" fill="#3B74D9" />
        <rect x="13" y="8" width="11" height="2.2" rx="1.1" fill="#8FB5F3" />
        <rect x="13" y="12.5" width="11" height="2.2" rx="1.1" fill="#8FB5F3" />
        <rect x="13" y="17" width="11" height="2.2" rx="1.1" fill="#8FB5F3" />
        <rect x="13" y="21.5" width="8" height="2.2" rx="1.1" fill="#8FB5F3" />
        <rect x="3" y="9" width="14" height="14" rx="4" fill="#2A58B2" />
        <text
          x="10"
          y="19.5"
          textAnchor="middle"
          fill="#FFFFFF"
          fontSize="9.8"
          fontWeight="700"
          fontFamily="Inter, -apple-system, sans-serif"
        >
          W
        </text>
      </svg>
    );
  }

  if (fileType === '实践案例') {
    return (
      <svg width={size} height={size} viewBox="0 0 32 32" fill="none" aria-hidden="true" className="shrink-0">
        <rect x="3" y="3" width="26" height="26" rx="7" fill="#CE8630" />
        <rect x="14" y="8" width="10" height="3.2" rx="1" fill="#F9CB78" />
        <rect x="14" y="13.5" width="10" height="3.2" rx="1" fill="#F9CB78" />
        <rect x="14" y="19" width="10" height="3.2" rx="1" fill="#F9CB78" />
        <rect x="3" y="9" width="14" height="14" rx="4" fill="#A95F21" />
        <text
          x="10"
          y="19.5"
          textAnchor="middle"
          fill="#FFFFFF"
          fontSize="10"
          fontWeight="700"
          fontFamily="Inter, -apple-system, sans-serif"
        >
          X
        </text>
      </svg>
    );
  }

  return (
    <svg width={size} height={size} viewBox="0 0 32 32" fill="none" aria-hidden="true" className="shrink-0">
      <rect x="3" y="3" width="26" height="26" rx="7" fill="#49789B" />
      <path d="M13.5 11.5L21 16l-7.5 4.5v-9Z" fill="#FFFFFF" />
    </svg>
  );
};
