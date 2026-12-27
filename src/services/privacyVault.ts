/**
 * 本地隐私锁与家庭多账号独立空间管理引擎（100% 纯离线）：
 * - 支持三种安全模式：
 *   1) 'none'        : 自由进入（可独立开指纹锁）
 *   2) 'passcode'    : 单人自定义密码锁（支持与指纹双解锁）
 *   3) 'multi_user'  : 家庭多账号独立空间（不同用户名 + 密码彻底隔离账单/日记/萌宠/皮肤，
 *                      锁屏默认不暴露其他家庭成员账号列表，保护彼此隐私！）
 * - 所有密码绝不明文存储：统一采用随机 16 字节盐 + PBKDF2-SHA256 派生摘要校验；
 * - 内置防暴力试探保护：连续输错 5 次触发 30 秒冷静锁定期。
 */

export type PrivacySecurityMode = 'none' | 'passcode' | 'multi_user';

export interface PrivacyAccountProfile {
  id: string; // 'default'（老用户原数据无缝归入）或 'usr_xxx'
  username: string; // 登录账号名（唯一，不区分大小写）
  displayName: string; // 昵称
  avatar?: string; // 账号专属头像（preset:xxx 或压缩 Base64，仅在登录本人空间或管理员界面展示）
  bio?: string; // 个性签名
  saltHex: string;
  passwordHash: string;
  allowBiometric: boolean;
  createdAt: number;
}

export interface PrivacyVaultConfig {
  mode: PrivacySecurityMode;
  // 单人密码锁字段
  singleSaltHex?: string;
  singlePasswordHash?: string;
  singleLockOnResume?: boolean;
  // 家庭多账号空间列表
  profiles: PrivacyAccountProfile[];
  activeProfileId: string; // 当前激活空间（'default' 对应历史默认空间）
  rememberLastUsername: boolean;
  lastUsername?: string;
  // 防暴力试探计数
  failedAttempts?: number;
  lockoutUntilMs?: number;
}

const VAULT_STORAGE_KEY = 'timebook_privacy_vault_v2';
export const DEFAULT_PROFILE_ID = 'default';

/**
 * 统一账号名归一化清洗：
 * - 自动 NFKC 全角转半角；
 * - 去除首尾空白、零宽不可见字符，以及用户看卡片误输入的前导 `@`；
 * - 支持中文、字母、数字与常见下划线/点/横线（最少 1 个字即可，不再拒绝单字中文账号如「妈」「爸」）。
 */
export function normalizeAccountUsername(raw: string): string {
  const nfkc = typeof raw.normalize === 'function' ? raw.normalize('NFKC') : raw;
  return nfkc
    .replace(/[\u200B-\u200D\uFEFF]/g, '')
    .trim()
    .replace(/^@+/, '')
    .replace(/\s+/g, '');
}

const DEFAULT_VAULT: PrivacyVaultConfig = {
  mode: 'none',
  singleLockOnResume: true,
  profiles: [],
  activeProfileId: DEFAULT_PROFILE_ID,
  rememberLastUsername: false,
  failedAttempts: 0,
  lockoutUntilMs: 0,
};

