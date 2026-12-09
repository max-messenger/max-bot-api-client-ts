import {
  ActionResponse,
  MarkupElement,
  MessageLinkType,
  MessageRecipient,
  MessageSender,
  MessageStat,
  MessageTextFormat,
} from '../../types';
import type { FlattenReq } from '../types';

export type CommentMessageBody = {
  mid: string;
  seq: number;
  text?: string | null;
  markup?: MarkupElement[] | null;
};

export type CommentLinkedMessage = {
  type: MessageLinkType;
  sender?: MessageSender | null;
  chat_id?: number;
  message: CommentMessageBody;
};

export type CommentMessage = {
  sender?: MessageSender | null;
  recipient: MessageRecipient;
  timestamp: number;
  link?: CommentLinkedMessage | null;
  body: CommentMessageBody;
  stat?: MessageStat | null;
};
type CommentDTOPath = {
  messageId: string;
};
type CommentDTOBody = {
  text?: string | null;
  link?: { type: MessageLinkType; mid: string } | null;
  format?: MessageTextFormat | null;
};

export type GetCommentsDTO = {
  query: {
    count?: number;
    before?: number;
    after?: number;
    comment_ids?: string | null;
  },
  path: CommentDTOPath
};

export type GetCommentsExtra = Omit<FlattenReq<GetCommentsDTO>, 'comment_ids' | 'messageId'> & {
  comment_ids?: string[]
};

export type GetCommentsResponse = {
  messages: CommentMessage[];
};

export type GetCommentDTO = {
  path: {
    messageId: string;
    commentId: string;
  }
};
export type GetCommentResponse = CommentMessage;

export type SendCommentDTO = {
  query: {
    disable_link_preview?: boolean,
  }
  path: CommentDTOPath,
  body: CommentDTOBody
};
export type SendCommentExtra = Omit<FlattenReq<SendCommentDTO>, 'messageId' | 'text'>;
export type SendCommentResponse = {
  message: CommentMessage;
};

export type EditCommentDTO = {
  path: CommentDTOPath,
  query: {
    comment_id: string;
  },
  body: CommentDTOBody
};
export type EditCommentExtra = Omit<FlattenReq<EditCommentDTO>, 'messageId' | 'text' | 'comment_id'>;
export type EditCommentResponse = ActionResponse;

export type DeleteCommentDTO = {
  query: {
    comment_id: string;
  },
  path: CommentDTOPath,
};

export type DeleteCommentResponse = ActionResponse;
