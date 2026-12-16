type KnownErrorCodes = 'attachment.not.ready';

export type ErrorCode = KnownErrorCodes | (string & {});

export type ErrorResponse = {
  code: ErrorCode;
  message: string;
  error?: string;
};

export class MaxError extends Error {
  constructor(
    public readonly status: number,
    private readonly response: ErrorResponse,
  ) {
    super(`${status}: ${response.message}`);
  }

  get code() {
    return this.response.code;
  }

  get description() {
    return this.response.message;
  }

  get error() {
    return this.response.error;
  }
}