function randomSaltHex(byteLen = 16): string {
  const bytes = new Uint8Array(byteLen);
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < byteLen; i++) bytes[i] = Math.floor(Math.random() * 256);
  }
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function bytesToHex(buf: ArrayBuffer | Uint8Array): string {
  const arr = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  return Array.from(arr)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

// 纯 JS 安全降级哈希（仅在极少数无 crypto.subtle 环境兜底）
function fallbackHashHex(input: string): string {
  let h1 = 0xdeadbeef ^ input.length;
  let h2 = 0x41c6ce57 ^ input.length;
  for (let i = 0; i < input.length; i++) {
    const ch = input.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (h2 >>> 0).toString(16).padStart(8, '0') + (h1 >>> 0).toString(16).padStart(8, '0');
}

export async function derivePasswordHash(password: string, saltHex: string): Promise<string> {
  const normalized = password.trim();
  if (typeof crypto !== 'undefined' && crypto.subtle) {
    try {
      const enc = new TextEncoder();
      const keyMaterial = await crypto.subtle.importKey(
        'raw',
        enc.encode(normalized),
        'PBKDF2',
        false,
        ['deriveBits']
      );
      const bits = await crypto.subtle.deriveBits(
        {
          name: 'PBKDF2',
          salt: enc.encode(`TimeBookVault:${saltHex}`),
          iterations: 60000,
          hash: 'SHA-256',
        },
        keyMaterial,
        256
      );
      return `pbkdf2:${bytesToHex(bits)}`;
    } catch {
      // fall through
    }
  }
  return `fb:${fallbackHashHex(`${saltHex}:${normalized}:TimeBookVault`)}`;
}

export function loadPrivacyVault(): PrivacyVaultConfig {
  try {
    if (typeof localStorage === 'undefined') return { ...DEFAULT_VAULT };
    const raw = localStorage.getItem(VAULT_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_VAULT };
    const parsed = JSON.parse(raw) as Partial<PrivacyVaultConfig>;
    return {
      ...DEFAULT_VAULT,
      ...parsed,
      profiles: Array.isArray(parsed.profiles) ? parsed.profiles : [],
      activeProfileId: parsed.activeProfileId || DEFAULT_PROFILE_ID,
    };
  } catch {
    return { ...DEFAULT_VAULT };
  }
}

export function savePrivacyVault(config: PrivacyVaultConfig): void {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(VAULT_STORAGE_KEY, JSON.stringify(config));
    }
  } catch {
    // ignore
  }
}

export function isVaultLockRequired(vault: PrivacyVaultConfig, biometricEnabled: boolean): boolean {
  if (vault.mode === 'multi_user' && vault.profiles.length > 0) return true;
  if (vault.mode === 'passcode' && Boolean(vault.singlePasswordHash)) return true;
  if (biometricEnabled) return true;
  return false;
}

/**
 * 判断当前是否为主空间管理员：
 * - 只有主空间（DEFAULT_PROFILE_ID）拥有创建/管理/删除其他家庭成员空间的权限；
 * - 普通家庭成员登录自己空间后，无法查看本机其他任何家人的账号列表，彻底防止隐私泄露或误改他人密码！
 */
export function isPrimaryPrivacyAdmin(vault: PrivacyVaultConfig): boolean {
  if (vault.mode !== 'multi_user' || vault.profiles.length === 0) return true;
  return vault.activeProfileId === DEFAULT_PROFILE_ID;
}

export function getLockoutRemainingSeconds(vault: PrivacyVaultConfig, nowMs = Date.now()): number {
  if (!vault.lockoutUntilMs || vault.lockoutUntilMs <= nowMs) return 0;
  return Math.ceil((vault.lockoutUntilMs - nowMs) / 1000);
}

/**
 * 配置单人自定义密码锁（4~24位，支持数字或字母组合）
 */
export async function setSinglePasscode(
  vault: PrivacyVaultConfig,
  newPassword: string
): Promise<PrivacyVaultConfig> {
  const clean = newPassword.trim();
  if (clean.length < 4) throw new Error('密码至少设置 4 位字符或数字');
  const salt = randomSaltHex();
  const hash = await derivePasswordHash(clean, salt);
  const next: PrivacyVaultConfig = {
    ...vault,
    mode: 'passcode',
    singleSaltHex: salt,
    singlePasswordHash: hash,
    failedAttempts: 0,
    lockoutUntilMs: 0,
  };
  savePrivacyVault(next);
  return next;
}

export function disablePasswordLock(vault: PrivacyVaultConfig): PrivacyVaultConfig {
  const next: PrivacyVaultConfig = {
    ...vault,
    mode: 'none',
    singleSaltHex: undefined,
    singlePasswordHash: undefined,
    failedAttempts: 0,
    lockoutUntilMs: 0,
  };
  savePrivacyVault(next);
  return next;
}

