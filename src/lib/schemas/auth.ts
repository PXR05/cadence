import * as v from "valibot";
import type {
  ContractSchemas,
  SchemaOutputMatchesContract,
} from "./contract";

export const UserSchema = v.object({
  id: v.string(),
  username: v.string(),
  role: v.picklist(["admin", "user"]),
  createdAt: v.string(),
  lastLoginAt: v.optional(v.string()),
});

export const GetCurrentUserResponseSchema = v.object({
  data: UserSchema,
});

export const ListUsersResponseSchema = v.object({
  data: v.array(UserSchema),
  hasMore: v.optional(v.boolean()),
  currentPage: v.optional(v.number()),
  totalPages: v.optional(v.number()),
});

export const CreateUserResponseSchema = v.object({
  message: v.string(),
  user: UserSchema,
});

export const ResetPasswordResponseSchema = v.object({
  message: v.string(),
});

export const DeleteUserResponseSchema = v.object({
  message: v.string(),
});

export const ListUsersOptionsSchema = v.object({
  page: v.optional(v.number()),
  limit: v.optional(v.number()),
});

export const CreateUserSchema = v.object({
  username: v.string(),
  password: v.string(),
});

export const ResetPasswordSchema = v.object({
  userId: v.string(),
  newPassword: v.string(),
});

export type User = ContractSchemas["UserInfo"];
export type GetCurrentUserResponse = ContractSchemas["MeResponse"];
export type ListUsersResponse = v.InferOutput<typeof ListUsersResponseSchema>;
export type CreateUserResponse = v.InferOutput<typeof CreateUserResponseSchema>;
export type ResetPasswordResponse = ContractSchemas["MessageResponse"];
export type DeleteUserResponse = ContractSchemas["MessageResponse"];
export type ListUsersOptions = v.InferOutput<typeof ListUsersOptionsSchema>;
export type CreateUserInput = ContractSchemas["RegisterRequest"];
export type ResetPasswordInput = v.InferOutput<typeof ResetPasswordSchema>;

export const LoginResponseSchema = v.object({
  message: v.string(),
  user: UserSchema,
});

export const RegisterResponseSchema = v.object({
  message: v.string(),
  user: UserSchema,
});

export const LogoutResponseSchema = v.object({
  message: v.string(),
});

export type LoginResponse = v.InferOutput<typeof LoginResponseSchema>;
export type RegisterResponse = v.InferOutput<typeof RegisterResponseSchema>;
export type LogoutResponse = ContractSchemas["MessageResponse"];

type _CheckUser = SchemaOutputMatchesContract<
  typeof UserSchema,
  ContractSchemas["UserInfo"]
>;
type _CheckMe = SchemaOutputMatchesContract<
  typeof GetCurrentUserResponseSchema,
  ContractSchemas["MeResponse"]
>;
type _CheckLogout = SchemaOutputMatchesContract<
  typeof LogoutResponseSchema,
  ContractSchemas["MessageResponse"]
>;
type _CheckCreateUser = SchemaOutputMatchesContract<
  typeof CreateUserSchema,
  ContractSchemas["RegisterRequest"]
>;
const _checkAuthSchemas: [
  _CheckUser,
  _CheckMe,
  _CheckLogout,
  _CheckCreateUser,
] = [true, true, true, true];
void _checkAuthSchemas;