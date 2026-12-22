export type MemberStatus = 'active' | 'withdrawn';
/** 게시판 글·댓글 쓰기 권한: none 요청 안 함, pending 요청 중, approved 쓸 수 있음, rejected 거절 */
export type WriteStatus = 'none' | 'pending' | 'approved' | 'rejected';
export type UserRole = 'member' | 'admin';
export const ASSOCIATION_TITLES = ['협회장', '총무', '사무국장', '운영지원'] as const;
/** 한 명만 맡을 수 있는 협회 직책. 운영지원은 인원 제한이 없다. */
export const SINGLE_ASSOCIATION_TITLES = ['협회장', '총무', '사무국장'] as const;
/** 승인 권한을 기본으로 갖는 협회 직책. 나머지 임원은 관리자가 대시보드에서 따로 준다. */
export const DEFAULT_APPROVER_TITLES = ['협회장', '총무'] as const;

export function isDefaultApproverTitle(title: string | undefined) {
  return DEFAULT_APPROVER_TITLES.some((value) => value === title);
}

/** 협회 임원 업무 권한. 관리자가 직책 표에서 사람마다 체크한다. */
export const PERMISSIONS = [
  { key: 'permSignup', label: '회원 요청 승인' },
  { key: 'permTransfer', label: '이적 승인' },
  { key: 'permNotice', label: '공지사항' },
  { key: 'permBoard', label: '게시판 관리' },
] as const;
export type PermissionKey = (typeof PERMISSIONS)[number]['key'];
export type Permissions = Record<PermissionKey, boolean>;

/** 직책을 처음 줄 때의 기본 권한: 협회장·총무는 모두, 다른 임원은 공지사항·게시판 관리 */
export function defaultPermissions(title: string | undefined): Permissions {
  const top = isDefaultApproverTitle(title);
  const officer = Boolean(title);
  return { permSignup: top, permTransfer: top, permNotice: officer, permBoard: officer };
}

export function permissionsOf(user: MvpUser | null | undefined): Permissions {
  return { permSignup: user?.permSignup === true, permTransfer: user?.permTransfer === true,
    permNotice: user?.permNotice === true, permBoard: user?.permBoard === true };
}

function officerHas(user: MvpUser | null | undefined, key: PermissionKey) {
  return isAssociationOfficer(user) && user?.[key] === true;
}
export const CLUB_POSITIONS = ['회원', '회장', '총무'] as const;
// 동호회가 아닌 소속: 동호회 회장·총무 직책을 줄 수 없고 동호회 목록·이적에서 빠진다.
export const PERSONAL_CLUBS = ['개인', '개인(타지역)', '협회'] as const;

export function isPersonalClub(club: string) {
  return PERSONAL_CLUBS.some((value) => value === club);
}

/** 동호회 직책에 따라 따라오는 권한 (회장: 이적 신청·결재 + 회원등록, 총무: 회원등록). 개인 소속은 없음. */
export function clubPermissionLabels(position: string, club: string) {
  if (isPersonalClub(club)) return [];
  if (position === '회장') return ['이적 신청', '회원등록'];
  if (position === '총무') return ['회원등록'];
  return [];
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
  /** 글쓰기 권한 상태. 가입 자체는 승인이 필요 없다. (DB 열 이름은 예전 가입 승인 때의 signup_status) */
  signupStatus?: WriteStatus;
  writeRequestedAt?: string;
  permSignup?: boolean;
  permTransfer?: boolean;
  permNotice?: boolean;
  permBoard?: boolean;
  createdAt?: string;
  /** 동호회 직책 신청: 신청한 직책과 상태(pending 승인 대기, rejected 반려) */
  positionRequest?: '' | '회장' | '총무';
  positionRequestStatus?: '' | 'pending' | 'rejected';
  positionRequestedAt?: string;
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

/** 이적 최종 승인: '이적 승인' 권한을 받은 임원 */
export function canApproveAssociation(user: MvpUser | null | undefined) {
  return officerHas(user, 'permTransfer');
}

/** 동호회 직책 신청 승인: 협회 임원이면 누구나 (관리자 포함) */
export function canDecidePosition(user: MvpUser | null | undefined) {
  return canReviewAssociation(user);
}

/** 글쓰기 권한·광고 요청 승인과 계정 만들기: 관리자 또는 '회원 요청 승인' 권한을 받은 임원 */
export function canApproveSignup(user: MvpUser | null | undefined) {
  return isAdmin(user) || officerHas(user, 'permSignup');
}

/** 광고 게재 승인·내리기: 광고비가 걸린 일이라 회원 요청 승인 권한(기본 협회장·총무)과 같게 둔다. */
export function canApproveAds(user: MvpUser | null | undefined) {
  return canApproveSignup(user);
}

/** 공지사항 작성·수정·삭제: 관리자 또는 '공지사항' 권한을 받은 임원 */
export function canWriteNotice(user: MvpUser | null | undefined) {
  return isAdmin(user) || officerHas(user, 'permNotice');
}

/** 게시판 남의 글 삭제: 관리자 또는 '게시판 관리' 권한을 받은 임원 */
export function canModerateBoard(user: MvpUser | null | undefined) {
  return isAdmin(user) || officerHas(user, 'permBoard');
}

/** 게시판 글·댓글 쓰기: 글쓰기 권한을 받은 활동 회원(관리자 포함) */
export function canWriteBoard(user: MvpUser | null | undefined) {
  return isAdmin(user) || Boolean(user && user.memberStatus !== 'withdrawn' && user.signupStatus === 'approved');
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