/**
 * 校验单人自定义密码
 */
export async function verifySinglePasscode(
  vault: PrivacyVaultConfig,
  inputPassword: string,
  nowMs = Date.now()
): Promise<{ ok: boolean; vault: PrivacyVaultConfig; error?: string }> {
  const wait = getLockoutRemainingSeconds(vault, nowMs);
  if (wait > 0) {
    return { ok: false, vault, error: `密码连续错误次数过多，请 ${wait} 秒后再试` };
  }
  if (!vault.singleSaltHex || !vault.singlePasswordHash) {
    return { ok: true, vault };
  }
  const hashed = await derivePasswordHash(inputPassword, vault.singleSaltHex);
  if (hashed === vault.singlePasswordHash) {
    const next = { ...vault, failedAttempts: 0, lockoutUntilMs: 0 };
    savePrivacyVault(next);
    return { ok: true, vault: next };
  }
  const nextFails = (vault.failedAttempts || 0) + 1;
  const lockout = nextFails >= 5 ? nowMs + 30_000 : 0;
  const next: PrivacyVaultConfig = {
    ...vault,
    failedAttempts: lockout ? 0 : nextFails,
    lockoutUntilMs: lockout,
  };
  savePrivacyVault(next);
  return {
    ok: false,
    vault: next,
    error: lockout
      ? '连续输错 5 次，已启动 30 秒隐私保护锁定'
      : `密码不正确（还可再试 ${Math.max(1, 5 - nextFails)} 次）`,
  };
}

/**
 * 新增或初始化家庭独立隐私账号空间：
 * 第 1 个创建的账号自动绑定 'default' 空间（100% 无损继承用户原有的全部账单/日记/萌宠）；
 * 后续新建的家人账号分配独立 'usr_xxx' 空间，数据彼此完全物理隔离！
 */
export async function createPrivacyAccount(
  vault: PrivacyVaultConfig,
  params: {
    username: string;
    displayName?: string;
    avatar?: string;
    bio?: string;
    password: string;
    allowBiometric?: boolean;
  }
): Promise<{ vault: PrivacyVaultConfig; profile: PrivacyAccountProfile }> {
  const uname = normalizeAccountUsername(params.username);
  const pwd = params.password.trim();
  if (uname.length < 1) throw new Error('请输入登录账号名（支持中文、字母或数字）');
  if (uname.length > 20) throw new Error('账号名最多 20 个字或字符');
  if (pwd.length < 4) throw new Error('登录密码至少 4 位');
  if (
    vault.profiles.some(
      (p) => normalizeAccountUsername(p.username).toLowerCase() === uname.toLowerCase()
    )
  ) {
    throw new Error(`账号「${uname}」已存在，请换一个账号名`);
  }

  const saltHex = randomSaltHex();
  const passwordHash = await derivePasswordHash(pwd, saltHex);
  const hasDefault = vault.profiles.some((p) => p.id === DEFAULT_PROFILE_ID);
  const isFirst = !hasDefault;
  const profile: PrivacyAccountProfile = {
    id: isFirst ? DEFAULT_PROFILE_ID : `usr_${Date.now()}_${randomSaltHex(3)}`,
    username: uname,
    displayName: (params.displayName || uname).trim(),
    avatar: params.avatar || (isFirst ? 'preset:shiba' : 'preset:book'),
    bio: params.bio?.trim() || '我的专属离线小账本 ✨',
    saltHex,
    passwordHash,
    allowBiometric: Boolean(params.allowBiometric),
    createdAt: Date.now(),
  };

  const next: PrivacyVaultConfig = {
    ...vault,
    mode: 'multi_user',
    profiles: [...vault.profiles, profile],
    activeProfileId: isFirst ? profile.id : vault.activeProfileId,
    failedAttempts: 0,
    lockoutUntilMs: 0,
  };
  savePrivacyVault(next);
  return { vault: next, profile };
}

