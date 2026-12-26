import React from 'react';
import { DiaryMood, DiaryWeather } from '../types/ledger';

interface HandDrawnMoodIconProps {
  mood: DiaryMood;
  size?: number;
  className?: string;
}

/**
 * 原创吉卜力手绘水彩风「12款圆脸小团子心情插画」
 * 统一暖棕手绘描边 (#5E432C) + 温润水彩渐层 + 柔和腮红与表情细节，彻底替代生硬系统 Emoji
 */
export const HandDrawnMoodIcon: React.FC<HandDrawnMoodIconProps> = ({
  mood,
  size = 22,
  className = '',
}) => {
  const stroke = '#5A3F29';

  switch (mood) {
    case 'great':
      // 开心充实：暖阳金黄小团子，弯弯月牙笑眼 + 灿烂大笑 + 头顶阳光光芒
      return (
        <svg width={size} height={size} viewBox="0 0 36 36" fill="none" className={className} aria-hidden="true">
          {/* 头顶小光芒 */}
          <path d="M18 2.2V5M9.5 5.4L11.2 7.5M26.5 5.4L24.8 7.5" stroke="#E59A2B" strokeWidth="1.7" strokeLinecap="round" />
          {/* 脸蛋 */}
          <circle cx="18" cy="19.5" r="12" fill="#FFE7A8" stroke={stroke} strokeWidth="1.7" />
          <ellipse cx="14.5" cy="14" rx="5.5" ry="3.2" fill="#FFF8DD" opacity="0.72" />
          {/* 腮红 */}
          <ellipse cx="11.2" cy="21.2" rx="2.7" ry="1.6" fill="#FF9E8A" opacity="0.78" />
          <ellipse cx="24.8" cy="21.2" rx="2.7" ry="1.6" fill="#FF9E8A" opacity="0.78" />
          {/* 弯弯笑眼 */}
          <path d="M11.6 18.2C12.4 16.4 14.5 16.4 15.3 18.2" stroke={stroke} strokeWidth="1.7" strokeLinecap="round" />
          <path d="M20.7 18.2C21.5 16.4 23.6 16.4 24.4 18.2" stroke={stroke} strokeWidth="1.7" strokeLinecap="round" />
          {/* 开心张嘴笑 */}
          <path d="M14.4 21.8C15.4 25.3 20.6 25.3 21.6 21.8Z" fill="#F07B67" stroke={stroke} strokeWidth="1.4" strokeLinejoin="round" />
        </svg>
      );

    case 'sweet':
      // 甜蜜心动：粉樱水彩小团子，桃花弯眼 + 甜甜酒窝 + 右上飘浮小桃心
      return (
        <svg width={size} height={size} viewBox="0 0 36 36" fill="none" className={className} aria-hidden="true">
          <circle cx="17.2" cy="19.8" r="11.8" fill="#FFDCE5" stroke={stroke} strokeWidth="1.7" />
          <ellipse cx="13.8" cy="14.3" rx="5" ry="2.8" fill="#FFF4F7" opacity="0.8" />
          {/* 双颊桃粉腮红 */}
          <ellipse cx="10.8" cy="21.5" rx="2.8" ry="1.7" fill="#F47A9E" opacity="0.62" />
          <ellipse cx="23.6" cy="21.5" rx="2.8" ry="1.7" fill="#F47A9E" opacity="0.62" />
          {/* 甜蜜弯眼 */}
          <path d="M11.4 18.4C12.2 17 14 17 14.8 18.4" stroke={stroke} strokeWidth="1.65" strokeLinecap="round" />
          <path d="M19.6 18.4C20.4 17 22.2 17 23 18.4" stroke={stroke} strokeWidth="1.65" strokeLinecap="round" />
          {/* 甜甜小猫笑嘴 */}
          <path d="M14.6 22C15.5 23.4 16.6 23.4 17.2 22.3C17.8 23.4 18.9 23.4 19.8 22" stroke={stroke} strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
          {/* 右上小爱心 */}
          <path d="M29.4 6.6C28.3 5.2 26.2 5.6 26.2 7.4C26.2 9.1 29.4 11.2 29.4 11.2C29.4 11.2 32.6 9.1 32.6 7.4C32.6 5.6 30.5 5.2 29.4 6.6Z" fill="#F4628C" stroke={stroke} strokeWidth="1.15" strokeLinejoin="round" />
        </svg>
      );

    case 'healing':
      // 治愈松弛：暖橘杏色小团子，温柔闭目舒展 + 头顶小嫩芽
      return (
        <svg width={size} height={size} viewBox="0 0 36 36" fill="none" className={className} aria-hidden="true">
          {/* 头顶治愈小嫩芽 */}
          <path d="M18 8.2V4.8" stroke="#629453" strokeWidth="1.6" strokeLinecap="round" />
          <path d="M18 5.8C15.4 3 12.2 3.8 12.8 6.4C14.2 7.2 16.4 7 18 5.8Z" fill="#9FD086" stroke="#5A7D49" strokeWidth="1.1" />
          <path d="M18 5.6C20.6 2.8 23.6 3.8 22.8 6.3C21.4 7.1 19.5 6.8 18 5.6Z" fill="#B5DF9C" stroke="#5A7D49" strokeWidth="1.1" />
          <circle cx="18" cy="20.2" r="11.8" fill="#FFE0C2" stroke={stroke} strokeWidth="1.7" />
          <ellipse cx="14.5" cy="14.8" rx="4.8" ry="2.6" fill="#FFF6EC" opacity="0.75" />
          <ellipse cx="11.4" cy="22" rx="2.7" ry="1.6" fill="#F59B6E" opacity="0.65" />
          <ellipse cx="24.6" cy="22" rx="2.7" ry="1.6" fill="#F59B6E" opacity="0.65" />
          {/* 舒服舒展闭眼弧线 */}
          <path d="M11.6 18.8C12.5 20.1 14.3 20.1 15.2 18.8" stroke={stroke} strokeWidth="1.65" strokeLinecap="round" />
          <path d="M20.8 18.8C21.7 20.1 23.5 20.1 24.4 18.8" stroke={stroke} strokeWidth="1.65" strokeLinecap="round" />
          <path d="M15.6 23.2C16.8 24.5 19.2 24.5 20.4 23.2" stroke={stroke} strokeWidth="1.6" strokeLinecap="round" />
        </svg>
      );

    case 'steady':
      // 平静惬意：温润青瓷奶油团子，安心圆圆笑眼 + 恬淡浅笑
      return (
        <svg width={size} height={size} viewBox="0 0 36 36" fill="none" className={className} aria-hidden="true">
          <circle cx="18" cy="18.8" r="12.2" fill="#E6F4E3" stroke={stroke} strokeWidth="1.7" />
          <ellipse cx="14.5" cy="13.2" rx="5.2" ry="2.8" fill="#F8FFF5" opacity="0.82" />
          <ellipse cx="11.3" cy="20.8" rx="2.5" ry="1.5" fill="#F5A793" opacity="0.58" />
          <ellipse cx="24.7" cy="20.8" rx="2.5" ry="1.5" fill="#F5A793" opacity="0.58" />
          <circle cx="13.6" cy="17.8" r="1.45" fill={stroke} />
          <circle cx="22.4" cy="17.8" r="1.45" fill={stroke} />
          <circle cx="14.1" cy="17.2" r="0.45" fill="#FFFFFF" />
          <circle cx="22.9" cy="17.2" r="0.45" fill="#FFFFFF" />
          <path d="M15.2 21.8C16.5 23.1 19.5 23.1 20.8 21.8" stroke={stroke} strokeWidth="1.6" strokeLinecap="round" />
        </svg>
      );

    case 'cozy':
      // 慵懒慢调：焦糖拿铁小团子，半眯懒洋洋眼皮 + 软萌小波浪嘴 + 右侧小困泡
      return (
        <svg width={size} height={size} viewBox="0 0 36 36" fill="none" className={className} aria-hidden="true">
          <circle cx="17.4" cy="19.5" r="11.8" fill="#F3DFC6" stroke={stroke} strokeWidth="1.7" />
          <ellipse cx="14" cy="14" rx="4.8" ry="2.6" fill="#FFF7EC" opacity="0.72" />
          <ellipse cx="11.2" cy="21.4" rx="2.4" ry="1.4" fill="#E59876" opacity="0.6" />
          <ellipse cx="23.6" cy="21.4" rx="2.4" ry="1.4" fill="#E59876" opacity="0.6" />
          {/* 懒洋洋半睁眼 */}
          <path d="M11.2 17.6H15.2" stroke={stroke} strokeWidth="1.65" strokeLinecap="round" />
          <path d="M19.6 17.6H23.6" stroke={stroke} strokeWidth="1.65" strokeLinecap="round" />
          <circle cx="13.2" cy="18.7" r="1.05" fill={stroke} />
          <circle cx="21.6" cy="18.7" r="1.05" fill={stroke} />
          {/* 软萌惬意小波浪嘴 */}
          <path d="M14.8 22.6Q16.1 23.7 17.4 22.6Q18.7 23.7 20 22.6" stroke={stroke} strokeWidth="1.5" strokeLinecap="round" />
          {/* 小憩 z 字 / 泡泡 */}
          <path d="M27.8 8.2H31.2L28 11.4H31.4" stroke="#A67449" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );

    case 'inspired':
      // 灵感清风：晴空奶蓝小团子，亮晶晶星星眼 + 惊喜小嘴 + 右上闪耀灵感小星星
      return (
        <svg width={size} height={size} viewBox="0 0 36 36" fill="none" className={className} aria-hidden="true">
          <circle cx="17.2" cy="19.6" r="11.8" fill="#DCF1FF" stroke={stroke} strokeWidth="1.7" />
          <ellipse cx="13.8" cy="14.2" rx="4.8" ry="2.6" fill="#F7FCFF" opacity="0.85" />
          <ellipse cx="10.8" cy="21.6" rx="2.4" ry="1.4" fill="#FF9FA8" opacity="0.58" />
          <ellipse cx="23.6" cy="21.6" rx="2.4" ry="1.4" fill="#FF9FA8" opacity="0.58" />
          {/* 亮晶晶星星眼 */}
          <path d="M13 15.8L13.6 17.4L15.2 18L13.6 18.6L13 20.2L12.4 18.6L10.8 18L12.4 17.4Z" fill={stroke} />
          <path d="M21.4 15.8L22 17.4L23.6 18L22 18.6L21.4 20.2L20.8 18.6L19.2 18L20.8 17.4Z" fill={stroke} />
          <ellipse cx="17.2" cy="22.8" rx="1.9" ry="1.6" fill="#F28A7B" stroke={stroke} strokeWidth="1.2" />
          {/* 头顶闪耀灵感星 */}
          <path d="M29.4 4.2L30.5 7.2L33.5 8.3L30.5 9.4L29.4 12.4L28.3 9.4L25.3 8.3L28.3 7.2Z" fill="#F7C548" stroke="#B67B1A" strokeWidth="0.9" strokeLinejoin="round" />
        </svg>
      );

    case 'cloudy_calm':
      // 放空发呆：云朵奶白灰蓝小团子，侧望呆萌豆眼 + 小圈发呆嘴 + 头顶小云朵
      return (
        <svg width={size} height={size} viewBox="0 0 36 36" fill="none" className={className} aria-hidden="true">
          <circle cx="17.2" cy="20.2" r="11.6" fill="#E8EEF7" stroke={stroke} strokeWidth="1.7" />
          <ellipse cx="14" cy="14.8" rx="4.6" ry="2.4" fill="#FFFFFF" opacity="0.82" />
          <ellipse cx="11.2" cy="22" rx="2.2" ry="1.3" fill="#B5C7E3" opacity="0.65" />
          <ellipse cx="23.2" cy="22" rx="2.2" ry="1.3" fill="#B5C7E3" opacity="0.65" />
          {/* 望向右上角发呆眼 */}
          <circle cx="14.2" cy="18.2" r="1.4" fill={stroke} />
          <circle cx="21.6" cy="18.2" r="1.4" fill={stroke} />
          <circle cx="17.5" cy="22.8" r="1.5" stroke={stroke} strokeWidth="1.4" />
          {/* 头顶飘浮放空小云 */}
          <path d="M24.2 10.6H30.8C32 10.6 32.8 9.8 32.8 8.7C32.8 7.6 31.9 6.8 30.8 6.8C30.5 5.4 29.2 4.5 27.7 4.6C26.4 4.7 25.4 5.6 25.1 6.8C24 6.9 23.2 7.7 23.2 8.7C23.2 9.8 23.7 10.6 24.2 10.6Z" fill="#FFFFFF" stroke="#7E97B8" strokeWidth="1.2" />
        </svg>
      );

    case 'caution':
      // 略微忙碌：暖琥珀小团子，努力微皱小眉 + 颊边一滴水彩小汗珠 + 抿嘴努力
      return (
        <svg width={size} height={size} viewBox="0 0 36 36" fill="none" className={className} aria-hidden="true">
          <circle cx="17.5" cy="19.2" r="12" fill="#FDE6C4" stroke={stroke} strokeWidth="1.7" />
          <ellipse cx="14" cy="13.8" rx="4.8" ry="2.5" fill="#FFF7E8" opacity="0.72" />
          {/* 微皱小眉 */}
          <path d="M11 15.6L14.6 16.8" stroke={stroke} strokeWidth="1.5" strokeLinecap="round" />
          <path d="M24 15.6L20.4 16.8" stroke={stroke} strokeWidth="1.5" strokeLinecap="round" />
          <circle cx="13.2" cy="19.2" r="1.4" fill={stroke} />
          <circle cx="21.8" cy="19.2" r="1.4" fill={stroke} />
          {/* 抿紧波浪小嘴 */}
          <path d="M14.5 23.4C15.6 22.4 16.6 23.8 17.5 23C18.4 22.2 19.4 23.8 20.5 23" stroke={stroke} strokeWidth="1.55" strokeLinecap="round" />
          {/* 右上小汗滴 */}
          <path d="M29.4 8.2C29.4 8.2 32 11.4 32 13C32 14.4 30.8 15.5 29.4 15.5C28 15.5 26.8 14.4 26.8 13C26.8 11.4 29.4 8.2 29.4 8.2Z" fill="#9BD4F5" stroke="#4D88B3" strokeWidth="1.2" />
        </svg>
      );

    case 'emo':
      // 心情低落 / 微郁：水彩青蓝小团子，下垂委屈眉眼 + 难过小嘴 + 头顶迷你下雨小乌云
      return (
        <svg width={size} height={size} viewBox="0 0 36 36" fill="none" className={className} aria-hidden="true">
          <circle cx="17.2" cy="20.6" r="11.4" fill="#D4EAF2" stroke={stroke} strokeWidth="1.7" />
          {/* 委屈下垂眉 */}
          <path d="M11 17.6L14.2 16.3" stroke={stroke} strokeWidth="1.45" strokeLinecap="round" />
          <path d="M23.4 17.6L20.2 16.3" stroke={stroke} strokeWidth="1.45" strokeLinecap="round" />
          {/* 含泪圆眼 */}
          <circle cx="13.1" cy="19.8" r="1.5" fill={stroke} />
          <circle cx="21.3" cy="19.8" r="1.5" fill={stroke} />
          <circle cx="12.5" cy="19.2" r="0.55" fill="#FFFFFF" />
          <circle cx="20.7" cy="19.2" r="0.55" fill="#FFFFFF" />
          {/* 撇下去的小嘴 */}
          <path d="M14.5 24.4C15.8 22.7 18.6 22.7 19.9 24.4" stroke={stroke} strokeWidth="1.6" strokeLinecap="round" />
          {/* 头顶小乌云 + 雨滴 */}
          <path d="M22.2 10H29.6C30.8 10 31.6 9.2 31.6 8.1C31.6 7.1 30.8 6.3 29.7 6.3C29.4 4.9 28.2 4 26.7 4C25.3 4 24.2 4.9 23.9 6.2C22.8 6.3 21.8 7.1 21.8 8.2C21.8 9.2 22 10 22.2 10Z" fill="#9BB6C7" stroke="#536E80" strokeWidth="1.15" />
          <path d="M25 11.8L24.4 13.6M28.4 11.8L27.8 13.6" stroke="#5C95B8" strokeWidth="1.35" strokeLinecap="round" />
        </svg>
      );

    case 'snow_quiet':
      // 独处沉淀：清冽冰蓝小团子，静谧闭目微睫 + 安静微笑 + 浅蓝星光点
      return (
        <svg width={size} height={size} viewBox="0 0 36 36" fill="none" className={className} aria-hidden="true">
          <circle cx="18" cy="19" r="12" fill="#E3EEFF" stroke={stroke} strokeWidth="1.7" />
          <ellipse cx="14.5" cy="13.6" rx="5" ry="2.6" fill="#FFFFFF" opacity="0.88" />
          <ellipse cx="11.4" cy="21" rx="2.4" ry="1.4" fill="#A5C3F0" opacity="0.55" />
          <ellipse cx="24.6" cy="21" rx="2.4" ry="1.4" fill="#A5C3F0" opacity="0.55" />
          {/* 安静垂眸沉思 */}
          <path d="M11.6 18.6C12.5 19.8 14.3 19.8 15.2 18.6" stroke={stroke} strokeWidth="1.6" strokeLinecap="round" />
          <path d="M20.8 18.6C21.7 19.8 23.5 19.8 24.4 18.6" stroke={stroke} strokeWidth="1.6" strokeLinecap="round" />
          <path d="M16 23.2H20" stroke={stroke} strokeWidth="1.5" strokeLinecap="round" />
          {/* 右上小冰晶星 */}
          <path d="M29 5.5V10.5M26.5 8H31.5M27.2 6.2L30.8 9.8M30.8 6.2L27.2 9.8" stroke="#6B9CE8" strokeWidth="1.2" strokeLinecap="round" />
        </svg>
      );

    case 'overspend':
      // 疲惫反思：薰衣草淡紫小团子，微累垂眼 + 轻轻呼出一口白叹息气
      return (
        <svg width={size} height={size} viewBox="0 0 36 36" fill="none" className={className} aria-hidden="true">
          <circle cx="17" cy="19.5" r="11.8" fill="#EAE0FA" stroke={stroke} strokeWidth="1.7" />
          <ellipse cx="13.8" cy="14" rx="4.8" ry="2.4" fill="#FAF7FF" opacity="0.8" />
          {/* 疲惫弯垂眼 */}
          <path d="M11.2 18.2L14.8 19.2" stroke={stroke} strokeWidth="1.6" strokeLinecap="round" />
          <path d="M22.8 18.2L19.2 19.2" stroke={stroke} strokeWidth="1.6" strokeLinecap="round" />
          {/* 小疲惫眼晕 */}
          <path d="M11.8 20.6C12.8 21.1 13.8 21.1 14.5 20.6" stroke="#9B82C9" strokeWidth="1.15" strokeLinecap="round" />
          <path d="M19.5 20.6C20.5 21.1 21.5 21.1 22.2 20.6" stroke="#9B82C9" strokeWidth="1.15" strokeLinecap="round" />
          {/* 叹气小圆嘴 + 呼出的小小叹息云 */}
          <circle cx="17.8" cy="23.6" r="1.6" stroke={stroke} strokeWidth="1.45" />
          <path d="M22.4 24.4C24.2 24.4 25.8 25 26.8 23.8C27.6 22.9 28.8 23.2 29.2 24.3" stroke="#9A84C4" strokeWidth="1.4" strokeLinecap="round" />
          <circle cx="31.2" cy="24.2" r="1.2" fill="#C7B6E8" />
        </svg>
      );

    case 'night_muse':
      // 深夜思绪：温柔夜雾淡靛小团子，仰望弯眼 + 轻盈微笑 + 身旁手绘小金月
      return (
        <svg width={size} height={size} viewBox="0 0 36 36" fill="none" className={className} aria-hidden="true">
          <circle cx="16.8" cy="19.8" r="11.6" fill="#DCE0FA" stroke={stroke} strokeWidth="1.7" />
          <ellipse cx="13.4" cy="14.4" rx="4.6" ry="2.5" fill="#F5F6FF" opacity="0.82" />
          <ellipse cx="10.6" cy="21.8" rx="2.3" ry="1.3" fill="#B5A6E8" opacity="0.58" />
          <ellipse cx="23" cy="21.8" rx="2.3" ry="1.3" fill="#B5A6E8" opacity="0.58" />
          <circle cx="13.2" cy="18.2" r="1.45" fill={stroke} />
          <circle cx="20.6" cy="18.2" r="1.45" fill={stroke} />
          <circle cx="13.7" cy="17.6" r="0.5" fill="#FFFFFF" />
          <circle cx="21.1" cy="17.6" r="0.5" fill="#FFFFFF" />
          <path d="M14.6 22.6C15.8 23.6 18 23.6 19.2 22.6" stroke={stroke} strokeWidth="1.5" strokeLinecap="round" />
          {/* 手绘小金月牙 */}
          <path d="M29.4 5.2C26.7 5.8 25.4 8.7 26.7 11.2C27.9 13.4 30.8 14 32.8 12.6C30.4 12.6 28.6 10.7 28.6 8.3C28.6 7.1 28.9 6 29.4 5.2Z" fill="#F8D264" stroke="#B68524" strokeWidth="1.15" strokeLinejoin="round" />
        </svg>
      );
  }
};

