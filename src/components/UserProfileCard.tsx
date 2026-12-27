import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Camera,
  Check,
  Crown,
  Edit3,
  ImagePlus,
  Lock,
  LogOut,
  ShieldCheck,
  Sparkles,
  Users,
  X,
} from 'lucide-react';
import {
  DEFAULT_PROFILE_ID,
  PrivacyVaultConfig,
} from '../services/privacyVault';
import { hapticLight, hapticSuccess } from '../services/haptics';
import { useI18n } from '../i18n';

export interface PresetAvatarOption {
  id: string;
  label: string;
  bg: string;
  ring: string;
  imageSrc?: string;
  svgKind?: 'sun' | 'moon' | 'sakura' | 'clover' | 'cat' | 'coffee' | 'star' | 'fox';
}

export const PRESET_AVATARS: PresetAvatarOption[] = [
  {
    id: 'preset:shiba',
    label: '元气小柴',
    bg: 'linear-gradient(135deg, #FBF1DF, #F3D9B1)',
    ring: '#D98A3A',
    imageSrc: './pets3d/shiba-icon.png',
  },
  {
    id: 'preset:book',
    label: '流金手账',
    bg: 'linear-gradient(135deg, #FAF0DD, #EED6B0)',
    ring: '#C2671E',
    imageSrc: './icon-512.png',
  },
  {
    id: 'preset:cat',
    label: '奶油橘猫',
    bg: 'linear-gradient(135deg, #FFF0D9, #FAD4A6)',
    ring: '#DF7A33',
    svgKind: 'cat',
  },
  {
    id: 'preset:sakura',
    label: '初雪落樱',
    bg: 'linear-gradient(135deg, #FFE8F1, #FBCFE2)',
    ring: '#DE4E86',
    svgKind: 'sakura',
  },
  {
    id: 'preset:clover',
    label: '青林幸运',
    bg: 'linear-gradient(135deg, #E2F7F0, #BDE9DC)',
    ring: '#15803D',
    svgKind: 'clover',
  },
  {
    id: 'preset:moon',
    label: '星夜弯月',
    bg: 'linear-gradient(135deg, #1E2438, #323D5E)',
    ring: '#E6B65C',
    svgKind: 'moon',
  },
  {
    id: 'preset:sun',
    label: '暖阳微笑',
    bg: 'linear-gradient(135deg, #FFF5CC, #FCD977)',
    ring: '#D97706',
    svgKind: 'sun',
  },
  {
    id: 'preset:coffee',
    label: '慢煮拿铁',
    bg: 'linear-gradient(135deg, #F4E7DA, #DFC2A7)',
    ring: '#8B5A2B',
    svgKind: 'coffee',
  },
  {
    id: 'preset:fox',
    label: '森系小狐',
    bg: 'linear-gradient(135deg, #FFE9DC, #F7C2A4)',
    ring: '#C85A28',
    svgKind: 'fox',
  },
  {
    id: 'preset:star',
    label: '流光星愿',
    bg: 'linear-gradient(135deg, #EDE9FE, #D4CCFB)',
    ring: '#6D5CE7',
    svgKind: 'star',
  },
];