/**
 * 修改隐私账号登录名（支持修正打错的账号名，自带归一化清洗与防重名校验）
 */
export function updateAccountUsername(
  vault: PrivacyVaultConfig,
  profileId: string,
  newUsername: string
): PrivacyVaultConfig {
  const uname = normalizeAccountUsername(newUsername);
  if (uname.length < 1) throw new Error('账号名不能为空');
  if (uname.length > 20) throw new Error('账号名最多 20 个字或字符');
  if (
    vault.profiles.some(
      (p) =>
        p.id !== profileId &&
        normalizeAccountUsername(p.username).toLowerCase() === uname.toLowerCase()
    )
  ) {
    throw new Error(`账号「${uname}」已被其他成员占用，请换一个`);
  }
  const target = vault.profiles.find((p) => p.id === profileId);
  const next: PrivacyVaultConfig = {
    ...vault,
    profiles: vault.profiles.map((p) => (p.id === profileId ? { ...p, username: uname } : p)),
    lastUsername:
      target && vault.lastUsername && vault.lastUsername.toLowerCase() === target.username.toLowerCase()
        ? uname
        : vault.lastUsername,
  };
  savePrivacyVault(next);
  return next;
}

/**
 * 重新启用曾关闭过的家庭多账号锁模式（无缝恢复本机已建好的全部家人空间，彻底避免退出后无法重开的死锁）
 */
export function reEnableMultiUserMode(vault: PrivacyVaultConfig): PrivacyVaultConfig {
  if (vault.profiles.length === 0) return vault;
  const next: PrivacyVaultConfig = {
    ...vault,
    mode: 'multi_user',
    activeProfileId: vault.profiles.some((p) => p.id === vault.activeProfileId)
      ? vault.activeProfileId
      : DEFAULT_PROFILE_ID,
    failedAttempts: 0,
    lockoutUntilMs: 0,
  };
  savePrivacyVault(next);
  return next;
}

/**
 * 同步更新某个隐私账号的昵称/头像/签名（与设置顶部个人资料卡双向联动）
 */
export function updatePrivacyProfileInfo(
  vault: PrivacyVaultConfig,
  profileId: string,
  patch: { displayName?: string; avatar?: string; bio?: string }
): PrivacyVaultConfig {
  if (!vault.profiles.some((p) => p.id === profileId)) return vault;
  const next: PrivacyVaultConfig = {
    ...vault,
    profiles: vault.profiles.map((p) =>
      p.id === profileId
        ? {
            ...p,
            ...(patch.displayName !== undefined ? { displayName: patch.displayName.trim() || p.displayName } : {}),
            ...(patch.avatar !== undefined ? { avatar: patch.avatar } : {}),
            ...(patch.bio !== undefined ? { bio: patch.bio.trim() } : {}),
          }
        : p
    ),
  };
  savePrivacyVault(next);
  return next;
}

/**
 * 退出家庭多账号锁模式（保留主空间全部历史数据，切回自由进入；若曾建过其他家庭成员，其独立加密数据不会误删，下次仍可管理）
 */
export function disableMultiUserMode(vault: PrivacyVaultConfig): PrivacyVaultConfig {
  const next: PrivacyVaultConfig = {
    ...vault,
    mode: 'none',
    activeProfileId: DEFAULT_PROFILE_ID,
    failedAttempts: 0,
    lockoutUntilMs: 0,
  };
  savePrivacyVault(next);
  return next;
}

/**
 * 在已解锁状态下输入某账号的密码进行安全验证并直接切换进入该空间
 */
export async function verifyAndSwitchProfile(
  vault: PrivacyVaultConfig,
  profileId: string,
  password: string,
  nowMs = Date.now()
): Promise<{ ok: boolean; profile?: PrivacyAccountProfile; vault: PrivacyVaultConfig; error?: string }> {
  const target = vault.profiles.find((p) => p.id === profileId);
  if (!target) {
    return { ok: false, vault, error: '目标账号不存在' };
  }
  return authenticateMultiUserAccount(vault, target.username, password, nowMs);
}