/**
 * 同系列吉卜力手绘水彩天气插画（晴朗 / 多云 / 细雨 / 落雪 / 星夜）
 */
export const HandDrawnWeatherIcon: React.FC<{
  weather: DiaryWeather;
  size?: number;
  className?: string;
}> = ({ weather, size = 20, className = '' }) => {
  const stroke = '#5A3F29';
  switch (weather) {
    case 'sunny':
      return (
        <svg width={size} height={size} viewBox="0 0 32 32" fill="none" className={className} aria-hidden="true">
          <circle cx="16" cy="16" r="6.8" fill="#FFD66B" stroke="#C87A19" strokeWidth="1.6" />
          <circle cx="14.2" cy="14" r="2.2" fill="#FFF3C4" opacity="0.85" />
          <path d="M16 4V6.8M16 25.2V28M4 16H6.8M25.2 16H28M7.5 7.5L9.5 9.5M22.5 22.5L24.5 24.5M24.5 7.5L22.5 9.5M9.5 22.5L7.5 24.5" stroke="#E09422" strokeWidth="1.7" strokeLinecap="round" />
        </svg>
      );
    case 'cloudy':
      return (
        <svg width={size} height={size} viewBox="0 0 32 32" fill="none" className={className} aria-hidden="true">
          <circle cx="21" cy="11.5" r="4.6" fill="#FFD972" stroke="#CC8320" strokeWidth="1.4" />
          <path d="M8.5 23.5H22.8C25.2 23.5 27 21.8 27 19.6C27 17.5 25.3 15.8 23.2 15.7C22.5 12.6 19.7 10.4 16.4 10.6C13.4 10.8 11 13 10.5 15.9C8 16.1 6 18 6 20.4C6 22.2 7.1 23.5 8.5 23.5Z" fill="#F2F7FD" stroke="#6280A8" strokeWidth="1.6" strokeLinejoin="round" />
        </svg>
      );
    case 'rainy':
      return (
        <svg width={size} height={size} viewBox="0 0 32 32" fill="none" className={className} aria-hidden="true">
          <path d="M8.5 19.2H23C25.2 19.2 27 17.6 27 15.5C27 13.5 25.3 11.9 23.3 11.8C22.6 8.9 19.9 6.8 16.7 7C13.8 7.2 11.5 9.3 11 12C8.6 12.2 6.8 14 6.8 16.2C6.8 17.9 7.5 19.2 8.5 19.2Z" fill="#D6EEF5" stroke="#3D7B91" strokeWidth="1.6" strokeLinejoin="round" />
          <path d="M11.6 22.4L10.4 26.2M16.8 22.4L15.6 26.2M22 22.4L20.8 26.2" stroke="#2D96B8" strokeWidth="1.8" strokeLinecap="round" />
        </svg>
      );
    case 'snowy':
      return (
        <svg width={size} height={size} viewBox="0 0 32 32" fill="none" className={className} aria-hidden="true">
          <path d="M16 5V27M6.5 10.5L25.5 21.5M25.5 10.5L6.5 21.5" stroke="#5E94E6" strokeWidth="1.8" strokeLinecap="round" />
          <path d="M13.5 7.4L16 9.8L18.5 7.4M13.5 24.6L16 22.2L18.5 24.6M8.8 13.6L11.2 13L10.4 10.6M21.6 21.4L20.8 19L23.2 18.4" stroke="#7EB0F2" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
          <circle cx="16" cy="16" r="2.6" fill="#EBF4FF" stroke="#5E94E6" strokeWidth="1.3" />
        </svg>
      );
    case 'night':
      return (
        <svg width={size} height={size} viewBox="0 0 32 32" fill="none" className={className} aria-hidden="true">
          <path d="M19.6 6.4C13.6 7 9.4 12.6 10.5 18.6C11.6 24 17 27.6 22.6 26.4C24.2 26 25.6 25.2 26.8 24.1C21.8 24.5 17.6 20.6 17.4 15.6C17.3 12 18.2 8.7 19.6 6.4Z" fill="#FDE07E" stroke={stroke} strokeWidth="1.5" strokeLinejoin="round" />
          <path d="M24.2 7.2L25 9.4L27.2 10.2L25 11L24.2 13.2L23.4 11L21.2 10.2L23.4 9.4Z" fill="#B5B8FA" stroke="#5B61C4" strokeWidth="0.9" />
          <circle cx="8.2" cy="9.4" r="1.4" fill="#C4C7FA" />
        </svg>
      );
  }
};

