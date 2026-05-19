/* eslint-disable */
/**
 * Generated `api` utility.
 *
 * THIS CODE IS AUTOMATICALLY GENERATED.
 *
 * To regenerate, run `npx convex dev`.
 * @module
 */

import type * as attendance from "../attendance.js";
import type * as departments from "../departments.js";
import type * as duckdbMigration from "../duckdbMigration.js";
import type * as employees from "../employees.js";
import type * as imports from "../imports.js";
import type * as months from "../months.js";
import type * as seeds from "../seeds.js";
import type * as upstreamSeedData from "../upstreamSeedData.js";
import type * as validation from "../validation.js";
import type * as workSchedules from "../workSchedules.js";

import type {
  ApiFromModules,
  FilterApi,
  FunctionReference,
} from "convex/server";

declare const fullApi: ApiFromModules<{
  attendance: typeof attendance;
  departments: typeof departments;
  duckdbMigration: typeof duckdbMigration;
  employees: typeof employees;
  imports: typeof imports;
  months: typeof months;
  seeds: typeof seeds;
  upstreamSeedData: typeof upstreamSeedData;
  validation: typeof validation;
  workSchedules: typeof workSchedules;
}>;

/**
 * A utility for referencing Convex functions in your app's public API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = api.myModule.myFunction;
 * ```
 */
export declare const api: FilterApi<
  typeof fullApi,
  FunctionReference<any, "public">
>;

/**
 * A utility for referencing Convex functions in your app's internal API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = internal.myModule.myFunction;
 * ```
 */
export declare const internal: FilterApi<
  typeof fullApi,
  FunctionReference<any, "internal">
>;

export declare const components: {};
