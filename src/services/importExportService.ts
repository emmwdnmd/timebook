import {
  Account,
  Category,
  CurrencyCode,
  MerchantMapping,
  Transaction,
  TransactionType,
} from '../types/ledger';
import {
  matchAccountOffline,
  matchCategoryOffline,
  ParsedCandidate,
} from './parserEngine';
import { CURRENCY_MAP, getCurrencyMeta, roundMoney2 } from './currencyEngine';
import { saveDocumentFileNative } from './nativeBridge';

export type BillExportFormat = 'csv' | 'xls' | 'md' | 'json' | 'txt';

export interface MultiFormatImportResult {
  detectedSource: string;
  candidates: Array<ParsedCandidate & { currency?: CurrencyCode }>;
  skippedRows: number;
}

const CURRENCY_ALIASES: Record<string, CurrencyCode> = {
  CNY: 'CNY',
  RMB: 'CNY',
  人民币: 'CNY',
  '¥': 'CNY',
  USD: 'USD',
  美元: 'USD',
  美金: 'USD',
  '$': 'USD',
  HKD: 'HKD',
  港币: 'HKD',
  港元: 'HKD',
  'HK$': 'HKD',
  JPY: 'JPY',
  日元: 'JPY',
  日币: 'JPY',
  'JP¥': 'JPY',
  KRW: 'KRW',
  韩元: 'KRW',
  韩币: 'KRW',
  '₩': 'KRW',
  EUR: 'EUR',
  欧元: 'EUR',
  '€': 'EUR',
  GBP: 'GBP',
  英镑: 'GBP',
  '£': 'GBP',
  SGD: 'SGD',
  新加坡元: 'SGD',
  新元: 'SGD',
  AUD: 'AUD',
  澳元: 'AUD',
  CAD: 'CAD',
  加元: 'CAD',
};

function detectCurrencyCode(raw?: string, fallback: CurrencyCode = 'CNY'): CurrencyCode {
  if (!raw) return fallback;
  const trimmed = raw.trim();
  if (!trimmed) return fallback;
  const upper = trimmed.toUpperCase();
  if (upper in CURRENCY_MAP) return upper as CurrencyCode;
  for (const [key, code] of Object.entries(CURRENCY_ALIASES)) {
    if (trimmed.includes(key) || upper.includes(key)) return code;
  }
  return fallback;
}

function splitDelimitedLine(line: string, delimiter: ',' | '\t' = ','): string[] {
  const result: string[] = [];
  let cur = '';
  let inQuote = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuote && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else {
        inQuote = !inQuote;
      }
    } else if (ch === delimiter && !inQuote) {
      result.push(cur.trim());
      cur = '';
    } else {
      cur += ch;
    }
  }
  result.push(cur.trim());
  return result;
}

/**
 * 自动识别 UTF-8 / GBK / GB18030 解码（解决支付宝等老版导出 CSV 中文乱码问题）
 */
export function decodeBufferSmart(buffer: ArrayBuffer): string {
  const u8 = new Uint8Array(buffer);
  // 检测 UTF-8 BOM
  if (u8.length >= 3 && u8[0] === 0xef && u8[1] === 0xbb && u8[2] === 0xbf) {
    return new TextDecoder('utf-8').decode(u8.subarray(3));
  }
  try {
    const strictUtf8 = new TextDecoder('utf-8', { fatal: true }).decode(u8);
    return strictUtf8;
  } catch {
    // 非合法 UTF-8 字节流：使用 GBK / GB18030 解码（常见于支付宝、随手记、银行网银 CSV）
    for (const enc of ['gb18030', 'gbk']) {
      try {
        return new TextDecoder(enc).decode(u8);
      } catch {
        // try next
      }
    }
    return new TextDecoder('utf-8').decode(u8);
  }
}

/**
 * 极简零依赖离线 .xlsx（ZIP + XML）解析器：
 * 利用 Webview/浏览器原生 DecompressionStream('deflate-raw') 读取工作表二维单元格数组
 */