function renderAvatarSvg(kind: PresetAvatarOption['svgKind']) {
  switch (kind) {
    case 'cat':
      return (
        <svg viewBox="0 0 64 64" className="w-[74%] h-[74%]" fill="none">
          <path d="M16 25 L19 11 L30 20 Z" fill="#E9914A" stroke="#7A3F16" strokeWidth="2.2" strokeLinejoin="round" />
          <path d="M48 25 L45 11 L34 20 Z" fill="#E9914A" stroke="#7A3F16" strokeWidth="2.2" strokeLinejoin="round" />
          <circle cx="32" cy="35" r="18" fill="#F5AC67" stroke="#7A3F16" strokeWidth="2.2" />
          <circle cx="25" cy="34" r="2.3" fill="#4A2711" />
          <circle cx="39" cy="34" r="2.3" fill="#4A2711" />
          <ellipse cx="20.5" cy="38.5" rx="3.2" ry="1.8" fill="#F48A8A" opacity="0.7" />
          <ellipse cx="43.5" cy="38.5" rx="3.2" ry="1.8" fill="#F48A8A" opacity="0.7" />
          <path d="M29 38.5 Q32 42 35 38.5" stroke="#7A3F16" strokeWidth="2.1" strokeLinecap="round" />
          <polygon points="32,36 29.8,34 34.2,34" fill="#D95367" />
        </svg>
      );
    case 'sakura':
      return (
        <svg viewBox="0 0 64 64" className="w-[72%] h-[72%]" fill="none">
          {[0, 72, 144, 216, 288].map((deg) => (
            <path
              key={deg}
              d="M32 31 C25 22 25 11 30 9 C31.3 12 32.7 12 34 9 C39 11 39 22 32 31 Z"
              fill="#F479AB"
              stroke="#C93D75"
              strokeWidth="1.5"
              transform={`rotate(${deg} 32 32)`}
            />
          ))}
          <circle cx="32" cy="32" r="5" fill="#FFE082" stroke="#D97706" strokeWidth="1.5" />
        </svg>
      );
    case 'clover':
      return (
        <svg viewBox="0 0 64 64" className="w-[70%] h-[70%]" fill="none">
          <path d="M32 33 C22 23 19 14 27 12 C32 11 32 18 32 18 C32 18 32 11 37 12 C45 14 42 23 32 33 Z" fill="#34A867" />
          <path d="M32 33 C42 23 51 20 53 28 C54 33 47 33 47 33 C47 33 54 33 53 38 C51 46 42 43 32 33 Z" fill="#2B9359" />
          <path d="M32 33 C22 43 13 46 11 38 C10 33 17 33 17 33 C17 33 10 33 11 28 C13 20 22 23 32 33 Z" fill="#46BC7B" />
          <path d="M32 34 C32 45 31 51 26 55" stroke="#1F7244" strokeWidth="3" strokeLinecap="round" />
        </svg>
      );
    case 'moon':
      return (
        <svg viewBox="0 0 64 64" className="w-[72%] h-[72%]" fill="none">
          <path
            d="M39 14 C27 15 19 25 21 37 C23 47 33 53 44 50 C36 47 32 39 33 30 C34 23 36 18 39 14 Z"
            fill="#F7D774"
            stroke="#E5A93B"
            strokeWidth="1.8"
            strokeLinejoin="round"
          />
          <path d="M46 18 L47.5 22 L51.5 23.5 L47.5 25 L46 29 L44.5 25 L40.5 23.5 L44.5 22 Z" fill="#FFF3B0" />
          <circle cx="49" cy="36" r="2" fill="#FDE68A" />
        </svg>
      );
    case 'sun':
      return (
        <svg viewBox="0 0 64 64" className="w-[74%] h-[74%]" fill="none">
          {[0, 45, 90, 135, 180, 225, 270, 315].map((deg) => (
            <line
              key={deg}
              x1="32"
              y1="9"
              x2="32"
              y2="15"
              stroke="#E58B17"
              strokeWidth="3"
              strokeLinecap="round"
              transform={`rotate(${deg} 32 32)`}
            />
          ))}
          <circle cx="32" cy="32" r="13.5" fill="#FFB830" stroke="#D97706" strokeWidth="2" />
          <circle cx="27.5" cy="30.5" r="1.7" fill="#6E3B0A" />
          <circle cx="36.5" cy="30.5" r="1.7" fill="#6E3B0A" />
          <path d="M28 35 Q32 38.5 36 35" stroke="#6E3B0A" strokeWidth="2" strokeLinecap="round" />
        </svg>
      );
    case 'coffee':
      return (
        <svg viewBox="0 0 64 64" className="w-[72%] h-[72%]" fill="none">
          <path d="M24 18 Q22 13 25 10" stroke="#A66B3B" strokeWidth="2.2" strokeLinecap="round" />
          <path d="M33 17 Q31 12 34 9" stroke="#A66B3B" strokeWidth="2.2" strokeLinecap="round" />
          <path d="M16 25 H42 V39 C42 46 37 51 29 51 C21 51 16 46 16 39 Z" fill="#FFFDF8" stroke="#7A4922" strokeWidth="2.4" />
          <path d="M42 29 H46 C50 29 52 32 52 35.5 C52 39 49.5 41.5 46 41.5 H42" stroke="#7A4922" strokeWidth="2.4" />
          <path d="M20 29 H38 V37 C38 42 34 46 29 46 C24 46 20 42 20 37 Z" fill="#B6713E" />
        </svg>
      );
    case 'fox':
      return (
        <svg viewBox="0 0 64 64" className="w-[74%] h-[74%]" fill="none">
          <path d="M14 29 L17 11 L30 22 Z" fill="#E36E38" stroke="#7D3214" strokeWidth="2" strokeLinejoin="round" />
          <path d="M50 29 L47 11 L34 22 Z" fill="#E36E38" stroke="#7D3214" strokeWidth="2" strokeLinejoin="round" />
          <path d="M14 31 C14 21 22 18 32 18 C42 18 50 21 50 31 C50 42 41 51 32 51 C23 51 14 42 14 31 Z" fill="#F08245" stroke="#7D3214" strokeWidth="2" />
          <path d="M15 35 C20 35 25 40 32 50 C22 49 16 42 15 35 Z" fill="#FFF7EE" />
          <path d="M49 35 C44 35 39 40 32 50 C42 49 48 42 49 35 Z" fill="#FFF7EE" />
          <circle cx="24.5" cy="33" r="2.2" fill="#3B1D0F" />
          <circle cx="39.5" cy="33" r="2.2" fill="#3B1D0F" />
          <circle cx="32" cy="40.5" r="2.6" fill="#3B1D0F" />
        </svg>
      );
    default:
      return (
        <svg viewBox="0 0 64 64" className="w-[72%] h-[72%]" fill="none">
          <path
            d="M32 11 L37.6 24.4 L52 25.8 L41 35.4 L44.3 49.6 L32 42.1 L19.7 49.6 L23 35.4 L12 25.8 L26.4 24.4 Z"
            fill="#F6C453"
            stroke="#B47616"
            strokeWidth="2.2"
            strokeLinejoin="round"
          />
          <circle cx="27.5" cy="31.5" r="1.8" fill="#6E3B0A" />
          <circle cx="36.5" cy="31.5" r="1.8" fill="#6E3B0A" />
        </svg>
      );
  }
}