/**
 * 12 款心情专属手账和纸胶带贴纸（每种心情有独一无二的手绘花纹胶带，一眼可辨！）
 */
export const MoodWashiTape: React.FC<{
  mood: DiaryMood;
  side: 'left' | 'right';
}> = ({ mood, side }) => {
  const rotate = side === 'left' ? '-6deg' : '5.5deg';
  const posClass = side === 'left' ? '-top-2.5 left-6' : '-top-2.5 right-6';

  const styleMap: Record<DiaryMood, { bg: string; pattern: string; border: string }> = {
    great: {
      bg: 'rgba(253, 224, 71, 0.56)',
      pattern: 'radial-gradient(#F59E0B 1.6px, transparent 1.6px)',
      border: 'rgba(217, 119, 6, 0.25)',
    },
    sweet: {
      bg: 'rgba(251, 207, 232, 0.68)',
      pattern: 'radial-gradient(#EC4899 1.5px, transparent 1.5px)',
      border: 'rgba(219, 39, 119, 0.24)',
    },
    healing: {
      bg: 'rgba(254, 215, 170, 0.68)',
      pattern: 'repeating-linear-gradient(45deg, rgba(234,88,12,0.16) 0 4px, transparent 4px 8px)',
      border: 'rgba(234, 88, 12, 0.22)',
    },
    steady: {
      bg: 'rgba(187, 247, 208, 0.60)',
      pattern: 'repeating-linear-gradient(90deg, rgba(21,128,61,0.14) 0 3px, transparent 3px 8px)',
      border: 'rgba(21, 128, 61, 0.20)',
    },
    cozy: {
      bg: 'rgba(217, 178, 130, 0.64)',
      pattern: 'repeating-linear-gradient(45deg, rgba(146,64,14,0.14) 0 3px, transparent 3px 7px)',
      border: 'rgba(146, 64, 14, 0.24)',
    },
    inspired: {
      bg: 'rgba(186, 230, 253, 0.68)',
      pattern: 'radial-gradient(#0284C7 1.4px, transparent 1.4px)',
      border: 'rgba(2, 132, 199, 0.22)',
    },
    cloudy_calm: {
      bg: 'rgba(203, 213, 225, 0.66)',
      pattern: 'repeating-linear-gradient(90deg, rgba(255,255,255,0.45) 0 4px, transparent 4px 9px)',
      border: 'rgba(100, 116, 139, 0.22)',
    },
    caution: {
      bg: 'rgba(253, 230, 138, 0.68)',
      pattern: 'repeating-linear-gradient(-45deg, rgba(180,83,9,0.18) 0 4px, transparent 4px 8px)',
      border: 'rgba(180, 83, 9, 0.24)',
    },
    emo: {
      bg: 'rgba(165, 210, 228, 0.64)',
      pattern: 'repeating-linear-gradient(-60deg, rgba(14,116,144,0.20) 0 2px, transparent 2px 7px)',
      border: 'rgba(14, 116, 144, 0.24)',
    },
    snow_quiet: {
      bg: 'rgba(191, 219, 254, 0.68)',
      pattern: 'radial-gradient(#FFFFFF 1.7px, transparent 1.7px)',
      border: 'rgba(37, 99, 235, 0.22)',
    },
    overspend: {
      bg: 'rgba(221, 214, 254, 0.70)',
      pattern: 'repeating-linear-gradient(45deg, rgba(124,58,237,0.14) 0 4px, transparent 4px 9px)',
      border: 'rgba(124, 58, 237, 0.22)',
    },
    night_muse: {
      bg: 'rgba(165, 180, 252, 0.64)',
      pattern: 'radial-gradient(#FDE047 1.4px, transparent 1.4px)',
      border: 'rgba(67, 56, 202, 0.26)',
    },
  };

  const s = styleMap[mood] || styleMap.steady;
  return (
    <div
      className={`absolute ${posClass} w-16 h-4 rounded-[3px] pointer-events-none z-20`}
      style={{
        backgroundColor: s.bg,
        backgroundImage: s.pattern,
        backgroundSize: '8px 8px',
        border: `1px solid ${s.border}`,
        transform: `rotate(${rotate})`,
        boxShadow: '0 1px 3px rgba(60, 45, 30, 0.08)',
      }}
    />
  );
};

