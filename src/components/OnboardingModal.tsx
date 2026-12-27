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
  HardDriveDownload,
  Lock,
  Palette,
  PawPrint,
  ShieldCheck,
  Sparkles,
  Tablet,
  TrendingUp,
  X,
} from 'lucide-react';
import { AppLanguage } from '../types/ledger';
import { hapticLight, hapticSuccess } from '../services/haptics';
import { LANGUAGE_OPTIONS, useI18n } from '../i18n';

export type GuideJumpTarget =
  | 'auto'
  | 'stats'
  | 'recurring'
  | 'diary'
  | 'pet'
  | 'theme'
  | 'privacy'
  | 'language';

interface OnboardingModalProps {
  open: boolean;
  onFinish: () => void;
  onJumpToFeature?: (target: GuideJumpTarget) => void;
  onSelectLanguage?: (lang: AppLanguage) => void;
}

interface GuideChapter {
  id: string;
  shortLabel: string;
  shortLabelEn: string;
  stepTag: string;
  title: string;
  titleEn: string;
  desc: string;
  descEn: string;
  icon: React.ComponentType<{ size?: number; strokeWidth?: number }>;
  accent: string;
  jumpTarget: GuideJumpTarget;
  jumpLabel: string;
  jumpLabelEn: string;
  steps: string[];
  stepsEn: string[];
}

