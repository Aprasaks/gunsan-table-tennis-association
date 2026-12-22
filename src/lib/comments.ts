import type { WriteStatus } from './mvpAuth';

/** 공지사항·게시판 댓글 (화면과 API가 함께 쓰는 모양) */
export const COMMENT_MAX = 1000;

export type PostComment = {
  id: string;
  authorName: string;
  authorClub: string;
  body: string;
  createdAt: string;
  mine: boolean;
  canDelete: boolean;
};

export type CommentViewer = { loggedIn: boolean; canWrite: boolean; writeStatus?: WriteStatus };
