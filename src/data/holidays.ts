export interface HolidayInfo {
  shortName: string; // 日历格子内显示的简短名（2-3字）
  fullName: string; // 完整节日名称（用于复盘与 AI 上下文）
  isMajor: boolean; // 是否为法定/重要消费节日
}

// 固定公历节日（MM-DD）
const SOLAR_HOLIDAYS: Record<string, HolidayInfo> = {
  '01-01': { shortName: '元旦', fullName: '元旦节', isMajor: true },
  '02-14': { shortName: '情人节', fullName: '情人节', isMajor: true },
  '03-08': { shortName: '妇女节', fullName: '国际妇女节', isMajor: false },
  '04-04': { shortName: '清明', fullName: '清明节', isMajor: true },
  '04-05': { shortName: '清明', fullName: '清明节', isMajor: true },
  '05-01': { shortName: '劳动节', fullName: '五一劳动节', isMajor: true },
  '05-04': { shortName: '青年节', fullName: '五四青年节', isMajor: false },
  '05-20': { shortName: '520', fullName: '520表白日', isMajor: true },
  '06-01': { shortName: '儿童节', fullName: '六一儿童节', isMajor: false },
  '06-18': { shortName: '618', fullName: '618购物节', isMajor: true },
  '08-01': { shortName: '建军节', fullName: '八一建军节', isMajor: false },
  '09-10': { shortName: '教师节', fullName: '教师节', isMajor: false },
  '10-01': { shortName: '国庆', fullName: '国庆节', isMajor: true },
  '10-31': { shortName: '万圣夜', fullName: '万圣节前夜', isMajor: false },
  '11-11': { shortName: '双11', fullName: '双11购物狂欢节', isMajor: true },
  '12-12': { shortName: '双12', fullName: '双12购物节', isMajor: false },
  '12-24': { shortName: '平安夜', fullName: '平安夜', isMajor: true },
  '12-25': { shortName: '圣诞', fullName: '圣诞节', isMajor: true },
  '12-31': { shortName: '跨年', fullName: '跨年夜', isMajor: true },
};

