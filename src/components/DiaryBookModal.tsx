import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  ArrowDownUp,
  Bookmark,
  BookOpen,
  Check,
  ChevronLeft,
  ChevronRight,
  Download,
  Edit3,
  FolderPlus,
  Image as ImageIcon,
  List,
  Loader2,
  PartyPopper,
  Printer,
  Search,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { DiaryChapter, DiaryEntry, DiaryPaperId, DiaryPhoto, DiaryWeather } from '../types/ledger';
import { getHolidayInfo } from '../data/holidays';
import {
  ALL_PAPER_IDS,
  DIARY_COVER_URL,
  DIARY_PAPER_META,
  exportDiaryPageImage,
  getMoodMeta,
  printDiaryPagesColor,
  resolveDiaryFontMeta,
  resolvePaperMeta,
  WEATHER_PAPER_META,
} from '../services/diaryPrintService';
import {
  HandDrawnMoodIcon,
  HandDrawnWeatherIcon,
  MoodCornerSticker,
  MoodTopCharm,
  MoodWashiTape,
} from './DiaryHandDrawnIcons';
import { hapticLight, hapticMedium } from '../services/haptics';
import { SafeDeleteModal } from './SafeDeleteModal';
import { DiaryPrintOptionsModal, DiaryPrintSelection } from './DiaryPrintOptionsModal';

interface DiaryBookModalProps {
  open: boolean;
  entries: DiaryEntry[];
  chapters?: DiaryChapter[];
  initialDateKey?: string | null;
  onClose: () => void;
  onEditEntry: (dateKey: string) => void;
  onDeleteEntry: (dateKey: string) => void;
  onUpdateChapters?: (chapters: DiaryChapter[]) => void;
  onNotify: (msg: string) => void;
}

const CHAPTER_COLORS = ['#C2671E', '#DE4E86', '#0E8F7F', '#4F46E5', '#8B5CF6', '#D97706'];

const WEEK_CN = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];

function getWeekStr(dateKey: string): string {
  const d = new Date(`${dateKey}T12:00:00`);
  if (Number.isNaN(d.getTime())) return '';
  return WEEK_CN[d.getDay()] || '';
}

/**
 * 黄金比例自适应拍立得照片拼贴（100% 完整无裁切显示整张照片，兼顾横图/竖图/方图！）
 * 支持底部留白「一句话手写风配文」（书写台可实时输入，书册/灯箱优雅展示）
 */
export const DiaryPhotoCollage: React.FC<{
  images: DiaryPhoto[];
  tapeColor: string;
  captionFontFamily?: string;
  editableCaption?: boolean;
  onChangeCaption?: (id: string, caption: string) => void;
  onPreview?: (photo: DiaryPhoto) => void;
  onRemove?: (id: string) => void;
}> = ({
  images,
  tapeColor,
  captionFontFamily = '"TimeBookPencil", "KaiTi", "STKaiti", serif',
  editableCaption = false,
  onChangeCaption,
  onPreview,
  onRemove,
}) => {
  const count = images.length;
  if (count === 0) return null;

  const renderCard = (photo: DiaryPhoto, idx: number, imgBoxClass: string, maxWClass = '') => {
    const deg = count === 1 ? -0.9 : idx % 2 === 0 ? -1.1 : 1.1;
    const hasCaption = Boolean(photo.caption?.trim());
    return (
      <div
        key={photo.id}
        className={`p-1.5 ${editableCaption || hasCaption ? 'pb-2' : 'pb-3'} rounded-xl bg-white shadow-md relative transition-transform ${maxWClass}`}
        style={{ transform: `rotate(${deg}deg)` }}
      >
        <div
          className="absolute -top-1.5 left-1/2 -translate-x-1/2 w-10 h-2.5 rounded-sm pointer-events-none z-10"
          style={{ background: tapeColor }}
        />
        <button
          type="button"
          onClick={() => onPreview?.(photo)}
          className={`w-full flex items-center justify-center overflow-hidden rounded-lg cursor-pointer active:scale-[0.98] transition-transform ${imgBoxClass}`}
          style={{ background: '#FAF6EE' }}
        >
          <img
            src={photo.dataUrl}
            alt={photo.caption?.trim() || '日记插图'}
            className="w-full h-full object-contain block"
          />
        </button>

        {/* 拍立得白色底边：可编辑或展示手写风一句话配文 */}
        {editableCaption && onChangeCaption ? (
          <input
            type="text"
            maxLength={18}
            value={photo.caption || ''}
            onChange={(e) => onChangeCaption(photo.id, e.target.value)}
            onInput={(e) => onChangeCaption(photo.id, e.currentTarget.value)}
            onClick={(e) => e.stopPropagation()}
            placeholder="写一句拍立得配文…"
            className="w-full mt-1.5 px-1 py-0.5 text-center text-[11px] outline-none bg-transparent"
            style={{
              color: '#64503D',
              fontFamily: captionFontFamily,
              borderBottom: '1px dashed rgba(176, 152, 122, 0.35)',
            }}
          />
        ) : hasCaption ? (
          <div
            className="mt-1.5 px-1 text-center text-[11px] truncate"
            style={{
              color: '#64503D',
              fontFamily: captionFontFamily,
            }}
          >
            {photo.caption?.trim()}
          </div>
        ) : null}

        {onRemove && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onRemove(photo.id);
            }}
            className="absolute top-2.5 right-2.5 w-6 h-6 rounded-full flex items-center justify-center cursor-pointer z-10"
            style={{ background: 'rgba(28, 22, 18, 0.65)', color: '#FFFFFF' }}
            aria-label="删除照片"
          >
            <X size={12} />
          </button>
        )}
      </div>
    );
  };

  if (count === 1) {
    return (
      <div className="pt-1 flex justify-center">
        {renderCard(images[0], 0, 'max-h-[260px] min-h-[120px]', 'w-[86%]')}
      </div>
    );
  }

  if (count === 2) {
    return (
      <div className="grid grid-cols-2 gap-2.5 pt-1">
        {renderCard(images[0], 0, 'h-[148px]')}
        {renderCard(images[1], 1, 'h-[148px]')}
      </div>
    );
  }

  if (count === 3) {
    return (
      <div className="space-y-2.5 pt-1">
        <div className="flex justify-center">
          {renderCard(images[0], 0, 'max-h-[188px] min-h-[110px]', 'w-[90%]')}
        </div>
        <div className="grid grid-cols-2 gap-2.5">
          {renderCard(images[1], 1, 'h-[136px]')}
          {renderCard(images[2], 2, 'h-[136px]')}
        </div>
      </div>
    );
  }

  return (
    <div className="grid grid-cols-2 gap-2.5 pt-1">
      {images.slice(0, 4).map((photo, idx) => renderCard(photo, idx, 'h-[136px]'))}
    </div>
  );
};