async function extractZipEntriesFromXlsx(buffer: ArrayBuffer): Promise<Map<string, string>> {
  const bytes = new Uint8Array(buffer);
  const view = new DataView(buffer);
  const out = new Map<string, string>();
  let offset = 0;

  while (offset + 30 <= bytes.length) {
    // ZIP Local File Header signature: 0x04034b50
    if (view.getUint32(offset, true) !== 0x04034b50) break;
    const method = view.getUint16(offset + 8, true);
    const compSize = view.getUint32(offset + 18, true);
    const nameLen = view.getUint16(offset + 26, true);
    const extraLen = view.getUint16(offset + 28, true);
    const nameStart = offset + 30;
    const name = new TextDecoder('utf-8').decode(bytes.subarray(nameStart, nameStart + nameLen));
    const dataStart = nameStart + nameLen + extraLen;
    const dataEnd = dataStart + compSize;
    if (dataEnd > bytes.length || compSize === 0xffffffff) break;

    if (
      name === 'xl/sharedStrings.xml' ||
      /^xl\/worksheets\/sheet\d+\.xml$/i.test(name)
    ) {
      const slice = bytes.subarray(dataStart, dataEnd);
      try {
        if (method === 0) {
          out.set(name, new TextDecoder('utf-8').decode(slice));
        } else if (method === 8 && typeof DecompressionStream !== 'undefined') {
          const ds = new DecompressionStream('deflate-raw');
          const writer = ds.writable.getWriter();
          writer.write(slice);
          writer.close();
          const decompBuf = await new Response(ds.readable).arrayBuffer();
          out.set(name, new TextDecoder('utf-8').decode(decompBuf));
        }
      } catch {
        // skip unreadable entry
      }
    }
    offset = dataEnd;
  }

  return out;
}

function colLettersToIndex(letters: string): number {
  let idx = 0;
  for (let i = 0; i < letters.length; i++) {
    idx = idx * 26 + (letters.charCodeAt(i) - 64);
  }
  return Math.max(0, idx - 1);
}

function decodeXmlEntities(str: string): string {
  return str
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'");
}

function parseXlsxRowsFromXml(sheetXml: string, sharedStringsXml?: string): string[][] {
  const sharedStrings: string[] = [];
  if (sharedStringsXml) {
    const siMatches = sharedStringsXml.match(/<si[\s\S]*?<\/si>/g) || [];
    for (const si of siMatches) {
      const parts = Array.from(si.matchAll(/<t[^>]*>([\s\S]*?)<\/t>/g)).map((m) =>
        decodeXmlEntities(m[1])
      );
      sharedStrings.push(parts.join(''));
    }
  }

  const rows: string[][] = [];
  const rowMatches = sheetXml.match(/<row[\s\S]*?<\/row>/g) || [];
  for (const rowXml of rowMatches) {
    const row: string[] = [];
    const cellMatches = rowXml.match(/<c\b[^>]*>[\s\S]*?<\/c>/g) || [];
    for (const cXml of cellMatches) {
      const refMatch = cXml.match(/\br="([A-Z]+)\d+"/i);
      const colIdx = refMatch ? colLettersToIndex(refMatch[1].toUpperCase()) : row.length;
      const typeMatch = cXml.match(/\bt="([^"]+)"/);
      const cellType = typeMatch ? typeMatch[1] : '';
      let val = '';
      if (cellType === 'inlineStr') {
        const tMatch = cXml.match(/<t[^>]*>([\s\S]*?)<\/t>/);
        val = tMatch ? decodeXmlEntities(tMatch[1]) : '';
      } else {
        const vMatch = cXml.match(/<v>([\s\S]*?)<\/v>/);
        const rawV = vMatch ? decodeXmlEntities(vMatch[1]) : '';
        if (cellType === 's') {
          val = sharedStrings[Number.parseInt(rawV, 10)] ?? '';
        } else {
          val = rawV;
        }
      }
      while (row.length < colIdx) row.push('');
      row[colIdx] = val.trim();
    }
    if (row.some((v) => v !== '')) rows.push(row);
  }
  return rows;
}