export const UserAvatarBubble: React.FC<{
  avatar?: string;
  nickname?: string;
  size?: number;
}> = ({ avatar, nickname = '我', size = 58 }) => {
  const val = avatar || 'preset:shiba';
  if (val.startsWith('data:image/')) {
    return (
      <div
        className="rounded-full overflow-hidden shrink-0"
        style={{
          width: size,
          height: size,
          border: '2px solid color-mix(in srgb, var(--neon-primary) 55%, transparent)',
          boxShadow: '0 6px 16px rgba(15, 23, 42, 0.12)',
        }}
      >
        <img src={val} alt={nickname} className="w-full h-full object-cover" />
      </div>
    );
  }

  const preset = PRESET_AVATARS.find((p) => p.id === val) || PRESET_AVATARS[0];
  return (
    <div
      className="rounded-full overflow-hidden shrink-0 flex items-center justify-center"
      style={{
        width: size,
        height: size,
        background: preset.bg,
        border: `2px solid ${preset.ring}`,
        boxShadow: '0 6px 16px rgba(15, 23, 42, 0.10)',
      }}
    >
      {preset.imageSrc ? (
        <img src={preset.imageSrc} alt={preset.label} className="w-full h-full object-cover" />
      ) : (
        renderAvatarSvg(preset.svgKind)
      )}
    </div>
  );
};

