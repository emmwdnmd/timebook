import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Camera,
  Check,
  Palette,
  PawPrint,
  ShieldCheck,
  Sparkles,
  TrendingUp,
  X,
} from 'lucide-react';
import { hapticLight, hapticSuccess } from '../services/haptics';

interface OnboardingModalProps {
  open: boolean;
  onFinish: () => void;
}

const SLIDES = [
  {
    stepTag: '1 / 5 · 偷懒自动记账',
    title: '不想手动记账？\n截个屏就能自动记好',
    desc: '在微信、支付宝或外卖付完钱后三指截屏，屏幕顶部会自动弹出小框帮你填好金额和商家，点一下确认就记进账本了。',
    icon: Camera,
    accent: '#C2671E',
    bg: 'linear-gradient(155deg, rgba(194,103,30,0.16), rgba(227,146,63,0.09))',
    tips: [
      '去「设置 → 自动记账」开好读相册和弹窗权限就能用',
      '银行短信和收付款通知也能自动记，不用一条条手抄',
      '点右下角「+」随时手记，所有数据只存在你自己手机里',
    ],
  },
  {
    stepTag: '2 / 5 · 钱花哪了一眼明白',
    title: '今天赚亏多少、\n总共还剩多少一目了然',
    desc: '打开「流水」就能直接看今天花了多少、当日盈亏和加加减减后的总剩余；切到「曲线」左右滑一滑，每天花销清清楚楚。',
    icon: TrendingUp,
    accent: '#0E8F7F',
    bg: 'linear-gradient(155deg, rgba(14,143,127,0.16), rgba(56,178,172,0.09))',
    tips: [
      '「流水」顶部可以随时切看今天、整月或点右上角日历挑某一天',
      '「曲线」里用手指拖着走，每天支出、收入和净盈亏都能精准看到',
      '删任何账单或日记都有 3 秒防误删倒计时，不怕手滑',
    ],
  },
  {
    stepTag: '3 / 5 · 日历、手绘日记与闹钟',
    title: '把账单、心情和提醒\n装进一本手绘日记册',
    desc: '「日历」里每天标着盈亏红绿和节日：底部 3 秒记一句随记、给未来设响铃闹钟；切到「日记」还能写水彩手绘日记！',
    icon: BookOpen,
    accent: '#DE4E86',
    bg: 'linear-gradient(155deg, rgba(222,78,134,0.15), rgba(236,130,180,0.09))',
    tips: [
      '12 款水彩纸配手绘小团子和铅笔手写体，还能插照片写配文',
      '点「我的日记」像真书一样翻页看，支持整页完整彩印和保存图片',
      '未来行程可设响铃闹钟，过去日期自动变成足迹记录',
    ],
  },
  {
    stepTag: '4 / 5 · 养好绿草地上的小柴',
    title: '每天记一笔账\n养好你的 3D 小柴「小时」',
    desc: '每天记账或无消费核对可以领 1 份肉骨头（最多存 2 份）。小柴每过一天掉一半饱食度，满 2 天不喂真的会饿晕哦！',
    icon: PawPrint,
    accent: '#15803D',
    bg: 'linear-gradient(155deg, rgba(21,128,61,0.15), rgba(132,204,22,0.09))',
    tips: [
      '点小柴可以摸头踩爪、逗球玩耍、给它换戴小雏菊和墨镜',
      '如果不小心饿晕了，需要连续 5 天坚持记账才能唤醒复活',
      '点舞台右上角「聊一聊」，小柴还能记住你的账单陪你聊天',
    ],
  },
  {
    stepTag: '5 / 5 · 换皮肤、家庭共账与免费 AI',
    title: '10 套手绘装饰皮肤\n还能和家人一起记账',
    desc: '去「设置」可以挑 10 套带专属手绘小贴片的主题皮肤，也能 1 分钟免费领个 AI 钥匙帮你复盘花销和陪萌宠聊天。',
    icon: Palette,
    accent: '#4457E8',
    bg: 'linear-gradient(155deg, rgba(68,87,232,0.15), rgba(56,189,248,0.09))',
    tips: [
      '默认「暖杏纸白」，还有樱花初雪、天青竹韵、鎏金墨黑等任选',
      '点流水左上角账本名，可建情侣/家庭账本，连同个 Wi-Fi 一键同步',
      '以后随时都能在「设置 → 新手指南」重新打开这本说明书',
    ],
  },
];

