type SuccessResponse = {
  success: true
};

type ErrorResponse = {
  success: false;
  message: string;
  code?: string | null;
};

export type ActionResponse =
  | SuccessResponse
  | ErrorResponse;
