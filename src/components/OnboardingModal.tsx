import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  CalendarClock,
  Camera,
  Check,
  Globe,
  Lock,
  Palette,
  PawPrint,
  ShieldCheck,
  Sparkles,
  TrendingUp,
  X,
} from 'lucide-react';
import { hapticLight, hapticSuccess } from '../services/haptics';

export type GuideJumpTarget =
  | 'auto'
  | 'stats'
  | 'recurring'
  | 'diary'
  | 'pet'
  | 'theme'
  | 'privacy';

interface OnboardingModalProps {
  open: boolean;
  onFinish: () => void;
  onJumpToFeature?: (target: GuideJumpTarget) => void;
}

const CHAPTERS = [
  {
    id: 'capture',
    shortLabel: '自动记账',
    stepTag: '1 / 7 · 懒人自动记账',
    title: '三指截屏 + 短信通知\n几乎不用动手也能记好账',
    desc: '在微信、支付宝或外卖付完钱后三指下滑截屏，屏幕顶部毫秒级弹出智能审核卡，帮你填好精确金额、商家和常用分类，点一下就入账。',
    icon: Camera,
    accent: '#C2671E',
    jumpTarget: 'auto' as GuideJumpTarget,
    jumpLabel: '去开自动记账权限',
    steps: [
      '「设置 → 自动记账」开好相册「始终全部允许」和悬浮窗',
      '银行/话费短信自动过滤广告数字，账单旁能一键跳回原短信核对',
      '相册或微信账单图随时点「分享 → 时光记本」也能直接识账',
    ],
  },
  {
    id: 'stats',
    shortLabel: '曲线定期',
    stepTag: '2 / 7 · 精准曲线与定期账单',
    title: '每分钱精确到两位小数\n房租工资到期自动记',
    desc: '全局所有账单、日历、曲线与报表均严格精确到小数点后两位；支持 7 天/30 天/半年/1 年与自定义日期拖拽细看，还能配置每月固定收支自动入账。',
    icon: TrendingUp,
    accent: '#0E8F7F',
    jumpTarget: 'recurring' as GuideJumpTarget,
    jumpLabel: '去配一条定期账单',
    steps: [
      '曲线四大窗口支持自由折叠，切离再回来自动恢复展开并重播折扇动效',
      '排行榜主卡精简看前 5 条，点右上角「详细」可搜全期消费/收入双排行',
      '设置好房租、发工资、会员订阅后，每月/每周到日自动补账不遗漏',
    ],
  },
  {
    id: 'fx',
    shortLabel: '多币种',
    stepTag: '3 / 7 · 外币独立舱与结汇入账',
    title: '美股/日股/外贸消费\n外币分开算、一键结汇入本币',
    desc: '支持人民币、美元、港币、日元、韩元、欧元、英镑等 10 种主流货币！外币账单独立核算绝不与主币混加，随时按国际汇率折算或一键结汇转入你的本币账户。',
    icon: Globe,
    accent: '#2563EB',
    jumpTarget: 'stats' as GuideJumpTarget,
    jumpLabel: '记一笔试试选币种',
    steps: [
      '点「+」记账时，顶部币种胶囊随时切换 USD / JPY / KRW / HKD 等',
      '流水页自动分出「外币独立资产舱」，一键切换查看原币或本币折算值',
      '点「转入本币」按实时/手调汇率结汇，自动从外币转出并落入国内储蓄卡',
    ],
  },
  {
    id: 'diary',
    shortLabel: '手绘日记',
    stepTag: '4 / 7 · 章节绘本与多尺寸彩印',
    title: '写一页水彩铅笔手绘日记\n分章节装订并选纸张彩印',
    desc: '12 款吉卜力水彩画纸随天气变换，叠加 12 款原创手绘小团子与铅笔手写体；打开「我的日记」按时间正序翻阅，支持自定义章节归类与多纸张规格彩印！',
    icon: BookOpen,
    accent: '#DE4E86',
    jumpTarget: 'diary' as GuideJumpTarget,
    jumpLabel: '去写一页手绘日记',
    steps: [
      '书册目录默认按时间正序排页，点「加章节」把任意日期日记归入专属章节',
      '真实物理方向 3D 翻页，左滑向后翻、右滑向前摊平，还支持拍立得手写配文',
      '彩印可勾选附带「精装封面 + 手绘目录」，自由选择 A4 / B5 / A5 / A6 纸张',
    ],
  },
  {
    id: 'pet',
    shortLabel: '3D萌宠',
    stepTag: '5 / 7 · 硬核习惯养成小柴',
    title: '记账领肉骨头\n陪绿草地上的小柴「小时」长大',
    desc: '每天记一笔账或无消费核对领 1 份口粮（背包最多存 2 份）。每 24 小时自然掉一半饱食度，48 小时不喂会饿晕，需连续记账 5 天才能星光唤醒！',
    icon: PawPrint,
    accent: '#15803D',
    jumpTarget: 'pet' as GuideJumpTarget,
    jumpLabel: '去摸摸小柴「小时」',
    steps: [
      '9 骨骼柔性动作：点击摸头踩爪、干饭、逗球、哄睡，还可换戴 5 款 3D 配饰',
      '点舞台右上角「聊一聊」打开 AI 陪伴窗，小柴记得你近 7 天真实花销',
      '去「设置 → AI 模型与免费钥匙」1 分钟领免费智谱 Key 即可开启 AI 复盘与聊天',
    ],
  },
  {
    id: 'themes',
    shortLabel: '换肤导入',
    stepTag: '6 / 7 · 5色自定义皮肤与全格式迁移',
    title: '10 套柔光手绘皮肤 + 自由调 5 色\n旧记账软件账单无缝导入',
    desc: '内置 5 套浅色手账与 5 套低饱和柔雾暗夜皮肤，还能自选色彩 1~5 保存无限个个人预设；全面支持微信/支付宝/钱迹/鲨鱼/随手记导入与 Excel/CSV/MD 导出！',
    icon: Palette,
    accent: '#8B5CF6',
    jumpTarget: 'theme' as GuideJumpTarget,
    jumpLabel: '去调一套专属配色',
    steps: [
      '「我的自定义风格」主页精简展 3 个，超出自动出「详细」带搜索全量管理',
      '导入自动解码 GBK/UTF-8 和 .xlsx 表格，导出文件直存手机「下载/TimeBook」',
      '点「填体验账单+日记」前会自动备份你的真实原数据，体验完随时一键撤销恢复',
    ],
  },
  {
    id: 'privacy',
    shortLabel: '隐私空间',
    stepTag: '7 / 7 · 指纹、密码与家庭独立空间',
    title: '一部手机多人各自记账\n不同账号密码进入独立隐私空间',
    desc: '所有财务与日记 100% 离线存在本机。除了指纹锁，还支持自定义密码锁与家庭多账号物理隔离空间——别人根本不知道手机里还藏着谁的隐私空间！',
    icon: Lock,
    accent: '#0F766E',
    jumpTarget: 'privacy' as GuideJumpTarget,
    jumpLabel: '去配置隐私安全锁',
    steps: [
      '所有密码经本地 PBKDF2 随机加盐加密校验，连输错 5 次自动保护 30 秒',
      '家庭多账号模式下，不同用户名密码进入各自独立的账本、日记本与萌宠',
      '全站删除操作均有 3 秒防误删倒计时；点流水左上角还能建局域网同步家庭共账',
    ],
  },
];

