import type * as v from "valibot";
import type { components } from "$lib/backend/contract.generated";

export type ContractSchemas = components["schemas"];

export type AssertAssignable<From, To> = [From] extends [To] ? true : never;

export type SchemaInputMatchesContract<
  TSchema extends v.BaseSchema<unknown, unknown, v.BaseIssue<unknown>>,
  TContract,
> = AssertAssignable<v.InferInput<TSchema>, TContract>;

export type SchemaOutputMatchesContract<
  TSchema extends v.BaseSchema<unknown, unknown, v.BaseIssue<unknown>>,
  TContract,
> = AssertAssignable<v.InferOutput<TSchema>, TContract>;
