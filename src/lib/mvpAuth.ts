export type MemberStatus = 'active' | 'withdrawn';
export type UserRole = 'member' | 'admin';
export const ASSOCIATION_TITLES = ['협회장', '총무', '사무국장', '운영지원'] as const;
/** 한 명만 맡을 수 있는 협회 직책. 운영지원은 인원 제한이 없다. */
export const SINGLE_ASSOCIATION_TITLES = ['협회장', '총무', '사무국장'] as const;
/** 승인 권한을 기본으로 갖는 협회 직책. 나머지 임원은 관리자가 대시보드에서 따로 준다. */
export const DEFAULT_APPROVER_TITLES = ['협회장', '총무'] as const;

export function isDefaultApproverTitle(title: string | undefined) {
  return DEFAULT_APPROVER_TITLES.some((value) => value === title);
}
export const CLUB_POSITIONS = ['회원', '회장', '총무'] as const;
export const PERSONAL_CLUBS = ['개인', '개인(타지역)'] as const;

export function isPersonalClub(club: string) {
  return PERSONAL_CLUBS.some((value) => value === club);
}

export function canSubmitClubRoster(user: MvpUser | null | undefined) {
  return Boolean(user && user.memberStatus !== 'withdrawn' &&
    !isPersonalClub(user.club) && ['회장', '총무'].includes(user.position));
}

export type MvpUser = {
  id: string;
  name: string;
  birthDate?: string;
  gender: '남' | '여' | '';
  phone: string;
  club: string;
  rank?: string;
  position: string;
  passwordHash: string;
  signatureDataUrl?: string;
  memberStatus?: MemberStatus;
  role?: UserRole;
  loginId?: string;
  associationTitle?: '' | (typeof ASSOCIATION_TITLES)[number];
  /** 사무국장·운영지원에게 관리자가 따로 준 승인 권한 */
  approvalGranted?: boolean;
  createdAt?: string;
};

export type MvpSession = {
  userId: string;
  loggedInAt: string;
};

const USERS_KEY = 'gunsan-tt-mvp-users';
const SESSION_KEY = 'gunsan-tt-mvp-session';
export const AUTH_CHANGE_EVENT = 'gunsan-tt-auth-change';
export const ADMIN_USER_ID = 'admin-root';

const ADMIN_USER: MvpUser = {
  id: ADMIN_USER_ID,
  loginId: 'admin',
  name: '관리자',
  gender: '',
  phone: '',
  club: '군산시탁구협회',
  position: '관리자',
  passwordHash: '',
  memberStatus: 'active',
  role: 'admin',
};

function notifyAuthChange() {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event(AUTH_CHANGE_EVENT));
  }
}

export function normalizePhone(phone: string) {
  return phone.replace(/[^0-9]/g, '');
}

export async function hashPassword(password: string) {
  const bytes = new TextEncoder().encode(password);
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest)).map((b) => b.toString(16).padStart(2, '0')).join('');
}

export function isAdmin(user: MvpUser | null | undefined) {
  return user?.role === 'admin' || user?.id === ADMIN_USER_ID;
}

export function isAssociationOfficer(user: MvpUser | null | undefined) {
  return Boolean(user?.associationTitle && user.memberStatus !== 'withdrawn' &&
    ASSOCIATION_TITLES.some((title) => title === user.associationTitle));
}

export function canReviewAssociation(user: MvpUser | null | undefined) {
  return isAdmin(user) || isAssociationOfficer(user);
}

/** 이적 최종 승인 등 협회 승인 업무: 협회장·총무는 기본, 다른 임원은 관리자가 권한을 준 경우만 */
export function canApproveAssociation(user: MvpUser | null | undefined) {
  return isAssociationOfficer(user) && (isDefaultApproverTitle(user?.associationTitle) || user?.approvalGranted === true);
}

export function getUsers(): MvpUser[] {
  if (typeof window === 'undefined') return [];
  try {
    const users = JSON.parse(localStorage.getItem(USERS_KEY) ?? '[]') as MvpUser[];
    return users.map((user) => ({
      ...user,
      memberStatus: user.memberStatus ?? 'active',
      role: user.role ?? 'member',
    }));
  } catch {
    return [];
  }
}

export function saveUsers(users: MvpUser[]) {
  localStorage.setItem(USERS_KEY, JSON.stringify(users));
  notifyAuthChange();
}

export function updateUserBasicInfo(
  userId: string,
  changes: Partial<Pick<MvpUser, 'name' | 'gender' | 'phone' | 'position' | 'passwordHash' | 'signatureDataUrl'>>,
) {
  const users = getUsers();
  const index = users.findIndex((user) => user.id === userId);
  if (index < 0) return null;

  users[index] = { ...users[index], ...changes };
  saveUsers(users);
  return users[index];
}

export function applyMembershipChange(
  userId: string,
  changes: Partial<Pick<MvpUser, 'club' | 'position' | 'memberStatus'>>,
) {
  const users = getUsers();
  const index = users.findIndex((user) => user.id === userId);
  if (index < 0) return null;

  users[index] = { ...users[index], ...changes };
  saveUsers(users);
  return users[index];
}

export function setSession(userId: string) {
  const session: MvpSession = { userId, loggedInAt: new Date().toISOString() };
  localStorage.setItem(SESSION_KEY, JSON.stringify(session));
  notifyAuthChange();
}

export function setAdminSession() {
  setSession(ADMIN_USER_ID);
}

export function getSession(): MvpSession | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = localStorage.getItem(SESSION_KEY);
    return raw ? JSON.parse(raw) as MvpSession : null;
  } catch {
    return null;
  }
}

export function getCurrentUser(): MvpUser | null {
  const session = getSession();
  if (!session) return null;
  if (session.userId === ADMIN_USER_ID) return ADMIN_USER;
  return getUsers().find((user) => user.id === session.userId) ?? null;
}

export async function refreshCurrentUser(): Promise<MvpUser | null> {
  const response = await fetch('/api/mvp/me', { cache: 'no-store' });
  if (!response.ok) {
    if (response.status === 401 || response.status === 403) clearSession();
    return null;
  }
  const result = await response.json() as { admin: boolean; user: MvpUser | null };
  if (result.admin) {
    if (getSession()?.userId !== ADMIN_USER_ID) setAdminSession();
    return ADMIN_USER;
  }
  if (result.user) {
    saveUsers([result.user]);
    if (getSession()?.userId !== result.user.id) setSession(result.user.id);
  }
  return result.user;
}

export function clearSession() {
  localStorage.removeItem(SESSION_KEY);
  notifyAuthChange();
}