export const DiaryBookModal: React.FC<DiaryBookModalProps> = ({
  open,
  entries,
  chapters = [],
  onClose,
  onEditEntry,
  onDeleteEntry,
  onUpdateChapters,
  onNotify,
}) => {
  // 默认按时间正序排好（第1页是最早一篇，按成长时间一页一页向后翻），也支持一键切倒序
  const [sortAsc, setSortAsc] = useState(true);

  const chronoEntries = useMemo(
    () =>
      [...entries].sort((a, b) =>
        sortAsc ? a.dateKey.localeCompare(b.dateKey) : b.dateKey.localeCompare(a.dateKey)
      ),
    [entries, sortAsc]
  );

  // 若用户编排了自定义章节，则全书页码顺序也按「章节顺序（章内按时间顺序）→ 未分卷散页」编排，翻书与目录 100% 同步！
  const { sortedEntries, tocSections } = useMemo(() => {
    const entryMap = new Map(chronoEntries.map((e) => [e.dateKey, e]));
    const assigned = new Set<string>();
    const ordered: DiaryEntry[] = [];
    const sections: Array<{
      chapter: DiaryChapter | null;
      items: Array<{ entry: DiaryEntry; bookPage: number; targetPageIdx: number }>;
    }> = [];

    for (const ch of chapters) {
      const chEntries = (ch.entryDateKeys || [])
        .map((dk) => entryMap.get(dk))
        .filter((e): e is DiaryEntry => Boolean(e))
        .sort((a, b) =>
          sortAsc ? a.dateKey.localeCompare(b.dateKey) : b.dateKey.localeCompare(a.dateKey)
        );
      const secItems: Array<{ entry: DiaryEntry; bookPage: number; targetPageIdx: number }> = [];
      for (const e of chEntries) {
        if (assigned.has(e.dateKey)) continue;
        assigned.add(e.dateKey);
        ordered.push(e);
        const bookPage = ordered.length;
        secItems.push({ entry: e, bookPage, targetPageIdx: bookPage + 1 });
      }
      sections.push({ chapter: ch, items: secItems });
    }

    const unassignedItems: Array<{ entry: DiaryEntry; bookPage: number; targetPageIdx: number }> = [];
    for (const e of chronoEntries) {
      if (assigned.has(e.dateKey)) continue;
      ordered.push(e);
      const bookPage = ordered.length;
      unassignedItems.push({ entry: e, bookPage, targetPageIdx: bookPage + 1 });
    }
    if (unassignedItems.length > 0 || sections.length === 0) {
      sections.push({ chapter: null, items: unassignedItems });
    }
    return { sortedEntries: ordered, tocSections: sections };
  }, [chronoEntries, chapters, sortAsc]);

  // 章节新建/编排抽屉状态
  const [chapterEditorOpen, setChapterEditorOpen] = useState(false);
  const [editingChapterId, setEditingChapterId] = useState<string | null>(null);
  const [chapterTitleInput, setChapterTitleInput] = useState('');
  const [chapterColorInput, setChapterColorInput] = useState(CHAPTER_COLORS[0]);
  const [chapterPickedKeys, setChapterPickedKeys] = useState<string[]>([]);
  const [pendingDeleteChapter, setPendingDeleteChapter] = useState<DiaryChapter | null>(null);

  /**
   * 真正实体精装书三层结构：
   * - pageIdx = 0 : 精装手绘绘本封面页（一打开就是完整书册封面！）
   * - pageIdx = 1 : 书册目录页（封面往后翻第 1 页即目录，最顶部带搜索框！）
   * - pageIdx = 2 .. N+1 : 第 (pageIdx - 1) 篇水彩手绘正文页！
   */
  const [pageIdx, setPageIdx] = useState(0);
  const [turnDir, setTurnDir] = useState<'next' | 'prev' | 'none'>('none');
  const [turnNonce, setTurnNonce] = useState(0);

  // 目录顶部搜索与特色纸张/天气筛选
  const [searchText, setSearchText] = useState('');
  const [paperFilter, setPaperFilter] = useState<'all' | DiaryPaperId>('all');

  const [busyAction, setBusyAction] = useState<'print' | 'save' | 'printAll' | null>(null);
  const [printModalOpen, setPrintModalOpen] = useState(false);
  const [printDefaultScope, setPrintDefaultScope] = useState<'single' | 'all'>('all');
  const [previewPhoto, setPreviewPhoto] = useState<DiaryPhoto | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const swipeStartXRef = useRef<number | null>(null);
  const swipeStartYRef = useRef<number | null>(null);

  // 每次打开「我的日记」：先展示精装实体封面页 (pageIdx = 0)
  useEffect(() => {
    if (open) {
      setPageIdx(0);
      setTurnDir('none');
      setSearchText('');
      setPaperFilter('all');
      setConfirmDelete(false);
      setChapterEditorOpen(false);
      setPendingDeleteChapter(null);
      setPreviewPhoto(null);
    }
  }, [open]);

  const openNewChapterEditor = () => {
    hapticLight();
    setEditingChapterId(null);
    setChapterTitleInput(`第${chapters.length + 1}章 · `);
    setChapterColorInput(CHAPTER_COLORS[chapters.length % CHAPTER_COLORS.length]);
    setChapterPickedKeys([]);
    setChapterEditorOpen(true);
  };

  const openEditChapter = (ch: DiaryChapter) => {
    hapticLight();
    setEditingChapterId(ch.id);
    setChapterTitleInput(ch.title);
    setChapterColorInput(ch.color || CHAPTER_COLORS[0]);
    setChapterPickedKeys([...(ch.entryDateKeys || [])]);
    setChapterEditorOpen(true);
  };

  const handleSaveChapter = () => {
    const cleanTitle = chapterTitleInput.trim();
    if (!cleanTitle) {
      onNotify('先给这个章节起个名字吧');
      return;
    }
    const pickedSet = new Set(chapterPickedKeys);
    // 将已被选入本章节的日记从其他章节移除，保持归属唯一清爽
    const cleanedOthers = chapters
      .filter((c) => c.id !== editingChapterId)
      .map((c) => ({
        ...c,
        entryDateKeys: (c.entryDateKeys || []).filter((dk) => !pickedSet.has(dk)),
      }));

    let nextChapters: DiaryChapter[];
    if (editingChapterId) {
      nextChapters = chapters.map((c) =>
        c.id === editingChapterId
          ? { ...c, title: cleanTitle, color: chapterColorInput, entryDateKeys: chapterPickedKeys }
          : { ...c, entryDateKeys: (c.entryDateKeys || []).filter((dk) => !pickedSet.has(dk)) }
      );
    } else {
      const created: DiaryChapter = {
        id: `chap_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
        title: cleanTitle,
        color: chapterColorInput,
        entryDateKeys: chapterPickedKeys,
        createdAt: Date.now(),
      };
      nextChapters = [...cleanedOthers, created];
    }
    onUpdateChapters?.(nextChapters);
    setChapterEditorOpen(false);
    onNotify(editingChapterId ? `已更新章节「${cleanTitle}」` : `已创建章节「${cleanTitle}」`);
  };

  const handleDeleteChapterConfirmed = (ch: DiaryChapter) => {
    onUpdateChapters?.(chapters.filter((c) => c.id !== ch.id));
    onNotify(`已解散章节「${ch.title}」（里面的日记均完整保留）`);
  };

  const maxPageIdx = sortedEntries.length + 1; // 0=封面, 1=目录, 2..N+1=正文
  useEffect(() => {
    if (pageIdx > maxPageIdx) {
      setPageIdx(Math.max(1, maxPageIdx));
    }
  }, [maxPageIdx, pageIdx]);

  const filteredToc = useMemo(() => {
    const kw = searchText.trim().toLowerCase();
    return sortedEntries
      .map((entry, idx) => ({ entry, bookPage: idx + 1, targetPageIdx: idx + 2 }))
      .filter(({ entry }) => {
        const effPaper = entry.paperStyle || entry.weather;
        if (paperFilter !== 'all' && effPaper !== paperFilter && entry.weather !== paperFilter) {
          return false;
        }
        if (!kw) return true;
        const pMeta = resolvePaperMeta(entry.paperStyle, entry.weather);
        const wMeta = WEATHER_PAPER_META[entry.weather];
        const hay = [
          entry.dateKey,
          entry.title,
          entry.content,
          ...(entry.tags || []),
          getHolidayInfo(entry.dateKey)?.fullName || '',
          wMeta?.label || '',
          pMeta.label,
        ]
          .join(' ')
          .toLowerCase();
        return hay.includes(kw);
      });
  }, [sortedEntries, searchText, paperFilter]);

  if (!open || typeof document === 'undefined') return null;

  const totalEntries = sortedEntries.length;
  const activeEntry = pageIdx >= 2 ? sortedEntries[pageIdx - 2] : null;
  const activeBookPageNum = pageIdx >= 2 ? pageIdx - 1 : 0;

  const goToPage = (target: number) => {
    const clamped = Math.max(0, Math.min(maxPageIdx, target));
    if (clamped === pageIdx) return;
    hapticLight();
    setConfirmDelete(false);
    setTurnDir(clamped > pageIdx ? 'next' : 'prev');
    setPageIdx(clamped);
    setTurnNonce((n) => n + 1);
  };

  const handleTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    if (e.touches.length !== 1) return;
    swipeStartXRef.current = e.touches[0].clientX;
    swipeStartYRef.current = e.touches[0].clientY;
  };

  const handleTouchEnd = (e: React.TouchEvent<HTMLDivElement>) => {
    if (swipeStartXRef.current === null || swipeStartYRef.current === null) return;
    const dx = e.changedTouches[0].clientX - swipeStartXRef.current;
    const dy = e.changedTouches[0].clientY - swipeStartYRef.current;
    swipeStartXRef.current = null;
    swipeStartYRef.current = null;
    if (Math.abs(dx) < 52 || Math.abs(dx) < Math.abs(dy) * 1.25) return;
    if (dx < 0 && pageIdx < maxPageIdx) {
      goToPage(pageIdx + 1);
    } else if (dx > 0 && pageIdx > 0) {
      goToPage(pageIdx - 1);
    }
  };

  const handlePrintCurrent = () => {
    if (!activeEntry || busyAction) return;
    hapticLight();
    setPrintDefaultScope('single');
    setPrintModalOpen(true);
  };

  const handleSaveCurrentImage = async () => {
    if (!activeEntry || busyAction) return;
    hapticMedium();
    setBusyAction('save');
    try {
      const res = await exportDiaryPageImage(activeEntry, activeBookPageNum);
      if (res.saved) {
        const pageHint = res.count && res.count > 1 ? `共 ${res.count} 页` : '高清手绘页';
        onNotify(`${pageHint}已存至相册 (${res.path || 'Pictures/TimeBook'}) 🎨`);
      }
    } catch (err) {
      onNotify(err instanceof Error ? err.message : '保存画报失败');
    } finally {
      setBusyAction(null);
    }
  };

  const handlePrintWholeBook = () => {
    if (sortedEntries.length === 0 || busyAction) return;
    hapticLight();
    setPrintDefaultScope('all');
    setPrintModalOpen(true);
  };

  const handleConfirmPrint = async (selection: DiaryPrintSelection) => {
    if (busyAction) return;
    const targets =
      selection.scope === 'single' && activeEntry
        ? [activeEntry]
        : sortedEntries.slice(0, 20);
    if (targets.length === 0) return;

    hapticMedium();
    setBusyAction(selection.scope === 'all' ? 'printAll' : 'print');
    try {
      const jobName =
        selection.scope === 'single' && activeEntry
          ? `时光记本_${activeEntry.dateKey}_${selection.paperSize}`
          : `时光记本_手绘日记册_${selection.paperSize}`;
      const res = await printDiaryPagesColor(targets, jobName, {
        paperSize: selection.paperSize,
        includeCover: selection.includeCover,
        includeToc: selection.includeToc,
        bookTitle: '时光日记册',
      });
      setPrintModalOpen(false);
      onNotify(
        `已生成 ${res.totalPages} 页 ${selection.paperSize} 手绘彩印${selection.includeCover ? '（含封面）' : ''}${selection.includeToc ? '（含目录）' : ''} ✨`
      );
    } catch (err) {
      onNotify(err instanceof Error ? err.message : '彩印准备失败');
    } finally {
      setBusyAction(null);
    }
  };

  const turnAnimClass =
    turnDir === 'next'
      ? 'book-page-turn-next'
      : turnDir === 'prev'
      ? 'book-page-turn-prev'
      : 'motion-panel';

  return createPortal(
    <div
      className="fixed inset-0 z-[70] flex flex-col items-center justify-center p-3"
      style={{
        background: 'rgba(28, 22, 18, 0.76)',
        paddingTop: 'calc(var(--safe-top) + 12px)',
        paddingBottom: 'calc(var(--safe-bottom) + 12px)',
      }}
      onClick={onClose}
    >
      {/* 精装实体书册外框（含书脊立体阴影与右侧纸叠微边） */}
      <div
        className="w-full max-w-[440px] h-full max-h-[88vh] flex flex-col rounded-[26px] overflow-hidden relative shadow-2xl"
        style={{
          background: '#FBF7EF',
          border: '2px solid #D8C4A3',
          boxShadow:
            '0 24px 64px rgba(0,0,0,0.46), inset 10px 0 20px rgba(124, 92, 54, 0.16), 4px 4px 0 rgba(246, 238, 224, 0.72)',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* 左侧精装书脊装订线 */}
        <div
          className="absolute top-0 bottom-0 left-0 w-[12px] pointer-events-none z-20"
          style={{
            background:
              'linear-gradient(90deg, rgba(126, 90, 52, 0.42) 0%, rgba(196, 166, 128, 0.14) 68%, transparent 100%)',
          }}
        />

        {/* 书册顶部工具条（封面页极简轻透，目录/正文页提供完整快捷操作） */}
        <div
          className="px-4 py-2.5 flex items-center justify-between gap-2 shrink-0 z-10"
          style={{
            background: 'rgba(252, 248, 240, 0.95)',
            borderBottom: '1px dashed rgba(168, 139, 104, 0.36)',
          }}
        >
          <div className="flex items-center gap-2 min-w-0">
            {pageIdx >= 2 ? (
              <button
                type="button"
                onClick={() => goToPage(1)}
                className="px-2.5 py-1 rounded-xl text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer active:scale-95 transition-transform"
                style={{
                  background: '#F3EAD8',
                  color: '#7C5A34',
                  border: '1px solid #E2D1B5',
                }}
              >
                <List size={12} />
                目录
              </button>
            ) : pageIdx === 1 ? (
              <button
                type="button"
                onClick={() => goToPage(0)}
                className="px-2.5 py-1 rounded-xl text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer active:scale-95 transition-transform"
                style={{
                  background: '#F3EAD8',
                  color: '#7C5A34',
                  border: '1px solid #E2D1B5',
                }}
              >
                <BookOpen size={12} />
                封面
              </button>
            ) : (
              <div className="flex items-center gap-1.5 text-xs font-extrabold" style={{ color: '#5A4128' }}>
                <BookOpen size={15} style={{ color: '#B47B38' }} />
                <span>时光日记册</span>
              </div>
            )}
            <span className="text-[10.5px] font-semibold tabular-nums truncate" style={{ color: '#9A8268' }}>
              {pageIdx === 0
                ? '精装封面'
                : pageIdx === 1
                ? `目录 · 共 ${totalEntries} 篇`
                : `第 ${activeBookPageNum} / ${totalEntries} 页`}
            </span>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {(pageIdx === 0 || pageIdx === 1) && totalEntries > 0 && (
              <button
                type="button"
                disabled={busyAction !== null}
                onClick={handlePrintWholeBook}
                className="px-2.5 py-1 rounded-xl text-[10.5px] font-bold inline-flex items-center gap-1 cursor-pointer active:scale-95 transition-transform disabled:opacity-50"
                style={{
                  background: '#FEF3C7',
                  color: '#B45309',
                  border: '1px solid #FCD34D',
                }}
              >
                {busyAction === 'printAll' ? (
                  <Loader2 size={11} className="animate-spin" />
                ) : (
                  <Printer size={11} />
                )}
                彩印全册
              </button>
            )}

            {activeEntry && (
              <>
                <button
                  type="button"
                  disabled={busyAction !== null}
                  onClick={handleSaveCurrentImage}
                  className="px-2 py-1 rounded-xl text-[10.5px] font-bold inline-flex items-center gap-1 cursor-pointer active:scale-95 transition-transform disabled:opacity-50"
                  style={{
                    background: '#ECFDF5',
                    color: '#047857',
                    border: '1px solid #A7F3D0',
                  }}
                  title="保存高清手绘页到相册"
                >
                  {busyAction === 'save' ? (
                    <Loader2 size={11} className="animate-spin" />
                  ) : (
                    <Download size={11} />
                  )}
                  存图
                </button>
                <button
                  type="button"
                  disabled={busyAction !== null}
                  onClick={handlePrintCurrent}
                  className="px-2 py-1 rounded-xl text-[10.5px] font-bold inline-flex items-center gap-1 cursor-pointer active:scale-95 transition-transform disabled:opacity-50"
                  style={{
                    background: '#FEF3C7',
                    color: '#B45309',
                    border: '1px solid #FCD34D',
                  }}
                  title="调起系统彩印或导出 PDF"
                >
                  {busyAction === 'print' ? (
                    <Loader2 size={11} className="animate-spin" />
                  ) : (
                    <Printer size={11} />
                  )}
                  彩印
                </button>
              </>
            )}

            <button
              type="button"
              onClick={onClose}
              className="w-7 h-7 rounded-full flex items-center justify-center cursor-pointer active:scale-95 transition-transform"
              style={{ background: '#EFE6D5', color: '#6E553A' }}
              aria-label="合上日记本"
            >
              <X size={15} />
            </button>
          </div>
        </div>

        {/* 3D 物理方向翻页核心舞台（附纸页掠光折痕阴影层） */}
        <div
          className="book-stage-3d flex-1 min-h-0 overflow-hidden relative"
          onTouchStart={handleTouchStart}
          onTouchEnd={handleTouchEnd}
        >
          {turnDir !== 'none' && turnNonce > 0 && (
            <div
              key={`sweep_${turnNonce}`}
              className={turnDir === 'next' ? 'book-fold-sweep-next' : 'book-fold-sweep-prev'}
            />
          )}
          <div
            key={`page_${pageIdx}_${turnNonce}`}
            className={`w-full h-full overflow-y-auto ${turnAnimClass}`}
          >
            {pageIdx === 0 ? (
              /* ===================== 第 0 页：完整全幅「精装手绘绘本封面页（无重复按钮，完整露出治愈草地小屋）」 ===================== */
              <div
                role="button"
                tabIndex={0}
                onClick={() => goToPage(1)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') goToPage(1);
                }}
                className="w-full h-full min-h-[480px] relative flex flex-col justify-between px-6 pt-9 pb-14 cursor-pointer select-none"
                style={{
                  backgroundImage: `url("${DIARY_COVER_URL}")`,
                  backgroundSize: 'cover',
                  backgroundPosition: 'center',
                }}
              >
                {/* 上方柔和阳光留白处：精装烫金手账铭牌（精准单行无孤字折行，完美避开中央时光沙漏花环） */}
                <div className="flex flex-col items-center text-center">
                  <div
                    className="px-5 py-3 rounded-[20px] space-y-1 max-w-[88%]"
                    style={{
                      background: 'rgba(255, 252, 245, 0.85)',
                      border: '1.5px solid #D9B67C',
                      boxShadow: '0 8px 24px rgba(124, 88, 44, 0.12)',
                      backdropFilter: 'blur(4px)',
                    }}
                  >
                    <div
                      className="text-[9px] font-bold tracking-[0.2em] whitespace-nowrap"
                      style={{ color: '#B07B3C' }}
                    >
                      ✦ TIMEBOOK · MEMORY ✦
                    </div>
                    <h2
                      className="text-[22px] font-extrabold tracking-[0.18em] whitespace-nowrap"
                      style={{ color: '#4E351B' }}
                    >
                      时光日记册
                    </h2>
                    <div
                      className="text-[10.5px] font-medium whitespace-nowrap"
                      style={{ color: '#8A6B49' }}
                    >
                      把每一天的心情与烟火画成一页书
                    </div>
                  </div>
                </div>

                {/* 底部草地小屋上方：仅留一枚轻透精致的珍藏页数徽章，完整展示童话小木屋与花草 */}
                <div className="flex flex-col items-center">
                  <div
                    className="px-4 py-1.5 rounded-full text-[11px] font-bold tabular-nums shadow-sm inline-flex items-center gap-1.5"
                    style={{
                      background: 'rgba(255, 252, 245, 0.88)',
                      color: '#6E4C27',
                      border: '1px solid #DFC496',
                      backdropFilter: 'blur(3px)',
                    }}
                  >
                    <span>📖 已珍藏 {totalEntries} 页水彩记忆</span>
                  </div>
                </div>
              </div>
            ) : pageIdx === 1 ? (
              /* ===================== 第 1 页：独立「手绘目录页（最顶部即搜索框）」 ===================== */
              <div className="p-4 space-y-3 min-h-full flex flex-col">
                {/* 目录最上面：实时搜索框 */}
                <div className="space-y-2 shrink-0">
                  <div
                    className="flex items-center gap-2 px-3.5 py-2.5 rounded-2xl shadow-xs"
                    style={{
                      background: '#FFFDF9',
                      border: '1.5px solid #DFCCA8',
                    }}
                  >
                    <Search size={14} style={{ color: '#9C7E58' }} />
                    <input
                      value={searchText}
                      onChange={(e) => setSearchText(e.target.value)}
                      placeholder="搜索目录：日期、标题、正文、节日或特色纸..."
                      className="flex-1 text-xs outline-none bg-transparent"
                      style={{ color: '#3E2F20' }}
                    />
                    {searchText && (
                      <button
                        type="button"
                        onClick={() => setSearchText('')}
                        className="p-0.5 cursor-pointer"
                        style={{ color: '#9C8263' }}
                      >
                        <X size={13} />
                      </button>
                    )}
                  </div>

                  {/* 横向滑选：全部 + 12 款天气/主题画纸筛选 */}
                  <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
                    <button
                      type="button"
                      onClick={() => setPaperFilter('all')}
                      className="px-2.5 py-1 rounded-full text-[10.5px] font-bold shrink-0 cursor-pointer"
                      style={{
                        background: paperFilter === 'all' ? '#8B5E34' : '#F3EBDC',
                        color: paperFilter === 'all' ? '#FFFDF8' : '#7A6146',
                      }}
                    >
                      全部({totalEntries})
                    </button>
                    {ALL_PAPER_IDS.map((pid) => {
                      const p = DIARY_PAPER_META[pid];
                      const active = paperFilter === pid;
                      return (
                        <button
                          key={pid}
                          type="button"
                          onClick={() => setPaperFilter(active ? 'all' : pid)}
                          className="px-2.5 py-1 rounded-full text-[10.5px] font-semibold inline-flex items-center gap-1 shrink-0 cursor-pointer"
                          style={{
                            background: active ? `${p.accent}22` : '#F3EBDC',
                            color: active ? p.accent : '#7A6146',
                            border: `1px solid ${active ? p.border : 'transparent'}`,
                          }}
                        >
                          {p.group === 'weather' ? (
                            <HandDrawnWeatherIcon weather={p.id as DiaryWeather} size={13} />
                          ) : (
                            <span
                              className="w-2.5 h-2.5 rounded-full shrink-0"
                              style={{ background: p.border }}
                            />
                          )}
                          <span>{p.shortLabel}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* 书本目录标题装饰栏 + 时间顺序切换 + 自定义章节按钮 */}
                <div
                  className="flex items-center justify-between gap-2 px-1 pb-1.5 shrink-0"
                  style={{ borderBottom: '1px dashed rgba(168, 139, 104, 0.4)' }}
                >
                  <span className="text-[11px] font-extrabold tracking-wider truncate" style={{ color: '#7D5B36' }}>
                    CONTENTS · 目录
                  </span>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        hapticLight();
                        setSortAsc((v) => !v);
                      }}
                      className="px-2 py-0.5 rounded-lg text-[10px] font-bold inline-flex items-center gap-1 cursor-pointer"
                      style={{
                        background: '#F3EAD8',
                        color: '#7C5A34',
                        border: '1px solid #E2D1B5',
                      }}
                    >
                      <ArrowDownUp size={10} />
                      <span>{sortAsc ? '时间正序' : '时间倒序'}</span>
                    </button>
                    {onUpdateChapters && (
                      <button
                        type="button"
                        onClick={openNewChapterEditor}
                        className="px-2 py-0.5 rounded-lg text-[10px] font-bold inline-flex items-center gap-1 cursor-pointer"
                        style={{
                          background: '#8B5E34',
                          color: '#FFFDF8',
                        }}
                      >
                        <FolderPlus size={10} />
                        <span>加章节</span>
                      </button>
                    )}
                  </div>
                </div>

                {/* 目录索引列表（按自定义章节分组 + 章内严格按时间顺序排页） */}
                <div className="space-y-3 flex-1">
                  {filteredToc.length === 0 ? (
                    <div
                      className="py-12 text-center rounded-2xl text-xs space-y-1.5"
                      style={{
                        background: '#FFFDF8',
                        border: '1px dashed #DECAA8',
                        color: '#9A8268',
                      }}
                    >
                      <Sparkles size={20} className="mx-auto opacity-60" />
                      <div>
                        {totalEntries === 0
                          ? '这本时光日记册还是全新的哦'
                          : '目录里没有找到匹配的日记'}
                      </div>
                      <div className="text-[10.5px]">
                        {totalEntries === 0
                          ? '合上书册写下今天第一页水彩手绘日记吧'
                          : '换个关键词或画纸筛选试试'}
                      </div>
                    </div>
                  ) : (
                    (() => {
                      const visibleKeySet = new Set(filteredToc.map((f) => f.entry.dateKey));
                      return tocSections.map((sec, sIdx) => {
                        const visibleItems = sec.items.filter((it) =>
                          visibleKeySet.has(it.entry.dateKey)
                        );
                        if (!sec.chapter && visibleItems.length === 0) return null;
                        if (sec.chapter && (searchText.trim() || paperFilter !== 'all') && visibleItems.length === 0) {
                          return null;
                        }
                        return (
                          <div key={sec.chapter ? sec.chapter.id : `unassigned_${sIdx}`} className="space-y-1.5">
                            {sec.chapter ? (
                              <div className="flex items-center justify-between gap-2 px-1">
                                <div className="flex items-center gap-1.5 min-w-0">
                                  <span
                                    className="w-2.5 h-4 rounded-full shrink-0"
                                    style={{ background: sec.chapter.color || '#C2671E' }}
                                  />
                                  <Bookmark size={12} style={{ color: sec.chapter.color || '#C2671E' }} className="shrink-0" />
                                  <span className="text-xs font-extrabold truncate" style={{ color: '#4B3219' }}>
                                    {sec.chapter.title}
                                  </span>
                                  <span className="text-[10px] shrink-0" style={{ color: '#9A8268' }}>
                                    ({visibleItems.length}篇)
                                  </span>
                                </div>
                                {onUpdateChapters && (
                                  <div className="flex items-center gap-1 shrink-0">
                                    <button
                                      type="button"
                                      onClick={() => openEditChapter(sec.chapter!)}
                                      className="px-2 py-0.5 rounded-lg text-[10px] font-semibold cursor-pointer"
                                      style={{
                                        background: '#F3EAD8',
                                        color: '#7C5A34',
                                      }}
                                    >
                                      选日记
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => setPendingDeleteChapter(sec.chapter!)}
                                      className="p-1 rounded-lg cursor-pointer"
                                      style={{ color: '#B45309' }}
                                      title="解散该章节"
                                    >
                                      <Trash2 size={11} />
                                    </button>
                                  </div>
                                )}
                              </div>
                            ) : chapters.length > 0 ? (
                              <div className="text-[10.5px] font-bold px-1" style={{ color: '#9A8268' }}>
                                未分卷 · 散页时光 ({visibleItems.length}篇)
                              </div>
                            ) : null}

                            {visibleItems.length === 0 && sec.chapter ? (
                              <button
                                type="button"
                                onClick={() => openEditChapter(sec.chapter!)}
                                className="w-full py-3 rounded-xl text-[11px] cursor-pointer"
                                style={{
                                  background: 'rgba(255,253,248,0.7)',
                                  border: '1px dashed #DFCCA8',
                                  color: '#9A8268',
                                }}
                              >
                                该章节还没有收入日记，点此勾选日期归入本章节 +
                              </button>
                            ) : (
                              visibleItems.map(({ entry, bookPage, targetPageIdx }) => {
                                const pMeta = resolvePaperMeta(entry.paperStyle, entry.weather);
                                const wMeta = WEATHER_PAPER_META[entry.weather] || WEATHER_PAPER_META.sunny;
                                const hol = getHolidayInfo(entry.dateKey);
                                return (
                                  <button
                                    key={entry.dateKey}
                                    type="button"
                                    onClick={() => goToPage(targetPageIdx)}
                                    className="w-full text-left px-3 py-2.5 rounded-2xl flex items-center gap-2.5 cursor-pointer transition-all active:scale-[0.99]"
                                    style={{
                                      background: '#FFFDF8',
                                      border: '1px solid #E9DEC9',
                                    }}
                                  >
                                    <span
                                      className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0 shadow-xs"
                                      style={{
                                        backgroundImage: `url("${pMeta.paperUrl}")`,
                                        backgroundSize: 'cover',
                                        border: `1.5px solid ${pMeta.border}`,
                                      }}
                                      title={`${pMeta.label} · ${wMeta.label}`}
                                    >
                                      <HandDrawnMoodIcon mood={entry.mood} size={22} />
                                    </span>

                                    <div className="min-w-0 flex-1">
                                      <div className="flex items-center gap-1.5">
                                        <span
                                          className="text-xs font-bold truncate"
                                          style={{ color: '#3B2D1F' }}
                                        >
                                          {entry.title.trim() || `${entry.dateKey.slice(5)} 手绘小记`}
                                        </span>
                                        {hol && (
                                          <span
                                            className="px-1.5 py-0.5 rounded-full text-[9px] font-bold shrink-0"
                                            style={{ background: '#FEF3C7', color: '#B45309' }}
                                          >
                                            {hol.shortName}
                                          </span>
                                        )}
                                        {entry.images && entry.images.length > 0 && (
                                          <span
                                            className="inline-flex items-center gap-0.5 text-[9.5px] shrink-0"
                                            style={{ color: '#8A6B49' }}
                                          >
                                            <ImageIcon size={10} />
                                            {entry.images.length}
                                          </span>
                                        )}
                                      </div>
                                      <div className="text-[10.5px] truncate mt-0.5 flex items-center gap-1" style={{ color: '#8F7960' }}>
                                        <span>{entry.dateKey}</span>
                                        <span>·</span>
                                        <HandDrawnWeatherIcon weather={entry.weather} size={12} className="shrink-0" />
                                        <span className="truncate">{entry.content.trim() || '一页安静的记忆'}</span>
                                      </div>
                                    </div>

                                    <div
                                      className="text-[10.5px] font-extrabold tabular-nums px-2 py-0.5 rounded-lg shrink-0"
                                      style={{
                                        background: '#F5ECDC',
                                        color: '#8B5E34',
                                      }}
                                    >
                                      P.{String(bookPage).padStart(2, '0')}
                                    </div>
                                  </button>
                                );
                              })
                            )}
                          </div>
                        );
                      });
                    })()
                  )}
                </div>
              </div>
            ) : activeEntry ? (
              /* ===================== 第 2~N+1 页：12 款水彩手绘单页绘本正文 ===================== */
              (() => {
                const pMeta = resolvePaperMeta(activeEntry.paperStyle, activeEntry.weather);
                const wMeta = WEATHER_PAPER_META[activeEntry.weather] || WEATHER_PAPER_META.sunny;
                const mMeta = getMoodMeta(activeEntry.mood);
                const fMeta = resolveDiaryFontMeta(activeEntry.fontStyle);
                const hol = getHolidayInfo(activeEntry.dateKey);

                return (
                  <div className="min-h-full p-3.5 flex flex-col justify-between relative overflow-hidden">
                    {/* 天气主水彩纸 + 极轻柔心情色温微调 */}
                    <div
                      className="absolute inset-0 pointer-events-none"
                      style={{
                        backgroundImage: `url("${pMeta.paperUrl}")`,
                        backgroundSize: 'cover',
                        backgroundPosition: 'center',
                        filter: mMeta.bgFilter,
                      }}
                    />

                    <div
                      className="rounded-[22px] p-4 space-y-3 relative z-10 my-auto"
                      style={{
                        background: pMeta.tint,
                        border: `1.5px dashed ${mMeta.tintBorder}`,
                        boxShadow: '0 8px 24px rgba(72, 54, 34, 0.08)',
                      }}
                    >
                      {/* 顶部心情定制花纹胶带 + 顶边中央手绘小挂饰 */}
                      <MoodWashiTape mood={activeEntry.mood} side="left" />
                      <MoodTopCharm mood={activeEntry.mood} />
                      <MoodWashiTape mood={activeEntry.mood} side="right" />

                      {/* 页眉：圆形邮戳日期 + 手绘天气 + 原创手绘小团子心情章 */}
                      <div className="flex items-center justify-between gap-2 pt-1">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <div
                            className="w-12 h-12 rounded-full flex flex-col items-center justify-center shrink-0"
                            style={{
                              background: 'rgba(255,253,248,0.92)',
                              border: `2px solid ${pMeta.accent}`,
                              boxShadow: `inset 0 0 0 2px #FFFDF8, inset 0 0 0 3px ${pMeta.border}66`,
                            }}
                          >
                            <span
                              className="text-base font-extrabold leading-none tabular-nums"
                              style={{ color: pMeta.accent }}
                            >
                              {activeEntry.dateKey.slice(8, 10)}
                            </span>
                            <span
                              className="text-[8.5px] font-bold leading-none mt-0.5 tabular-nums"
                              style={{ color: '#8A735A' }}
                            >
                              {activeEntry.dateKey.slice(0, 7).replace('-', '.')}
                            </span>
                          </div>

                          <div className="min-w-0">
                            <div className="text-xs font-extrabold truncate flex items-center gap-1" style={{ color: '#3D2F21' }}>
                              <span>{getWeekStr(activeEntry.dateKey)}</span>
                              <HandDrawnWeatherIcon weather={activeEntry.weather} size={15} />
                              <span>{wMeta.label}</span>
                            </div>
                            <div className="flex items-center gap-1 mt-0.5 flex-wrap">
                              {hol ? (
                                <span
                                  className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full text-[9.5px] font-bold"
                                  style={{ background: '#FEF3C7', color: '#B45309' }}
                                >
                                  <PartyPopper size={9} />
                                  {hol.fullName}
                                </span>
                              ) : (
                                <span className="text-[10px] truncate" style={{ color: '#7D6A56' }}>
                                  {pMeta.label} · {mMeta.atmosphereHint}
                                </span>
                              )}
                            </div>
                          </div>
                        </div>

                        <span
                          className="pl-1.5 pr-2.5 py-1 rounded-full text-[10px] font-bold inline-flex items-center gap-1 shrink-0 whitespace-nowrap"
                          style={{
                            background: `${mMeta.color}1C`,
                            color: mMeta.color,
                            border: `1px solid ${mMeta.color}55`,
                          }}
                        >
                          <HandDrawnMoodIcon mood={activeEntry.mood} size={18} />
                          <span>{mMeta.label}</span>
                        </span>
                      </div>

                      {/* 手绘标题（同步所选铅笔手写体 / 自定义字体） */}
                      <div className="pb-1.5" style={{ borderBottom: `1.5px dotted ${pMeta.border}` }}>
                        <h3
                          className="text-[17px] font-bold leading-snug"
                          style={{
                            fontFamily: fMeta.fontFamily,
                            color: fMeta.titleColor,
                            letterSpacing: fMeta.letterSpacing,
                            textShadow: fMeta.isPencil ? '0.35px 0.35px 0 rgba(72, 66, 60, 0.16)' : 'none',
                          }}
                        >
                          {activeEntry.title.trim() || `${activeEntry.dateKey.slice(5)} 时光手绘页`}
                        </h3>
                      </div>

                      {/* 信纸正文区（同步所选铅笔手写体 / 自定义字体 + 右下角心情专属手绘小插画彩蛋！） */}
                      <div className="relative">
                        <div
                          className="leading-[1.9] whitespace-pre-wrap break-words min-h-[104px] pr-14 relative z-10"
                          style={{
                            fontFamily: fMeta.fontFamily,
                            fontSize: fMeta.isPencil ? '15px' : '13.5px',
                            color: fMeta.inkColor,
                            letterSpacing: fMeta.letterSpacing,
                            textShadow: fMeta.isPencil ? '0.3px 0.3px 0 rgba(72, 66, 60, 0.15)' : 'none',
                            backgroundImage:
                              'repeating-linear-gradient(to bottom, transparent 0px, transparent 27px, rgba(140, 118, 92, 0.14) 28px)',
                          }}
                        >
                          {activeEntry.content.trim() || '这一页没有文字，只有静静收藏的时光。'}
                        </div>
                        <div className="absolute bottom-0.5 right-0 pointer-events-none z-0">
                          <MoodCornerSticker mood={activeEntry.mood} />
                        </div>
                      </div>

                      {/* 100% 无裁切自适应拍立得照片拼贴 */}
                      {activeEntry.images && activeEntry.images.length > 0 && (
                        <DiaryPhotoCollage
                          images={activeEntry.images}
                          tapeColor={pMeta.tapeColor}
                          captionFontFamily={fMeta.fontFamily}
                          onPreview={setPreviewPhoto}
                        />
                      )}

                      {/* 标签 + 页脚修改/删除 */}
                      <div
                        className="pt-2 flex items-center justify-between gap-2 flex-wrap"
                        style={{ borderTop: '1px dashed rgba(150, 125, 95, 0.3)' }}
                      >
                        <div className="flex items-center gap-1 flex-wrap">
                          {(activeEntry.tags || []).map((t) => (
                            <span
                              key={t}
                              className="px-2 py-0.5 rounded-full text-[10px] font-semibold"
                              style={{
                                background: `${pMeta.accent}18`,
                                color: pMeta.accent,
                              }}
                            >
                              #{t}
                            </span>
                          ))}
                        </div>

                        <div className="flex items-center gap-1.5 ml-auto">
                          <button
                            type="button"
                            onClick={() => {
                              onClose();
                              onEditEntry(activeEntry.dateKey);
                            }}
                            className="px-2.5 py-1 rounded-xl text-[10.5px] font-bold inline-flex items-center gap-1 cursor-pointer"
                            style={{
                              background: 'rgba(255,255,255,0.85)',
                              color: '#6E5233',
                              border: '1px solid #DFCCA8',
                            }}
                          >
                            <Edit3 size={11} />
                            修改本页
                          </button>

                          <button
                            type="button"
                            onClick={() => setConfirmDelete(true)}
                            className="px-2 py-1 rounded-xl text-[10.5px] font-bold inline-flex items-center gap-1 cursor-pointer"
                            style={{
                              background: 'rgba(255,255,255,0.72)',
                              color: '#DC2626',
                              border: '1px solid #FCA5A5',
                            }}
                            title="删除本页手绘日记"
                          >
                            <Trash2 size={11} />
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })()
            ) : null}
          </div>
        </div>

        {/* 书册底部疾速翻页栏（封面 ↔ 目录 ↔ 正文 P.01..N） */}
        <div
          className="px-4 py-2.5 flex items-center justify-between gap-2 shrink-0 z-10"
          style={{
            background: 'rgba(252, 248, 240, 0.96)',
            borderTop: '1px solid #E5D7BF',
          }}
        >
          <button
            type="button"
            disabled={pageIdx <= 0}
            onClick={() => goToPage(pageIdx - 1)}
            className="px-3 py-1.5 rounded-xl text-xs font-bold inline-flex items-center gap-1 cursor-pointer disabled:opacity-35 active:scale-95 transition-transform"
            style={{
              background: '#F3EAD8',
              color: '#6B4E2E',
              border: '1px solid #E2D1B5',
            }}
          >
            <ChevronLeft size={14} />
            {pageIdx === 1 ? '回封面' : pageIdx === 2 ? '回目录' : '上一页'}
          </button>

          <span className="text-[11px] font-semibold tabular-nums" style={{ color: '#9A8268' }}>
            {pageIdx === 0
              ? '封面 · 左滑翻开'
              : pageIdx === 1
              ? totalEntries > 0
                ? '目录 · 点选或左滑'
                : '目录 · 暂无书页'
              : `P.${String(activeBookPageNum).padStart(2, '0')} / ${String(totalEntries).padStart(2, '0')}`}
          </span>

          <button
            type="button"
            disabled={pageIdx >= maxPageIdx || (pageIdx === 1 && totalEntries === 0)}
            onClick={() => goToPage(pageIdx + 1)}
            className="px-3 py-1.5 rounded-xl text-xs font-bold inline-flex items-center gap-1 cursor-pointer disabled:opacity-35 active:scale-95 transition-transform"
            style={{
              background: '#8B5E34',
              color: '#FFFDF8',
            }}
          >
            {pageIdx === 0 ? '翻开目录' : pageIdx === 1 ? '翻开正文' : '下一页'}
            <ChevronRight size={14} />
          </button>
        </div>
      </div>

      {/* 点击照片全屏灯箱预览（含手写风配文） */}
      {previewPhoto && (
        <div
          className="fixed inset-0 z-[80] flex flex-col items-center justify-center p-4 gap-3"
          style={{ background: 'rgba(15, 12, 10, 0.90)' }}
          onClick={(e) => {
            e.stopPropagation();
            setPreviewPhoto(null);
          }}
        >
          <img
            src={previewPhoto.dataUrl}
            alt={previewPhoto.caption?.trim() || '照片大图'}
            className="max-w-full max-h-[76vh] rounded-2xl shadow-2xl object-contain"
          />
          {previewPhoto.caption?.trim() && (
            <div
              className="px-4 py-1.5 rounded-full text-xs italic"
              style={{
                background: 'rgba(255, 252, 245, 0.16)',
                color: '#FFF8EB',
                fontFamily: '"KaiTi", "STKaiti", serif',
              }}
            >
              “ {previewPhoto.caption.trim()} ”
            </div>
          )}
          <button
            type="button"
            onClick={() => setPreviewPhoto(null)}
            className="absolute top-6 right-6 w-10 h-10 rounded-full flex items-center justify-center cursor-pointer"
            style={{ background: 'rgba(255,255,255,0.2)', color: '#FFFFFF' }}
          >
            <X size={20} />
          </button>
        </div>
      )}

      {/* 新建 / 编排自定义章节弹窗 */}
      {chapterEditorOpen && (
        <div
          className="fixed inset-0 z-[94] flex items-end justify-center p-3"
          style={{ background: 'rgba(20, 14, 10, 0.56)' }}
          onClick={(e) => {
            e.stopPropagation();
            setChapterEditorOpen(false);
          }}
        >
          <div
            className="w-full max-w-[440px] max-h-[82vh] rounded-[26px] flex flex-col overflow-hidden shadow-2xl"
            style={{ background: '#FFFDF8', border: '1.5px solid #DFCCA8' }}
            onClick={(e) => e.stopPropagation()}
          >
            <div
              className="px-4 py-3 flex items-center justify-between gap-2 shrink-0"
              style={{ borderBottom: '1px dashed #DFCCA8' }}
            >
              <span className="text-sm font-extrabold" style={{ color: '#4B3219' }}>
                {editingChapterId ? '编排章节与收入日记' : '新建日记本章节'}
              </span>
              <button
                type="button"
                onClick={() => setChapterEditorOpen(false)}
                className="p-1.5 rounded-full cursor-pointer"
                style={{ background: '#F3EAD8', color: '#6E553A' }}
              >
                <X size={15} />
              </button>
            </div>

            <div className="p-4 space-y-3 overflow-y-auto flex-1">
              <div className="space-y-1.5">
                <div className="text-[11px] font-bold" style={{ color: '#7D5B36' }}>
                  章节名称
                </div>
                <input
                  value={chapterTitleInput}
                  onChange={(e) => setChapterTitleInput(e.target.value)}
                  maxLength={22}
                  placeholder="例如：第一章 · 春日小确幸 / 日本旅行篇"
                  className="w-full px-3 py-2 rounded-xl text-xs font-semibold outline-none"
                  style={{
                    background: '#FBF5E9',
                    color: '#3B2D1F',
                    border: '1px solid #DFCCA8',
                  }}
                />
              </div>

              <div className="space-y-1.5">
                <div className="text-[11px] font-bold" style={{ color: '#7D5B36' }}>
                  书签丝带颜色
                </div>
                <div className="flex items-center gap-2">
                  {CHAPTER_COLORS.map((c) => {
                    const active = chapterColorInput === c;
                    return (
                      <button
                        key={c}
                        type="button"
                        onClick={() => setChapterColorInput(c)}
                        className="w-6 h-6 rounded-full flex items-center justify-center cursor-pointer"
                        style={{
                          background: c,
                          boxShadow: active ? '0 0 0 2px #FFFDF8, 0 0 0 4px ' + c : 'none',
                        }}
                      >
                        {active && <Check size={12} color="#FFFFFF" strokeWidth={3} />}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="font-bold" style={{ color: '#7D5B36' }}>
                    勾选归入本章节的日记（已选 {chapterPickedKeys.length} 篇）
                  </span>
                </div>
                <div className="space-y-1.5 max-h-[240px] overflow-y-auto pr-0.5">
                  {chronoEntries.length === 0 ? (
                    <div className="py-6 text-center text-xs" style={{ color: '#9A8268' }}>
                      还没有日记，写完后可随时勾选进来
                    </div>
                  ) : (
                    chronoEntries.map((entry) => {
                      const checked = chapterPickedKeys.includes(entry.dateKey);
                      const otherChap = chapters.find(
                        (c) => c.id !== editingChapterId && c.entryDateKeys?.includes(entry.dateKey)
                      );
                      return (
                        <button
                          key={entry.dateKey}
                          type="button"
                          onClick={() => {
                            hapticLight();
                            setChapterPickedKeys((prev) =>
                              prev.includes(entry.dateKey)
                                ? prev.filter((k) => k !== entry.dateKey)
                                : [...prev, entry.dateKey]
                            );
                          }}
                          className="w-full px-3 py-2 rounded-xl flex items-center justify-between gap-2 text-left cursor-pointer"
                          style={{
                            background: checked ? '#FEF3C7' : '#FBF7EF',
                            border: `1px solid ${checked ? chapterColorInput : '#E9DEC9'}`,
                          }}
                        >
                          <div className="min-w-0">
                            <div className="text-xs font-bold truncate" style={{ color: '#3B2D1F' }}>
                              {entry.title.trim() || `${entry.dateKey} 日记`}
                            </div>
                            <div className="text-[10px] truncate" style={{ color: '#8F7960' }}>
                              {entry.dateKey}
                              {otherChap ? ` · 原属「${otherChap.title}」` : ''}
                            </div>
                          </div>
                          <span
                            className="w-5 h-5 rounded-full flex items-center justify-center shrink-0"
                            style={{
                              background: checked ? chapterColorInput : '#FFFFFF',
                              border: `1.5px solid ${checked ? chapterColorInput : '#D5C0A0'}`,
                            }}
                          >
                            {checked && <Check size={11} color="#FFFFFF" strokeWidth={3} />}
                          </span>
                        </button>
                      );
                    })
                  )}
                </div>
              </div>
            </div>

            <div
              className="px-4 py-3 flex items-center gap-2 shrink-0"
              style={{ borderTop: '1px solid #E9DEC9' }}
            >
              <button
                type="button"
                onClick={() => setChapterEditorOpen(false)}
                className="px-4 py-2 rounded-xl text-xs font-semibold cursor-pointer"
                style={{ background: '#F3EAD8', color: '#7C5A34' }}
              >
                取消
              </button>
              <button
                type="button"
                onClick={handleSaveChapter}
                className="flex-1 py-2 rounded-xl text-xs font-bold cursor-pointer"
                style={{ background: '#8B5E34', color: '#FFFDF8' }}
              >
                保存章节编排
              </button>
            </div>
          </div>
        </div>
      )}

      <SafeDeleteModal
        open={Boolean(pendingDeleteChapter)}
        title="确定要解散这个章节吗？"
        targetSummary={pendingDeleteChapter ? `章节「${pendingDeleteChapter.title}」` : undefined}
        description="只移除章节分组，你写的每一篇手绘日记都会完整保留。"
        confirmLabel="解散章节"
        onCancel={() => setPendingDeleteChapter(null)}
        onConfirm={() => {
          if (pendingDeleteChapter) handleDeleteChapterConfirmed(pendingDeleteChapter);
          setPendingDeleteChapter(null);
        }}
      />

      <DiaryPrintOptionsModal
        open={printModalOpen}
        defaultScope={printDefaultScope}
        canChooseScope={Boolean(activeEntry)}
        singleLabel="仅当前这一页"
        totalEntriesCount={totalEntries}
        busy={busyAction === 'print' || busyAction === 'printAll'}
        onClose={() => setPrintModalOpen(false)}
        onConfirm={handleConfirmPrint}
      />

      <SafeDeleteModal
        open={confirmDelete && Boolean(activeEntry)}
        title="确定要撕掉这一页手绘日记吗？"
        targetSummary={
          activeEntry
            ? `${activeEntry.dateKey} · ${activeEntry.title?.trim() || '手绘日记'}（含 ${activeEntry.images.length} 张插图）`
            : undefined
        }
        description="整页文字与手绘插图将永久删除，建议删除前先彩印或保存长图留念。"
        onCancel={() => setConfirmDelete(false)}
        onConfirm={() => {
          if (activeEntry) {
            onDeleteEntry(activeEntry.dateKey);
            onNotify('已从时光日记册移除本页');
          }
          setConfirmDelete(false);
        }}
      />
    </div>,
    document.body
  );
};
