import React, { memo } from 'react';
import { ThemeId } from '../types/ledger';

interface ThemeDecorOverlayProps {
  themeId: ThemeId | 'none';
}

/**
 * 10 套主题皮肤四区错落手绘风氛围小贴片（纯离线矢量 SVG + GPU 独立合成层，零滚动重绘卡顿）
 */
export const ThemeDecorOverlay: React.FC<ThemeDecorOverlayProps> = memo(({ themeId }) => {
  if (themeId === 'none') return null;
  return (
    <div
      className="pointer-events-none select-none absolute inset-0 overflow-hidden"
      style={{ zIndex: 0, contain: 'strict', transform: 'translateZ(0)' }}
      aria-hidden="true"
    >
      {/* 1. 暖杏纸白（默认）：暖杏枝叶 + 手账邮票 + 中段咖啡豆与星星 + 左下暖茶杯 + 右下小饼干花 */}
      {themeId === 'warm-latte' && (
        <>
          {/* 右上：舒展暖杏叶枝 */}
          <svg viewBox="0 0 210 185" className="absolute -top-2 -right-3 w-52 h-46 opacity-[0.52]" fill="none">
            <path d="M202 12 C164 34, 132 54, 92 68" stroke="#B5652E" strokeWidth="2.6" strokeLinecap="round" />
            <path d="M164 34 C150 10, 126 12, 130 34 C142 42, 156 42, 164 34 Z" fill="#E6A96B" stroke="#B5652E" strokeWidth="1" />
            <path d="M138 50 C148 76, 172 74, 168 52 C158 46, 146 46, 138 50 Z" fill="#D58A4A" stroke="#A65A26" strokeWidth="1" />
            <path d="M112 60 C100 38, 78 44, 86 64 C96 70, 106 68, 112 60 Z" fill="#F0C28A" stroke="#C0743B" strokeWidth="1" />
            <path d="M174 86 L177 94 L185 97 L177 100 L174 108 L171 100 L163 97 L171 94 Z" fill="#D9822B" opacity="0.7" />
            <circle cx="122" cy="94" r="4.5" fill="#E3923F" opacity="0.65" />
            <circle cx="80" cy="86" r="3" fill="#C2671E" opacity="0.55" />
          </svg>
          {/* 左上：手账小邮票与焦糖点 */}
          <svg viewBox="0 0 120 110" className="absolute top-3 -left-2 w-28 h-24 opacity-[0.42]" fill="none">
            <rect x="14" y="16" width="38" height="44" rx="5" transform="rotate(-11 33 38)" fill="#F9DEC0" stroke="#C2671E" strokeWidth="1.8" strokeDasharray="3 2.5" />
            <circle cx="33" cy="36" r="9" fill="#E3923F" opacity="0.65" />
            <path d="M27 38 Q33 44 39 38" stroke="#8C4818" strokeWidth="1.5" strokeLinecap="round" />
            <path d="M72 28 L74 34 L80 36 L74 38 L72 44 L70 38 L64 36 L70 34 Z" fill="#C2671E" opacity="0.6" />
          </svg>
          {/* 中段左侧：探头焦糖双叶 */}
          <svg viewBox="0 0 80 120" className="absolute top-[36%] -left-2 w-18 h-28 opacity-[0.44]" fill="none">
            <path d="M2 62 C18 52, 34 50, 48 56" stroke="#B5652E" strokeWidth="2" strokeLinecap="round" />
            <path d="M18 54 C14 34, 34 28, 38 46 C32 52, 24 54, 18 54 Z" fill="#E6A96B" />
            <path d="M26 56 C32 76, 52 72, 48 56 C40 52, 32 53, 26 56 Z" fill="#F0C28A" />
          </svg>
          {/* 中段右侧：探头小烘焙咖啡豆 + 菱星 */}
          <svg viewBox="0 0 80 120" className="absolute top-[56%] -right-2 w-18 h-28 opacity-[0.44]" fill="none">
            <g transform="translate(52 46) rotate(-22)">
              <ellipse cx="0" cy="0" rx="14" ry="10" fill="#D58A4A" stroke="#9C5320" strokeWidth="1.4" />
              <path d="M-11 0 Q0 5 11 0" stroke="#7A3E14" strokeWidth="1.5" />
            </g>
            <path d="M36 82 L38 88 L44 90 L38 92 L36 98 L34 92 L28 90 L34 88 Z" fill="#C2671E" opacity="0.65" />
          </svg>
          {/* 左下：暖呼呼手绘热茶杯 */}
          <svg viewBox="0 0 150 130" className="absolute bottom-18 -left-2 w-36 h-32 opacity-[0.42]" fill="none">
            <path d="M46 42 C43 32, 51 28, 48 18" stroke="#C2671E" strokeWidth="2.2" strokeLinecap="round" />
            <path d="M62 40 C59 30, 67 26, 64 16" stroke="#D98A48" strokeWidth="2.2" strokeLinecap="round" />
            <rect x="28" y="48" width="54" height="44" rx="14" fill="#F2C89B" stroke="#B86B35" strokeWidth="2.2" />
            <path d="M82 58 C97 58, 97 80, 82 80" stroke="#B86B35" strokeWidth="2.4" strokeLinecap="round" />
            <ellipse cx="55" cy="96" rx="34" ry="7" fill="#E3B382" opacity="0.7" />
          </svg>
          {/* 右下：手绘暖阳小雏菊贴片 */}
          <svg viewBox="0 0 110 110" className="absolute bottom-22 -right-2 w-26 h-26 opacity-[0.42]" fill="none">
            <g transform="translate(62 56)">
              {[0, 60, 120, 180, 240, 300].map((d) => (
                <ellipse key={d} cx="0" cy="-16" rx="6" ry="11" fill="#F6D5A8" stroke="#C2671E" strokeWidth="1" transform={`rotate(${d})`} />
              ))}
              <circle cx="0" cy="0" r="8" fill="#E3923F" />
            </g>
          </svg>
        </>
      )}

      {/* 2. 樱花初雪：右上垂樱花枝 + 左上飘落樱花 + 中段两侧落樱瓣 + 左下盛开樱花 + 右下花蕾 */}
      {themeId === 'sakura-mist' && (
        <>
          {/* 右上：盛开垂樱枝 */}
          <svg viewBox="0 0 220 200" className="absolute -top-2 -right-2 w-56 h-50 opacity-[0.58]" fill="none">
            <path d="M214 14 C174 30, 134 50, 82 62" stroke="#9B536D" strokeWidth="2.8" strokeLinecap="round" />
            <path d="M158 36 C152 66, 138 90, 118 106" stroke="#9B536D" strokeWidth="2.2" strokeLinecap="round" />
            <g transform="translate(166 38)">
              {[0, 72, 144, 216, 288].map((deg) => (
                <path key={deg} d="M0 -3 C-8 -13, -7 -24, 0 -22 C7 -24, 8 -13, 0 -3 Z" fill="#F7A8C8" stroke="#DE4E86" strokeWidth="1" transform={`rotate(${deg})`} />
              ))}
              <circle cx="0" cy="0" r="4" fill="#FDE68A" />
            </g>
            <g transform="translate(120 68) scale(0.86)">
              {[0, 72, 144, 216, 288].map((deg) => (
                <path key={deg} d="M0 -3 C-8 -13, -7 -24, 0 -22 C7 -24, 8 -13, 0 -3 Z" fill="#FBC4DC" stroke="#DE4E86" strokeWidth="1" transform={`rotate(${deg})`} />
              ))}
              <circle cx="0" cy="0" r="3.8" fill="#FDE68A" />
            </g>
            <g transform="translate(148 106) scale(0.62)">
              {[0, 72, 144, 216, 288].map((deg) => (
                <path key={deg} d="M0 -3 C-8 -13, -7 -24, 0 -22 C7 -24, 8 -13, 0 -3 Z" fill="#F9B5D2" stroke="#DE4E86" strokeWidth="1" transform={`rotate(${deg})`} />
              ))}
              <circle cx="0" cy="0" r="3.5" fill="#FDE68A" />
            </g>
            <path d="M74 96 C64 90, 56 102, 68 108 C76 110, 80 100, 74 96 Z" fill="#F48FB1" />
            <path d="M180 124 C170 118, 162 128, 174 136 C182 136, 184 128, 180 124 Z" fill="#F8BBD0" />
          </svg>
          {/* 左上：飘落樱花与粉色小星 */}
          <svg viewBox="0 0 130 120" className="absolute top-2 -left-2 w-32 h-28 opacity-[0.52]" fill="none">
            <g transform="translate(36 42) rotate(-14) scale(0.75)">
              {[0, 72, 144, 216, 288].map((deg) => (
                <path key={deg} d="M0 -3 C-8 -13, -7 -24, 0 -22 C7 -24, 8 -13, 0 -3 Z" fill="#FBC4DC" stroke="#DE4E86" strokeWidth="1" transform={`rotate(${deg})`} />
              ))}
              <circle cx="0" cy="0" r="3.6" fill="#FDE68A" />
            </g>
            <path d="M80 28 C72 22, 66 32, 76 38 C82 38, 84 32, 80 28 Z" fill="#F48FB1" />
            <path d="M58 76 C50 72, 46 82, 54 88 C60 88, 62 80, 58 76 Z" fill="#F8BBD0" />
          </svg>
          {/* 中段左侧与右侧：优雅飘落樱瓣 */}
          <svg viewBox="0 0 70 130" className="absolute top-[34%] -left-1 w-16 h-30 opacity-[0.50]" fill="none">
            <path d="M22 30 C10 22, 4 38, 18 48 C28 48, 30 36, 22 30 Z" fill="#F48FB1" />
            <path d="M36 82 C26 76, 20 88, 32 96 C40 96, 42 86, 36 82 Z" fill="#F8BBD0" stroke="#E06296" strokeWidth="0.9" />
          </svg>
          <svg viewBox="0 0 70 130" className="absolute top-[54%] -right-1 w-16 h-30 opacity-[0.52]" fill="none">
            <g transform="translate(46 46) scale(0.68)">
              {[0, 72, 144, 216, 288].map((deg) => (
                <path key={deg} d="M0 -3 C-8 -13, -7 -24, 0 -22 C7 -24, 8 -13, 0 -3 Z" fill="#F9B5D2" stroke="#DE4E86" strokeWidth="1" transform={`rotate(${deg})`} />
              ))}
              <circle cx="0" cy="0" r="3.5" fill="#FDE68A" />
            </g>
            <path d="M28 96 C20 90, 14 102, 24 108 C32 108, 34 100, 28 96 Z" fill="#F48FB1" />
          </svg>
          {/* 左下 + 右下：盛开樱花双角 */}
          <svg viewBox="0 0 150 140" className="absolute bottom-18 -left-2 w-36 h-34 opacity-[0.52]" fill="none">
            <g transform="translate(46 84) rotate(-18) scale(0.96)">
              {[0, 72, 144, 216, 288].map((deg) => (
                <path key={deg} d="M0 -3 C-8 -13, -7 -24, 0 -22 C7 -24, 8 -13, 0 -3 Z" fill="#F7A8C8" stroke="#DE4E86" strokeWidth="1" transform={`rotate(${deg})`} />
              ))}
              <circle cx="0" cy="0" r="4" fill="#FDE68A" />
            </g>
            <path d="M98 62 C90 56, 84 66, 94 74 C101 74, 102 66, 98 62 Z" fill="#F48FB1" />
          </svg>
          <svg viewBox="0 0 110 110" className="absolute bottom-22 -right-2 w-26 h-26 opacity-[0.48]" fill="none">
            <g transform="translate(64 56) rotate(16) scale(0.74)">
              {[0, 72, 144, 216, 288].map((deg) => (
                <path key={deg} d="M0 -3 C-8 -13, -7 -24, 0 -22 C7 -24, 8 -13, 0 -3 Z" fill="#FBC4DC" stroke="#DE4E86" strokeWidth="1" transform={`rotate(${deg})`} />
              ))}
              <circle cx="0" cy="0" r="3.6" fill="#FDE68A" />
            </g>
          </svg>
        </>
      )}

      {/* 3. 天青竹韵：右上水墨青竹 + 左上青莲露珠 + 中段探竹叶 + 底部青竹双角 */}
      {themeId === 'celadon-light' && (
        <>
          <svg viewBox="0 0 200 200" className="absolute -top-2 -right-2 w-50 h-50 opacity-[0.50]" fill="none">
            <path d="M168 6 L154 156" stroke="#0E8F7F" strokeWidth="3.6" strokeLinecap="round" />
            <path d="M160 54 L172 56 M156 106 L168 108" stroke="#096B5E" strokeWidth="2.6" strokeLinecap="round" />
            <path d="M160 52 C130 38, 96 44, 82 64 C108 66, 138 64, 160 52 Z" fill="#4DB8A8" />
            <path d="M158 66 C132 76, 108 94, 100 114 C124 106, 146 88, 158 66 Z" fill="#2A9D8F" />
            <path d="M165 36 C182 20, 194 26, 190 44 C182 48, 172 46, 165 36 Z" fill="#6FD1C2" />
            <circle cx="98" cy="130" r="4.5" fill="#38B2AC" opacity="0.7" />
          </svg>
          <svg viewBox="0 0 120 110" className="absolute top-3 -left-2 w-28 h-26 opacity-[0.44]" fill="none">
            <path d="M14 24 C36 28, 56 40, 68 56 C46 56, 26 44, 14 24 Z" fill="#5BC4B4" />
            <path d="M12 46 C28 56, 40 72, 44 88 C26 80, 16 64, 12 46 Z" fill="#2A9D8F" opacity="0.8" />
            <circle cx="76" cy="36" r="4" fill="#38B2AC" opacity="0.65" />
          </svg>
          <svg viewBox="0 0 70 120" className="absolute top-[42%] -left-2 w-16 h-28 opacity-[0.42]" fill="none">
            <path d="M4 60 C24 44, 46 42, 58 54 C42 64, 22 66, 4 60 Z" fill="#4DB8A8" />
            <path d="M8 66 C26 74, 42 88, 46 102 C30 96, 16 82, 8 66 Z" fill="#6FD1C2" />
          </svg>
          <svg viewBox="0 0 70 120" className="absolute top-[60%] -right-2 w-16 h-28 opacity-[0.42]" fill="none">
            <path d="M66 48 C44 36, 24 42, 16 56 C34 62, 52 58, 66 48 Z" fill="#2A9D8F" />
            <circle cx="24" cy="84" r="4.5" fill="#38B2AC" opacity="0.6" />
          </svg>
          <svg viewBox="0 0 150 130" className="absolute bottom-18 -left-2 w-36 h-30 opacity-[0.44]" fill="none">
            <path d="M16 112 C38 86, 68 74, 98 72" stroke="#0E8F7F" strokeWidth="2.4" strokeLinecap="round" />
            <path d="M44 88 C36 64, 56 50, 68 70 C60 80, 52 86, 44 88 Z" fill="#4DB8A8" />
            <path d="M70 76 C80 54, 104 54, 100 74 C88 78, 80 78, 70 76 Z" fill="#6FD1C2" />
          </svg>
        </>
      )}

      {/* 4. 晴空霜白：晴空软云 + 纸飞机轨迹 + 中段小云星点 + 底部云团 */}
      {themeId === 'minimal-frost' && (
        <>
          <svg viewBox="0 0 210 170" className="absolute -top-1 -right-2 w-52 h-42 opacity-[0.52]" fill="none">
            <path d="M98 66 C98 52, 112 42, 126 45 C134 31, 158 31, 166 45 C180 45, 190 54, 190 66 C190 78, 180 86, 166 86 L116 86 C104 86, 98 76, 98 66 Z" fill="#FFFFFF" stroke="#6E8AF4" strokeWidth="2.2" />
            <path d="M64 114 L102 98 L88 128 L82 116 Z" fill="#60A5FA" opacity="0.88" />
            <path d="M28 134 C44 128, 56 122, 68 118" stroke="#7AA2F7" strokeWidth="2" strokeDasharray="4 4" strokeLinecap="round" />
            <path d="M164 110 L167 118 L175 121 L167 124 L164 132 L161 124 L153 121 L161 118 Z" fill="#4457E8" opacity="0.65" />
          </svg>
          <svg viewBox="0 0 130 100" className="absolute top-3 -left-2 w-32 h-24 opacity-[0.48]" fill="none">
            <path d="M12 56 C12 46, 22 40, 32 42 C38 32, 54 32, 60 42 C70 42, 78 48, 78 56 C78 64, 70 70, 60 70 L24 70 C16 70, 12 64, 12 56 Z" fill="#FFFFFF" stroke="#93C5FD" strokeWidth="2" />
            <circle cx="96" cy="36" r="3.5" fill="#60A5FA" opacity="0.65" />
          </svg>
          <svg viewBox="0 0 70 110" className="absolute top-[46%] -right-1 w-16 h-26 opacity-[0.44]" fill="none">
            <path d="M36 28 L39 36 L47 39 L39 42 L36 50 L33 42 L25 39 L33 36 Z" fill="#4457E8" opacity="0.6" />
            <path d="M18 76 L46 66 L36 88 L32 79 Z" fill="#93C5FD" />
          </svg>
          <svg viewBox="0 0 150 110" className="absolute bottom-20 -left-2 w-36 h-26 opacity-[0.48]" fill="none">
            <path d="M16 66 C16 54, 28 46, 40 48 C48 36, 68 36, 76 48 C88 48, 98 56, 98 66 C98 76, 88 84, 76 84 L32 84 C22 84, 16 76, 16 66 Z" fill="#FFFFFF" stroke="#93C5FD" strokeWidth="2" />
          </svg>
        </>
      )}

      {/* 5. 雾霭浅灰：折纸鹤群 + 远山雾线 + 几何星点 */}
      {themeId === 'mist-gray' && (
        <>
          <svg viewBox="0 0 200 170" className="absolute -top-1 -right-2 w-48 h-42 opacity-[0.44]" fill="none">
            <polygon points="134,42 168,28 148,68" fill="#94A3B8" />
            <polygon points="134,42 100,54 148,68" fill="#CBD5E1" />
            <polygon points="148,68 176,78 160,52" fill="#64748B" />
            <polygon points="90,94 110,86 100,110" fill="#94A3B8" opacity="0.8" />
            <polygon points="90,94 72,102 100,110" fill="#CBD5E1" opacity="0.8" />
            <path d="M62 126 Q106 106 150 124 T196 120" stroke="#64748B" strokeWidth="2" strokeLinecap="round" opacity="0.6" />
          </svg>
          <svg viewBox="0 0 120 100" className="absolute top-3 -left-1 w-28 h-24 opacity-[0.38]" fill="none">
            <polygon points="36,34 58,26 46,52" fill="#94A3B8" />
            <polygon points="36,34 16,42 46,52" fill="#CBD5E1" />
            <circle cx="80" cy="48" r="3.5" fill="#475569" opacity="0.5" />
          </svg>
          <svg viewBox="0 0 70 110" className="absolute top-[52%] -right-1 w-16 h-26 opacity-[0.38]" fill="none">
            <polygon points="34,40 58,32 44,60" fill="#64748B" />
            <polygon points="34,40 16,48 44,60" fill="#CBD5E1" />
          </svg>
          <svg viewBox="0 0 180 110" className="absolute bottom-20 -left-2 w-44 h-28 opacity-[0.38]" fill="none">
            <path d="M0 84 Q42 42 88 70 T174 64" stroke="#475569" strokeWidth="2.4" fill="none" />
            <path d="M16 94 Q64 62 114 84" stroke="#94A3B8" strokeWidth="1.8" fill="none" />
          </svg>
        </>
      )}

      {/* 6. 鎏金墨黑：右上鎏金弯月星轨 + 左上金星 + 中段星尘 + 底部双星芒 */}
      {themeId === 'obsidian-ink' && (
        <>
          <svg viewBox="0 0 200 180" className="absolute -top-1 -right-2 w-50 h-44 opacity-[0.52]" fill="none">
            <path d="M154 24 A32 32 0 1 0 170 82 A25 25 0 1 1 154 24 Z" fill="#E5C478" />
            <path d="M102 44 L106 54 L116 58 L106 62 L102 72 L98 62 L88 58 L98 54 Z" fill="#FDE68A" />
            <path d="M144 106 L147 114 L155 117 L147 120 L144 128 L141 120 L133 117 L141 114 Z" fill="#E5C478" opacity="0.82" />
            <path d="M84 96 Q128 84 176 98" stroke="#E5C478" strokeWidth="1.2" strokeDasharray="3 4" opacity="0.55" />
            <circle cx="118" cy="88" r="2.6" fill="#F5F2EB" opacity="0.7" />
          </svg>
          <svg viewBox="0 0 110 100" className="absolute top-4 -left-1 w-26 h-24 opacity-[0.42]" fill="none">
            <path d="M32 30 L35 38 L43 41 L35 44 L32 52 L29 44 L21 41 L29 38 Z" fill="#E5C478" />
            <circle cx="64" cy="28" r="2.4" fill="#B8C4D9" />
            <circle cx="52" cy="64" r="2" fill="#E5C478" />
          </svg>
          <svg viewBox="0 0 60 120" className="absolute top-[48%] -left-1 w-14 h-28 opacity-[0.42]" fill="none">
            <path d="M24 44 L27 52 L35 55 L27 58 L24 66 L21 58 L13 55 L21 52 Z" fill="#E5C478" />
            <circle cx="34" cy="88" r="2.4" fill="#FDE68A" />
          </svg>
          <svg viewBox="0 0 130 110" className="absolute bottom-22 -left-1 w-32 h-26 opacity-[0.40]" fill="none">
            <path d="M36 46 L40 56 L50 60 L40 64 L36 74 L32 64 L22 60 L32 56 Z" fill="#E5C478" />
            <circle cx="72" cy="36" r="2.8" fill="#B8C4D9" />
            <circle cx="64" cy="80" r="2.2" fill="#E5C478" />
          </svg>
          <svg viewBox="0 0 100 100" className="absolute bottom-24 -right-1 w-24 h-24 opacity-[0.40]" fill="none">
            <path d="M58 40 A16 16 0 1 0 68 68 A12 12 0 1 1 58 40 Z" fill="#E5C478" opacity="0.78" />
            <circle cx="36" cy="58" r="2.2" fill="#FDE68A" />
          </svg>
        </>
      )}

      {/* 7. 柔雾星蓝：低饱和月光星球 + 细星轨连线 + 柔白流星 */}
      {themeId === 'cyber-neon' && (
        <>
          <svg viewBox="0 0 210 180" className="absolute -top-1 -right-2 w-52 h-44 opacity-[0.44]" fill="none">
            <circle cx="146" cy="56" r="21" fill="#96B8DF" opacity="0.52" />
            <ellipse cx="146" cy="56" rx="39" ry="10.5" transform="rotate(-18 146 56)" stroke="#B8A8D8" strokeWidth="2.2" />
            <path d="M76 34 L106 50 L90 82 L120 96" stroke="#A7BCD9" strokeWidth="1.2" strokeDasharray="3 3" opacity="0.65" />
            <circle cx="76" cy="34" r="2.8" fill="#E6ECF5" />
            <circle cx="106" cy="50" r="2.3" fill="#B8A8D8" />
            <circle cx="90" cy="82" r="2.6" fill="#96B8DF" />
            <path d="M132 118 L172 98" stroke="#DCE7F5" strokeWidth="1.8" strokeLinecap="round" opacity="0.7" />
          </svg>
          <svg viewBox="0 0 120 100" className="absolute top-3 -left-1 w-28 h-24 opacity-[0.38]" fill="none">
            <path d="M22 44 L52 28" stroke="#96B8DF" strokeWidth="1.8" strokeLinecap="round" />
            <circle cx="22" cy="44" r="2.8" fill="#E6ECF5" />
            <path d="M68 50 L71 57 L78 60 L71 63 L68 70 L65 63 L58 60 L65 57 Z" fill="#B8A8D8" />
          </svg>
          <svg viewBox="0 0 70 120" className="absolute top-[50%] -right-1 w-16 h-28 opacity-[0.36]" fill="none">
            <circle cx="42" cy="44" r="9.5" fill="#B8A8D8" opacity="0.48" />
            <ellipse cx="42" cy="44" rx="17" ry="4.6" transform="rotate(-16 42 44)" stroke="#96B8DF" strokeWidth="1.4" />
            <circle cx="24" cy="84" r="2.2" fill="#E6ECF5" />
          </svg>
          <svg viewBox="0 0 130 110" className="absolute bottom-22 left-1 w-32 h-26 opacity-[0.36]" fill="none">
            <path d="M24 58 L28 67 L37 71 L28 75 L24 84 L20 75 L11 71 L20 67 Z" fill="#96B8DF" />
            <circle cx="62" cy="46" r="2.6" fill="#B8A8D8" />
            <path d="M44 82 L76 68" stroke="#A7BCD9" strokeWidth="1.4" strokeLinecap="round" />
          </svg>
        </>
      )}

      {/* 8. 雾松墨绿：莫兰迪柔松针枝 + 柔和暖砂萤火 */}
      {themeId === 'aurora-pulse' && (
        <>
          <svg viewBox="0 0 200 180" className="absolute -top-2 -right-2 w-50 h-44 opacity-[0.44]" fill="none">
            <path d="M192 16 C160 36, 130 56, 98 72" stroke="#8EBFA7" strokeWidth="2.3" strokeLinecap="round" />
            <path d="M164 34 L150 14 M154 42 L134 28 M142 50 L158 70 M126 60 L108 46 M116 66 L130 86" stroke="#95C4AD" strokeWidth="1.9" strokeLinecap="round" />
            <circle cx="84" cy="92" r="4.8" fill="#DFCA91" opacity="0.82" />
            <circle cx="154" cy="108" r="3.6" fill="#EADBB0" opacity="0.72" />
            <circle cx="120" cy="126" r="2.8" fill="#95C4AD" opacity="0.72" />
          </svg>
          <svg viewBox="0 0 120 100" className="absolute top-3 -left-2 w-28 h-24 opacity-[0.38]" fill="none">
            <path d="M8 22 C28 34, 46 46, 62 56" stroke="#95C4AD" strokeWidth="2" strokeLinecap="round" />
            <path d="M26 32 L34 18 M40 42 L28 56" stroke="#7DAE96" strokeWidth="1.8" strokeLinecap="round" />
            <circle cx="76" cy="42" r="3.8" fill="#DFCA91" opacity="0.76" />
          </svg>
          <svg viewBox="0 0 60 120" className="absolute top-[48%] -left-1 w-14 h-28 opacity-[0.38]" fill="none">
            <circle cx="24" cy="40" r="3.8" fill="#DFCA91" opacity="0.76" />
            <circle cx="34" cy="78" r="2.8" fill="#95C4AD" opacity="0.68" />
          </svg>
          <svg viewBox="0 0 140 120" className="absolute bottom-20 -left-1 w-34 h-28 opacity-[0.38]" fill="none">
            <circle cx="42" cy="56" r="4.2" fill="#DFCA91" opacity="0.8" />
            <circle cx="72" cy="36" r="3" fill="#95C4AD" opacity="0.72" />
            <path d="M18 96 C38 76, 60 76, 78 92" stroke="#95C4AD" strokeWidth="2.1" strokeLinecap="round" />
          </svg>
        </>
      )}

      {/* 9. 暮霭烟棕：温柔低饱和落日 + 干枯玫瑰暮云 + 归燕 */}
      {themeId === 'sunset-vapor' && (
        <>
          <svg viewBox="0 0 210 170" className="absolute -top-1 -right-2 w-52 h-42 opacity-[0.44]" fill="none">
            <circle cx="156" cy="56" r="26" fill="#DDA88E" opacity="0.54" />
            <path d="M96 82 C96 72, 106 66, 118 68 C126 58, 144 58, 152 68 C164 68, 174 74, 174 82 C174 90, 164 94, 152 94 L110 94 C100 94, 96 88, 96 82 Z" fill="#CCA0AE" opacity="0.46" />
            <path d="M72 42 Q80 34 88 42 Q96 34 104 42" stroke="#F0DFD3" strokeWidth="1.9" strokeLinecap="round" />
            <path d="M114 26 Q120 20 126 26 Q132 20 138 26" stroke="#F0DFD3" strokeWidth="1.6" strokeLinecap="round" opacity="0.72" />
          </svg>
          <svg viewBox="0 0 120 100" className="absolute top-4 -left-1 w-28 h-24 opacity-[0.36]" fill="none">
            <path d="M20 40 Q28 32 34 40 Q40 32 48 40" stroke="#DDA88E" strokeWidth="1.8" strokeLinecap="round" />
            <circle cx="72" cy="54" r="3" fill="#CCA0AE" opacity="0.62" />
          </svg>
          <svg viewBox="0 0 70 110" className="absolute top-[52%] -right-1 w-16 h-26 opacity-[0.36]" fill="none">
            <path d="M16 56 C26 48, 44 48, 56 56" stroke="#DDA88E" strokeWidth="2.1" strokeLinecap="round" />
            <path d="M24 38 Q30 32 36 38 Q42 32 48 38" stroke="#F0DFD3" strokeWidth="1.6" strokeLinecap="round" />
          </svg>
          <svg viewBox="0 0 150 110" className="absolute bottom-20 -left-1 w-36 h-26 opacity-[0.36]" fill="none">
            <path d="M14 72 C30 56, 56 56, 72 68 C86 60, 106 64, 118 76" stroke="#DDA88E" strokeWidth="2.2" strokeLinecap="round" />
          </svg>
        </>
      )}

      {/* 10. 暖咖雾茶：温柔燕麦茶枝 + 柔咖豆 */}
      {themeId === 'matrix-mono' && (
        <>
          <svg viewBox="0 0 200 180" className="absolute -top-1 -right-2 w-50 h-44 opacity-[0.44]" fill="none">
            <path d="M184 18 C156 38, 132 54, 102 72" stroke="#A2B89B" strokeWidth="2.3" strokeLinecap="round" />
            <path d="M154 38 C144 16, 122 18, 128 38 C136 44, 148 44, 154 38 Z" fill="#A2B89B" />
            <path d="M132 56 C140 78, 160 74, 158 56 C148 50, 140 52, 132 56 Z" fill="#82997C" />
            <g transform="translate(124 106) rotate(-25)">
              <ellipse cx="0" cy="0" rx="12.5" ry="8.5" fill="#CEB792" opacity="0.78" />
              <path d="M-9.5 0 Q0 4 9.5 0" stroke="#22201B" strokeWidth="1.6" />
            </g>
          </svg>
          <svg viewBox="0 0 120 100" className="absolute top-3 -left-1 w-28 h-24 opacity-[0.38]" fill="none">
            <g transform="translate(36 40) rotate(18)">
              <ellipse cx="0" cy="0" rx="10.5" ry="7.5" fill="#CEB792" opacity="0.72" />
              <path d="M-8 0 Q0 3 8 0" stroke="#22201B" strokeWidth="1.5" />
            </g>
            <path d="M62 46 C72 30, 88 34, 82 50 C74 54, 66 52, 62 46 Z" fill="#A2B89B" />
          </svg>
          <svg viewBox="0 0 70 110" className="absolute top-[50%] -right-1 w-16 h-26 opacity-[0.36]" fill="none">
            <path d="M60 44 C42 32, 24 38, 22 54 C38 58, 52 54, 60 44 Z" fill="#A2B89B" />
            <circle cx="32" cy="80" r="3" fill="#CEB792" opacity="0.7" />
          </svg>
          <svg viewBox="0 0 140 110" className="absolute bottom-20 -left-1 w-34 h-26 opacity-[0.36]" fill="none">
            <g transform="translate(46 58) rotate(22)">
              <ellipse cx="0" cy="0" rx="11.5" ry="8" fill="#CEB792" opacity="0.74" />
              <path d="M-8.5 0 Q0 3.2 8.5 0" stroke="#22201B" strokeWidth="1.5" />
            </g>
            <path d="M70 50 C82 32, 100 36, 94 52 C84 56, 76 54, 70 50 Z" fill="#A2B89B" />
          </svg>
        </>
      )}
    </div>
  );
});