/**
 * 12 款心情「顶边中央手绘小挂饰」（优雅悬在两片定制和纸胶带正中间，永不遮挡按钮与文字，切换心情一眼即见！）
 */
export const MoodTopCharm: React.FC<{ mood: DiaryMood }> = ({ mood }) => {
  const ink = '#5C442E';
  switch (mood) {
    case 'great':
      return (
        <svg className="absolute -top-3.5 left-1/2 -translate-x-1/2 pointer-events-none z-20" width="68" height="28" viewBox="0 0 68 28" fill="none">
          <path d="M22 20V7L36 4V17" stroke="#C77A1C" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
          <ellipse cx="19" cy="20.5" rx="3.5" ry="2.6" transform="rotate(-15 19 20.5)" fill="#F9C74F" stroke="#B46814" strokeWidth="1.2" />
          <ellipse cx="33" cy="17.5" rx="3.5" ry="2.6" transform="rotate(-15 33 17.5)" fill="#F9C74F" stroke="#B46814" strokeWidth="1.2" />
          <path d="M49 6L50.5 10L54.5 11.5L50.5 13L49 17L47.5 13L43.5 11.5L47.5 10Z" fill="#F5B82E" />
        </svg>
      );
    case 'sweet':
      return (
        <svg className="absolute -top-3.5 left-1/2 -translate-x-1/2 pointer-events-none z-20" width="76" height="28" viewBox="0 0 76 28" fill="none">
          <g transform="translate(24,14) scale(0.75)">
            <path d="M0,-1.5C-4,-5 -4,-11 0,-12C4,-11 4,-5 0,-1.5Z" fill="#FDD5E1" stroke="#D97A98" strokeWidth="1.1" />
            <path d="M0,-1.5C-4,-5 -4,-11 0,-12C4,-11 4,-5 0,-1.5Z" transform="rotate(72)" fill="#FDD5E1" stroke="#D97A98" strokeWidth="1.1" />
            <path d="M0,-1.5C-4,-5 -4,-11 0,-12C4,-11 4,-5 0,-1.5Z" transform="rotate(144)" fill="#FDD5E1" stroke="#D97A98" strokeWidth="1.1" />
            <path d="M0,-1.5C-4,-5 -4,-11 0,-12C4,-11 4,-5 0,-1.5Z" transform="rotate(216)" fill="#FDD5E1" stroke="#D97A98" strokeWidth="1.1" />
            <path d="M0,-1.5C-4,-5 -4,-11 0,-12C4,-11 4,-5 0,-1.5Z" transform="rotate(288)" fill="#FDD5E1" stroke="#D97A98" strokeWidth="1.1" />
            <circle cx="0" cy="0" r="2.6" fill="#F9CE73" />
          </g>
          <path d="M46 11C44.6 9.2 41.8 9.8 41.8 12C41.8 14.2 46 17.2 46 17.2C46 17.2 50.2 14.2 50.2 12C50.2 9.8 47.4 9.2 46 11Z" fill="#F57CA5" stroke="#B94B72" strokeWidth="1.1" />
          <circle cx="58" cy="14" r="2.2" fill="#FBC4D8" />
        </svg>
      );
    case 'healing':
      return (
        <svg className="absolute -top-3.5 left-1/2 -translate-x-1/2 pointer-events-none z-20" width="76" height="28" viewBox="0 0 76 28" fill="none">
          <g transform="translate(26,12) rotate(22)" stroke="#8B745B" strokeWidth="1.15" strokeLinecap="round">
            <line x1="0" y1="0" x2="0" y2="12" /><ellipse cx="0" cy="13" rx="1.4" ry="2.4" fill="#A08568" stroke="none" />
            <path d="M0 0L-6 -5M0 0L-2.5 -6.5M0 0L2.5 -6.5M0 0L6 -5" />
          </g>
          <g transform="translate(50,11) rotate(-18) scale(0.85)" stroke="#8B745B" strokeWidth="1.15" strokeLinecap="round">
            <line x1="0" y1="0" x2="0" y2="12" /><ellipse cx="0" cy="13" rx="1.4" ry="2.4" fill="#A08568" stroke="none" />
            <path d="M0 0L-6 -5M0 0L-2.5 -6.5M0 0L2.5 -6.5M0 0L6 -5" />
          </g>
        </svg>
      );
    case 'steady':
      return (
        <svg className="absolute -top-3 left-1/2 -translate-x-1/2 pointer-events-none z-20" width="84" height="24" viewBox="0 0 84 24" fill="none">
          <path d="M12 14C28 11 56 11 72 14" stroke="#5E8558" strokeWidth="1.5" strokeLinecap="round" />
          <path d="M28 12C24 6 31 3 35 9C33 12 30 13 28 12Z" fill="#A5CE9B" stroke="#537A4E" strokeWidth="1" />
          <path d="M44 12C48 6 55 9 49 14C46 15 44 13 44 12Z" fill="#B7DBA9" stroke="#537A4E" strokeWidth="1" />
          <path d="M58 13C56 7 63 5 66 11C64 14 60 14 58 13Z" fill="#A5CE9B" stroke="#537A4E" strokeWidth="1" />
        </svg>
      );
    case 'cozy':
      return (
        <svg className="absolute -top-3.5 left-1/2 -translate-x-1/2 pointer-events-none z-20" width="70" height="26" viewBox="0 0 70 26" fill="none">
          <path d="M24 22C21 17 27 12 24 7M35 23C32 18 38 13 35 8M46 21C43 16 49 11 46 6" stroke="#B67C46" strokeWidth="1.6" strokeLinecap="round" />
        </svg>
      );
    case 'inspired':
      return (
        <svg className="absolute -top-4 left-1/2 -translate-x-1/2 pointer-events-none z-20" width="76" height="30" viewBox="0 0 76 30" fill="none">
          <path d="M38 3V6M27 8L29.5 10.5M49 8L46.5 10.5" stroke="#F4B63D" strokeWidth="1.5" strokeLinecap="round" />
          <path d="M38 8C33.8 8 31 11.2 31 15C31 17.6 32.6 19.6 34 21.2V23.5H42V21.2C43.4 19.6 45 17.6 45 15C45 11.2 42.2 8 38 8Z" fill="#FFF3B8" stroke="#9B6E22" strokeWidth="1.4" />
          <rect x="34.5" y="23.5" width="7" height="3.5" rx="1.5" fill="#D2DCE6" stroke={ink} strokeWidth="1" />
          <path d="M18 14L19 16.6L21.6 17.6L19 18.6L18 21.2L17 18.6L14.4 17.6L17 16.6Z" fill="#38BDF8" />
          <path d="M58 14L59 16.6L61.6 17.6L59 18.6L58 21.2L57 18.6L54.4 17.6L57 16.6Z" fill="#38BDF8" />
        </svg>
      );
    case 'cloudy_calm':
      return (
        <svg className="absolute -top-3.5 left-1/2 -translate-x-1/2 pointer-events-none z-20" width="76" height="28" viewBox="0 0 76 28" fill="none">
          <path d="M22 22H52C56 22 58.8 19.4 58.8 16.2C58.8 13.2 56.2 10.6 53 10.4C52 6.4 48 3.6 43.2 3.8C38.8 4 35.4 7 34.8 10.8C30.8 11.1 27.8 13.8 27.8 17.2C27.8 19.6 22 22 22 22Z" fill="#FFFFFF" stroke="#7E97B8" strokeWidth="1.35" strokeLinejoin="round" />
          <circle cx="15" cy="21" r="2.2" fill="#FFFFFF" stroke="#8FA6C4" strokeWidth="1" />
          <circle cx="64" cy="18" r="2" fill="#FFFFFF" stroke="#8FA6C4" strokeWidth="1" />
        </svg>
      );
    case 'caution':
      return (
        <svg className="absolute -top-4 left-1/2 -translate-x-1/2 pointer-events-none z-20" width="60" height="30" viewBox="0 0 60 30" fill="none">
          <circle cx="22" cy="8" r="3.6" fill="#F8CB6B" stroke={ink} strokeWidth="1.1" />
          <circle cx="38" cy="8" r="3.6" fill="#F8CB6B" stroke={ink} strokeWidth="1.1" />
          <circle cx="30" cy="17" r="9.5" fill="#FFFDF7" stroke={ink} strokeWidth="1.4" />
          <path d="M30 17V12.5M30 17L34 18.5" stroke="#C86A22" strokeWidth="1.5" strokeLinecap="round" />
        </svg>
      );
    case 'emo':
      return (
        <svg className="absolute -top-3.5 left-1/2 -translate-x-1/2 pointer-events-none z-20" width="80" height="32" viewBox="0 0 80 32" fill="none">
          <path d="M22 18H56C60 18 62.8 15.6 62.8 12.6C62.8 9.8 60.4 7.4 57.2 7.2C56.2 3.6 52.4 1.2 47.8 1.4C43.6 1.6 40.2 4.4 39.6 7.8C35.8 8.2 32.8 10.8 32.8 13.8C32.8 16 22 18 22 18Z" fill="#B5CAD9" stroke="#53728A" strokeWidth="1.3" strokeLinejoin="round" />
          <path d="M32 22L30 29M41 22L39 30M50 22L48 29" stroke="#4D88B0" strokeWidth="1.6" strokeLinecap="round" />
        </svg>
      );
    case 'snow_quiet':
      return (
        <svg className="absolute -top-3 left-1/2 -translate-x-1/2 pointer-events-none z-20" width="76" height="28" viewBox="0 0 76 28" fill="none">
          <g transform="translate(38,14)" stroke="#4C85D6" strokeWidth="1.35" strokeLinecap="round">
            <line x1="0" y1="-8" x2="0" y2="8" /><line x1="-6.9" y1="-4" x2="6.9" y2="4" /><line x1="6.9" y1="-4" x2="-6.9" y2="4" />
            <circle cx="0" cy="0" r="1.8" fill="#FFFFFF" />
          </g>
          <g transform="translate(18,15) scale(0.66)" stroke="#75A6E8" strokeWidth="1.4" strokeLinecap="round">
            <line x1="0" y1="-8" x2="0" y2="8" /><line x1="-6.9" y1="-4" x2="6.9" y2="4" /><line x1="6.9" y1="-4" x2="-6.9" y2="4" />
          </g>
          <g transform="translate(58,15) scale(0.66)" stroke="#75A6E8" strokeWidth="1.4" strokeLinecap="round">
            <line x1="0" y1="-8" x2="0" y2="8" /><line x1="-6.9" y1="-4" x2="6.9" y2="4" /><line x1="6.9" y1="-4" x2="-6.9" y2="4" />
          </g>
        </svg>
      );
    case 'overspend':
      return (
        <svg className="absolute -top-3.5 left-1/2 -translate-x-1/2 pointer-events-none z-20" width="76" height="28" viewBox="0 0 76 28" fill="none">
          <circle cx="38" cy="14" r="8.5" fill="#EDE9FE" fillOpacity="0.86" stroke="#8B6EDB" strokeWidth="1.3" />
          <path d="M34 11C35.5 9.5 37.5 9 39 9.5" stroke="#FFFFFF" strokeWidth="1.6" strokeLinecap="round" />
          <circle cx="22" cy="17" r="4.5" fill="#F3E8FF" fillOpacity="0.82" stroke="#9B7EE0" strokeWidth="1.15" />
          <circle cx="54" cy="16" r="5" fill="#EDE9FE" fillOpacity="0.82" stroke="#9B7EE0" strokeWidth="1.15" />
        </svg>
      );
    case 'night_muse':
      return (
        <svg className="absolute -top-3.5 left-1/2 -translate-x-1/2 pointer-events-none z-20" width="76" height="28" viewBox="0 0 76 28" fill="none">
          <path d="M39 4C33.5 5 30.8 10.6 33.2 15.6C35.4 20 41 21.5 45 18.8C40.4 19 36.8 15.2 36.8 10.6C36.8 8 37.6 5.6 39 4Z" fill="#FDE07E" stroke="#AD7E22" strokeWidth="1.25" strokeLinejoin="round" />
          <path d="M21 11L22.2 14L25.2 15.2L22.2 16.4L21 19.4L19.8 16.4L16.8 15.2L19.8 14Z" fill="#F7C948" />
          <circle cx="56" cy="14" r="2.2" fill="#FDE047" />
        </svg>
      );
  }
};