export const OnboardingModal: React.FC<OnboardingModalProps> = ({ open, onFinish }) => {
  const [step, setStep] = useState(0);

  if (!open) return null;

  const slide = SLIDES[step];
  const Icon = slide.icon;
  const isFirst = step === 0;
  const isLast = step === SLIDES.length - 1;

  const handleClose = () => {
    hapticLight();
    setStep(0);
    onFinish();
  };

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
      className="fixed inset-0 z-[9990] flex items-center justify-center p-4"
      style={{
        background: 'rgba(15, 23, 42, 0.56)',
        backdropFilter: 'blur(8px)',
        WebkitBackdropFilter: 'blur(8px)',
      }}
    >
      <div
        className="motion-panel w-full max-w-[356px] rounded-[28px] overflow-hidden shadow-2xl relative"
        style={{
          background: 'var(--bg-elevated)',
          border: '1px solid var(--border-strong)',
        }}
      >
        <button
          type="button"
          onClick={handleClose}
          className="absolute top-3.5 right-3.5 z-10 px-2.5 py-1 rounded-full text-[11px] font-semibold inline-flex items-center gap-0.5 cursor-pointer"
          style={{
            background: 'color-mix(in srgb, var(--bg-card-solid) 86%, transparent)',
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
          className="motion-panel px-5 pt-7 pb-5 flex flex-col items-center text-center gap-2.5"
          style={{ background: slide.bg }}
        >
          <div
            className="w-15 h-15 rounded-3xl flex items-center justify-center shadow-md"
            style={{
              background: 'var(--bg-card-solid)',
              color: slide.accent,
              border: `1.5px solid color-mix(in srgb, ${slide.accent} 32%, transparent)`,
            }}
          >
            <Icon size={28} />
          </div>

          <span
            className="px-2.5 py-0.5 rounded-full text-[10.5px] font-bold inline-flex items-center gap-1"
            style={{
              background: 'var(--bg-card-solid)',
              color: slide.accent,
            }}
          >
            <Sparkles size={11} />
            {slide.stepTag}
          </span>

          <h2
            className="text-[17px] font-extrabold leading-snug whitespace-pre-line"
            style={{ color: 'var(--text-primary)' }}
          >
            {slide.title}
          </h2>
        </div>

        {/* 大白话正文与要点 */}
        <div className="px-5 pt-3.5 pb-5 space-y-3.5">
          <p className="text-xs leading-relaxed text-center" style={{ color: 'var(--text-secondary)' }}>
            {slide.desc}
          </p>

          <div className="space-y-1.5">
            {slide.tips.map((item) => (
              <div
                key={item}
                className="px-3 py-2 rounded-xl text-[11.5px] font-medium flex items-start gap-2 leading-snug"
                style={{
                  background: 'var(--bg-input)',
                  color: 'var(--text-primary)',
                }}
              >
                <span
                  className="w-4 h-4 rounded-full flex items-center justify-center shrink-0 mt-0.5"
                  style={{ background: slide.accent, color: '#FFFFFF' }}
                >
                  <Check size={10} strokeWidth={3} />
                </span>
                <span>{item}</span>
              </div>
            ))}
          </div>

          {/* 进度点 + 上一步 / 下一步 */}
          <div className="flex items-center justify-between pt-1 gap-2">
            <div className="flex items-center gap-1">
              {SLIDES.map((_, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => setStep(idx)}
                  className="h-2 rounded-full transition-all cursor-pointer"
                  style={{
                    width: idx === step ? 18 : 7,
                    background: idx === step ? slide.accent : 'var(--border-strong)',
                  }}
                  aria-label={`第 ${idx + 1} 页`}
                />
              ))}
            </div>

            <div className="flex items-center gap-1.5">
              {!isFirst && (
                <button
                  type="button"
                  onClick={() => {
                    hapticLight();
                    setStep((s) => Math.max(0, s - 1));
                  }}
                  className="px-3 py-2 rounded-2xl text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                  style={{
                    background: 'var(--bg-input)',
                    color: 'var(--text-secondary)',
                  }}
                >
                  <ArrowLeft size={13} />
                  <span>上一步</span>
                </button>
              )}

              <button
                type="button"
                onClick={handleNext}
                className="px-4 py-2 rounded-2xl text-xs font-bold inline-flex items-center gap-1 cursor-pointer active:scale-95 transition-transform shadow-sm"
                style={{
                  background: slide.accent,
                  color: '#FFFFFF',
                }}
              >
                <span>{isLast ? '开始使用' : '下一步'}</span>
                <ArrowRight size={13} />
              </button>
            </div>
          </div>

          <div
            className="flex items-center justify-center gap-1 text-[10px]"
            style={{ color: 'var(--text-muted)' }}
          >
            <ShieldCheck size={11} />
            <span>所有账单与日记全部存在本机，放心使用</span>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
};