// 2024 - 2029 精确农历传统节日公历对照表（完全离线，无需大体积天文历法库）
const LUNAR_HOLIDAYS_BY_DATE: Record<string, HolidayInfo> = {
  // 2024
  '2024-02-09': { shortName: '除夕', fullName: '农历除夕', isMajor: true },
  '2024-02-10': { shortName: '春节', fullName: '农历春节', isMajor: true },
  '2024-02-24': { shortName: '元宵', fullName: '元宵节', isMajor: true },
  '2024-06-10': { shortName: '端午', fullName: '端午节', isMajor: true },
  '2024-08-10': { shortName: '七夕', fullName: '七夕情人节', isMajor: true },
  '2024-09-17': { shortName: '中秋', fullName: '中秋节', isMajor: true },
  '2024-10-11': { shortName: '重阳', fullName: '重阳节', isMajor: false },
  // 2025
  '2025-01-07': { shortName: '腊八', fullName: '腊八节', isMajor: false },
  '2025-01-28': { shortName: '除夕', fullName: '农历除夕', isMajor: true },
  '2025-01-29': { shortName: '春节', fullName: '农历春节', isMajor: true },
  '2025-02-12': { shortName: '元宵', fullName: '元宵节', isMajor: true },
  '2025-05-31': { shortName: '端午', fullName: '端午节', isMajor: true },
  '2025-08-29': { shortName: '七夕', fullName: '七夕情人节', isMajor: true },
  '2025-10-06': { shortName: '中秋', fullName: '中秋节', isMajor: true },
  '2025-10-29': { shortName: '重阳', fullName: '重阳节', isMajor: false },
  // 2026
  '2026-01-26': { shortName: '腊八', fullName: '腊八节', isMajor: false },
  '2026-02-16': { shortName: '除夕', fullName: '农历除夕', isMajor: true },
  '2026-02-17': { shortName: '春节', fullName: '农历春节', isMajor: true },
  '2026-03-03': { shortName: '元宵', fullName: '元宵节', isMajor: true },
  '2026-06-19': { shortName: '端午', fullName: '端午节', isMajor: true },
  '2026-08-19': { shortName: '七夕', fullName: '七夕情人节', isMajor: true },
  '2026-09-25': { shortName: '中秋', fullName: '中秋节', isMajor: true },
  '2026-10-18': { shortName: '重阳', fullName: '重阳节', isMajor: false },
  // 2027
  '2027-01-15': { shortName: '腊八', fullName: '腊八节', isMajor: false },
  '2027-02-05': { shortName: '除夕', fullName: '农历除夕', isMajor: true },
  '2027-02-06': { shortName: '春节', fullName: '农历春节', isMajor: true },
  '2027-02-20': { shortName: '元宵', fullName: '元宵节', isMajor: true },
  '2027-06-09': { shortName: '端午', fullName: '端午节', isMajor: true },
  '2027-08-08': { shortName: '七夕', fullName: '七夕情人节', isMajor: true },
  '2027-09-15': { shortName: '中秋', fullName: '中秋节', isMajor: true },
  '2027-10-08': { shortName: '重阳', fullName: '重阳节', isMajor: false },
  // 2028
  '2028-01-04': { shortName: '腊八', fullName: '腊八节', isMajor: false },
  '2028-01-25': { shortName: '除夕', fullName: '农历除夕', isMajor: true },
  '2028-01-26': { shortName: '春节', fullName: '农历春节', isMajor: true },
  '2028-02-09': { shortName: '元宵', fullName: '元宵节', isMajor: true },
  '2028-05-28': { shortName: '端午', fullName: '端午节', isMajor: true },
  '2028-08-26': { shortName: '七夕', fullName: '七夕情人节', isMajor: true },
  '2028-10-03': { shortName: '中秋', fullName: '中秋节', isMajor: true },
  '2028-10-26': { shortName: '重阳', fullName: '重阳节', isMajor: false },
  // 2029
  '2029-01-22': { shortName: '腊八', fullName: '腊八节', isMajor: false },
  '2029-02-12': { shortName: '除夕', fullName: '农历除夕', isMajor: true },
  '2029-02-13': { shortName: '春节', fullName: '农历春节', isMajor: true },
  '2029-02-27': { shortName: '元宵', fullName: '元宵节', isMajor: true },
  '2029-06-16': { shortName: '端午', fullName: '端午节', isMajor: true },
  '2029-08-16': { shortName: '七夕', fullName: '七夕情人节', isMajor: true },
  '2029-09-22': { shortName: '中秋', fullName: '中秋节', isMajor: true },
  '2029-10-16': { shortName: '重阳', fullName: '重阳节', isMajor: false },
};

/**
 * 纯离线查询指定 YYYY-MM-DD 的节日信息（支持农历传统节日 + 公历节日 + 母亲节/父亲节）
 */
export function getHolidayInfo(dateKey: string): HolidayInfo | null {
  if (LUNAR_HOLIDAYS_BY_DATE[dateKey]) {
    return LUNAR_HOLIDAYS_BY_DATE[dateKey];
  }

  const mmdd = dateKey.slice(5, 10);
  if (mmdd === '04-04' || mmdd === '04-05') {
    const year = Number(dateKey.slice(0, 4));
    // 简化清明日期规则：2024/2025/2028/2029 为 4月4日，2026/2027 为 4月5日
    const qingmingDay = [2024, 2025, 2028, 2029].includes(year) ? '04-04' : '04-05';
    if (mmdd === qingmingDay) return SOLAR_HOLIDAYS[mmdd];
    return null;
  }

  if (SOLAR_HOLIDAYS[mmdd]) {
    return SOLAR_HOLIDAYS[mmdd];
  }

  // 动态计算母亲节（5月第2个周日）和父亲节（6月第3个周日）
  const d = new Date(`${dateKey}T12:00:00`);
  if (!Number.isNaN(d.getTime()) && d.getDay() === 0) {
    const month = d.getMonth() + 1;
    const day = d.getDate();
    if (month === 5 && day >= 8 && day <= 14) {
      return { shortName: '母亲节', fullName: '母亲节', isMajor: true };
    }
    if (month === 6 && day >= 15 && day <= 21) {
      return { shortName: '父亲节', fullName: '父亲节', isMajor: true };
    }
  }

  return null;
}