export const OnboardingModal: React.FC<OnboardingModalProps> = ({
  open,
  onFinish,
  onJumpToFeature,
}) => {
  const [step, setStep] = useState(0);

  // 各章节页内可亲手点按的微交互演示状态
  const [demoCaptured, setDemoCaptured] = useState(false);
  const [demoRecurringTriggered, setDemoRecurringTriggered] = useState(false);
  const [demoFxCode, setDemoFxCode] = useState<'USD' | 'JPY' | 'HKD'>('USD');
  const [demoFxSettled, setDemoFxSettled] = useState(false);
  const [demoPaper, setDemoPaper] = useState<'sunny' | 'rainy' | 'snowy'>('sunny');
  const [demoPetHunger, setDemoPetHunger] = useState(65);
  const [demoSkinMode, setDemoSkinMode] = useState<'latte' | 'night' | 'custom'>('latte');
  const [demoAccountRole, setDemoAccountRole] = useState<'me' | 'family'>('me');

  if (!open || typeof document === 'undefined') return null;

  const ch = CHAPTERS[step];
  const Icon = ch.icon;
  const isFirst = step === 0;
  const isLast = step === CHAPTERS.length - 1;

  const fxDemoConfig = {
    USD: { symbol: '$', amt: 100, rate: 7.25, label: '美元 $100.00' },
    JPY: { symbol: 'JP¥', amt: 10000, rate: 0.0471, label: '日元 JP¥10000.00' },
    HKD: { symbol: 'HK$', amt: 500, rate: 0.9319, label: '港币 HK$500.00' },
  }[demoFxCode];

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

  const renderInteractiveSandbox = () => {
    if (step === 0) {
      return (
        <div
          className="p-2.5 rounded-2xl space-y-2"
          style={{ background: 'var(--bg-input)', border: '1px solid var(--border-subtle)' }}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-[10.5px] font-bold" style={{ color: 'var(--text-secondary)' }}>
              互动试玩 · 模拟付款后三指截屏
            </span>
            <button
              type="button"
              onClick={() => {
                hapticSuccess();
                setDemoCaptured((v) => !v);
              }}
              className="px-2.5 py-1 rounded-xl text-[10.5px] font-bold cursor-pointer active:scale-95"
              style={{ background: ch.accent, color: '#FFFFFF' }}
            >
              {demoCaptured ? '重置演示' : '点我截屏识账'}
            </button>
          </div>
          {demoCaptured ? (
            <div
              className="p-2.5 rounded-xl flex items-center justify-between gap-2 motion-pop"
              style={{ background: 'var(--bg-card-solid)', border: `1.5px solid ${ch.accent}` }}
            >
              <div>
                <div className="text-[11px] font-bold" style={{ color: 'var(--text-primary)' }}>
                  ✅ 已识别：瑞幸咖啡 · 咖啡饮品
                </div>
                <div className="text-[10px]" style={{ color: 'var(--text-muted)' }}>
                  离线 OCR 0.2s 填好，点确认自动入账
                </div>
              </div>
              <span className="text-xs font-extrabold tabular-nums" style={{ color: 'var(--neon-expense)' }}>
                -¥19.90
              </span>
            </div>
          ) : (
            <div className="text-[10.5px] py-1" style={{ color: 'var(--text-muted)' }}>
              点右上角按钮，感受截屏后毫秒弹出识账卡的效果 →
            </div>
          )}
        </div>
      );
    }

    if (step === 1) {
      return (
        <div
          className="p-2.5 rounded-2xl flex items-center justify-between gap-2"
          style={{ background: 'var(--bg-input)', border: '1px solid var(--border-subtle)' }}
        >
          <div className="min-w-0">
            <div className="text-[11px] font-bold flex items-center gap-1" style={{ color: 'var(--text-primary)' }}>
              <CalendarClock size={12} style={{ color: ch.accent }} />
              每月 15 号 · 发工资定期账单
            </div>
            <div className="text-[10px] mt-0.5 tabular-nums" style={{ color: 'var(--text-muted)' }}>
              {demoRecurringTriggered
                ? '已自动入账 +¥8500.00（精确两位小数）'
                : '点右侧按钮体验到期自动记入流水'}
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              hapticSuccess();
              setDemoRecurringTriggered((v) => !v);
            }}
            className="px-2.5 py-1.5 rounded-xl text-[10.5px] font-bold shrink-0 cursor-pointer active:scale-95"
            style={{
              background: demoRecurringTriggered ? 'var(--neon-income)' : ch.accent,
              color: '#FFFFFF',
            }}
          >
            {demoRecurringTriggered ? '已记 +¥8500.00' : '模拟到期入账'}
          </button>
        </div>
      );
    }

    if (step === 2) {
      const converted = (fxDemoConfig.amt * fxDemoConfig.rate).toFixed(2);
      return (
        <div
          className="p-2.5 rounded-2xl space-y-2"
          style={{ background: 'var(--bg-input)', border: '1px solid var(--border-subtle)' }}
        >
          <div className="flex items-center justify-between gap-1.5">
            <div className="flex items-center gap-1">
              {(['USD', 'JPY', 'HKD'] as const).map((code) => (
                <button
                  key={code}
                  type="button"
                  onClick={() => {
                    hapticLight();
                    setDemoFxCode(code);
                    setDemoFxSettled(false);
                  }}
                  className="px-2 py-0.5 rounded-lg text-[10px] font-bold cursor-pointer"
                  style={{
                    background: demoFxCode === code ? ch.accent : 'var(--bg-card-solid)',
                    color: demoFxCode === code ? '#FFFFFF' : 'var(--text-secondary)',
                  }}
                >
                  {code}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={() => {
                hapticSuccess();
                setDemoFxSettled((v) => !v);
              }}
              className="px-2 py-1 rounded-lg text-[10px] font-bold cursor-pointer"
              style={{
                background: demoFxSettled ? 'var(--neon-income)' : ch.accent,
                color: '#FFFFFF',
              }}
            >
              {demoFxSettled ? '已转入储蓄卡 ✓' : '模拟结汇入本币'}
            </button>
          </div>
          <div className="text-[11px] font-semibold tabular-nums flex items-center justify-between" style={{ color: 'var(--text-primary)' }}>
            <span>{fxDemoConfig.label}</span>
            <span style={{ color: 'var(--neon-income)' }}>→ 折合 +¥{converted}</span>
          </div>
        </div>
      );
    }

    if (step === 3) {
      const paperStyleMap = {
        sunny: { bg: '#FFF7E0', text: '#8C5214', label: '☀️ 晴朗暖阳纸 · 开心小团子' },
        rainy: { bg: '#E6F4F7', text: '#0E6478', label: '🌧️ 细雨青黛纸 · 慵懒热茶贴纸' },
        snowy: { bg: '#EEF4FF', text: '#2B4C8C', label: '❄️ 冬日落雪纸 · 铅笔手写体' },
      }[demoPaper];
      return (
        <div
          className="p-2.5 rounded-2xl space-y-2 transition-colors"
          style={{ background: paperStyleMap.bg, border: '1px dashed rgba(140,100,60,0.35)' }}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-[10.5px] font-bold" style={{ color: paperStyleMap.text }}>
              {paperStyleMap.label}
            </span>
            <div className="flex items-center gap-1">
              {(['sunny', 'rainy', 'snowy'] as const).map((p) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => {
                    hapticLight();
                    setDemoPaper(p);
                  }}
                  className="px-2 py-0.5 rounded-full text-[10px] font-bold cursor-pointer"
                  style={{
                    background: demoPaper === p ? '#8B5E34' : 'rgba(255,255,255,0.85)',
                    color: demoPaper === p ? '#FFFFFF' : '#6E5233',
                  }}
                >
                  {p === 'sunny' ? '晴' : p === 'rainy' ? '雨' : '雪'}
                </button>
              ))}
            </div>
          </div>
          <div className="text-[10px]" style={{ color: paperStyleMap.text, opacity: 0.85 }}>
            书册支持自定义章节 + 选 A4 / B5 / A5 / A6 含封面目录一起彩印！
          </div>
        </div>
      );
    }

    if (step === 4) {
      return (
        <div
          className="p-2.5 rounded-2xl space-y-1.5"
          style={{ background: 'var(--bg-input)', border: '1px solid var(--border-subtle)' }}
        >
          <div className="flex items-center justify-between text-[11px]">
            <span className="font-bold" style={{ color: 'var(--text-primary)' }}>
              🐕 小柴「小时」饱食度：{demoPetHunger}%
            </span>
            <button
              type="button"
              onClick={() => {
                hapticSuccess();
                setDemoPetHunger((v) => (v >= 100 ? 50 : Math.min(100, v + 25)));
              }}
              className="px-2.5 py-0.5 rounded-xl text-[10.5px] font-bold cursor-pointer active:scale-95"
              style={{ background: ch.accent, color: '#FFFFFF' }}
            >
              {demoPetHunger >= 100 ? '重置试试' : '🦴 喂根骨头 +25%'}
            </button>
          </div>
          <div className="h-2 rounded-full overflow-hidden" style={{ background: 'var(--bg-card-solid)' }}>
            <div
              className="h-full rounded-full transition-all duration-300"
              style={{ width: `${demoPetHunger}%`, background: ch.accent }}
            />
          </div>
        </div>
      );
    }

    if (step === 5) {
      const skinPreview = {
        latte: { bg: '#F5ECE0', card: '#FFFDF8', txt: '#2B1F17', accent: '#C2671E', label: '暖杏纸白' },
        night: { bg: '#121620', card: '#1C2230', txt: '#ECEFF6', accent: '#96B8DF', label: '柔雾星蓝' },
        custom: { bg: '#EFEAF8', card: '#FDFBFF', txt: '#271E3E', accent: '#7D63C8', label: '自调5色·预设一' },
      }[demoSkinMode];
      return (
        <div
          className="p-2.5 rounded-2xl flex items-center justify-between gap-2 transition-colors"
          style={{ background: skinPreview.bg, border: `1px solid ${skinPreview.accent}55` }}
        >
          <div className="px-2.5 py-1.5 rounded-xl text-[10.5px] font-bold" style={{ background: skinPreview.card, color: skinPreview.txt }}>
            {skinPreview.label}
          </div>
          <div className="flex items-center gap-1">
            {(['latte', 'night', 'custom'] as const).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => {
                  hapticLight();
                  setDemoSkinMode(m);
                }}
                className="px-2 py-1 rounded-lg text-[10px] font-bold cursor-pointer"
                style={{
                  background: demoSkinMode === m ? skinPreview.accent : skinPreview.card,
                  color: demoSkinMode === m ? '#FFFFFF' : skinPreview.txt,
                }}
              >
                {m === 'latte' ? '浅手账' : m === 'night' ? '柔暗夜' : '自调5色'}
              </button>
            ))}
          </div>
        </div>
      );
    }

    return (
      <div
        className="p-2.5 rounded-2xl space-y-1.5"
        style={{ background: 'var(--bg-input)', border: '1px solid var(--border-subtle)' }}
      >
        <div className="flex items-center justify-between gap-2">
          <span className="text-[10.5px] font-bold" style={{ color: 'var(--text-primary)' }}>
            模拟切换账号空间：
          </span>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => {
                hapticLight();
                setDemoAccountRole('me');
              }}
              className="px-2 py-0.5 rounded-lg text-[10px] font-bold cursor-pointer"
              style={{
                background: demoAccountRole === 'me' ? ch.accent : 'var(--bg-card-solid)',
                color: demoAccountRole === 'me' ? '#FFFFFF' : 'var(--text-secondary)',
              }}
            >
              账号 A（我）
            </button>
            <button
              type="button"
              onClick={() => {
                hapticLight();
                setDemoAccountRole('family');
              }}
              className="px-2 py-0.5 rounded-lg text-[10px] font-bold cursor-pointer"
              style={{
                background: demoAccountRole === 'family' ? ch.accent : 'var(--bg-card-solid)',
                color: demoAccountRole === 'family' ? '#FFFFFF' : 'var(--text-secondary)',
              }}
            >
              账号 B（家人）
            </button>
          </div>
        </div>
        <div className="text-[10.5px]" style={{ color: 'var(--text-secondary)' }}>
          {demoAccountRole === 'me'
            ? '🔒 进入账号 A 独立空间：仅可见你的私密账单、日记册与小柴'
            : '🔒 进入账号 B 独立空间：独立空白或家人自己的账本，互不可见'}
        </div>
      </div>
    );
  };

  return createPortal(
    <div
      className="fixed inset-0 z-[9990] flex items-center justify-center p-3.5"
      style={{ background: 'rgba(15, 23, 42, 0.56)', backdropFilter: 'blur(4px)' }}
    >
      <div
        className="w-full max-w-[380px] max-h-[88vh] rounded-[28px] overflow-hidden shadow-2xl motion-pop relative flex flex-col"
        style={{
          background: 'var(--bg-elevated)',
          border: '1px solid var(--border-strong)',
        }}
      >
        {/* 顶部 7 章节直跳胶囊目录 + 右侧独立关闭按钮（互不遮挡） */}
        <div
          className="px-3.5 pt-3 pb-2 flex items-center gap-2 shrink-0"
          style={{ borderBottom: '1px solid var(--border-subtle)' }}
        >
          <div className="flex-1 min-w-0 flex items-center gap-1 overflow-x-auto no-scrollbar">
            {CHAPTERS.map((item, idx) => {
              const active = idx === step;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    hapticLight();
                    setStep(idx);
                  }}
                  className="px-2.5 py-1 rounded-full text-[10.5px] font-bold shrink-0 cursor-pointer transition-all"
                  style={{
                    background: active ? item.accent : 'var(--bg-input)',
                    color: active ? '#FFFFFF' : 'var(--text-secondary)',
                  }}
                >
                  {idx + 1}.{item.shortLabel}
                </button>
              );
            })}
          </div>
          <button
            type="button"
            onClick={handleClose}
            className="w-7 h-7 rounded-full flex items-center justify-center cursor-pointer shrink-0"
            style={{ background: 'var(--bg-input)', color: 'var(--text-muted)' }}
            aria-label="关闭功能指南"
          >
            <X size={14} />
          </button>
        </div>

        {/* 内容主滚动区 */}
        <div key={step} className="flex-1 min-h-0 overflow-y-auto motion-panel">
          <div
            className="px-5 pt-4 pb-4 flex flex-col items-center text-center gap-2"
            style={{
              background: `linear-gradient(155deg, ${ch.accent}24, ${ch.accent}0A)`,
            }}
          >
            <div
              className="w-12 h-12 rounded-2xl flex items-center justify-center shadow-sm"
              style={{
                background: 'var(--bg-card-solid)',
                color: ch.accent,
                border: `1.5px solid ${ch.accent}44`,
              }}
            >
              <Icon size={24} strokeWidth={2.2} />
            </div>

            <span
              className="px-2.5 py-0.5 rounded-full text-[10px] font-bold inline-flex items-center gap-1"
              style={{ background: 'var(--bg-card-solid)', color: ch.accent }}
            >
              <Sparkles size={10} />
              {ch.stepTag}
            </span>

            <h2
              className="text-[16px] font-extrabold leading-snug whitespace-pre-line"
              style={{ color: 'var(--text-primary)' }}
            >
              {ch.title}
            </h2>
          </div>

          <div className="px-4 pt-3 pb-4 space-y-3">
            <p className="text-[11.5px] leading-relaxed text-center" style={{ color: 'var(--text-secondary)' }}>
              {ch.desc}
            </p>

            {/* 页内可亲手点按的互动体验演示区 */}
            {renderInteractiveSandbox()}

            {/* 详细分步操作提示 */}
            <div className="space-y-1.5">
              {ch.steps.map((tip) => (
                <div
                  key={tip}
                  className="px-3 py-2 rounded-xl text-[11px] font-medium flex items-start gap-2"
                  style={{ background: 'var(--bg-input)', color: 'var(--text-primary)' }}
                >
                  <span
                    className="w-4 h-4 rounded-full flex items-center justify-center shrink-0 mt-0.5"
                    style={{ background: ch.accent, color: '#FFFFFF' }}
                  >
                    <Check size={10} strokeWidth={3} />
                  </span>
                  <span className="leading-snug">{tip}</span>
                </div>
              ))}
            </div>

            {/* 实战直达按钮：点一下直接跳进对应功能体验 */}
            {onJumpToFeature && (
              <button
                type="button"
                onClick={() => {
                  hapticLight();
                  onFinish();
                  onJumpToFeature(ch.jumpTarget);
                }}
                className="w-full py-2 rounded-xl text-[11.5px] font-bold inline-flex items-center justify-center gap-1 cursor-pointer"
                style={{
                  background: `${ch.accent}18`,
                  color: ch.accent,
                  border: `1px solid ${ch.accent}55`,
                }}
              >
                <span>{ch.jumpLabel}</span>
                <ArrowRight size={13} />
              </button>
            )}
          </div>
        </div>

        {/* 底部翻页操作栏 */}
        <div
          className="px-4 py-3 shrink-0 space-y-2"
          style={{ borderTop: '1px solid var(--border-subtle)' }}
        >
          <div className="flex items-center justify-between gap-2">
            {isFirst ? (
              <button
                type="button"
                onClick={handleClose}
                className="px-3 py-2 rounded-xl text-xs font-semibold cursor-pointer"
                style={{ color: 'var(--text-muted)' }}
              >
                跳过指南
              </button>
            ) : (
              <button
                type="button"
                onClick={() => {
                  hapticLight();
                  setStep((s) => Math.max(0, s - 1));
                }}
                className="px-3 py-2 rounded-xl text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                style={{ background: 'var(--bg-input)', color: 'var(--text-secondary)' }}
              >
                <ArrowLeft size={13} />
                上一章
              </button>
            )}

            <button
              type="button"
              onClick={handleNext}
              className="px-5 py-2.5 rounded-2xl text-xs font-bold inline-flex items-center gap-1 cursor-pointer active:scale-95 transition-transform"
              style={{
                background: ch.accent,
                color: '#FFFFFF',
                boxShadow: `0 6px 16px ${ch.accent}44`,
              }}
            >
              <span>{isLast ? '开始用时光记本' : '下一章'}</span>
              <ArrowRight size={14} />
            </button>
          </div>

          <div className="flex items-center justify-center gap-1 text-[10px]" style={{ color: 'var(--text-muted)' }}>
            <ShieldCheck size={11} />
            <span>100% 本地离线存储 · 随时可在「设置 → 新手指南」重看</span>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
};
