export type ID = number;

export type ApiSuccess<T> = { ok: true; data: T };
export type ApiError = { ok: false; error: string };

export type UserPublic = { id: ID; username: string };

export type ConversationSummary = {
  id: ID;
  lastMessage?: Message;
};

export type Message = {
  id: ID;
  conversationId: ID;
  senderId: ID;
  text?: string;
  attachmentUrl?: string;
  createdAt: string;
};