function parseFlexibleDate(raw: string): number {
  const clean = (raw || '').trim();
  if (!clean) return Date.now();
  // Excel 序列日期（如 45651.45）
  if (/^\d{5}(\.\d+)?$/.test(clean)) {
    const serial = Number.parseFloat(clean);
    if (serial > 25000 && serial < 75000) {
      return Math.round((serial - 25569) * 86400_000);
    }
  }
  const normalized = clean
    .replace(/年|月/g, '-')
    .replace(/日/g, ' ')
    .replace(/\//g, '-')
    .replace(/\s+/g, ' ')
    .trim();
  const parsed = Date.parse(normalized);
  if (!Number.isNaN(parsed)) return parsed;
  const match = normalized.match(/(\d{4})-(\d{1,2})-(\d{1,2})(?:\s+(\d{1,2}):(\d{1,2}))?/);
  if (match) {
    return new Date(
      Number(match[1]),
      Number(match[2]) - 1,
      Number(match[3]),
      Number(match[4] || 12),
      Number(match[5] || 0)
    ).getTime();
  }
  return Date.now();
}

function detectPlatformLabel(headers: string[], allTextSample: string): string {
  const joined = headers.join('|');
  if (allTextSample.includes('微信支付账单') || (joined.includes('交易对方') && joined.includes('支付方式'))) {
    return '微信支付账单';
  }
  if (allTextSample.includes('支付宝') || joined.includes('商品说明') || joined.includes('收/付款方式')) {
    return '支付宝账单';
  }
  if (joined.includes('分类') && joined.includes('账户1') && joined.includes('时间')) {
    return '钱迹账单';
  }
  if (joined.includes('一级分类') || joined.includes('交易类型')) {
    return '随手记 / 挖财账单';
  }
  if (joined.includes('记账日期') || joined.includes('鲨鱼')) {
    return '鲨鱼记账账单';
  }
  return '通用表格账单';
}

/**
 * 从二维表行解析出统一账单候选（兼容微信、支付宝、钱迹、鲨鱼记账、随手记、挖财、通用表格）
 */
export function parseRowsToBillCandidates(
  rows: string[][],
  mappings: MerchantMapping[],
  categories: Category[],
  accounts: Account[],
  defaultCurrency: CurrencyCode = 'CNY',
  rawSample = ''
): MultiFormatImportResult {
  if (rows.length === 0) {
    return { detectedSource: '空文件', candidates: [], skippedRows: 0 };
  }

  let headerIdx = -1;
  for (let i = 0; i < Math.min(rows.length, 35); i++) {
    const lineJoined = rows[i].join(' ');
    const hasTime = /(交易时间|日期|时间|记账时间|Date|Time)/i.test(lineJoined);
    const hasAmt = /(金额|支出|收入|Amount|Money|价格)/i.test(lineJoined);
    if (hasTime && hasAmt) {
      headerIdx = i;
      break;
    }
  }
  if (headerIdx < 0) headerIdx = 0;

  const headers = rows[headerIdx].map((h) => h.replace(/^\uFEFF/, '').trim());
  const detectedSource = detectPlatformLabel(headers, rawSample);

  const findCol = (pats: RegExp[]) => headers.findIndex((h) => pats.some((re) => re.test(h)));
  const timeIdx = findCol([/交易时间/, /记账时间/, /日期/, /时间/, /^date$/i, /time/i]);
  const typeIdx = findCol([/^收\/?支$/, /收支类型/, /交易类型/, /^类型$/, /^type$/i]);
  const amountIdx = findCol([/金额/, /收支金额/, /^amount$/i, /价格/]);
  const expColIdx = findCol([/^支出金额?$/, /^expense$/i]);
  const incColIdx = findCol([/^收入金额?$/, /^income$/i]);
  const catIdx = findCol([/一级分类/, /分类/, /类别/, /交易类型/, /category/i]);
  const merchantIdx = findCol([/交易对方/, /商户/, /标题/, /商品说明/, /商品/, /名称/, /merchant/i]);
  const noteIdx = findCol([/备注/, /说明/, /描述/, /商品说明/, /note/i, /memo/i]);
  const accountIdx = findCol([/支付方式/, /收\/?付款方式/, /账户1/, /资金账户/, /账户/, /account/i]);
  const statusIdx = findCol([/当前状态/, /交易状态/, /状态/]);
  const currencyIdx = findCol([/币种/, /货币/, /currency/i]);

  const candidates: Array<ParsedCandidate & { currency?: CurrencyCode }> = [];
  let skippedRows = 0;

  for (let i = headerIdx + 1; i < rows.length; i++) {
    const cols = rows[i];
    if (!cols || cols.length < 2) continue;

    const status = statusIdx >= 0 ? cols[statusIdx] || '' : '';
    if (/已全额退款|交易关闭|未支付|已撤销|作废/.test(status)) {
      skippedRows++;
      continue;
    }

    let type: TransactionType | null = null;
    let rawAmtText = '';

    // 兼容「支出列 / 收入列分列」的记账软件格式（如部分随手记/银行表格）
    if (amountIdx < 0 && (expColIdx >= 0 || incColIdx >= 0)) {
      const expStr = expColIdx >= 0 ? cols[expColIdx] || '' : '';
      const incStr = incColIdx >= 0 ? cols[incColIdx] || '' : '';
      const expNum = Number.parseFloat(expStr.replace(/[^\d.]/g, ''));
      const incNum = Number.parseFloat(incStr.replace(/[^\d.]/g, ''));
      if (Number.isFinite(expNum) && expNum > 0) {
        type = 'expense';
        rawAmtText = expStr;
      } else if (Number.isFinite(incNum) && incNum > 0) {
        type = 'income';
        rawAmtText = incStr;
      }
    } else {
      rawAmtText = amountIdx >= 0 ? cols[amountIdx] || '' : '';
      const rawTypeText = typeIdx >= 0 ? cols[typeIdx] || '' : '';
      if (/不计收支|转账|内部互转|中性交易/.test(rawTypeText)) {
        skippedRows++;
        continue;
      }
      if (/收入|转入|收款|退款|income|\+/i.test(rawTypeText)) {
        type = 'income';
      } else if (/支出|付款|消费|expense|-/i.test(rawTypeText)) {
        type = 'expense';
      } else if (rawAmtText.trim().startsWith('+')) {
        type = 'income';
      } else if (rawAmtText.trim().startsWith('-')) {
        type = 'expense';
      } else {
        type = 'expense';
      }
    }

    const numVal = Number.parseFloat(rawAmtText.replace(/[^\d.]/g, ''));
    if (!type || !Number.isFinite(numVal) || numVal <= 0) {
      skippedRows++;
      continue;
    }

    const amount = roundMoney2(numVal);
    const rawTime = timeIdx >= 0 ? cols[timeIdx] || '' : '';
    const timestamp = parseFlexibleDate(rawTime);
    const rawCat = catIdx >= 0 ? cols[catIdx] || '' : '';
    const rawMerchant = merchantIdx >= 0 ? cols[merchantIdx] || '' : '';
    const rawNote = noteIdx >= 0 ? cols[noteIdx] || '' : '';
    const rawAccount = accountIdx >= 0 ? cols[accountIdx] || '' : '';
    const rawCurrency =
      (currencyIdx >= 0 ? cols[currencyIdx] : '') || rawAmtText;
    const currency = detectCurrencyCode(rawCurrency, defaultCurrency);

    const merchant = (rawMerchant || rawCat || rawNote || '导入账单').replace(/^["']|["']$/g, '').slice(0, 32);
    const exactCat = rawCat
      ? categories.find((c) => c.type === type && (c.name === rawCat || rawCat.includes(c.name) || c.name.includes(rawCat)))
      : undefined;

    const categoryId = matchCategoryOffline(
      `${merchant} ${rawCat} ${rawNote}`,
      type,
      mappings,
      categories,
      exactCat?.id
    );
    const accountId = matchAccountOffline(rawAccount, rawAccount, accounts, rawAccount);

    candidates.push({
      type,
      amount,
      currency,
      merchant,
      categoryId,
      accountId,
      timestamp,
      source: 'csv_import',
      rawText: [rawNote, rawCat ? `原分类:${rawCat}` : ''].filter(Boolean).join(' · ') || `${detectedSource}导入`,
      matchedRuleName: detectedSource,
    });
  }

  return { detectedSource, candidates, skippedRows };
}

/**
 * 通用多格式账单导入总入口：
 * 支持 .csv（UTF-8 / GBK 微信/支付宝/钱迹/鲨鱼/随手记/挖财）、.tsv、.xlsx、.json！
 */
export async function parseMultiFormatBillFile(
  file: File,
  mappings: MerchantMapping[],
  categories: Category[],
  accounts: Account[],
  defaultCurrency: CurrencyCode = 'CNY'
): Promise<MultiFormatImportResult> {
  const lowerName = file.name.toLowerCase();
  const buffer = await file.arrayBuffer();

  // 1. Excel .xlsx 文件
  if (lowerName.endsWith('.xlsx')) {
    const entries = await extractZipEntriesFromXlsx(buffer);
    const sheetKey = Array.from(entries.keys())
      .filter((k) => /^xl\/worksheets\/sheet\d+\.xml$/i.test(k))
      .sort()[0];
    if (!sheetKey) {
      throw new Error('未能读取 Excel 工作表，请确认是标准 .xlsx 文件或另存为 CSV 后导入');
    }
    const rows = parseXlsxRowsFromXml(entries.get(sheetKey)!, entries.get('xl/sharedStrings.xml'));
    return parseRowsToBillCandidates(rows, mappings, categories, accounts, defaultCurrency, rows.slice(0, 5).flat().join(' '));
  }

  const text = decodeBufferSmart(buffer);

  // 2. JSON 账单数组 / 其他记账软件 JSON 导出
  if (lowerName.endsWith('.json') || text.trim().startsWith('[') || text.trim().startsWith('{')) {
    try {
      const obj = JSON.parse(text) as unknown;
      const list: Array<Record<string, unknown>> = Array.isArray(obj)
        ? (obj as Array<Record<string, unknown>>)
        : obj && typeof obj === 'object' && Array.isArray((obj as { transactions?: unknown[] }).transactions)
        ? ((obj as { transactions: Array<Record<string, unknown>> }).transactions)
        : obj && typeof obj === 'object' && Array.isArray((obj as { records?: unknown[] }).records)
        ? ((obj as { records: Array<Record<string, unknown>> }).records)
        : [];
      if (list.length > 0) {
        const candidates: Array<ParsedCandidate & { currency?: CurrencyCode }> = [];
        let skippedRows = 0;
        for (const item of list) {
          const amtVal = Number(item.amount ?? item.money ?? item.price ?? 0);
          if (!Number.isFinite(amtVal) || amtVal <= 0) {
            skippedRows++;
            continue;
          }
          const rawType = String(item.type ?? item.kind ?? 'expense').toLowerCase();
          const type: TransactionType =
            rawType.includes('inc') || rawType.includes('收入') || rawType === '1'
              ? 'income'
              : 'expense';
          const merchant = String(item.merchant ?? item.title ?? item.payee ?? item.name ?? 'JSON导入').slice(0, 32);
          const note = String(item.note ?? item.remark ?? item.memo ?? '');
          const rawCat = String(item.categoryName ?? item.category ?? '');
          const rawAcc = String(item.accountName ?? item.account ?? '');
          const tsRaw = item.timestamp ?? item.date ?? item.time;
          const timestamp =
            typeof tsRaw === 'number'
              ? tsRaw > 1e12
                ? tsRaw
                : tsRaw * 1000
              : parseFlexibleDate(String(tsRaw || ''));
          const currency = detectCurrencyCode(String(item.currency || ''), defaultCurrency);
          const exactCat = categories.find(
            (c) => c.id === item.categoryId || (rawCat && c.type === type && c.name.includes(rawCat))
          );
          const exactAcc = accounts.find((a) => a.id === item.accountId);
          candidates.push({
            type,
            amount: roundMoney2(amtVal),
            currency,
            merchant,
            categoryId:
              exactCat?.id || matchCategoryOffline(`${merchant} ${rawCat} ${note}`, type, mappings, categories),
            accountId: exactAcc?.id || matchAccountOffline(rawAcc, rawAcc, accounts, rawAcc),
            timestamp,
            source: 'csv_import',
            rawText: note || 'JSON 账单导入',
            matchedRuleName: 'JSON 账单',
          });
        }
        return { detectedSource: 'JSON 结构化账单', candidates, skippedRows };
      }
    } catch {
      // fallback to CSV
    }
  }

  // 3. CSV / TSV 文本表格（自动判断逗号或 Tab 分隔）
  const lines = text
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .split('\n')
    .filter((l) => l.trim().length > 0);
  const sampleHead = lines.slice(0, 20).join('\n');
  const delimiter: ',' | '\t' =
    lowerName.endsWith('.tsv') || (sampleHead.split('\t').length > sampleHead.split(',').length + 5)
      ? '\t'
      : ',';
  const rows = lines.map((line) => splitDelimitedLine(line, delimiter));
  return parseRowsToBillCandidates(rows, mappings, categories, accounts, defaultCurrency, sampleHead);
}

// ==================== 多格式账单导出（CSV / Excel / Markdown / JSON / TXT） ====================

function escapeCsvCell(val: string): string {
  if (/[",\n\r]/.test(val)) {
    return `"${val.replace(/"/g, '""')}"`;
  }
  return val;
}

function escapeXmlCell(val: string): string {
  return val
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function formatDateTimeFull(ts: number): string {
  const d = new Date(ts);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function buildExportBillContent(params: {
  format: BillExportFormat;
  bookName: string;
  transactions: Transaction[];
  categories: Category[];
  accounts: Account[];
  primaryCurrency: CurrencyCode;
}): { filename: string; content: string; mimeType: string } {
  const dateStamp = new Date().toISOString().slice(0, 10);
  const safeBook = params.bookName.replace(/[\\/:*?"<>|]/g, '_');
  const activeTxs = [...params.transactions]
    .filter((t) => !t.deleted)
    .sort((a, b) => b.timestamp - a.timestamp);

  const catMap = new Map(params.categories.map((c) => [c.id, c.name]));
  const accMap = new Map(params.accounts.map((a) => [a.id, a.name]));

  const rows = activeTxs.map((tx) => {
    const cur = tx.currency || params.primaryCurrency;
    const curMeta = getCurrencyMeta(cur);
    return {
      time: formatDateTimeFull(tx.timestamp),
      typeLabel: tx.type === 'expense' ? '支出' : '收入',
      amountStr: tx.amount.toFixed(2),
      currency: cur,
      symbol: curMeta.symbol,
      category: catMap.get(tx.categoryId) || '未分类',
      account: accMap.get(tx.accountId) || '默认账户',
      merchant: tx.merchant || '',
      note: tx.note || '',
      author: tx.authorName || '我',
      source: tx.source,
    };
  });

  if (params.format === 'csv') {
    const header = ['交易时间', '收支类型', '金额', '币种', '分类', '账户', '商户/标题', '备注', '记账人'];
    const lines = [
      header.join(','),
      ...rows.map((r) =>
        [r.time, r.typeLabel, r.amountStr, r.currency, r.category, r.account, r.merchant, r.note, r.author]
          .map(escapeCsvCell)
          .join(',')
      ),
    ];
    return {
      filename: `时光记本_${safeBook}_${dateStamp}.csv`,
      content: '\uFEFF' + lines.join('\r\n'),
      mimeType: 'text/csv;charset=utf-8',
    };
  }

  if (params.format === 'xls') {
    // 标准 Excel SpreadsheetML (.xls)：WPS / Microsoft Excel 离线双击直接打开，带配色表头与精准两位小数数字列！
    const xmlRows = rows
      .map(
        (r) => `
    <Row>
      <Cell><Data ss:Type="String">${escapeXmlCell(r.time)}</Data></Cell>
      <Cell><Data ss:Type="String">${escapeXmlCell(r.typeLabel)}</Data></Cell>
      <Cell ss:StyleID="money"><Data ss:Type="Number">${r.amountStr}</Data></Cell>
      <Cell><Data ss:Type="String">${escapeXmlCell(r.currency)}</Data></Cell>
      <Cell><Data ss:Type="String">${escapeXmlCell(r.category)}</Data></Cell>
      <Cell><Data ss:Type="String">${escapeXmlCell(r.account)}</Data></Cell>
      <Cell><Data ss:Type="String">${escapeXmlCell(r.merchant)}</Data></Cell>
      <Cell><Data ss:Type="String">${escapeXmlCell(r.note)}</Data></Cell>
      <Cell><Data ss:Type="String">${escapeXmlCell(r.author)}</Data></Cell>
    </Row>`
      )
      .join('');

    const content = `<?xml version="1.0" encoding="UTF-8"?>
<?mso-application progid="Excel.Sheet"?>
<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet"
 xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet">
 <Styles>
  <Style ss:ID="header">
   <Font ss:Bold="1" ss:Color="#FFFFFF"/>
   <Interior ss:Color="#C2671E" ss:Pattern="Solid"/>
  </Style>
  <Style ss:ID="money">
   <NumberFormat ss:Format="0.00"/>
  </Style>
 </Styles>
 <Worksheet ss:Name="${escapeXmlCell(safeBook.slice(0, 25))}">
  <Table>
   <Row>
    <Cell ss:StyleID="header"><Data ss:Type="String">交易时间</Data></Cell>
    <Cell ss:StyleID="header"><Data ss:Type="String">收支类型</Data></Cell>
    <Cell ss:StyleID="header"><Data ss:Type="String">金额</Data></Cell>
    <Cell ss:StyleID="header"><Data ss:Type="String">币种</Data></Cell>
    <Cell ss:StyleID="header"><Data ss:Type="String">分类</Data></Cell>
    <Cell ss:StyleID="header"><Data ss:Type="String">账户</Data></Cell>
    <Cell ss:StyleID="header"><Data ss:Type="String">商户/标题</Data></Cell>
    <Cell ss:StyleID="header"><Data ss:Type="String">备注</Data></Cell>
    <Cell ss:StyleID="header"><Data ss:Type="String">记账人</Data></Cell>
   </Row>${xmlRows}
  </Table>
 </Worksheet>
</Workbook>`;
    return {
      filename: `时光记本_${safeBook}_${dateStamp}.xls`,
      content,
      mimeType: 'application/vnd.ms-excel;charset=utf-8',
    };
  }

  if (params.format === 'md') {
    const primaryExp = activeTxs
      .filter((t) => (t.currency || params.primaryCurrency) === params.primaryCurrency && t.type === 'expense')
      .reduce((s, t) => s + t.amount, 0);
    const primaryInc = activeTxs
      .filter((t) => (t.currency || params.primaryCurrency) === params.primaryCurrency && t.type === 'income')
      .reduce((s, t) => s + t.amount, 0);
    const pm = getCurrencyMeta(params.primaryCurrency);
    const mdLines = [
      `# 时光记本 · ${params.bookName} 账单报表`,
      '',
      `- 导出日期：${dateStamp}`,
      `- 账单总数：${rows.length} 笔`,
      `- 主币（${pm.name}）总支出：-${pm.symbol}${primaryExp.toFixed(2)} ｜ 总收入：+${pm.symbol}${primaryInc.toFixed(2)} ｜ 净结余：${primaryInc - primaryExp >= 0 ? '+' : '-'}${pm.symbol}${Math.abs(primaryInc - primaryExp).toFixed(2)}`,
      '',
      '| 交易时间 | 类型 | 金额 | 币种 | 分类 | 账户 | 商户/标题 | 备注 |',
      '| --- | :---: | ---: | :---: | --- | --- | --- | --- |',
      ...rows.map(
        (r) =>
          `| ${r.time} | ${r.typeLabel} | ${r.typeLabel === '支出' ? '-' : '+'}${r.symbol}${r.amountStr} | ${r.currency} | ${r.category} | ${r.account} | ${r.merchant.replace(/\|/g, ' ')} | ${r.note.replace(/\|/g, ' ')} |`
      ),
    ];
    return {
      filename: `时光记本_${safeBook}_${dateStamp}.md`,
      content: mdLines.join('\n'),
      mimeType: 'text/markdown;charset=utf-8',
    };
  }

  if (params.format === 'txt') {
    const lines = [
      `【时光记本 · ${params.bookName} 对账单】（导出日期 ${dateStamp}，共 ${rows.length} 笔）`,
      '========================================',
      ...rows.map(
        (r) =>
          `${r.time} | ${r.typeLabel} ${r.typeLabel === '支出' ? '-' : '+'}${r.symbol}${r.amountStr} (${r.currency}) | ${r.merchant || r.category} [${r.category}/${r.account}]${r.note ? ` · ${r.note}` : ''}`
      ),
    ];
    return {
      filename: `时光记本_${safeBook}_${dateStamp}.txt`,
      content: lines.join('\r\n'),
      mimeType: 'text/plain;charset=utf-8',
    };
  }

  // json
  return {
    filename: `时光记本_${safeBook}_${dateStamp}.json`,
    content: JSON.stringify(
      {
        app: '时光记本 (TimeBook)',
        bookName: params.bookName,
        primaryCurrency: params.primaryCurrency,
        exportedAt: dateStamp,
        count: rows.length,
        records: rows,
      },
      null,
      2
    ),
    mimeType: 'application/json;charset=utf-8',
  };
}

export async function exportBillsInFormat(params: {
  format: BillExportFormat;
  bookName: string;
  transactions: Transaction[];
  categories: Category[];
  accounts: Account[];
  primaryCurrency: CurrencyCode;
}): Promise<{ saved: boolean; path?: string; filename: string }> {
  const built = buildExportBillContent(params);
  const res = await saveDocumentFileNative(built.filename, built.content, built.mimeType);
  return { ...res, filename: built.filename };
}
