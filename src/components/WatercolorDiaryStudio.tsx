import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  BookOpen,
  Calendar,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Hash,
  ImagePlus,
  Loader2,
  Lock,
  Palette,
  PartyPopper,
  Pencil,
  Plus,
  Printer,
  RotateCcw,
  Send,
  Sparkles,
  X,
} from 'lucide-react';
import {
  DailyReviewNote,
  DiaryChapter,
  DiaryEntry,
  DiaryFontId,
  DiaryMood,
  DiaryPaperId,
  DiaryPhoto,
  DiaryWeather,
  SavedAiReview,
  ScheduleItem,
  Transaction,
} from '../types/ledger';
import { getHolidayInfo } from '../data/holidays';
import { formatDateKey } from '../services/reviewEngine';
import {
  ALL_PAPER_IDS,
  compressPhotoFileToDataUrl,
  DIARY_FONT_CATALOG,
  DIARY_MOOD_CATALOG,
  DIARY_PAPER_META,
  getMoodMeta,
  printDiaryPagesColor,
  resolveDiaryFontMeta,
  resolvePaperMeta,
  WEATHER_PAPER_META,
} from '../services/diaryPrintService';
import { DIARY_PRESET_TAGS, DIARY_TAG_GROUPS } from './CalendarDayJournal';
import {
  HandDrawnMoodIcon,
  HandDrawnWeatherIcon,
  MoodCornerSticker,
  MoodTopCharm,
  MoodWashiTape,
} from './DiaryHandDrawnIcons';
import { DiaryBookModal, DiaryPhotoCollage } from './DiaryBookModal';
import { DiaryPrintOptionsModal, DiaryPrintSelection } from './DiaryPrintOptionsModal';
import { DatePickerModal } from './DatePickerModal';
import { hapticLight, hapticSuccess } from '../services/haptics';

interface WatercolorDiaryStudioProps {
  selectedDate: string;
  diaryEntries: Record<string, DiaryEntry>;
  dailyNotes: Record<string, DailyReviewNote>;
  transactions: Transaction[];
  schedules: ScheduleItem[];
  aiReviews: Record<string, SavedAiReview>;
  currencySymbol: string;
  dailyBudget: number;
  defaultFontStyle?: DiaryFontId;
  customDiaryTags?: string[];
  diaryChapters?: DiaryChapter[];
  resetSignal?: number;
  onSelectDate: (dateKey: string) => void;
  onSaveDiaryEntry: (entry: DiaryEntry) => void;
  onDeleteDiaryEntry: (dateKey: string) => void;
  onChangeDefaultFont?: (fontId: DiaryFontId) => void;
  onAddCustomTag?: (tag: string) => void;
  onRemoveCustomTag?: (tag: string) => void;
  onUpdateChapters?: (chapters: DiaryChapter[]) => void;
  onNotify: (msg: string) => void;
}

const WEEK_CN = ['星期日', '星期一', '星期二', '星期三', '星期四', '星期五', '星期六'];

function shiftDateKey(dateKey: string, deltaDays: number): string {
  const [y, m, d] = dateKey.split('-').map((n) => Number.parseInt(n, 10));
  const dt = new Date(y || 2026, (m || 1) - 1, (d || 1) + deltaDays);
  return formatDateKey(dt.getTime());
}

