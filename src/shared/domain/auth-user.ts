// The authenticated user, as every module sees it (set by the auth guard, read by e.g. audit columns)
export interface AuthUser {
  id: string;
  email: string;
}

// Key under which the auth guard stores the AuthUser in the request context (nestjs-cls)
export const AUTH_USER_CONTEXT_KEY = 'authUser';
