import {
  ActionResponse, AttachmentRequest, Message, MessageLinkType, MessageTextFormat,
} from '../../types';
import type { FlattenReq } from '../types';

export type GetMessageDTO = {
  path: {
    message_id: string;
  }
};

export type GetMessageResponse = Message;

export type GetMessagesDTO = {
  query: {
    chat_id?: number;
    message_ids?: string | null;
    from?: number;
    to?: number;
    before?: number;
    after?: number;
    count?: number;
  }
};

export type GetMessagesExtra = Omit<FlattenReq<GetMessagesDTO>, 'chat_id' | 'message_ids'> & {
  message_ids?: string[]
};

export type GetMessagesResponse = {
  messages: Message[]
};

export type SendMessageDTO = {
  query: {
    user_id?: number;
    chat_id?: number;
    disable_link_preview?: boolean,
  },
  body: {
    text?: string | null;
    attachments?: AttachmentRequest[] | null;
    link?: { type: MessageLinkType; mid: string } | null;
    notify?: boolean;
    format?: MessageTextFormat | null;
  }
};

export type SendMessageExtra = Omit<FlattenReq<SendMessageDTO>, 'chat_id' | 'user_id' | 'text'> & {
  signal?: AbortSignal;
};

export type SendMessageOptions = { signal?: AbortSignal };

export type SendMessageResponse = {
  message: Message
};

export type DeleteMessageDTO = {
  query: {
    message_id: string;
  }
};

export type DeleteMessageExtra = Omit<FlattenReq<DeleteMessageDTO>, 'message_id'>;

export type DeleteMessageResponse = ActionResponse;

export type VideoUrls = {
  mp4_1080?: string | null;
  mp4_720?: string | null;
  mp4_480?: string | null;
  mp4_360?: string | null;
  mp4_240?: string | null;
  mp4_144?: string | null;
  hls?: string | null;
}

export type PhotoAttachmentPayload = {
  photo_id: number;
  token: string;
  url: string;
}

export type GetVideoInfoDTO = {
  path: {
    video_token: string;
  }
}

export type GetVideoInfoResponse = {
  token: string;
  urls?: VideoUrls | null;
  thumbnail?: PhotoAttachmentPayload | null;
  width: number
  height: number
  duration: number
}

export type EditMessageDTO = {
  query: {
    message_id: string
  },
  body: SendMessageDTO['body']
};

export type EditMessageExtra = Omit<FlattenReq<EditMessageDTO>, 'message_id'>;

export type EditMessageResponse = ActionResponse;

export type AnswerOnCallbackDTO = {
  query: {
    callback_id: string,
    disable_link_preview?: boolean,
  },
  body: {
    message?: SendMessageDTO['body'] | null,
    notification?: string | null,
  }
};

export type AnswerOnCallbackExtra = Omit<FlattenReq<AnswerOnCallbackDTO>, 'callback_id'>;

export type AnswerOnCallbackResponse = ActionResponse;