const CHAPTERS: GuideChapter[] = [
  {
    id: 'capture',
    shortLabel: '自动记账',
    shortLabelEn: 'Auto OCR',
    stepTag: '1 / 8 · 懒人自动记账',
    title: '三指截屏 + 短信通知\n几乎不用动手也能记好账',
    titleEn: '3-Finger Screenshot + SMS\nEffortless Offline Tracking',
    desc: '在微信、支付宝或外卖付完钱后三指下滑截屏，屏幕顶部毫秒级弹出智能审核卡，帮你填好精确金额、商家和常用分类，点一下就入账。',
    descEn: 'Take a quick screenshot after payment and a smart offline OCR card pops up in milliseconds with amount, merchant & category pre-filled.',
    icon: Camera,
    accent: '#C2671E',
    jumpTarget: 'auto',
    jumpLabel: '去开自动记账权限',
    jumpLabelEn: 'Configure Auto Capture',
    steps: [
      '「设置 → 自动记账」开好相册「始终全部允许」和悬浮窗',
      '银行/话费短信按选定日期范围同步，账单旁可一键跳回原短信核对',
      '相册或微信账单图随时点「分享 → 时光记本」也能直接识账',
    ],
    stepsEn: [
      'Grant Photos & Overlay permission under Settings → Auto Capture',
      'Sync bank SMS by custom date range with one-tap jump back to original SMS',
      'Share any payment screenshot from Gallery directly to TimeBook',
    ],
  },
  {
    id: 'stats',
    shortLabel: '日历曲线',
    shortLabelEn: 'Trends',
    stepTag: '2 / 8 · 精准日/月视角与定期账单',
    title: '每分钱精确到两位小数\n按日/按月清晰切换 · 定期自动记',
    titleEn: 'Exact 2-Decimal Precision\nDay/Month Switch & Recurring Bills',
    desc: '流水右上角一个胶囊即可切换「按某一天」或「按某一月（附每月红增绿减盈余与年度总盈余）」，搭配 7 天~1 年/自定义曲线与房租工资定期自动记账。',
    descEn: 'Switch cleanly between Daily and Monthly grid (with monthly & yearly net surplus), explore multi-range cashflow curves, and automate fixed bills.',
    icon: TrendingUp,
    accent: '#0E8F7F',
    jumpTarget: 'recurring',
    jumpLabel: '去配一条定期账单',
    jumpLabelEn: 'Set Up Recurring Bills',
    steps: [
      '点击流水右上角时间胶囊，一键切「按某一天 / 按某一月」并随时回到今天',
      '曲线四大窗口自由折叠，排行榜右上角点「详细」可搜全期消费/收入双排行',
      '配置房租、发工资、会员订阅后，每月/每周到日自动补账绝不遗漏',
    ],
    stepsEn: [
      'Tap the top-right date capsule to switch By Day / By Month or jump back to Today',
      'Collapse trend cards freely and search full Expense/Income rankings in Detail view',
      'Schedule rent, salary, or subscriptions for automatic posting on due dates',
    ],
  },
  {
    id: 'fx',
    shortLabel: '多币种',
    shortLabelEn: 'Multi-FX',
    stepTag: '3 / 8 · 外币独立舱与实时结汇',
    title: '美股 / 日股 / 外贸消费\n外币分开算、实时汇率一键结汇',
    titleEn: 'USD / JPY / EUR / HKD Vaults\nIsolated FX & One-Tap Settlement',
    desc: '支持 10 种主流货币！外币流水自动进入独立资产舱，绝不与本币混加失真；国际汇率实时显示，随时按汇率一键结汇转入你的本币储蓄卡。',
    descEn: '10 major currencies supported. Foreign bills stay isolated in dedicated vaults with live international rates and one-tap transfer to your home currency.',
    icon: Globe,
    accent: '#2563EB',
    jumpTarget: 'stats',
    jumpLabel: '记一笔试试选币种',
    jumpLabelEn: 'Try Multi-Currency Entry',
    steps: [
      '点「+」记账时，顶部币种胶囊随时选 USD / JPY / KRW / HKD / EUR 等',
      '流水页自动分出「外币独立资产舱」，原币余额与本币折算值一目了然',
      '点「转入本币」按实时或自定义汇率结汇，自动记一出一入保持总账平衡',
    ],
    stepsEn: [
      'Pick USD, JPY, KRW, HKD, EUR & more directly from the currency selector',
      'View isolated foreign currency balances alongside home-currency estimates',
      'Settle foreign funds into your primary account with balanced dual entries',
    ],
  },
  {
    id: 'diary',
    shortLabel: '手绘日记',
    shortLabelEn: 'Diary',
    stepTag: '4 / 8 · 章节绘本与多尺寸彩印',
    title: '写一页水彩铅笔手绘日记\n分章节装订并选纸张彩印',
    titleEn: 'Watercolor Hand-Drawn Diary\nChapters & Print-Ready PDF',
    desc: '12 款吉卜力水彩画纸随天气变换，叠加 12 款原创手绘心情小团子与铅笔手写体；翻开「我的日记」按时间正序 3D 翻页，支持自定义章节与多规格彩印！',
    descEn: 'Weather-matched watercolor papers, hand-drawn mood stickers, pencil handwriting fonts, custom chapters, 3D page turns, and A4/B5/A5/A6 printing.',
    icon: BookOpen,
    accent: '#DE4E86',
    jumpTarget: 'diary',
    jumpLabel: '去写一页手绘日记',
    jumpLabelEn: 'Write Watercolor Diary',
    steps: [
      '书册目录按时间正序排页，点「加章节」把任意日期日记归入专属章节',
      '真实物理方向 3D 翻页，插入照片自动生成拍立得手写配文排版',
      '彩印可勾选附带「精装封面 + 手绘目录」，自由选择 A4 / B5 / A5 / A6 纸张',
    ],
    stepsEn: [
      'Organize pages chronologically or group special memories into custom chapters',
      'Insert photos as Polaroid cards with smooth 3D page-flip animations',
      'Export or print with hardcover + table of contents in A4, B5, A5, or A6',
    ],
  },
  {
    id: 'pet',
    shortLabel: '3D萌宠',
    shortLabelEn: '3D Pet',
    stepTag: '5 / 8 · 硬核习惯养成小柴',
    title: '记账领肉骨头\n陪绿草地上的 3D 小柴「小时」长大',
    titleEn: '3D Shiba Companion\nBuild Daily Tracking Habits',
    desc: '每天记一笔账或无消费核对领 1 份口粮（背包最多存 2 份）。每 24 小时自然掉一半饱食度，48 小时不喂会饿晕，需连续记账 5 天才能星光唤醒！',
    descEn: 'Earn daily food by logging a bill or checking in. Keep your 3D Shiba fed every 48h—if it faints, revive it with a 5-day streak!',
    icon: PawPrint,
    accent: '#15803D',
    jumpTarget: 'pet',
    jumpLabel: '去摸摸小柴「小时」',
    jumpLabelEn: 'Visit 3D Shiba Pet',
    steps: [
      '9 骨骼柔性动画：点击摸头踩爪、干饭、逗球、哄睡，还可换戴 5 款 3D 配饰',
      '点舞台右上角「聊一聊」打开 AI 陪伴窗，小柴记得你近 7 天真实花销',
      '去「设置 → AI 模型与免费钥匙」1 分钟填智谱免费 Key 即可开启 AI 复盘',
    ],
    stepsEn: [
      'Interactive 9-bone 3D animations: pet, feed, play ball, sleep & dress up',
      'Tap Chat at top-right to talk with AI aware of your recent 7-day spending',
      'Configure a free Zhipu GLM API key in Settings for AI Review & Pet Chat',
    ],
  },
  {
    id: 'themes',
    shortLabel: '换肤导入',
    shortLabelEn: 'Themes',
    stepTag: '6 / 8 · 5色自定义皮肤与全格式迁移',
    title: '10 套柔光手绘皮肤 + 自由调 5 色\n旧记账软件账单无缝导入',
    titleEn: '10 Curated Themes + 5-Color Studio\nImport From Any Ledger App',
    desc: '内置 5 套浅色手账与 5 套低饱和柔雾暗夜皮肤，还可自选色彩 1~5 保存无限套个人预设；全面支持微信/支付宝/钱迹/鲨鱼/随手记导入与 Excel/CSV/MD 导出。',
    descEn: '5 warm paper themes + 5 soft night themes + unlimited 5-color custom presets. Import WeChat, Alipay, Qianji, CSV/Excel and export anytime.',
    icon: Palette,
    accent: '#8B5CF6',
    jumpTarget: 'theme',
    jumpLabel: '去调一套专属配色',
    jumpLabelEn: 'Customize Theme Palette',
    steps: [
      '「我的自定义风格」支持多选批量管理，超出 3 套自动进入带搜索详细库',
      '导入自动解码 GBK/UTF-8 和 .xlsx 表格，导出文件直存手机「下载/TimeBook」',
      '点「体验账单+日记」前自动备份你的真实原数据，体验完随时一键撤销恢复',
    ],
    stepsEn: [
      'Create unlimited 5-color custom presets with search and batch delete',
      'Auto-detect GBK/UTF-8 CSV and Excel workbooks with clean export formats',
      'Try demo bills & diaries safely—your real data is snapshotted for 1-tap undo',
    ],
  },
  {
    id: 'privacy',
    shortLabel: '隐私零串账',
    shortLabelEn: 'Vault',
    stepTag: '7 / 8 · 家庭多账号与局域网零串账',
    title: '一部手机多人独立隐私空间\n局域网多人共账 5 重防护零串账',
    titleEn: 'Multi-User Isolated Spaces\n5-Layer Anti-Mixup Protection',
    desc: '指纹锁 + 密码锁 + 家庭多账号独立分库！每位家人拥有独立名片、头像、账本、日记与每晚备份；局域网多人共账强校验账本归属与双密钥，彻底杜绝串账。',
    descEn: 'Biometric + PBKDF2 password + isolated family spaces on one phone. LAN shared books enforce strict book ownership & secret verification.',
    icon: Lock,
    accent: '#0F766E',
    jumpTarget: 'privacy',
    jumpLabel: '去配置隐私安全锁',
    jumpLabelEn: 'Configure Privacy Vault',
    steps: [
      '主管理员管理家庭成员，普通成员只能改自己密码且不可删他人空间',
      '切换家人账号或锁屏时自动原子落盘、重建内存并停止后台局域网广播',
      '全站删除均有 3 秒防误删倒计时，并可自由勾选是否同步清理每日备份',
    ],
    stepsEn: [
      'Primary admin manages family spaces; members enjoy full isolated privacy',
      'Atomic save, full memory reset & LAN server stop on every switch or lock',
      '3-second anti-mistake delete countdown with optional nightly backup cleanup',
    ],
  },
  {
    id: 'backup_i18n',
    shortLabel: '备份与多语',
    shortLabelEn: 'Backup/Lang',
    stepTag: '8 / 8 · 每晚滚动备份 · 5 语种 · 平板适配',
    title: '每晚自动滚动备份永不占空间\n5 种主流语言与平板大屏完美适配',
    titleEn: 'Nightly Rolling Backup\n5 Languages & Tablet Dual-Pane',
    desc: '每晚自动先写新备份、验真无损后再清理前一晚旧备份（永远只占 1 份空间）；原生支持简中/繁中/English/日本語/한국어，并自动适配手机、折叠屏与平板双栏！',
    descEn: 'Atomic nightly rolling backup keeps the latest snapshot safely with zero bloat. Switch between 5 languages offline and enjoy adaptive tablet layouts.',
    icon: HardDriveDownload,
    accent: '#B45309',
    jumpTarget: 'language',
    jumpLabel: '去选显示语言与备份',
    jumpLabelEn: 'Open Language & Display',
    steps: [
      '每晚定时自动落盘备份（支持立即备份 / 一键恢复 / 导出 JSON 文件）',
      '纯离线 5 大语种随时切换，每个家庭成员账号可保存自己喜欢的语言',
      '大屏平板与折叠屏自动启用双栏工作台与居中弹窗，小屏手机防拥挤',
    ],
    stepsEn: [
      'Automatic nightly backup with write-verify-swap safety & 1-tap restore',
      'Instant offline switching across 5 languages, stored per privacy profile',
      'Responsive single-column phone UI & dual-pane foldable/tablet workbench',
    ],
  },
];