export const WatercolorDiaryStudio: React.FC<WatercolorDiaryStudioProps> = ({
  selectedDate,
  diaryEntries,
  dailyNotes,
  transactions,
  schedules,
  aiReviews,
  currencySymbol,
  dailyBudget,
  defaultFontStyle = 'pencil',
  customDiaryTags = [],
  diaryChapters = [],
  resetSignal = 0,
  onSelectDate,
  onSaveDiaryEntry,
  onDeleteDiaryEntry,
  onChangeDefaultFont,
  onAddCustomTag,
  onRemoveCustomTag,
  onUpdateChapters,
  onNotify,
}) => {
  const existing = diaryEntries[selectedDate];
  const initialWeather: DiaryWeather = existing?.weather || 'sunny';
  const initialMood: DiaryMood = existing?.mood || 'great';
  const initialPaper: DiaryPaperId = existing?.paperStyle || initialWeather;
  const initialFont: DiaryFontId = existing?.fontStyle || defaultFontStyle || 'pencil';
  const initialLocked =
    existing?.customPaperLocked !== undefined
      ? existing.customPaperLocked
      : Boolean(existing?.paperStyle && existing.paperStyle !== initialWeather);

  const [weather, setWeather] = useState<DiaryWeather>(initialWeather);
  const [mood, setMood] = useState<DiaryMood>(initialMood);
  const [paperStyle, setPaperStyle] = useState<DiaryPaperId>(initialPaper);
  const [fontStyle, setFontStyle] = useState<DiaryFontId>(initialFont);
  const [customPaperLocked, setCustomPaperLocked] = useState<boolean>(initialLocked);
  const [title, setTitle] = useState(existing?.title || '');
  const [content, setContent] = useState(existing?.content || '');
  const [tags, setTags] = useState<string[]>(existing?.tags || []);
  const [images, setImages] = useState<DiaryPhoto[]>(existing?.images || []);

  const [bookOpen, setBookOpen] = useState(false);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [paperDrawerOpen, setPaperDrawerOpen] = useState(false);
  const [fontDrawerOpen, setFontDrawerOpen] = useState(false);
  const [tagDrawerOpen, setTagDrawerOpen] = useState(false);
  const [customTagInput, setCustomTagInput] = useState('');
  const [uploadingImg, setUploadingImg] = useState(false);
  const [printingNow, setPrintingNow] = useState(false);
  const [printOptionsOpen, setPrintOptionsOpen] = useState(false);
  const [storingAnim, setStoringAnim] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const animTimerRef = useRef<number | null>(null);

  useEffect(() => {
    const cur = diaryEntries[selectedDate];
    const nextWeather: DiaryWeather = cur?.weather || 'sunny';
    const nextMood: DiaryMood = cur?.mood || 'great';
    const nextPaper: DiaryPaperId = cur?.paperStyle || nextWeather;
    const nextFont: DiaryFontId = cur?.fontStyle || defaultFontStyle || 'pencil';
    const nextLocked =
      cur?.customPaperLocked !== undefined
        ? cur.customPaperLocked
        : Boolean(cur?.paperStyle && cur.paperStyle !== nextWeather);

    setWeather(nextWeather);
    setMood(nextMood);
    setPaperStyle(nextPaper);
    setFontStyle(nextFont);
    setCustomPaperLocked(nextLocked);
    setTitle(cur?.title || '');
    setContent(cur?.content || '');
    setTags(cur?.tags || []);
    setImages(cur?.images || []);
  }, [selectedDate, diaryEntries, defaultFontStyle]);

  // 跨 Tab 离开返回自动收起弹窗与选纸/选字/主题抽屉
  useEffect(() => {
    if (resetSignal > 0) {
      setPickerOpen(false);
      setBookOpen(false);
      setPaperDrawerOpen(false);
      setFontDrawerOpen(false);
      setTagDrawerOpen(false);
      setCustomTagInput('');
    }
  }, [resetSignal]);

  useEffect(() => {
    return () => {
      if (animTimerRef.current) window.clearTimeout(animTimerRef.current);
    };
  }, []);

  const allEntries = useMemo(
    () =>
      Object.values(diaryEntries).filter(
        (e) => e.content.trim() || e.title.trim() || (e.images && e.images.length > 0)
      ),
    [diaryEntries]
  );

  const weatherMeta = WEATHER_PAPER_META[weather] || WEATHER_PAPER_META.sunny;
  const moodMeta = getMoodMeta(mood);
  const paperMeta = resolvePaperMeta(paperStyle, weather);
  const fontMeta = resolveDiaryFontMeta(fontStyle);

  const handleSelectFont = (fid: DiaryFontId) => {
    hapticLight();
    setFontStyle(fid);
    onChangeDefaultFont?.(fid);
  };
  const holiday = getHolidayInfo(selectedDate);
  const weekLabel = useMemo(() => {
    const d = new Date(`${selectedDate}T12:00:00`);
    return Number.isNaN(d.getTime()) ? '' : WEEK_CN[d.getDay()] || '';
  }, [selectedDate]);

  // 第一层：天气决定主水彩底纸（若未自定义锁纸，切换天气自动切换对应天气水彩纸）
  const handleSelectWeather = (nextW: DiaryWeather) => {
    hapticLight();
    setWeather(nextW);
    if (!customPaperLocked) {
      setPaperStyle(nextW);
    }
  };

  // 第二层：切换 12 种原创手绘心情时，保留当前天气主底纸，叠加细腻的色彩/光晕/手绘涂鸦微调！
  const handleSelectMood = (nextMood: DiaryMood) => {
    hapticLight();
    setMood(nextMood);
  };

  // 手动自定义挑选 12 款任意画纸 → 锁定为自定义底纸，之后切换天气不覆盖自定义底纸
  const handleSelectCustomPaper = (pid: DiaryPaperId) => {
    hapticLight();
    setPaperStyle(pid);
    setCustomPaperLocked(true);
  };

  // 一键解除自定义锁定，恢复「随天气自动换主纸」
  const handleRestoreWeatherPaper = () => {
    hapticLight();
    setCustomPaperLocked(false);
    setPaperStyle(weather);
    const pm = WEATHER_PAPER_META[weather];
    onNotify(`已恢复随天气切换主纸：${pm.label}`);
  };

  const toggleTag = (tag: string) => {
    hapticLight();
    setTags((prev) => (prev.includes(tag) ? prev.filter((t) => t !== tag) : [...prev, tag]));
  };

  // 自定义输入主题：自动去除前导 # 与首尾空格，永久加入个人主题库并立刻为本篇勾选
  const handleSubmitCustomTag = () => {
    const clean = customTagInput.replace(/^#+/, '').trim().slice(0, 12);
    if (!clean) {
      onNotify('输入一个简短主题名（如：看展、健身、加餐）再加入哦');
      return;
    }
    hapticLight();
    const isPreset = DIARY_PRESET_TAGS.includes(clean);
    const isAlreadyCustom = customDiaryTags.includes(clean);
    if (!isPreset && !isAlreadyCustom) {
      onAddCustomTag?.(clean);
    }
    setTags((prev) => (prev.includes(clean) ? prev : [...prev, clean]));
    setCustomTagInput('');
    onNotify(
      !isPreset && !isAlreadyCustom
        ? `已将「#${clean}」加入主题库并选用 ✨`
        : `已选用「#${clean}」`
    );
  };

  // 收起态横向精选条：已选主题置顶 + 我的自定义主题 + 高频推荐主题（最多展示 10 个，完整 40+ 点「展开」查看）
  const quickPreviewTags = useMemo(() => {
    const ordered: string[] = [];
    const pushUnique = (t: string) => {
      if (t && !ordered.includes(t)) ordered.push(t);
    };
    tags.forEach(pushUnique);
    customDiaryTags.forEach(pushUnique);
    ['小确幸', '美食', '攒钱', '自律', '咖啡奶茶', '治愈瞬间', '碎碎念', '旅行出行'].forEach(
      pushUnique
    );
    return ordered.slice(0, 10);
  }, [tags, customDiaryTags]);

  const tagFilterKw = customTagInput.replace(/^#+/, '').trim().toLowerCase();

  const handleInsertTodaySummary = () => {
    hapticLight();
    const dayTxs = transactions.filter((t) => formatDateKey(t.timestamp) === selectedDate);
    const dayScheds = schedules.filter((s) => s.dateKey === selectedDate);
    const expTxs = dayTxs.filter((t) => t.type === 'expense');
    const incTxs = dayTxs.filter((t) => t.type === 'income');
    const expSum = expTxs.reduce((s, t) => s + t.amount, 0);
    const incSum = incTxs.reduce((s, t) => s + t.amount, 0);
    const topExp = [...expTxs].sort((a, b) => b.amount - a.amount)[0];

    const mm = Number(selectedDate.slice(5, 7));
    const dd = Number(selectedDate.slice(8, 10));
    const lines: string[] = [
      `${mm}月${dd}日 ${weekLabel}${holiday ? ` · ${holiday.fullName}` : ''}，今天是${weatherMeta.label}。`,
    ];

    if (dayTxs.length > 0) {
      const segs: string[] = [];
      if (expSum > 0) {
        segs.push(
          `花掉 ${currencySymbol}${expSum.toFixed(2)}${topExp?.merchant ? `（最大一笔在${topExp.merchant}）` : ''}`
        );
      }
      if (incSum > 0) {
        segs.push(`入账 ${currencySymbol}${incSum.toFixed(2)}`);
      }
      lines.push(`账本里记了 ${dayTxs.length} 笔生活足迹：${segs.join('，')}。`);
    }

    if (dayScheds.length > 0) {
      lines.push(
        `今天完成了：${dayScheds
          .slice(0, 3)
          .map((s) => s.title)
          .join('、')}。`
      );
    }

    const snippet = lines.join('\n');
    if (!title.trim()) {
      setTitle(holiday ? `${holiday.fullName}手绘日记` : `${mm}月${dd}日 · ${paperMeta.label}`);
    }
    setContent((prev) => (prev.trim() ? `${prev.trim()}\n\n${snippet}` : `${snippet}\n`));
  };

  const handlePickPhotos = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;
    const remain = Math.max(0, 4 - images.length);
    if (remain <= 0) {
      onNotify('每页手绘日记最多可贴 4 张拍立得照片哦');
      e.target.value = '';
      return;
    }
    setUploadingImg(true);
    try {
      const selected = Array.from(files).slice(0, remain);
      const added: DiaryPhoto[] = [];
      for (const file of selected) {
        const dataUrl = await compressPhotoFileToDataUrl(file, 960);
        added.push({
          id: `pic_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          dataUrl,
        });
      }
      setImages((prev) => [...prev, ...added]);
      onNotify(`已贴入 ${added.length} 张照片 📷`);
    } catch {
      onNotify('照片读取失败，请换一张图片试试');
    } finally {
      setUploadingImg(false);
      e.target.value = '';
    }
  };

  const buildCurrentEntry = (): DiaryEntry => {
    const now = Date.now();
    return {
      id: existing?.id || `diary_${selectedDate}`,
      dateKey: selectedDate,
      title:
        title.trim() ||
        `${Number(selectedDate.slice(5, 7))}月${Number(selectedDate.slice(8, 10))}日手绘日记`,
      content: content.trim(),
      weather,
      paperStyle,
      customPaperLocked,
      fontStyle,
      mood,
      tags,
      images,
      createdAt: existing?.createdAt || now,
      updatedAt: now,
    };
  };

  const handleStoreIntoTimeBox = () => {
    if (!content.trim() && !title.trim() && images.length === 0) {
      onNotify('先写两句话或贴一张照片再存入吧 ✨');
      return;
    }
    const entry = buildCurrentEntry();
    onSaveDiaryEntry(entry);
    hapticSuccess();
    setStoringAnim(true);
    if (animTimerRef.current) window.clearTimeout(animTimerRef.current);
    animTimerRef.current = window.setTimeout(() => {
      setStoringAnim(false);
      onNotify('✨ 已存入时光记本！点右上角「我的日记」即可翻开封面查看');
    }, 980);
  };

  const handleQuickPrintDraft = () => {
    if (!content.trim() && !title.trim() && images.length === 0) {
      onNotify('先写点内容再彩印吧');
      return;
    }
    if (printingNow) return;
    hapticLight();
    const entry = buildCurrentEntry();
    onSaveDiaryEntry(entry);
    setPrintOptionsOpen(true);
  };

  const handleConfirmDraftPrint = async (selection: DiaryPrintSelection) => {
    if (printingNow) return;
    setPrintingNow(true);
    try {
      const currentEntry = buildCurrentEntry();
      onSaveDiaryEntry(currentEntry);
      const allSorted = [
        currentEntry,
        ...allEntries.filter((e) => e.dateKey !== currentEntry.dateKey),
      ].sort((a, b) => b.dateKey.localeCompare(a.dateKey));
      const targets = selection.scope === 'all' ? allSorted.slice(0, 20) : [currentEntry];
      const jobName =
        selection.scope === 'all'
          ? `时光记本_手绘日记册_${selection.paperSize}`
          : `时光记本_${selectedDate}_${selection.paperSize}`;
      const res = await printDiaryPagesColor(targets, jobName, {
        paperSize: selection.paperSize,
        includeCover: selection.includeCover,
        includeToc: selection.includeToc,
        bookTitle: '时光日记册',
      });
      setPrintOptionsOpen(false);
      onNotify(
        `已生成 ${res.totalPages} 页 ${selection.paperSize} 手绘彩印${selection.includeCover ? '（含封面）' : ''}${selection.includeToc ? '（含目录）' : ''} ✨`
      );
    } catch (err) {
      onNotify(err instanceof Error ? err.message : '彩印失败');
    } finally {
      setPrintingNow(false);
    }
  };

  return (
    <div className="space-y-2.5 motion-panel">
      {/* 顶部栏：日期快切 + 右上角「📖 我的日记 (N)」精装书册入口 */}
      <div className="flex items-center justify-between gap-2">
        <div
          className="flex items-center gap-1 p-1 rounded-2xl"
          style={{
            background: 'var(--bg-card)',
            border: '1px solid var(--border-subtle)',
          }}
        >
          <button
            type="button"
            onClick={() => {
              hapticLight();
              onSelectDate(shiftDateKey(selectedDate, -1));
            }}
            className="w-7 h-7 rounded-xl flex items-center justify-center cursor-pointer active:scale-95"
            style={{ background: 'var(--bg-input)', color: 'var(--text-secondary)' }}
            aria-label="前一天"
          >
            <ChevronLeft size={14} />
          </button>

          <button
            type="button"
            onClick={() => setPickerOpen(true)}
            className="px-2 py-1 rounded-xl text-xs font-bold tabular-nums flex items-center gap-1 cursor-pointer"
            style={{ color: 'var(--text-primary)' }}
          >
            <Calendar size={13} style={{ color: paperMeta.accent }} />
            <span>{selectedDate}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              hapticLight();
              onSelectDate(shiftDateKey(selectedDate, 1));
            }}
            className="w-7 h-7 rounded-xl flex items-center justify-center cursor-pointer active:scale-95"
            style={{ background: 'var(--bg-input)', color: 'var(--text-secondary)' }}
            aria-label="后一天"
          >
            <ChevronRight size={14} />
          </button>
        </div>

        <button
          type="button"
          onClick={() => {
            hapticLight();
            setBookOpen(true);
          }}
          className="px-3 py-2 rounded-2xl text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer active:scale-95 transition-transform shadow-sm shrink-0"
          style={{
            background: 'linear-gradient(135deg, #D97706, #B45309)',
            color: '#FFFDF8',
            boxShadow: '0 6px 16px rgba(180, 83, 9, 0.28)',
          }}
        >
          <BookOpen size={14} />
          <span>我的日记({allEntries.length})</span>
        </button>
      </div>

      {/* 天气选择（原创手绘天气图标，自动切换对应天气主底纸）+ 自定义纸抽屉 */}
      <div
        className="p-2 rounded-2xl space-y-2"
        style={{
          background: 'var(--bg-card)',
          border: '1px solid var(--border-subtle)',
        }}
      >
        <div className="flex items-center justify-between gap-1.5">
          <div className="flex items-center gap-1 flex-1">
            {(Object.keys(WEATHER_PAPER_META) as DiaryWeather[]).map((wId) => {
              const meta = WEATHER_PAPER_META[wId];
              const active = weather === wId;
              return (
                <button
                  key={wId}
                  type="button"
                  onClick={() => handleSelectWeather(wId)}
                  className="flex-1 py-1.5 rounded-xl flex flex-col items-center justify-center gap-0.5 cursor-pointer transition-all active:scale-95"
                  style={{
                    background: active ? `${meta.accent}1C` : 'transparent',
                    border: `1.5px solid ${active ? meta.border : 'transparent'}`,
                    color: active ? meta.accent : 'var(--text-secondary)',
                  }}
                >
                  <HandDrawnWeatherIcon weather={wId} size={20} />
                  <span className="text-[9px] font-bold leading-none mt-0.5">
                    {meta.shortLabel}
                  </span>
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={() => {
              hapticLight();
              setPaperDrawerOpen((v) => !v);
            }}
            className="px-2.5 py-1.5 rounded-xl text-[10.5px] font-bold inline-flex flex-col items-center justify-center gap-1 cursor-pointer shrink-0 active:scale-95 transition-all"
            style={{
              background:
                paperDrawerOpen || customPaperLocked ? paperMeta.accent : `${paperMeta.accent}1A`,
              color: paperDrawerOpen || customPaperLocked ? '#FFFFFF' : paperMeta.accent,
              border: `1px solid ${paperMeta.border}`,
            }}
          >
            {customPaperLocked ? <Lock size={14} /> : <Palette size={15} />}
            <span className="text-[9px] leading-none">
              {customPaperLocked ? '自选纸' : '自定义纸'}
            </span>
          </button>
        </div>

        {/* 可展开：12 款水彩底纸手动自定义墙（手动选定后锁定，不随天气覆盖） */}
        {paperDrawerOpen && (
          <div
            className="motion-expand pt-2 space-y-2"
            style={{ borderTop: '1px dashed var(--border-subtle)' }}
          >
            <div className="flex items-center justify-between gap-2 px-0.5">
              <span
                className="text-[10px] font-bold truncate"
                style={{ color: customPaperLocked ? paperMeta.accent : 'var(--text-secondary)' }}
              >
                {customPaperLocked
                  ? `已自定义底纸「${paperMeta.label}」· 切天气不变`
                  : `当前随天气换底纸「${paperMeta.label}」· 点选可自定义`}
              </span>
              {customPaperLocked && (
                <button
                  type="button"
                  onClick={handleRestoreWeatherPaper}
                  className="px-2 py-0.5 rounded-full text-[10px] font-bold inline-flex items-center gap-1 cursor-pointer shrink-0 active:scale-95"
                  style={{
                    background: 'color-mix(in srgb, var(--neon-primary) 14%, transparent)',
                    color: 'var(--neon-primary)',
                  }}
                >
                  <RotateCcw size={10} />
                  恢复随天气
                </button>
              )}
            </div>

            <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
              {ALL_PAPER_IDS.map((pid) => {
                const p = DIARY_PAPER_META[pid];
                const active = paperStyle === pid;
                return (
                  <button
                    key={pid}
                    type="button"
                    onClick={() => handleSelectCustomPaper(pid)}
                    className="shrink-0 w-[58px] rounded-xl overflow-hidden flex flex-col items-center cursor-pointer transition-all active:scale-95"
                    style={{
                      border: `2px solid ${active ? p.accent : 'var(--border-subtle)'}`,
                      boxShadow: active ? `0 4px 12px ${p.accent}38` : 'none',
                    }}
                  >
                    <div
                      className="w-full h-[46px] flex items-center justify-center"
                      style={{
                        backgroundImage: `url("${p.paperUrl}")`,
                        backgroundSize: 'cover',
                        backgroundPosition: 'center',
                      }}
                    >
                      {p.group === 'weather' ? (
                        <HandDrawnWeatherIcon weather={p.id as DiaryWeather} size={20} />
                      ) : (
                        <span
                          className="w-4 h-4 rounded-full shadow-xs"
                          style={{
                            background: p.border,
                            border: '2px solid rgba(255,255,255,0.88)',
                          }}
                        />
                      )}
                    </div>
                    <div
                      className="w-full py-0.5 text-[9.5px] font-bold text-center truncate px-0.5"
                      style={{
                        background: active ? p.accent : 'var(--bg-card-solid)',
                        color: active ? '#FFFFFF' : 'var(--text-secondary)',
                      }}
                    >
                      {p.shortLabel}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* ===================== 核心手绘水彩绘本纸张书写台（天气主底纸 × 12款专属心情手绘小细节 & 定制胶带） ===================== */}
      <div
        className="rounded-[26px] p-3.5 relative overflow-hidden"
        style={{
          border: `1.5px solid ${moodMeta.tintBorder}88`,
          boxShadow: '0 10px 28px rgba(72, 56, 38, 0.10)',
        }}
      >
        {/* 第 1 层：天气主水彩纸（或自定义底纸）+ 极轻柔心情色温微调 */}
        <div
          className="absolute inset-0 pointer-events-none transition-all duration-300"
          style={{
            backgroundImage: `url("${paperMeta.paperUrl}")`,
            backgroundSize: 'cover',
            backgroundPosition: 'center',
            filter: moodMeta.bgFilter,
          }}
        />

        <div
          className="rounded-[20px] p-3.5 space-y-3 relative z-10 transition-colors duration-300"
          style={{
            background: paperMeta.tint,
            border: `1.5px dashed ${moodMeta.tintBorder}AA`,
          }}
        >
          {/* 12 款心情专属花纹和纸胶带 + 顶边中央手绘小挂饰（切换心情一眼可辨！） */}
          <MoodWashiTape mood={mood} side="left" />
          <MoodTopCharm mood={mood} />
          <MoodWashiTape mood={mood} side="right" />

          {/* 纸眉：手绘日期邮戳 + 节日 + 快捷摘要 */}
          <div className="flex items-center justify-between gap-2 pt-0.5">
            <div className="flex items-center gap-1.5 min-w-0 flex-wrap">
              <span
                className="px-2 py-0.5 rounded-lg text-[10.5px] font-extrabold tabular-nums inline-flex items-center gap-1"
                style={{
                  background: `${paperMeta.accent}1B`,
                  color: paperMeta.accent,
                }}
              >
                <HandDrawnWeatherIcon weather={weather} size={14} />
                <span>
                  {Number(selectedDate.slice(5, 7))}月
                  {Number(selectedDate.slice(8, 10))}日 · {weekLabel}
                </span>
              </span>
              {holiday && (
                <span
                  className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full text-[9.5px] font-bold shrink-0"
                  style={{ background: '#FEF3C7', color: '#B45309' }}
                >
                  <PartyPopper size={9} />
                  {holiday.shortName}
                </span>
              )}
            </div>

            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={() => {
                  hapticLight();
                  setFontDrawerOpen((v) => !v);
                }}
                className="px-2 py-1 rounded-xl text-[10px] font-bold inline-flex items-center gap-1 cursor-pointer active:scale-95 shrink-0 transition-colors"
                style={{
                  background: fontDrawerOpen ? paperMeta.accent : 'rgba(255,255,255,0.86)',
                  color: fontDrawerOpen ? '#FFFFFF' : paperMeta.accent,
                  border: `1px solid ${paperMeta.border}66`,
                }}
              >
                <Pencil size={10} />
                <span>{fontMeta.shortLabel}</span>
              </button>

              <button
                type="button"
                onClick={handleInsertTodaySummary}
                className="px-2 py-1 rounded-xl text-[10px] font-bold inline-flex items-center gap-1 cursor-pointer active:scale-95 shrink-0"
                style={{
                  background: 'rgba(255,255,255,0.86)',
                  color: paperMeta.accent,
                  border: `1px solid ${paperMeta.border}66`,
                }}
              >
                <Sparkles size={10.5} />
                摘要
              </button>
            </div>
          </div>

          {/* 可展开：自定义正文字体选择器（默认铅笔手写体，支持 5 款离线手写/标准字体即时预览切换） */}
          {fontDrawerOpen && (
            <div
              className="motion-expand p-2 rounded-2xl space-y-1.5"
              style={{
                background: 'rgba(255, 253, 248, 0.90)',
                border: `1px solid ${paperMeta.border}55`,
              }}
            >
              <div className="flex items-center justify-between px-0.5">
                <span className="text-[10px] font-bold" style={{ color: '#6E5A46' }}>
                  ✏️ 选择正文字体（书写台、翻页书册与彩印/PDF 同步生效）
                </span>
              </div>
              <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
                {DIARY_FONT_CATALOG.map((f) => {
                  const active = fontStyle === f.id;
                  return (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => handleSelectFont(f.id)}
                      className="shrink-0 px-2.5 py-1.5 rounded-xl text-left cursor-pointer transition-all active:scale-95"
                      style={{
                        background: active ? `${paperMeta.accent}1A` : '#FFFFFF',
                        border: `1.5px solid ${active ? paperMeta.accent : 'rgba(180,160,136,0.3)'}`,
                      }}
                    >
                      <div
                        className="text-[12px] font-bold leading-tight whitespace-nowrap"
                        style={{
                          fontFamily: f.fontFamily,
                          color: active ? paperMeta.accent : f.titleColor,
                          letterSpacing: f.letterSpacing,
                        }}
                      >
                        {f.shortLabel}
                      </div>
                      <div
                        className="text-[9.5px] mt-0.5 whitespace-nowrap"
                        style={{
                          fontFamily: f.fontFamily,
                          color: '#8C7A68',
                        }}
                      >
                        {f.sample}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* 12 种原创手绘小团子心情条（切换心情时实时微调当前天气画纸的氛围光色与角落涂鸦） */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2 px-0.5">
              <span className="text-[10px] font-bold truncate" style={{ color: '#745E48' }}>
                {customPaperLocked ? '自选纸' : '天气纸'}：{paperMeta.label} · 纸面小彩蛋：
                <span style={{ color: moodMeta.color }}>{moodMeta.atmosphereHint}</span>
              </span>
              {customPaperLocked && (
                <button
                  type="button"
                  onClick={handleRestoreWeatherPaper}
                  className="text-[9.5px] font-bold inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full cursor-pointer shrink-0"
                  style={{
                    background: 'rgba(255,255,255,0.84)',
                    color: paperMeta.accent,
                    border: `1px solid ${paperMeta.border}66`,
                  }}
                >
                  <RotateCcw size={9} />
                  随天气
                </button>
              )}
            </div>

            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
              {DIARY_MOOD_CATALOG.map((m) => {
                const active = mood === m.id;
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => handleSelectMood(m.id)}
                    className="pl-1.5 pr-2.5 py-1 rounded-full text-[10.5px] font-bold inline-flex items-center gap-1 shrink-0 cursor-pointer transition-all active:scale-95"
                    style={{
                      background: active ? `${m.color}20` : 'rgba(255,255,255,0.78)',
                      color: active ? m.color : '#6F5B48',
                      border: `1.5px solid ${active ? m.color : 'rgba(180,160,136,0.34)'}`,
                      boxShadow: active ? `0 2px 8px ${m.color}26` : 'none',
                    }}
                  >
                    <HandDrawnMoodIcon mood={m.id} size={20} />
                    <span>{m.shortLabel}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* 手绘标题输入框（同步所选铅笔手写体 / 自定义字体） */}
          <input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            onInput={(e) => setTitle(e.currentTarget.value)}
            placeholder="给今天这一页绘本起个小标题..."
            className="w-full px-1 py-1.5 text-[16px] font-bold outline-none bg-transparent"
            style={{
              fontFamily: fontMeta.fontFamily,
              color: fontMeta.titleColor,
              letterSpacing: fontMeta.letterSpacing,
              textShadow: fontMeta.isPencil ? '0.35px 0.35px 0 rgba(72, 66, 60, 0.18)' : 'none',
              borderBottom: `1.5px dotted ${paperMeta.border}`,
            }}
          />

          {/* 水彩信纸正文区（默认 2B 石墨铅笔手写体 + 右下角心情专属吉卜力手绘插画彩蛋！） */}
          <div className="relative">
            <textarea
              rows={5}
              value={content}
              onChange={(e) => setContent(e.target.value)}
              onInput={(e) => setContent(e.currentTarget.value)}
              placeholder={`在「${paperMeta.label}」画纸上，用${fontMeta.shortLabel}写下今天的小故事...`}
              className="w-full px-1 py-1 pr-14 leading-[1.9] outline-none resize-none bg-transparent relative z-10"
              style={{
                fontFamily: fontMeta.fontFamily,
                fontSize: fontMeta.isPencil ? '15px' : '13.5px',
                color: fontMeta.inkColor,
                letterSpacing: fontMeta.letterSpacing,
                textShadow: fontMeta.isPencil ? '0.3px 0.3px 0 rgba(72, 66, 60, 0.16)' : 'none',
                backgroundImage:
                  'repeating-linear-gradient(to bottom, transparent 0px, transparent 27px, rgba(145, 120, 95, 0.16) 28px)',
              }}
            />
            <div className="absolute bottom-1 right-0.5 pointer-events-none z-0">
              <MoodCornerSticker mood={mood} />
            </div>
          </div>

          {/* 100% 无裁切拍立得贴纸照片墙（所见即所得，支持手写配文与删除） */}
          {images.length > 0 && (
            <DiaryPhotoCollage
              images={images}
              tapeColor={paperMeta.tapeColor}
              captionFontFamily={fontMeta.fontFamily}
              editableCaption
              onChangeCaption={(id, nextCaption) =>
                setImages((prev) =>
                  prev.map((p) => (p.id === id ? { ...p, caption: nextCaption } : p))
                )
              }
              onRemove={(id) => setImages((prev) => prev.filter((p) => p.id !== id))}
            />
          )}

          {/* 主题标签工具行（默认单行精选 + 「主题库 ▾」展开按钮 + 插图按钮） */}
          <div className="space-y-2 pt-1">
            <div className="flex items-center justify-between gap-1.5">
              <div className="flex items-center gap-1 overflow-x-auto no-scrollbar flex-1 py-0.5">
                {quickPreviewTags.map((tag) => {
                  const active = tags.includes(tag);
                  return (
                    <button
                      key={tag}
                      type="button"
                      onClick={() => toggleTag(tag)}
                      className="px-2 py-0.5 rounded-full text-[10px] font-semibold shrink-0 cursor-pointer transition-all active:scale-95"
                      style={{
                        background: active ? `${paperMeta.accent}24` : 'rgba(255,255,255,0.78)',
                        color: active ? paperMeta.accent : '#84725F',
                        border: `1px solid ${active ? paperMeta.border : 'rgba(180,160,136,0.32)'}`,
                      }}
                    >
                      #{tag}
                    </button>
                  );
                })}
              </div>

              <button
                type="button"
                onClick={() => {
                  hapticLight();
                  setTagDrawerOpen((v) => !v);
                }}
                className="px-2 py-1.5 rounded-xl text-[10px] font-bold inline-flex items-center gap-0.5 cursor-pointer shrink-0 active:scale-95 transition-colors"
                style={{
                  background: tagDrawerOpen ? paperMeta.accent : 'rgba(255,255,255,0.9)',
                  color: tagDrawerOpen ? '#FFFFFF' : paperMeta.accent,
                  border: `1px solid ${paperMeta.border}88`,
                }}
              >
                <Hash size={11} />
                <span>主题</span>
                {tagDrawerOpen ? <ChevronUp size={11} /> : <ChevronDown size={11} />}
              </button>

              <button
                type="button"
                disabled={uploadingImg || images.length >= 4}
                onClick={() => fileInputRef.current?.click()}
                className="px-2.5 py-1.5 rounded-xl text-[10.5px] font-bold inline-flex items-center gap-1 cursor-pointer shrink-0 active:scale-95 transition-transform disabled:opacity-45"
                style={{
                  background: 'rgba(255,255,255,0.9)',
                  color: '#6E5233',
                  border: `1px solid ${paperMeta.border}88`,
                }}
              >
                {uploadingImg ? (
                  <Loader2 size={12} className="animate-spin" />
                ) : (
                  <ImagePlus size={12} />
                )}
                <span>插图({images.length}/4)</span>
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                multiple
                className="hidden"
                onChange={handlePickPhotos}
              />
            </div>

            {/* 展开态：顶部直接输入自定义主题并加入主题库 + 下方 4 大场景 38+ 推荐主题库 */}
            {tagDrawerOpen && (
              <div
                className="motion-expand rounded-2xl p-2.5 space-y-2.5"
                style={{
                  background: 'rgba(255, 253, 248, 0.94)',
                  border: `1px solid ${paperMeta.border}66`,
                }}
              >
                {/* 顶部直接输入栏：输入后一键加入个人主题库并选用 */}
                <div className="flex items-center gap-1.5">
                  <div
                    className="flex-1 flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl"
                    style={{
                      background: '#FFFFFF',
                      border: `1px solid ${paperMeta.border}77`,
                    }}
                  >
                    <Hash size={12} style={{ color: paperMeta.accent }} />
                    <input
                      value={customTagInput}
                      onChange={(e) => setCustomTagInput(e.target.value)}
                      onInput={(e) => setCustomTagInput(e.currentTarget.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          handleSubmitCustomTag();
                        }
                      }}
                      maxLength={14}
                      placeholder="输入新主题（自动存入主题库）或筛选..."
                      className="flex-1 text-[11px] outline-none bg-transparent min-w-0"
                      style={{ color: '#3A2E24' }}
                    />
                    {customTagInput && (
                      <button
                        type="button"
                        onClick={() => setCustomTagInput('')}
                        className="p-0.5 cursor-pointer"
                        style={{ color: '#9C856C' }}
                        aria-label="清空输入"
                      >
                        <X size={11} />
                      </button>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={handleSubmitCustomTag}
                    className="px-2.5 py-1.5 rounded-xl text-[10.5px] font-bold inline-flex items-center gap-0.5 cursor-pointer active:scale-95 shrink-0"
                    style={{
                      background: paperMeta.accent,
                      color: '#FFFFFF',
                    }}
                  >
                    <Plus size={12} />
                    <span>加入</span>
                  </button>
                </div>

                {/* 下方推荐区：我的自定义主题 + 4 大分类丰富推荐 */}
                <div className="space-y-2 max-h-[188px] overflow-y-auto pr-0.5">
                  {customDiaryTags.length > 0 && (
                    <div className="space-y-1">
                      <div className="text-[9.5px] font-bold" style={{ color: paperMeta.accent }}>
                        我的主题库 ({customDiaryTags.length})
                      </div>
                      <div className="flex items-center gap-1.5 flex-wrap">
                        {customDiaryTags
                          .filter((t) => !tagFilterKw || t.toLowerCase().includes(tagFilterKw))
                          .map((tag) => {
                            const active = tags.includes(tag);
                            return (
                              <span
                                key={`custom_${tag}`}
                                className="inline-flex items-center rounded-full overflow-hidden"
                                style={{
                                  background: active ? `${paperMeta.accent}22` : '#FFFFFF',
                                  border: `1px solid ${active ? paperMeta.accent : 'rgba(180,160,136,0.38)'}`,
                                }}
                              >
                                <button
                                  type="button"
                                  onClick={() => toggleTag(tag)}
                                  className="pl-2 pr-1.5 py-0.5 text-[10px] font-semibold cursor-pointer"
                                  style={{ color: active ? paperMeta.accent : '#6B5846' }}
                                >
                                  #{tag}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    hapticLight();
                                    onRemoveCustomTag?.(tag);
                                    setTags((prev) => prev.filter((x) => x !== tag));
                                  }}
                                  className="pr-1.5 pl-0.5 py-0.5 cursor-pointer opacity-60 hover:opacity-100"
                                  style={{ color: '#9C8266' }}
                                  aria-label={`从主题库移除 ${tag}`}
                                >
                                  <X size={9.5} />
                                </button>
                              </span>
                            );
                          })}
                      </div>
                    </div>
                  )}

                  {DIARY_TAG_GROUPS.map((group) => {
                    const matched = group.tags.filter(
                      (t) => !tagFilterKw || t.toLowerCase().includes(tagFilterKw)
                    );
                    if (matched.length === 0) return null;
                    return (
                      <div key={group.id} className="space-y-1">
                        <div className="text-[9.5px] font-bold" style={{ color: '#968068' }}>
                          {group.label}
                        </div>
                        <div className="flex items-center gap-1.5 flex-wrap">
                          {matched.map((tag) => {
                            const active = tags.includes(tag);
                            return (
                              <button
                                key={tag}
                                type="button"
                                onClick={() => toggleTag(tag)}
                                className="px-2 py-0.5 rounded-full text-[10px] font-semibold cursor-pointer transition-all active:scale-95"
                                style={{
                                  background: active ? `${paperMeta.accent}22` : '#FFFFFF',
                                  color: active ? paperMeta.accent : '#7A6855',
                                  border: `1px solid ${active ? paperMeta.border : 'rgba(180,160,136,0.32)'}`,
                                }}
                              >
                                #{tag}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          {/* 底部主动作：存入时光记本（带飞纸入盒动画！） + 彩印本页 */}
          <div className="flex items-center gap-2 pt-1.5">
            <button
              type="button"
              disabled={printingNow}
              onClick={handleQuickPrintDraft}
              className="px-3 py-2.5 rounded-2xl text-xs font-bold inline-flex items-center gap-1 cursor-pointer active:scale-95 transition-transform shrink-0 disabled:opacity-50"
              style={{
                background: 'rgba(255, 253, 248, 0.92)',
                color: '#8B5E34',
                border: '1px solid #DFCCA8',
              }}
            >
              {printingNow ? <Loader2 size={13} className="animate-spin" /> : <Printer size={13} />}
              <span>彩印</span>
            </button>

            <button
              type="button"
              onClick={handleStoreIntoTimeBox}
              className="flex-1 py-2.5 px-4 rounded-2xl text-xs font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer active:scale-[0.98] transition-transform shadow-md"
              style={{
                background: `linear-gradient(135deg, ${paperMeta.accent}, ${paperMeta.border})`,
                color: '#FFFFFF',
                boxShadow: `0 8px 20px ${paperMeta.accent}44`,
              }}
            >
              <Send size={13} />
              <span>{existing ? '更新并存入时光记本' : '写完了 · 存入时光记本'}</span>
            </button>
          </div>
        </div>
      </div>

      {/* ===================== 存入时光记本：折纸飞入卡通时光盒动效遮罩 ===================== */}
      {storingAnim &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            className="fixed inset-0 z-[90] flex flex-col items-center justify-center pointer-events-none px-6"
            style={{ background: 'rgba(32, 24, 18, 0.34)' }}
          >
            <div
              className="w-44 h-56 rounded-2xl p-3 flex flex-col justify-between diary-paper-fly shadow-2xl relative z-20"
              style={{
                backgroundImage: `url("${paperMeta.paperUrl}")`,
                backgroundSize: 'cover',
                border: `2px solid ${paperMeta.border}`,
              }}
            >
              <div
                className="rounded-xl p-2 text-[10px] font-bold flex items-center gap-1"
                style={{ background: 'rgba(255,253,248,0.88)', color: paperMeta.accent }}
              >
                <HandDrawnMoodIcon mood={mood} size={15} className="shrink-0" />
                <span className="truncate">{title.trim() || `${selectedDate} 日记`}</span>
              </div>
              <div className="space-y-1.5 px-1">
                <div className="h-1.5 rounded-full bg-amber-900/20 w-4/5" />
                <div className="h-1.5 rounded-full bg-amber-900/15 w-full" />
                <div className="h-1.5 rounded-full bg-amber-900/15 w-3/4" />
              </div>
              <div className="text-[9px] text-right font-bold text-amber-800/70">✦ 时光记本</div>
            </div>

            <div className="relative -mt-6 flex flex-col items-center diary-timebox-pop">
              <div className="absolute -top-6 flex items-center gap-4 diary-sparkle-pop text-amber-300 text-lg">
                <span>✦</span>
                <span>✨</span>
                <span>✦</span>
              </div>

              <svg width="136" height="96" viewBox="0 0 136 96" fill="none">
                <g className="diary-timebox-lid">
                  <rect
                    x="14"
                    y="14"
                    width="108"
                    height="22"
                    rx="8"
                    fill="#D99B52"
                    stroke="#8B5A2B"
                    strokeWidth="2.6"
                  />
                  <rect x="58" y="14" width="20" height="22" fill="#FDE68A" />
                </g>
                <rect
                  x="20"
                  y="34"
                  width="96"
                  height="52"
                  rx="12"
                  fill="#F5D0A1"
                  stroke="#8B5A2B"
                  strokeWidth="2.6"
                />
                <rect x="59" y="34" width="18" height="52" fill="#FDE68A" />
                <circle
                  cx="68"
                  cy="56"
                  r="9"
                  fill="#FFFBEB"
                  stroke="#B45309"
                  strokeWidth="2.4"
                />
                <circle cx="68" cy="56" r="3" fill="#D97706" />
              </svg>

              <div
                className="mt-2 px-4 py-1.5 rounded-full text-xs font-extrabold shadow-lg"
                style={{
                  background: '#FFFDF7',
                  color: '#8B5A2B',
                  border: '1.5px solid #FCD34D',
                }}
              >
                ✨ 已存入时光记本
              </div>
            </div>
          </div>,
          document.body
        )}

      {/* 精装 3D 翻页书册弹窗（封面 → 章节目录搜索 → 图文正文） */}
      <DiaryBookModal
        open={bookOpen}
        entries={allEntries}
        chapters={diaryChapters}
        initialDateKey={selectedDate}
        onClose={() => setBookOpen(false)}
        onEditEntry={(dk) => onSelectDate(dk)}
        onDeleteEntry={onDeleteDiaryEntry}
        onUpdateChapters={onUpdateChapters}
        onNotify={onNotify}
      />

      <DiaryPrintOptionsModal
        open={printOptionsOpen}
        defaultScope="single"
        canChooseScope={allEntries.length > 0}
        singleLabel="仅当前这一篇"
        totalEntriesCount={Math.max(1, allEntries.length)}
        busy={printingNow}
        onClose={() => setPrintOptionsOpen(false)}
        onConfirm={handleConfirmDraftPrint}
      />

      <DatePickerModal
        open={pickerOpen}
        title="选择写日记的日期"
        selectedDate={selectedDate}
        transactions={transactions}
        aiReviews={aiReviews}
        dailyNotes={dailyNotes}
        schedules={schedules}
        currencySymbol={currencySymbol}
        dailyBudget={dailyBudget}
        onSelect={onSelectDate}
        onClose={() => setPickerOpen(false)}
      />
    </div>
  );
};
