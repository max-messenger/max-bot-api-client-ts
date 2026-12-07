export type User = {
  user_id: number;
  first_name: string;
  last_name?: string | null;
  username?: string | null;
  is_bot: boolean;
  last_activity_time?: number | null;
};

export type UserWithPhoto = User & {
  description?: string | null;
  avatar_url?: string | null;
  full_avatar_url?: string | null;
};
