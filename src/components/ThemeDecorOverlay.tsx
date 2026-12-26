import React from 'react';
import { ThemeId } from '../types/ledger';

interface ThemeDecorOverlayProps {
  themeId: ThemeId;
}

/**
 * 10 套主题皮肤专属手绘风氛围小贴片（纯离线矢量 SVG，零网络开销、不遮挡正文阅读）：
 * - 右上角与左下角轻柔手绘贴片 + 散落微元素，每切换一款皮肤都拥有截然不同的手账仪式感！
 */
export const ThemeDecorOverlay: React.FC<ThemeDecorOverlayProps> = ({ themeId }) => {
  return (
    <div
      className="pointer-events-none select-none absolute inset-0 overflow-hidden"
      style={{ zIndex: 0 }}
      aria-hidden="true"
    >
      {/* 1. 暖杏纸白（默认）：手绘热茶杯、暖杏叶枝、小手账邮票与焦糖星点 */}
      {themeId === 'warm-latte' && (
        <>
          <svg
            viewBox="0 0 180 160"
            className="absolute -top-2 -right-3 w-44 h-40 opacity-[0.38]"
            fill="none"
          >
            {/* 手绘杏色枝条与温暖叶片 */}
            <path
              d="M172 18 C142 36, 118 52, 86 62"
              stroke="#B86B35"
              strokeWidth="2.4"
              strokeLinecap="round"
            />
            <path d="M142 36 C132 14, 110 14, 114 34 C124 42, 136 42, 142 36 Z" fill="#E6A96B" />
            <path d="M120 50 C128 72, 148 70, 146 52 C138 46, 128 46, 120 50 Z" fill="#D58A4A" />
            <path d="M98 58 C88 38, 68 42, 74 60 C82 65, 92 64, 98 58 Z" fill="#F0C28A" />
            <circle cx="155" cy="64" r="5" fill="#E3923F" opacity="0.65" />
            <circle cx="72" cy="84" r="3.5" fill="#C2671E" opacity="0.5" />
            {/* 手绘小星星 */}
            <path
              d="M108 92 L111 99 L118 102 L111 105 L108 112 L105 105 L98 102 L105 99 Z"
              fill="#D9822B"
              opacity="0.55"
            />
          </svg>
          <svg
            viewBox="0 0 150 130"
            className="absolute bottom-20 -left-3 w-36 h-32 opacity-[0.30]"
            fill="none"
          >
            {/* 左下角手绘小暖茶杯 + 袅袅热气 */}
            <path d="M46 42 C43 32, 51 28, 48 18" stroke="#C2671E" strokeWidth="2.2" strokeLinecap="round" />
            <path d="M62 40 C59 30, 67 26, 64 16" stroke="#D98A48" strokeWidth="2.2" strokeLinecap="round" />
            <rect x="28" y="48" width="54" height="44" rx="14" fill="#F2C89B" stroke="#B86B35" strokeWidth="2.2" />
            <path d="M82 58 C97 58, 97 80, 82 80" stroke="#B86B35" strokeWidth="2.4" strokeLinecap="round" />
            <ellipse cx="55" cy="96" rx="34" ry="7" fill="#E3B382" opacity="0.7" />
            <circle cx="108" cy="48" r="4" fill="#C2671E" opacity="0.45" />
          </svg>
        </>
      )}

      {/* 2. 樱花初雪：手绘垂樱枝条 + 飘落五瓣樱花贴片 */}
      {themeId === 'sakura-mist' && (
        <>
          <svg
            viewBox="0 0 200 180"
            className="absolute -top-2 -right-2 w-48 h-44 opacity-[0.46]"
            fill="none"
          >
            {/* 樱花深棕手绘细枝 */}
            <path d="M196 14 C162 28, 128 46, 84 56" stroke="#9B536D" strokeWidth="2.6" strokeLinecap="round" />
            <path d="M148 34 C144 58, 134 78, 118 92" stroke="#9B536D" strokeWidth="2" strokeLinecap="round" />
            {/* 盛开五瓣樱花 1 */}
            <g transform="translate(154 36)">
              {[0, 72, 144, 216, 288].map((deg) => (
                <path
                  key={deg}
                  d="M0 -3 C-7 -12, -6 -22, 0 -20 C6 -22, 7 -12, 0 -3 Z"
                  fill="#F7A8C8"
                  stroke="#E06296"
                  strokeWidth="1"
                  transform={`rotate(${deg})`}
                />
              ))}
              <circle cx="0" cy="0" r="3.5" fill="#FCE7A2" />
            </g>
            {/* 盛开五瓣樱花 2 */}
            <g transform="translate(116 64) scale(0.82)">
              {[0, 72, 144, 216, 288].map((deg) => (
                <path
                  key={deg}
                  d="M0 -3 C-7 -12, -6 -22, 0 -20 C6 -22, 7 -12, 0 -3 Z"
                  fill="#FBC0D8"
                  stroke="#E06296"
                  strokeWidth="1"
                  transform={`rotate(${deg})`}
                />
              ))}
              <circle cx="0" cy="0" r="3.5" fill="#FDE68A" />
            </g>
            {/* 飘落的单瓣樱花 */}
            <path d="M74 86 C64 82, 58 92, 68 98 C74 100, 78 92, 74 86 Z" fill="#F48FB1" />
            <path d="M158 106 C150 100, 142 110, 152 118 C160 118, 162 110, 158 106 Z" fill="#F8BBD0" />
            <path d="M102 126 C96 120, 88 128, 96 136 C103 136, 106 130, 102 126 Z" fill="#F48FB1" opacity="0.7" />
          </svg>
          <svg
            viewBox="0 0 150 140"
            className="absolute bottom-20 -left-2 w-36 h-32 opacity-[0.42]"
            fill="none"
          >
            <g transform="translate(46 84) rotate(-18) scale(0.9)">
              {[0, 72, 144, 216, 288].map((deg) => (
                <path
                  key={deg}
                  d="M0 -3 C-7 -12, -6 -22, 0 -20 C6 -22, 7 -12, 0 -3 Z"
                  fill="#F7A8C8"
                  stroke="#DE4E86"
                  strokeWidth="1"
                  transform={`rotate(${deg})`}
                />
              ))}
              <circle cx="0" cy="0" r="3.5" fill="#FDE68A" />
            </g>
            <path d="M98 62 C90 56, 84 66, 94 74 C101 74, 102 66, 98 62 Z" fill="#F48FB1" opacity="0.8" />
            <path d="M76 34 C70 30, 66 38, 74 44 C79 44, 80 38, 76 34 Z" fill="#F8BBD0" />
          </svg>
        </>
      )}

      {/* 3. 天青竹韵：水墨青竹枝叶 + 清晨露珠 */}
      {themeId === 'celadon-light' && (
        <>
          <svg
            viewBox="0 0 180 180"
            className="absolute -top-2 -right-2 w-44 h-44 opacity-[0.38]"
            fill="none"
          >
            <path d="M154 6 L144 134" stroke="#0E8F7F" strokeWidth="3.2" strokeLinecap="round" />
            <path d="M148 50 L158 51" stroke="#0B6B5F" strokeWidth="2.5" strokeLinecap="round" />
            <path d="M145 96 L154 97" stroke="#0B6B5F" strokeWidth="2.5" strokeLinecap="round" />
            <path d="M148 48 C122 36, 94 42, 82 58 C104 60, 130 58, 148 48 Z" fill="#4DB8A8" />
            <path d="M146 60 C124 68, 102 84, 96 102 C116 94, 136 80, 146 60 Z" fill="#2A9D8F" />
            <path d="M152 34 C166 20, 176 24, 174 40 C166 44, 158 42, 152 34 Z" fill="#6FD1C2" />
            <circle cx="96" cy="116" r="4" fill="#38B2AC" opacity="0.6" />
          </svg>
          <svg
            viewBox="0 0 140 120"
            className="absolute bottom-20 -left-2 w-32 h-28 opacity-[0.32]"
            fill="none"
          >
            <path d="M18 104 C38 82, 66 72, 92 70" stroke="#0E8F7F" strokeWidth="2.2" strokeLinecap="round" />
            <path d="M44 84 C36 62, 54 50, 64 68 C58 78, 52 82, 44 84 Z" fill="#4DB8A8" />
            <path d="M68 74 C76 54, 98 54, 94 72 C84 76, 76 76, 68 74 Z" fill="#6FD1C2" />
          </svg>
        </>
      )}

      {/* 4. 晴空霜白：手绘软云朵 + 纸飞机与冰晶星点 */}
      {themeId === 'minimal-frost' && (
        <>
          <svg
            viewBox="0 0 190 150"
            className="absolute -top-1 -right-2 w-44 h-36 opacity-[0.40]"
            fill="none"
          >
            <path
              d="M92 66 C92 54, 104 46, 116 48 C122 36, 142 36, 148 48 C160 48, 168 56, 168 66 C168 76, 160 82, 148 82 L106 82 C96 82, 92 74, 92 66 Z"
              fill="#FFFFFF"
              stroke="#7C96F2"
              strokeWidth="2"
            />
            <path d="M64 106 L94 94 L82 118 L78 108 Z" fill="#60A5FA" opacity="0.8" />
            <path d="M36 122 C48 118, 58 114, 68 110" stroke="#93C5FD" strokeWidth="1.8" strokeDasharray="4 4" strokeLinecap="round" />
            <path d="M148 102 L150 108 L156 110 L150 112 L148 118 L146 112 L140 110 L146 108 Z" fill="#4457E8" opacity="0.55" />
          </svg>
          <svg
            viewBox="0 0 140 100"
            className="absolute bottom-22 -left-2 w-32 h-24 opacity-[0.36]"
            fill="none"
          >
            <path
              d="M16 64 C16 54, 26 48, 36 50 C42 40, 58 40, 64 50 C74 50, 82 56, 82 64 C82 72, 74 78, 64 78 L28 78 C20 78, 16 72, 16 64 Z"
              fill="#FFFFFF"
              stroke="#93C5FD"
              strokeWidth="2"
            />
          </svg>
        </>
      )}

      {/* 5. 雾霭浅灰：极简手绘折纸鹤 + 远山雾线 */}
      {themeId === 'mist-gray' && (
        <>
          <svg
            viewBox="0 0 180 150"
            className="absolute -top-1 -right-2 w-44 h-36 opacity-[0.32]"
            fill="none"
          >
            {/* 手绘几何小纸鹤 */}
            <polygon points="124,42 152,32 136,64" fill="#94A3B8" />
            <polygon points="124,42 96,52 136,64" fill="#CBD5E1" />
            <polygon points="136,64 160,72 146,50" fill="#64748B" />
            <path d="M62 94 Q102 74 142 92 T182 88" stroke="#64748B" strokeWidth="1.8" strokeLinecap="round" opacity="0.55" />
            <circle cx="96" cy="36" r="3" fill="#475569" opacity="0.45" />
          </svg>
          <svg
            viewBox="0 0 150 100"
            className="absolute bottom-22 -left-2 w-36 h-24 opacity-[0.26]"
            fill="none"
          >
            <path d="M0 78 Q38 42 78 66 T146 62" stroke="#475569" strokeWidth="2.2" fill="none" />
            <path d="M14 86 Q56 58 98 78" stroke="#94A3B8" strokeWidth="1.6" fill="none" />
          </svg>
        </>
      )}

      {/* 6. 鎏金墨黑：手绘鎏金弯月 + 闪耀星芒 */}
      {themeId === 'obsidian-ink' && (
        <>
          <svg
            viewBox="0 0 180 160"
            className="absolute -top-1 -right-2 w-44 h-40 opacity-[0.38]"
            fill="none"
          >
            <path
              d="M142 26 A28 28 0 1 0 156 76 A22 22 0 1 1 142 26 Z"
              fill="#E5C478"
            />
            <path d="M98 44 L101 52 L109 55 L101 58 L98 66 L95 58 L87 55 L95 52 Z" fill="#FDE68A" />
            <path d="M132 100 L134 105 L139 107 L134 109 L132 114 L130 109 L125 107 L130 105 Z" fill="#E5C478" opacity="0.7" />
            <circle cx="116" cy="84" r="2.2" fill="#F5F2EB" opacity="0.6" />
          </svg>
          <svg
            viewBox="0 0 120 100"
            className="absolute bottom-24 -left-1 w-28 h-24 opacity-[0.28]"
            fill="none"
          >
            <path d="M36 46 L39 54 L47 57 L39 60 L36 68 L33 60 L25 57 L33 54 Z" fill="#E5C478" />
            <circle cx="66" cy="36" r="2.4" fill="#B8C4D9" />
            <circle cx="58" cy="74" r="1.8" fill="#E5C478" />
          </svg>
        </>
      )}

      {/* 7. 深海星夜：土星小星球 + 星座连线 + 流星 */}
      {themeId === 'cyber-neon' && (
        <>
          <svg
            viewBox="0 0 190 160"
            className="absolute -top-1 -right-2 w-44 h-40 opacity-[0.40]"
            fill="none"
          >
            <circle cx="136" cy="54" r="20" fill="#5BC0F8" opacity="0.55" />
            <ellipse cx="136" cy="54" rx="36" ry="10" transform="rotate(-18 136 54)" stroke="#A78BFA" strokeWidth="2.4" />
            <path d="M76 34 L102 48 L88 76" stroke="#93C5FD" strokeWidth="1.2" strokeDasharray="3 3" opacity="0.65" />
            <circle cx="76" cy="34" r="2.8" fill="#E0F2FE" />
            <circle cx="102" cy="48" r="2.2" fill="#A78BFA" />
            <circle cx="88" cy="76" r="2.6" fill="#5BC0F8" />
            <path d="M126 106 L158 90" stroke="#E0F2FE" strokeWidth="1.8" strokeLinecap="round" opacity="0.7" />
          </svg>
          <svg
            viewBox="0 0 120 100"
            className="absolute bottom-24 left-1 w-28 h-24 opacity-[0.30]"
            fill="none"
          >
            <path d="M24 58 L27 65 L34 68 L27 71 L24 78 L21 71 L14 68 L21 65 Z" fill="#5BC0F8" />
            <circle cx="56" cy="46" r="2.5" fill="#A78BFA" />
          </svg>
        </>
      )}

      {/* 8. 静谧松林：手绘松叶枝 + 暖黄流萤微光 */}
      {themeId === 'aurora-pulse' && (
        <>
          <svg
            viewBox="0 0 180 160"
            className="absolute -top-2 -right-2 w-44 h-40 opacity-[0.40]"
            fill="none"
          >
            <path d="M174 16 C146 34, 120 52, 92 66" stroke="#4ADE80" strokeWidth="2.2" strokeLinecap="round" />
            <path d="M150 32 L138 14 M142 38 L124 26 M132 45 L146 62 M118 53 L102 42 M110 58 L122 76" stroke="#5CE09B" strokeWidth="2" strokeLinecap="round" />
            <circle cx="82" cy="84" r="4.5" fill="#FDE047" opacity="0.85" />
            <circle cx="144" cy="96" r="3.5" fill="#FEF08A" opacity="0.75" />
            <circle cx="114" cy="112" r="2.5" fill="#5CE09B" opacity="0.7" />
          </svg>
          <svg
            viewBox="0 0 130 110"
            className="absolute bottom-22 -left-1 w-32 h-28 opacity-[0.34]"
            fill="none"
          >
            <circle cx="38" cy="56" r="4.5" fill="#FDE047" opacity="0.8" />
            <circle cx="64" cy="36" r="3" fill="#5CE09B" opacity="0.7" />
            <path d="M18 92 C34 74, 54 74, 68 88" stroke="#5CE09B" strokeWidth="2" strokeLinecap="round" />
          </svg>
        </>
      )}

      {/* 9. 晚霞暖棕：手绘温柔日落 + 蜜桃云朵 + 归燕 */}
      {themeId === 'sunset-vapor' && (
        <>
          <svg
            viewBox="0 0 190 150"
            className="absolute -top-1 -right-2 w-44 h-36 opacity-[0.38]"
            fill="none"
          >
            <circle cx="144" cy="54" r="24" fill="#F39C6B" opacity="0.55" />
            <path
              d="M92 78 C92 70, 100 64, 110 66 C116 58, 132 58, 138 66 C148 66, 156 72, 156 78 C156 84, 148 88, 138 88 L104 88 C96 88, 92 84, 92 78 Z"
              fill="#F07D9E"
              opacity="0.45"
            />
            <path d="M74 42 Q82 34 88 42 Q94 34 102 42" stroke="#FDE2C8" strokeWidth="2" strokeLinecap="round" />
            <path d="M110 28 Q115 22 120 28 Q125 22 130 28" stroke="#FDE2C8" strokeWidth="1.6" strokeLinecap="round" opacity="0.7" />
          </svg>
          <svg
            viewBox="0 0 140 100"
            className="absolute bottom-22 -left-1 w-32 h-24 opacity-[0.28]"
            fill="none"
          >
            <path d="M14 68 C26 56, 48 56, 62 66 C74 60, 92 62, 102 72" stroke="#F39C6B" strokeWidth="2.4" strokeLinecap="round" />
          </svg>
        </>
      )}

      {/* 10. 抹茶暗咖：手绘抹茶嫩叶 + 咖啡豆点缀 */}
      {themeId === 'matrix-mono' && (
        <>
          <svg
            viewBox="0 0 180 160"
            className="absolute -top-1 -right-2 w-44 h-40 opacity-[0.38]"
            fill="none"
          >
            <path d="M168 18 C144 36, 122 50, 96 66" stroke="#8BC992" strokeWidth="2.4" strokeLinecap="round" />
            <path d="M142 36 C132 16, 114 18, 118 36 C126 42, 136 42, 142 36 Z" fill="#8BC992" />
            <path d="M122 52 C128 72, 146 68, 144 52 C136 46, 128 48, 122 52 Z" fill="#6AA873" />
            {/* 烘焙咖啡豆贴片 */}
            <g transform="translate(114 96) rotate(-25)">
              <ellipse cx="0" cy="0" rx="11" ry="8" fill="#D4B483" opacity="0.72" />
              <path d="M-9 0 Q0 4 9 0" stroke="#1E241E" strokeWidth="1.6" />
            </g>
          </svg>
          <svg
            viewBox="0 0 130 100"
            className="absolute bottom-22 -left-1 w-32 h-24 opacity-[0.30]"
            fill="none"
          >
            <g transform="translate(42 54) rotate(20)">
              <ellipse cx="0" cy="0" rx="10" ry="7" fill="#D4B483" opacity="0.7" />
              <path d="M-8 0 Q0 3 8 0" stroke="#1E241E" strokeWidth="1.5" />
            </g>
            <path d="M64 46 C74 30, 90 34, 84 48 C76 52, 68 50, 64 46 Z" fill="#8BC992" />
          </svg>
        </>
      )}
    </div>
  );
};
