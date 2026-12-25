import React from 'react';

/**
 * Renders the player's avatar. The owl/lion SVGs are ORIGINAL TEMPORARY
 * illustrations (public/assets/characters/*-temp.svg) used until the official
 * character art is supplied by the project owner. They are not claimed as
 * official artwork.
 */
export const CharacterAvatar: React.FC<{
  avatar?: string;
  customAvatarUrl?: string;
  name?: string;
  className?: string;
  imgClassName?: string;
  decorative?: boolean;
}> = ({ avatar, customAvatarUrl, name = '', className = '', imgClassName = 'w-full h-full object-contain', decorative = false }) => {
  if (customAvatarUrl) {
    return (
      <span className={`inline-flex items-center justify-center overflow-hidden ${className}`}>
        <img src={customAvatarUrl} alt={name ? `صورة ${name}` : 'الصورة الشخصية'} className="w-full h-full object-cover" />
      </span>
    );
  }
  if (avatar === '🦉' || avatar === '🦁') {
    const isOwl = avatar === '🦉';
    const src = isOwl ? '/assets/characters/owl-temp.svg' : '/assets/characters/lion-temp.svg';
    const alt = decorative
      ? ''
      : isOwl
      ? `${name ? name + ' — ' : ''}البومة الحكيمة (رسم مؤقت)`
      : `${name ? name + ' — ' : ''}الأسد البطل (رسم مؤقت)`;
    return (
      <span className={`inline-flex items-center justify-center overflow-hidden ${className}`}>
        <img src={src} alt={alt} className={imgClassName} draggable={false} />
      </span>
    );
  }
  return (
    <span className={`inline-flex items-center justify-center overflow-hidden ${className}`} role="img" aria-label={name || 'رمز اللاعب'}>
      {avatar || '🦁'}
    </span>
  );
};
