import React, { useEffect, useState } from 'react';
import type { LearnerIdentity } from '../lib/identity';
import { resolvePresetPhotoUrl } from '../data/companions';

interface LearnerAvatarProps {
  identity: Pick<LearnerIdentity, 'displayName' | 'photoURL'>;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  className?: string;
}

const SIZE_CLASSES: Record<NonNullable<LearnerAvatarProps['size']>, string> = {
  xs: 'w-7 h-7 text-[10px]',
  sm: 'w-9 h-9 text-xs',
  md: 'w-12 h-12 text-sm',
  lg: 'w-16 h-16 text-lg',
  xl: 'w-20 h-20 text-xl',
};

export function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'AS';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

/** Compresses a user-selected image file into a lightweight 192x192 JPEG Data URL safe for localStorage */
export async function compressImageFileToDataUrl(file: File): Promise<string> {
  if (!file.type.startsWith('image/')) {
    throw new Error('Please choose a valid image file (PNG, JPG, or WebP).');
  }
  if (file.size > 6 * 1024 * 1024) {
    throw new Error('Image is too large. Please select a photo under 6 MB.');
  }

  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read the selected image file.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Unsupported image format.'));
      img.onload = () => {
        const size = 192;
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Canvas context unavailable.'));
          return;
        }
        const side = Math.min(img.width, img.height);
        const sx = (img.width - side) / 2;
        const sy = (img.height - side) / 2;
        ctx.drawImage(img, sx, sy, side, side, 0, 0, size, size);
        try {
          resolve(canvas.toDataURL('image/jpeg', 0.84));
        } catch {
          reject(new Error('Could not process profile photo.'));
        }
      };
      img.src = String(reader.result || '');
    };
    reader.readAsDataURL(file);
  });
}

export function LearnerAvatar({ identity, size = 'sm', className = '' }: LearnerAvatarProps) {
  const [imgFailed, setImgFailed] = useState(false);
  const resolvedPhotoUrl = resolvePresetPhotoUrl(identity.photoURL);

  useEffect(() => {
    setImgFailed(false);
  }, [resolvedPhotoUrl]);

  const showImage = Boolean(resolvedPhotoUrl && !imgFailed);
  const initials = getInitials(identity.displayName || 'Scholar');

  return (
    <div
      className={`relative rounded-xl overflow-hidden shrink-0 border border-[#A8E27C]/85 bg-gradient-to-br from-[#193B80] to-[#08173A] flex items-center justify-center font-mono font-bold text-[#A8E27C] select-none ${SIZE_CLASSES[size]} ${className}`}
    >
      {showImage ? (
        <img
          src={resolvedPhotoUrl}
          alt={`${identity.displayName} profile photo`}
          referrerPolicy="no-referrer"
          onError={() => setImgFailed(true)}
          className="w-full h-full object-cover object-top"
        />
      ) : (
        <span aria-hidden="true">{initials}</span>
      )}
    </div>
  );
}