async function compressAvatarFileToDataUrl(file: File): Promise<string> {
  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('读取图片失败'));
    reader.readAsDataURL(file);
  });

  return new Promise<string>((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const target = 256;
      const side = Math.min(img.width, img.height);
      const sx = Math.max(0, Math.floor((img.width - side) / 2));
      const sy = Math.max(0, Math.floor((img.height - side) / 2));
      const canvas = document.createElement('canvas');
      canvas.width = target;
      canvas.height = target;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        resolve(dataUrl);
        return;
      }
      ctx.drawImage(img, sx, sy, side, side, 0, 0, target, target);
      resolve(canvas.toDataURL('image/jpeg', 0.84));
    };
    img.onerror = () => reject(new Error('图片解析失败，请换一张常用 JPG/PNG 图片'));
    img.src = dataUrl;
  });
}

interface UserProfileCardProps {
  nickname: string;
  avatar?: string;
  bio?: string;
  txCount: number;
  diaryCount: number;
  petDays: number;
  privacyVault?: PrivacyVaultConfig;
  onUpdateProfile: (patch: { userNickname: string; userAvatar: string; userBio: string }) => void;
  onOpenPrivacyModal?: () => void;
  onLockAndSwitchAccount?: () => void;
  onNotify: (msg: string) => void;
}