/**
 * 12 款心情「正文右下角精致手绘插画贴纸」（每换一个心情，正文角落出现一枚独一无二的吉卜力风手绘小细节！）
 */
export const MoodCornerSticker: React.FC<{ mood: DiaryMood }> = ({ mood }) => {
  const ink = '#5C442E';
  switch (mood) {
    case 'great':
      // 手绘折纸小纸鹤 + 虚线航迹
      return (
        <svg className="pointer-events-none select-none opacity-88" width="60" height="50" viewBox="0 0 64 54" fill="none">
          <path d="M12 36L28 24L44 28L26 40Z" fill="#FFE08A" stroke={ink} strokeWidth="1.35" strokeLinejoin="round" />
          <path d="M28 24L18 9L38 22Z" fill="#FFF2BC" stroke={ink} strokeWidth="1.35" strokeLinejoin="round" />
          <path d="M44 28L54 15L58 17L47 32Z" fill="#F5BC52" stroke={ink} strokeWidth="1.35" strokeLinejoin="round" />
          <path d="M6 45C13 43 18 40 23 38" stroke="#E8A43C" strokeWidth="1.4" strokeDasharray="3 3" strokeLinecap="round" />
        </svg>
      );
    case 'sweet':
      // 手绘草莓奶油小蛋糕
      return (
        <svg className="pointer-events-none select-none opacity-90" width="56" height="52" viewBox="0 0 60 56" fill="none">
          <path d="M12 28L48 28L45 47H15L12 28Z" fill="#FFF7EA" stroke={ink} strokeWidth="1.4" strokeLinejoin="round" />
          <path d="M14 38H46" stroke="#F8A8C1" strokeWidth="3.5" />
          <path d="M10 28C10 22 18 20 23 24C27 19 34 19 38 24C43 20 50 22 50 28C46 31 40 28 35 31C30 28 24 31 19 28C15 31 11 30 10 28Z" fill="#FFFDF9" stroke={ink} strokeWidth="1.35" strokeLinejoin="round" />
          <path d="M30 9C25 11 24 19 30 22C36 19 35 11 30 9Z" fill="#EE637C" stroke="#9B3348" strokeWidth="1.2" />
          <path d="M27 10L30 12L33 10" stroke="#5E9454" strokeWidth="1.5" strokeLinecap="round" />
        </svg>
      );
    case 'healing':
      // 手绘暖阳小向日葵
      return (
        <svg className="pointer-events-none select-none opacity-90" width="54" height="54" viewBox="0 0 58 58" fill="none">
          <path d="M30 30C30 39 29 46 28 53" stroke="#648F55" strokeWidth="2" strokeLinecap="round" />
          <path d="M29 43C22 40 17 42 19 47C23 49 27 46 29 43Z" fill="#9BC884" stroke="#537A45" strokeWidth="1.1" />
          <g transform="translate(30,22)">
            <g fill="#FBC455" stroke="#C57D24" strokeWidth="1">
              <ellipse cx="0" cy="-10" rx="3" ry="6" />
              <ellipse cx="0" cy="-10" rx="3" ry="6" transform="rotate(45)" />
              <ellipse cx="0" cy="-10" rx="3" ry="6" transform="rotate(90)" />
              <ellipse cx="0" cy="-10" rx="3" ry="6" transform="rotate(135)" />
              <ellipse cx="0" cy="-10" rx="3" ry="6" transform="rotate(180)" />
              <ellipse cx="0" cy="-10" rx="3" ry="6" transform="rotate(225)" />
              <ellipse cx="0" cy="-10" rx="3" ry="6" transform="rotate(270)" />
              <ellipse cx="0" cy="-10" rx="3" ry="6" transform="rotate(315)" />
            </g>
            <circle cx="0" cy="0" r="5.5" fill="#9C6538" stroke={ink} strokeWidth="1.2" />
          </g>
        </svg>
      );
    case 'steady':
      // 手绘青瓷温茶杯
      return (
        <svg className="pointer-events-none select-none opacity-88" width="54" height="50" viewBox="0 0 58 54" fill="none">
          <path d="M24 17C22 13 26 10 24 6M32 16C30 12 34 9 32 5" stroke="#85A68E" strokeWidth="1.4" strokeLinecap="round" opacity="0.8" />
          <path d="M14 23H42L39 42C37 46 19 46 17 42L14 23Z" fill="#DFEFE2" stroke="#4D6E59" strokeWidth="1.5" strokeLinejoin="round" />
          <ellipse cx="28" cy="23" rx="14" ry="3.5" fill="#B5D8B9" stroke="#4D6E59" strokeWidth="1.2" />
          <ellipse cx="28" cy="46.5" rx="17" ry="3" fill="#CCE0CE" stroke="#4D6E59" strokeWidth="1.1" opacity="0.72" />
        </svg>
      );
    case 'cozy':
      // 手绘爱心拉花热拿铁
      return (
        <svg className="pointer-events-none select-none opacity-90" width="60" height="50" viewBox="0 0 66 56" fill="none">
          <path d="M16 20H44V37C44 43 38 47 30 47C22 47 16 43 16 37V20Z" fill="#FAF0E2" stroke={ink} strokeWidth="1.5" strokeLinejoin="round" />
          <path d="M44 24H49C53 24 54 32 49 34H44" stroke={ink} strokeWidth="1.5" strokeLinecap="round" fill="none" />
          <ellipse cx="30" cy="20" rx="14" ry="4" fill="#C98F5B" stroke={ink} strokeWidth="1.3" />
          <path d="M30 19.2C29 18 27.2 18.4 27.2 19.8C27.2 21.1 30 22.6 30 22.6C30 22.6 32.8 21.1 32.8 19.8C32.8 18.4 31 18 30 19.2Z" fill="#FFF8EE" />
          <path d="M23 12C21 9 25 6 23 3M33 11C31 8 35 5 33 2" stroke="#C59262" strokeWidth="1.35" strokeLinecap="round" />
        </svg>
      );
    case 'inspired':
      // 手绘蓝色航迹纸飞机
      return (
        <svg className="pointer-events-none select-none opacity-90" width="62" height="46" viewBox="0 0 68 50" fill="none">
          <path d="M8 42C18 42 26 36 32 28" stroke="#38BDF8" strokeWidth="1.5" strokeDasharray="3.5 3.5" strokeLinecap="round" />
          <path d="M28 22L58 10L44 36L36 26L28 22Z" fill="#F0F9FF" stroke="#2D6E96" strokeWidth="1.4" strokeLinejoin="round" />
          <path d="M58 10L36 26V34L42 29" stroke="#2D6E96" strokeWidth="1.2" strokeLinejoin="round" />
        </svg>
      );
    case 'cloudy_calm':
      // 手绘静谧白纸船
      return (
        <svg className="pointer-events-none select-none opacity-88" width="60" height="44" viewBox="0 0 64 46" fill="none">
          <path d="M12 28L20 36H46L54 28H12Z" fill="#FFFFFF" stroke="#6882A3" strokeWidth="1.4" strokeLinejoin="round" />
          <path d="M22 28L33 11L44 28H22Z" fill="#EAF2FB" stroke="#6882A3" strokeWidth="1.35" strokeLinejoin="round" />
          <path d="M10 41C18 39 24 42 32 40C40 38 48 42 56 40" stroke="#9BB2CE" strokeWidth="1.3" strokeLinecap="round" />
        </svg>
      );
    case 'caution':
      // 别着回形针的手绘待办小便签
      return (
        <svg className="pointer-events-none select-none opacity-88" width="52" height="48" viewBox="0 0 54 52" fill="none">
          <rect x="10" y="12" width="34" height="32" rx="4" transform="rotate(-5 10 12)" fill="#FEF7DC" stroke="#C28E44" strokeWidth="1.3" />
          <path d="M17 22H36M17 29H33M17 36H29" stroke="#D1A666" strokeWidth="1.3" strokeLinecap="round" />
          <path d="M34 8V20C34 22.2 38 22.2 38 20V11C38 9.2 35.5 9.2 35.5 11V18" stroke="#6E5A47" strokeWidth="1.4" strokeLinecap="round" />
        </svg>
      );
    case 'emo':
      // 躲在翠绿荷叶伞下避雨的可爱手绘小蜗牛 + 水滴涟漪
      return (
        <svg className="pointer-events-none select-none opacity-92" width="64" height="54" viewBox="0 0 68 58" fill="none">
          <path d="M18 24C22 12 46 12 52 24C44 21 26 21 18 24Z" fill="#8CC4A8" stroke="#447361" strokeWidth="1.4" strokeLinejoin="round" />
          <path d="M35 16V44" stroke="#447361" strokeWidth="1.5" strokeLinecap="round" />
          <path d="M16 46H44C47 46 49 43 46 41C43 39 38 40 34 40H18C14 40 13 46 16 46Z" fill="#F2DEC4" stroke={ink} strokeWidth="1.3" />
          <circle cx="26" cy="36" r="7.5" fill="#D5A67E" stroke={ink} strokeWidth="1.35" />
          <path d="M26 36C28 36 29 34 27 33C25 32 23 34 24 37" stroke={ink} strokeWidth="1.15" strokeLinecap="round" />
          <path d="M44 40L47 35M46 41L50 37" stroke={ink} strokeWidth="1.15" strokeLinecap="round" />
          <ellipse cx="56" cy="48" rx="7" ry="2.2" stroke="#6299BD" strokeWidth="1.15" opacity="0.78" />
        </svg>
      );
    case 'snow_quiet':
      // 翻开夹着红丝带书签的手绘安静小书
      return (
        <svg className="pointer-events-none select-none opacity-90" width="60" height="46" viewBox="0 0 64 48" fill="none">
          <path d="M32 36C22 31 12 32 6 36L11 16C18 13 26 14 32 19C38 14 46 13 53 16L58 36C52 32 42 31 32 36Z" fill="#FFFFFF" stroke="#5375A8" strokeWidth="1.4" strokeLinejoin="round" />
          <line x1="32" y1="19" x2="32" y2="36" stroke="#7594C2" strokeWidth="1.2" />
          <path d="M36 18V39L39 36L42 39V17" fill="#E67A7A" stroke="#9E4545" strokeWidth="1" strokeLinejoin="round" />
        </svg>
      );
    case 'overspend':
      // 绑着丝带的薰衣草安神花束
      return (
        <svg className="pointer-events-none select-none opacity-90" width="56" height="54" viewBox="0 0 60 60" fill="none">
          <path d="M22 50L34 14M28 52L44 18M34 52L24 18" stroke="#6E8E69" strokeWidth="1.4" strokeLinecap="round" />
          <g fill="#A985E8" stroke="#6D4CB0" strokeWidth="0.8">
            <ellipse cx="34" cy="14" rx="2.6" ry="4" /><ellipse cx="31" cy="20" rx="2.4" ry="3.6" /><ellipse cx="36" cy="22" rx="2.4" ry="3.6" />
            <ellipse cx="44" cy="18" rx="2.6" ry="3.8" /><ellipse cx="40" cy="24" rx="2.3" ry="3.4" />
            <ellipse cx="24" cy="18" rx="2.5" ry="3.8" /><ellipse cx="26" cy="25" rx="2.3" ry="3.4" />
          </g>
          <path d="M24 41C18 37 16 44 23 44C26 44 29 44 33 44C40 44 38 37 32 41" fill="#F5C0D2" stroke="#B66A86" strokeWidth="1.1" />
        </svg>
      );
    case 'night_muse':
      // 点亮微暖烛光的复古玻璃小提灯 + 流萤
      return (
        <svg className="pointer-events-none select-none opacity-92" width="52" height="54" viewBox="0 0 56 58" fill="none">
          <circle cx="30" cy="34" r="18" fill="#FFE696" opacity="0.38" />
          <path d="M24 17C24 11 36 11 36 17" stroke="#534966" strokeWidth="1.5" fill="none" />
          <path d="M20 20L30 14L40 20Z" fill="#736B94" stroke="#453E61" strokeWidth="1.2" strokeLinejoin="round" />
          <path d="M22 20H38L36 42H24L22 20Z" fill="#FFF2B8" stroke="#453E61" strokeWidth="1.4" strokeLinejoin="round" />
          <ellipse cx="30" cy="32" rx="3.2" ry="5.5" fill="#F5A623" opacity="0.86" />
          <rect x="21" y="42" width="18" height="4.5" rx="2" fill="#736B94" stroke="#453E61" strokeWidth="1.2" />
          <circle cx="12" cy="24" r="2.2" fill="#FDE047" />
        </svg>
      );
  }
};

// 保留兼容导出
export const MoodPaperOverlay: React.FC<{ mood: DiaryMood }> = ({ mood }) => (
  <MoodTopCharm mood={mood} />
);