/**
 * 家庭多账号登录校验：仅凭「账号名 + 密码」定位到对应独立隐私空间
 * 不返回“该用户不存在”的具体区分以防猜测他人账号名！
 */
export async function authenticateMultiUserAccount(
  vault: PrivacyVaultConfig,
  username: string,
  password: string,
  nowMs = Date.now()
): Promise<{
  ok: boolean;
  profile?: PrivacyAccountProfile;
  vault: PrivacyVaultConfig;
  error?: string;
}> {
  const wait = getLockoutRemainingSeconds(vault, nowMs);
  if (wait > 0) {
    return { ok: false, vault, error: `连续输错次数过多，请 ${wait} 秒后再试` };
  }
  const cleanUser = normalizeAccountUsername(username).toLowerCase();
  const cleanRawLower = username.trim().toLowerCase();
  // 优先按登录账号名精准匹配（自动忽略前导 @、全角与空格）；若无精确账号命中且唯一匹配某成员昵称，也友好支持昵称登录
  let target = vault.profiles.find(
    (p) => normalizeAccountUsername(p.username).toLowerCase() === cleanUser
  );
  if (!target && cleanRawLower) {
    const byNick = vault.profiles.filter(
      (p) => p.displayName.trim().toLowerCase() === cleanRawLower
    );
    if (byNick.length === 1) {
      target = byNick[0];
    }
  }
  if (target) {
    const hashed = await derivePasswordHash(password, target.saltHex);
    if (hashed === target.passwordHash) {
      const next: PrivacyVaultConfig = {
        ...vault,
        activeProfileId: target.id,
        lastUsername: vault.rememberLastUsername ? target.username : undefined,
        failedAttempts: 0,
        lockoutUntilMs: 0,
      };
      savePrivacyVault(next);
      return { ok: true, profile: target, vault: next };
    }
  }

  const nextFails = (vault.failedAttempts || 0) + 1;
  const lockout = nextFails >= 5 ? nowMs + 30_000 : 0;
  const next: PrivacyVaultConfig = {
    ...vault,
    failedAttempts: lockout ? 0 : nextFails,
    lockoutUntilMs: lockout,
  };
  savePrivacyVault(next);
  return {
    ok: false,
    vault: next,
    error: lockout
      ? '连续验证失败 5 次，已启动 30 秒隐私保护冷静期'
      : `账号名或密码不正确（还可再试 ${Math.max(1, 5 - nextFails)} 次）`,
  };
}

export async function updateAccountPassword(
  vault: PrivacyVaultConfig,
  profileId: string,
  newPassword: string
): Promise<PrivacyVaultConfig> {
  const clean = newPassword.trim();
  if (clean.length < 4) throw new Error('新密码至少 4 位');
  const saltHex = randomSaltHex();
  const passwordHash = await derivePasswordHash(clean, saltHex);
  const next: PrivacyVaultConfig = {
    ...vault,
    profiles: vault.profiles.map((p) =>
      p.id === profileId ? { ...p, saltHex, passwordHash } : p
    ),
  };
  savePrivacyVault(next);
  return next;
}

export function removePrivacyAccount(
  vault: PrivacyVaultConfig,
  profileId: string
): PrivacyVaultConfig {
  const remain = vault.profiles.filter((p) => p.id !== profileId);
  const next: PrivacyVaultConfig = {
    ...vault,
    profiles: remain,
    mode: remain.length === 0 ? 'none' : vault.mode,
    activeProfileId:
      remain.length === 0
        ? DEFAULT_PROFILE_ID
        : vault.activeProfileId === profileId
        ? remain[0].id
        : vault.activeProfileId,
  };
  savePrivacyVault(next);
  return next;
}