export const UserProfileCard: React.FC<UserProfileCardProps> = ({
  nickname,
  avatar,
  bio,
  txCount,
  diaryCount,
  petDays,
  privacyVault,
  onUpdateProfile,
  onOpenPrivacyModal,
  onLockAndSwitchAccount,
  onNotify,
}) => {
  const { t } = useI18n();
  const [editorOpen, setEditorOpen] = useState(false);
  const [draftName, setDraftName] = useState(nickname);
  const [draftAvatar, setDraftAvatar] = useState(avatar || 'preset:shiba');
  const [draftBio, setDraftBio] = useState(bio || '认真记录每一天的小确幸 ✨');
  const [uploading, setUploading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (editorOpen) {
      setDraftName(nickname || '时光旅人');
      setDraftAvatar(avatar || 'preset:shiba');
      setDraftBio(bio || '认真记录每一天的小确幸 ✨');
    }
  }, [editorOpen, nickname, avatar, bio]);

  const isMultiUser =
    privacyVault?.mode === 'multi_user' && (privacyVault?.profiles?.length || 0) > 0;
  const activePrivacyProfile = isMultiUser
    ? privacyVault?.profiles.find((p) => p.id === privacyVault.activeProfileId) || null
    : null;
  const isPrimaryAdmin = !isMultiUser || privacyVault?.activeProfileId === DEFAULT_PROFILE_ID;

  const displayName = (nickname || activePrivacyProfile?.displayName || '时光旅人').trim();
  const displayBio = (bio || '认真记录每一天的小确幸 ✨').trim();

  const handleUploadPhoto = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setUploading(true);
    try {
      const compressed = await compressAvatarFileToDataUrl(file);
      setDraftAvatar(compressed);
      hapticSuccess();
      onNotify('头像已居中裁剪，点「保存资料」即可生效');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : '头像处理失败');
    } finally {
      setUploading(false);
    }
  };

  const handleSave = () => {
    const cleanName = draftName.trim();
    if (!cleanName) {
      onNotify('先给自己起一个好听的昵称吧');
      return;
    }
    hapticSuccess();
    onUpdateProfile({
      userNickname: cleanName.slice(0, 16),
      userAvatar: draftAvatar || 'preset:shiba',
      userBio: draftBio.trim().slice(0, 36) || '认真记录每一天的小确幸 ✨',
    });
    setEditorOpen(false);
  };

  return (
    <>
      <div
        className="neon-card-accent p-4 relative overflow-hidden space-y-3"
        style={{
          backgroundImage:
            'radial-gradient(circle at 92% 14%, color-mix(in srgb, var(--neon-primary) 13%, transparent), transparent 52%)',
        }}
      >
        <div className="flex items-center gap-3.5">
          {/* 头像（点击直接编辑资料/换头像） */}
          <button
            type="button"
            onClick={() => {
              hapticLight();
              setEditorOpen(true);
            }}
            className="relative shrink-0 cursor-pointer active:scale-95 transition-transform"
            title="点击更换头像或编辑个人资料"
          >
            <UserAvatarBubble avatar={avatar} nickname={displayName} size={60} />
            <span
              className="absolute -bottom-0.5 -right-0.5 w-5 h-5 rounded-full flex items-center justify-center shadow"
              style={{
                background: 'var(--neon-primary)',
                color: 'var(--on-neon-primary)',
                border: '2px solid var(--bg-card-solid)',
              }}
            >
              <Camera size={10} />
            </span>
          </button>

          {/* 昵称、身份标签与签名 */}
          <div
            className="flex-1 min-w-0 cursor-pointer"
            onClick={() => {
              hapticLight();
              setEditorOpen(true);
            }}
          >
            <div className="flex items-center gap-1.5 flex-wrap">
              <span
                className="text-base font-extrabold tracking-tight truncate max-w-[140px]"
                style={{ color: 'var(--text-primary)' }}
              >
                {displayName}
              </span>
              {isMultiUser && activePrivacyProfile ? (
                <span
                  className="px-2 py-0.5 rounded-full text-[9.5px] font-bold inline-flex items-center gap-0.5 shrink-0"
                  style={{
                    background: isPrimaryAdmin
                      ? 'color-mix(in srgb, var(--neon-primary) 15%, transparent)'
                      : 'color-mix(in srgb, var(--neon-income) 15%, transparent)',
                    color: isPrimaryAdmin ? 'var(--neon-primary)' : 'var(--neon-income)',
                  }}
                >
                  {isPrimaryAdmin ? <Crown size={9.5} /> : <Lock size={9.5} />}
                  <span>
                    {isPrimaryAdmin ? t('profile.primarySpace') : t('profile.privateSpace')} · @{activePrivacyProfile.username}
                  </span>
                </span>
              ) : (
                <span
                  className="px-2 py-0.5 rounded-full text-[9.5px] font-semibold inline-flex items-center gap-0.5 shrink-0"
                  style={{
                    background: 'var(--bg-input)',
                    color: 'var(--text-muted)',
                  }}
                >
                  <ShieldCheck size={9.5} style={{ color: 'var(--neon-income)' }} />
                  <span>{t('profile.offlineSpace')}</span>
                </span>
              )}
            </div>

            <div
              className="text-[11.5px] truncate mt-1"
              style={{ color: 'var(--text-secondary)' }}
            >
              {displayBio}
            </div>

            {/* 3 枚轻盈统计微标 */}
            <div className="flex items-center gap-2 mt-2 flex-wrap">
              <span
                className="px-2 py-0.5 rounded-lg text-[10px] font-semibold tabular-nums"
                style={{ background: 'var(--bg-input)', color: 'var(--text-secondary)' }}
              >
                记账 {txCount} 笔
              </span>
              <span
                className="px-2 py-0.5 rounded-lg text-[10px] font-semibold tabular-nums"
                style={{ background: 'var(--bg-input)', color: 'var(--text-secondary)' }}
              >
                日记 {diaryCount} 篇
              </span>
              <span
                className="px-2 py-0.5 rounded-lg text-[10px] font-semibold tabular-nums"
                style={{ background: 'var(--bg-input)', color: 'var(--text-secondary)' }}
              >
                相伴 {Math.max(1, petDays)} 天
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              hapticLight();
              setEditorOpen(true);
            }}
            className="w-8 h-8 rounded-xl flex items-center justify-center shrink-0 cursor-pointer active:scale-90"
            style={{
              background: 'var(--bg-input)',
              color: 'var(--text-secondary)',
              border: '1px solid var(--border-subtle)',
            }}
            title="编辑个人资料"
          >
            <Edit3 size={14} />
          </button>
        </div>

        {/* 快捷空间操作条：家庭多账号一键锁定换人 / 随时开启家庭独立隐私空间 */}
        {onOpenPrivacyModal && (
          <div
            className="pt-2.5 flex items-center justify-between gap-2"
            style={{ borderTop: '1px solid var(--border-subtle)' }}
          >
            <button
              type="button"
              onClick={() => {
                hapticLight();
                onOpenPrivacyModal();
              }}
              className="flex-1 py-1.5 px-2.5 rounded-xl text-[11px] font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer active:scale-95"
              style={{
                background: 'var(--bg-input)',
                color: 'var(--text-primary)',
                border: '1px solid var(--border-subtle)',
              }}
            >
              <Users size={12.5} style={{ color: 'var(--neon-primary)' }} />
              <span>
                {isMultiUser
                  ? isPrimaryAdmin
                    ? `${t('profile.manageFamily')} (${privacyVault?.profiles.length || 0})`
                    : t('profile.accountSecurity')
                  : privacyVault?.mode === 'passcode'
                  ? t('profile.accountSecurity')
                  : t('profile.enablePrivacy')}
              </span>
            </button>

            {privacyVault && privacyVault.mode !== 'none' && onLockAndSwitchAccount && (
              <button
                type="button"
                onClick={() => {
                  hapticLight();
                  onLockAndSwitchAccount();
                }}
                className="py-1.5 px-3 rounded-xl text-[11px] font-bold inline-flex items-center gap-1 shrink-0 cursor-pointer active:scale-95"
                style={{
                  background: 'var(--neon-primary)',
                  color: 'var(--on-neon-primary)',
                }}
              >
                <LogOut size={12} />
                <span>{isMultiUser ? t('profile.switchFamily') : t('profile.lockNow')}</span>
              </button>
            )}
          </div>
        )}
      </div>

      {/* 编辑个人资料 & 头像选择弹窗 */}
      {editorOpen &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            className="sheet-backdrop"
            style={{ zIndex: 92 }}
            onClick={(e) => {
              e.stopPropagation();
              setEditorOpen(false);
            }}
          >
            <div
              className="sheet-panel"
              style={{ maxHeight: '86vh' }}
              onClick={(e) => e.stopPropagation()}
            >
              <div
                className="px-4 pt-4 pb-3 flex items-center justify-between gap-2 shrink-0"
                style={{ borderBottom: '1px solid var(--border-subtle)' }}
              >
                <div className="flex items-center gap-2">
                  <Sparkles size={16} style={{ color: 'var(--neon-primary)' }} />
                  <span className="text-sm font-bold" style={{ color: 'var(--text-primary)' }}>
                    {t('profile.editTitle')}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setEditorOpen(false)}
                  className="p-1.5 rounded-full cursor-pointer"
                  style={{ background: 'var(--bg-input)', color: 'var(--text-secondary)' }}
                >
                  <X size={16} />
                </button>
              </div>

              <div className="p-4 space-y-4 overflow-y-auto flex-1 min-h-0">
                {/* 预览大头像 + 从相册上传自定义头像 */}
                <div className="flex flex-col items-center gap-2.5">
                  <UserAvatarBubble avatar={draftAvatar} nickname={draftName} size={76} />
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={handleUploadPhoto}
                  />
                  <button
                    type="button"
                    disabled={uploading}
                    onClick={() => fileInputRef.current?.click()}
                    className="px-3.5 py-1.5 rounded-full text-[11px] font-bold inline-flex items-center gap-1.5 cursor-pointer active:scale-95 disabled:opacity-50"
                    style={{
                      background: 'color-mix(in srgb, var(--neon-primary) 13%, var(--bg-input))',
                      color: 'var(--neon-primary)',
                      border: '1px solid var(--border-strong)',
                    }}
                  >
                    <ImagePlus size={13} />
                    <span>{uploading ? '处理图片中…' : '从手机相册选一张做头像'}</span>
                  </button>
                </div>

                {/* 10 款精致手账预设头像 */}
                <div className="space-y-1.5">
                  <div className="text-[11px] font-semibold" style={{ color: 'var(--text-secondary)' }}>
                    或挑一款手账专属头像
                  </div>
                  <div className="grid grid-cols-5 gap-2">
                    {PRESET_AVATARS.map((item) => {
                      const active = draftAvatar === item.id;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => {
                            hapticLight();
                            setDraftAvatar(item.id);
                          }}
                          className="p-1.5 rounded-2xl flex flex-col items-center gap-1 cursor-pointer transition-all active:scale-95"
                          style={{
                            background: active
                              ? 'color-mix(in srgb, var(--neon-primary) 14%, var(--bg-input))'
                              : 'var(--bg-input)',
                            border: `1.5px solid ${active ? 'var(--neon-primary)' : 'transparent'}`,
                          }}
                        >
                          <div className="relative">
                            <UserAvatarBubble avatar={item.id} nickname={item.label} size={42} />
                            {active && (
                              <span
                                className="absolute -bottom-0.5 -right-0.5 w-4 h-4 rounded-full flex items-center justify-center"
                                style={{
                                  background: 'var(--neon-primary)',
                                  color: 'var(--on-neon-primary)',
                                }}
                              >
                                <Check size={9} strokeWidth={3} />
                              </span>
                            )}
                          </div>
                          <span
                            className="text-[9.5px] font-semibold truncate w-full text-center"
                            style={{
                              color: active ? 'var(--neon-primary)' : 'var(--text-secondary)',
                            }}
                          >
                            {item.label}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* 昵称与个性签名 */}
                <div className="space-y-2.5">
                  <div className="space-y-1">
                    <label className="text-[11px] font-semibold block" style={{ color: 'var(--text-secondary)' }}>
                      我的昵称（同步用于多人账本称呼）
                    </label>
                    <input
                      value={draftName}
                      onChange={(e) => setDraftName(e.target.value)}
                      maxLength={16}
                      placeholder="比如：小鹿 / 爸爸 / 妈妈 / 时光旅人"
                      className="w-full px-3.5 py-2.5 rounded-2xl text-xs font-bold outline-none"
                      style={{
                        background: 'var(--bg-input)',
                        color: 'var(--text-primary)',
                        border: '1px solid var(--border-subtle)',
                      }}
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="text-[11px] font-semibold block" style={{ color: 'var(--text-secondary)' }}>
                      个性签名 / 攒钱小目标
                    </label>
                    <input
                      value={draftBio}
                      onChange={(e) => setDraftBio(e.target.value)}
                      maxLength={36}
                      placeholder="比如：认真记账，年底存下 5 万元 ✨"
                      className="w-full px-3.5 py-2.5 rounded-2xl text-xs outline-none"
                      style={{
                        background: 'var(--bg-input)',
                        color: 'var(--text-primary)',
                        border: '1px solid var(--border-subtle)',
                      }}
                    />
                  </div>
                </div>
              </div>

              <div
                className="px-4 pt-3 pb-2 flex items-center gap-2 shrink-0"
                style={{ borderTop: '1px solid var(--border-subtle)' }}
              >
                <button
                  type="button"
                  onClick={() => setEditorOpen(false)}
                  className="px-4 py-2.5 rounded-2xl text-xs font-semibold cursor-pointer"
                  style={{ background: 'var(--bg-input)', color: 'var(--text-secondary)' }}
                >
                  {t('common.cancel')}
                </button>
                <button
                  type="button"
                  onClick={handleSave}
                  className="flex-1 py-2.5 rounded-2xl text-xs font-bold cursor-pointer"
                  style={{
                    background: 'var(--neon-primary)',
                    color: 'var(--on-neon-primary)',
                  }}
                >
                  {t('profile.save')}
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}
    </>
  );
};
