import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import { ArrowRight, BookOpen, Camera, Check, PawPrint, ShieldCheck, Sparkles, X } from 'lucide-react';
import { hapticLight, hapticSuccess } from '../services/haptics';

interface OnboardingModalProps {
  open: boolean;
  onFinish: () => void;
}

const SLIDES = [
  {
    badge: '100% 纯离线 · 本地零云端追踪',
    title: '讨厌手动记账？\n截屏、短信全自动入账',
    desc: '在微信/支付宝任意页面三指截屏即可离线识别金额与商户，也支持银行短信一键回溯、通知栏实时记账与局域网家庭共账。',
    icon: Camera,
    accent: '#4F46E5',
    bg: 'linear-gradient(155deg, rgba(79,70,229,0.14), rgba(6,182,212,0.10))',
    highlights: ['离线中文 OCR · 不上传隐私', '三指截屏 / 短信 / 通知多通道', '支持相册直接「分享给时光记本」'],
  },
  {
    badge: '记账 × 手账 × 行程闹钟',
    title: '把账单与日常\n装进一本手绘时光册',
    desc: '日历全景查看盈亏与节日，搭配 3 秒极简随记、未来行程强闹钟，以及吉卜力水彩风手绘日记——支持翻页阅读与 A4 彩印 PDF。',
    icon: BookOpen,
    accent: '#D97706',
    bg: 'linear-gradient(155deg, rgba(245,158,11,0.16), rgba(236,72,153,0.08))',
    highlights: ['12 款手绘水彩纸 × 铅笔手写体', '拍立得手写配文 + 完整无裁切彩印', '支持接入免费智谱 AI 深度复盘'],
  },
  {
    badge: '3D 绿草地柴犬 · 硬核习惯契约',
    title: '每天记一笔账\n养好你的 3D 小柴「小时」',
    desc: '每天记账或无消费核对可领 1 份肉骨头（背包上限 2 份）。每 24 小时消耗 50% 饱食度，连续 48 小时不喂会饿晕，需连续记账 5 天才能唤醒哦！',
    icon: PawPrint,
    accent: '#059669',
    bg: 'linear-gradient(155deg, rgba(16,185,129,0.16), rgba(132,204,22,0.10))',
    highlights: ['360° 可摸头踩爪的 3D 柴犬', '2 天不喂真会饿晕 · 拒绝摆烂', '连记 5 天点亮星石 · 仪式感复活'],
  },
];

export const OnboardingModal: React.FC<OnboardingModalProps> = ({ open, onFinish }) => {
  const [step, setStep] = useState(0);

  if (!open) return null;

  const slide = SLIDES[step];
  const Icon = slide.icon;
  const isLast = step === SLIDES.length - 1;

  const handleNext = () => {
    if (isLast) {
      hapticSuccess();
      setStep(0);
      onFinish();
    } else {
      hapticLight();
      setStep((s) => s + 1);
    }
  };

  return createPortal(
    <div
      className="fixed inset-0 z-[9990] flex items-center justify-center p-5"
      style={{
        background: 'rgba(15, 23, 42, 0.58)',
        backdropFilter: 'blur(8px)',
        WebkitBackdropFilter: 'blur(8px)',
      }}
    >
      <div
        className="motion-panel w-full max-w-[350px] rounded-[28px] overflow-hidden shadow-2xl relative"
        style={{
          background: 'var(--bg-elevated)',
          border: '1px solid var(--border-strong)',
        }}
      >
        {/* 顶部跳过按钮 */}
        <button
          type="button"
          onClick={() => {
            hapticLight();
            setStep(0);
            onFinish();
          }}
          className="absolute top-3.5 right-3.5 z-10 px-2.5 py-1 rounded-full text-[11px] font-semibold inline-flex items-center gap-0.5 cursor-pointer"
          style={{
            background: 'color-mix(in srgb, var(--bg-card-solid) 82%, transparent)',
            color: 'var(--text-muted)',
            border: '1px solid var(--border-subtle)',
          }}
        >
          <span>跳过</span>
          <X size={11} />
        </button>

        {/* 视觉头图区 */}
        <div
          key={step}
          className="motion-panel px-6 pt-8 pb-6 flex flex-col items-center text-center gap-3"
          style={{ background: slide.bg }}
        >
          <div
            className="w-16 h-16 rounded-3xl flex items-center justify-center shadow-md"
            style={{
              background: 'var(--bg-card-solid)',
              color: slide.accent,
              border: `1.5px solid color-mix(in srgb, ${slide.accent} 32%, transparent)`,
            }}
          >
            <Icon size={30} />
          </div>

          <span
            className="px-2.5 py-0.5 rounded-full text-[10.5px] font-bold inline-flex items-center gap-1"
            style={{
              background: 'var(--bg-card-solid)',
              color: slide.accent,
            }}
          >
            <Sparkles size={11} />
            {slide.badge}
          </span>

          <h2
            className="text-lg font-extrabold leading-snug whitespace-pre-line"
            style={{ color: 'var(--text-primary)' }}
          >
            {slide.title}
          </h2>
        </div>

        {/* 正文与亮点列表 */}
        <div className="px-5 pt-4 pb-5 space-y-4">
          <p className="text-xs leading-relaxed text-center" style={{ color: 'var(--text-secondary)' }}>
            {slide.desc}
          </p>

          <div className="space-y-1.5">
            {slide.highlights.map((item) => (
              <div
                key={item}
                className="px-3 py-2 rounded-xl text-[11.5px] font-medium flex items-center gap-2"
                style={{
                  background: 'var(--bg-input)',
                  color: 'var(--text-primary)',
                }}
              >
                <span
                  className="w-4 h-4 rounded-full flex items-center justify-center shrink-0"
                  style={{ background: slide.accent, color: '#FFFFFF' }}
                >
                  <Check size={10} strokeWidth={3} />
                </span>
                <span>{item}</span>
              </div>
            ))}
          </div>

          {/* 步骤圆点 + 下一步/开启按钮 */}
          <div className="flex items-center justify-between pt-1 gap-3">
            <div className="flex items-center gap-1.5">
              {SLIDES.map((_, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => setStep(idx)}
                  className="h-2 rounded-full transition-all cursor-pointer"
                  style={{
                    width: idx === step ? 20 : 8,
                    background: idx === step ? slide.accent : 'var(--border-strong)',
                  }}
                  aria-label={`第 ${idx + 1} 页`}
                />
              ))}
            </div>

            <button
              type="button"
              onClick={handleNext}
              className="px-5 py-2.5 rounded-2xl text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer active:scale-95 transition-transform shadow-sm"
              style={{
                background: slide.accent,
                color: '#FFFFFF',
              }}
            >
              <span>{isLast ? '开启时光记本 v1.0' : '下一步'}</span>
              <ArrowRight size={14} />
            </button>
          </div>

          <div
            className="flex items-center justify-center gap-1 text-[10px] pt-0.5"
            style={{ color: 'var(--text-muted)' }}
          >
            <ShieldCheck size={11} />
            <span>全部账单、日记与照片仅保存在你的手机本地</span>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
};