export const OnboardingModal: React.FC<OnboardingModalProps> = ({
  open,
  onFinish,
  onJumpToFeature,
  onSelectLanguage,
}) => {
  const { lang, t } = useI18n();
  const useEnglishCopy = lang === 'en' || lang === 'ja' || lang === 'ko';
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
  const [demoBackedUp, setDemoBackedUp] = useState(false);

  if (!open || typeof document === 'undefined') return null;

  const ch = CHAPTERS[step];
  const Icon = ch.icon;
  const isFirst = step === 0;
  const isLast = step === CHAPTERS.length - 1;
  const progressPct = Math.round(((step + 1) / CHAPTERS.length) * 100);

  const fxDemoConfig = {
    USD: { symbol: '$', amt: 100, rate: 7.25, label: 'USD $100.00' },
    JPY: { symbol: 'JP¥', amt: 10000, rate: 0.0471, label: 'JPY ¥10000.00' },
    HKD: { symbol: 'HK$', amt: 500, rate: 0.9319, label: 'HKD $500.00' },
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
              {useEnglishCopy ? 'Interactive Demo · 3-Finger OCR' : '互动试玩 · 模拟付款后三指截屏'}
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
              {demoCaptured
                ? useEnglishCopy
                  ? 'Reset'
                  : '重置演示'
                : useEnglishCopy
                ? 'Simulate Capture'
                : '点我截屏识账'}
            </button>
          </div>
          {demoCaptured ? (
            <div
              className="p-2.5 rounded-xl flex items-center justify-between gap-2 motion-pop"
              style={{ background: 'var(--bg-card-solid)', border: `1.5px solid ${ch.accent}` }}
            >
              <div>
                <div className="text-[11px] font-bold" style={{ color: 'var(--text-primary)' }}>
                  {useEnglishCopy ? '✅ Detected: Luckin Coffee · Cafe' : '✅ 已识别：瑞幸咖啡 · 咖啡饮品'}
                </div>
                <div className="text-[10px]" style={{ color: 'var(--text-muted)' }}>
                  {useEnglishCopy ? 'Offline OCR ready in 0.2s — tap to save' : '离线 OCR 0.2s 填好，点确认自动入账'}
                </div>
              </div>
              <span className="text-xs font-extrabold tabular-nums" style={{ color: 'var(--neon-expense)' }}>
                -¥19.90
              </span>
            </div>
          ) : (
            <div className="text-[10.5px] py-1" style={{ color: 'var(--text-muted)' }}>
              {useEnglishCopy
                ? 'Tap the button above to preview instant screenshot bill recognition →'
                : '点右上角按钮，感受截屏后毫秒弹出识账卡的效果 →'}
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
              {useEnglishCopy ? '15th Monthly · Salary Rule' : '每月 15 号 · 发工资定期账单'}
            </div>
            <div className="text-[10px] mt-0.5 tabular-nums" style={{ color: 'var(--text-muted)' }}>
              {demoRecurringTriggered
                ? useEnglishCopy
                  ? 'Auto-posted +¥8500.00 (2 decimals)'
                  : '已自动入账 +¥8500.00（精确两位小数）'
                : useEnglishCopy
                ? 'Tap to simulate scheduled auto-posting'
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
            {demoRecurringTriggered
              ? '+¥8500.00 ✓'
              : useEnglishCopy
              ? 'Run Now'
              : '模拟到期入账'}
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
              {demoFxSettled
                ? useEnglishCopy
                  ? 'Settled ✓'
                  : '已转入储蓄卡 ✓'
                : useEnglishCopy
                ? 'Settle to Home'
                : '模拟结汇入本币'}
            </button>
          </div>
          <div className="text-[11px] font-semibold tabular-nums flex items-center justify-between" style={{ color: 'var(--text-primary)' }}>
            <span>{fxDemoConfig.label}</span>
            <span style={{ color: 'var(--neon-income)' }}>→ +¥{converted}</span>
          </div>
        </div>
      );
    }

    if (step === 3) {
      const paperStyleMap = {
        sunny: { bg: '#FFF7E0', text: '#8C5214', label: useEnglishCopy ? '☀️ Sunny Warm Paper' : '☀️ 晴朗暖阳纸 · 开心小团子' },
        rainy: { bg: '#E6F4F7', text: '#0E6478', label: useEnglishCopy ? '🌧️ Rainy Misty Paper' : '🌧️ 细雨青黛纸 · 慵懒热茶贴纸' },
        snowy: { bg: '#EEF4FF', text: '#2B4C8C', label: useEnglishCopy ? '❄️ Snowy Winter Paper' : '❄️ 冬日落雪纸 · 铅笔手写体' },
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
                  {p === 'sunny' ? '☀️' : p === 'rainy' ? '🌧️' : '❄️'}
                </button>
              ))}
            </div>
          </div>
          <div className="text-[10px]" style={{ color: paperStyleMap.text, opacity: 0.85 }}>
            {useEnglishCopy
              ? 'Supports custom chapters + full-color A4 / B5 / A5 / A6 printing!'
              : '书册支持自定义章节 + 选 A4 / B5 / A5 / A6 含封面目录一起彩印！'}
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
              {useEnglishCopy ? `🐕 Shiba Vitals: ${demoPetHunger}%` : `🐕 小柴「小时」饱食度：${demoPetHunger}%`}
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
              {demoPetHunger >= 100
                ? useEnglishCopy
                  ? 'Reset'
                  : '重置试试'
                : useEnglishCopy
                ? '🦴 Feed +25%'
                : '🦴 喂根骨头 +25%'}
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
        latte: { bg: '#F5ECE0', card: '#FFFDF8', txt: '#2B1F17', accent: '#C2671E', label: useEnglishCopy ? 'Warm Paper' : '暖杏纸白' },
        night: { bg: '#121620', card: '#1C2230', txt: '#ECEFF6', accent: '#96B8DF', label: useEnglishCopy ? 'Soft Night' : '柔雾星蓝' },
        custom: { bg: '#EFEAF8', card: '#FDFBFF', txt: '#271E3E', accent: '#7D63C8', label: useEnglishCopy ? 'Custom 5-Color' : '自调5色·预设一' },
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
                {m === 'latte' ? '☀️' : m === 'night' ? '🌙' : '🎨'}
              </button>
            ))}
          </div>
        </div>
      );
    }

    if (step === 6) {
      return (
        <div
          className="p-2.5 rounded-2xl space-y-1.5"
          style={{ background: 'var(--bg-input)', border: '1px solid var(--border-subtle)' }}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-[10.5px] font-bold" style={{ color: 'var(--text-primary)' }}>
              {useEnglishCopy ? 'Simulate Space Switch:' : '模拟切换账号空间：'}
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
                {useEnglishCopy ? 'User A' : '账号 A（主管理）'}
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
                {useEnglishCopy ? 'User B' : '账号 B（家人）'}
              </button>
            </div>
          </div>
          <div className="text-[10.5px]" style={{ color: 'var(--text-secondary)' }}>
            {demoAccountRole === 'me'
              ? useEnglishCopy
                ? '🔒 Space A active: Isolated bills, diary & LAN keys — zero bleed into Space B'
                : '🔒 空间 A 激活：独立账单/日记/每日备份 + 局域网双密钥隔离，绝不串账'
              : useEnglishCopy
              ? '🔒 Space B active: Previous LAN service stopped & memory completely reset'
              : '🔒 空间 B 激活：切换瞬间强制停掉前账号局域网服务并重置内存，完全隔离'}
          </div>
        </div>
      );
    }

    // 第 8 章互动试玩：实时点选 5 种语言即时生效 + 一键体验每晚滚动备份
    return (
      <div
        className="p-2.5 rounded-2xl space-y-2"
        style={{ background: 'var(--bg-input)', border: '1px solid var(--border-subtle)' }}
      >
        <div className="flex items-center justify-between gap-2">
          <span className="text-[10.5px] font-bold inline-flex items-center gap-1" style={{ color: 'var(--text-primary)' }}>
            <Tablet size={12} style={{ color: ch.accent }} />
            {useEnglishCopy ? 'Try Switching Language Live:' : '现在就试切一种语言（实时生效）：'}
          </span>
          <button
            type="button"
            onClick={() => {
              hapticSuccess();
              setDemoBackedUp((v) => !v);
            }}
            className="px-2 py-0.5 rounded-lg text-[10px] font-bold cursor-pointer shrink-0"
            style={{
              background: demoBackedUp ? 'var(--neon-income)' : ch.accent,
              color: '#FFFFFF',
            }}
          >
            {demoBackedUp
              ? useEnglishCopy
                ? 'Rolled ✓'
                : '昨晚已清 · 今晚已备 ✓'
              : useEnglishCopy
              ? 'Test Backup'
              : '模拟滚动备份'}
          </button>
        </div>
        <div className="flex items-center gap-1 flex-wrap">
          {LANGUAGE_OPTIONS.map((opt) => {
            const active = lang === opt.code;
            return (
              <button
                key={opt.code}
                type="button"
                onClick={() => {
                  hapticLight();
                  onSelectLanguage?.(opt.code);
                }}
                className="px-2 py-1 rounded-lg text-[10px] font-bold cursor-pointer transition-all"
                style={{
                  background: active ? ch.accent : 'var(--bg-card-solid)',
                  color: active ? '#FFFFFF' : 'var(--text-secondary)',
                  border: active ? 'none' : '1px solid var(--border-subtle)',
                }}
              >
                {opt.nativeLabel}
              </button>
            );
          })}
        </div>
      </div>
    );
  };

  return createPortal(
    <div
      className="fixed inset-0 z-[96] flex items-center justify-center p-3.5"
      style={{ background: 'rgba(15, 23, 42, 0.56)', backdropFilter: 'blur(4px)' }}
    >
      <div
        className="w-full max-w-[392px] sm:max-w-[468px] md:max-w-[520px] max-h-[88vh] rounded-[28px] overflow-hidden shadow-2xl motion-pop relative flex flex-col"
        style={{
          background: 'var(--bg-elevated)',
          border: '1px solid var(--border-strong)',
        }}
      >
        {/* 顶部丝滑进度条 */}
        <div className="h-1 w-full shrink-0" style={{ background: 'var(--bg-input)' }}>
          <div
            className="h-full transition-all duration-300"
            style={{ width: `${progressPct}%`, background: ch.accent }}
          />
        </div>

        {/* 顶部 8 章节直跳胶囊目录 + 右侧独立关闭按钮（互不遮挡） */}
        <div
          className="px-3.5 pt-2.5 pb-2 flex items-center gap-2 shrink-0"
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
                  {idx + 1}.{useEnglishCopy ? item.shortLabelEn : item.shortLabel}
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
              {useEnglishCopy ? ch.titleEn : ch.title}
            </h2>
          </div>

          <div className="px-4 pt-3 pb-4 space-y-3">
            <p className="text-[11.5px] leading-relaxed text-center" style={{ color: 'var(--text-secondary)' }}>
              {useEnglishCopy ? ch.descEn : ch.desc}
            </p>

            {/* 页内可亲手点按的互动体验演示区 */}
            {renderInteractiveSandbox()}

            {/* 详细分步操作提示 */}
            <div className="space-y-1.5">
              {(useEnglishCopy ? ch.stepsEn : ch.steps).map((tip) => (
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
                <span>{useEnglishCopy ? ch.jumpLabelEn : ch.jumpLabel}</span>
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
                {t('common.skip')}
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
                {t('common.prev')}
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
              <span>{isLast ? t('common.start') : t('common.next')}</span>
              <ArrowRight size={14} />
            </button>
          </div>

          <div className="flex items-center justify-center gap-1 text-[10px]" style={{ color: 'var(--text-muted)' }}>
            <ShieldCheck size={11} />
            <span>
              {useEnglishCopy
                ? '100% Local Offline · Reopen anytime in Settings → Guide'
                : '100% 本地离线存储 · 随时可在「设置 → 新手指南」重看'}
            </span>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
};
