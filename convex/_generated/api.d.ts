/* eslint-disable */
/**
 * Generated `api` utility.
 *
 * THIS CODE IS AUTOMATICALLY GENERATED.
 *
 * To regenerate, run `npx convex dev`.
 * @module
 */

import type * as agent from "../agent.js";
import type * as alerts from "../alerts.js";
import type * as coops from "../coops.js";
import type * as crons from "../crons.js";
import type * as digests from "../digests.js";
import type * as farms from "../farms.js";
import type * as groups from "../groups.js";
import type * as http from "../http.js";
import type * as insights from "../insights.js";
import type * as lib from "../lib.js";
import type * as messages from "../messages.js";
import type * as observations from "../observations.js";
import type * as people from "../people.js";
import type * as qa from "../qa.js";
import type * as seed from "../seed.js";
import type * as telegram from "../telegram.js";

import type {
  ApiFromModules,
  FilterApi,
  FunctionReference,
} from "convex/server";

declare const fullApi: ApiFromModules<{
  agent: typeof agent;
  alerts: typeof alerts;
  coops: typeof coops;
  crons: typeof crons;
  digests: typeof digests;
  farms: typeof farms;
  groups: typeof groups;
  http: typeof http;
  insights: typeof insights;
  lib: typeof lib;
  messages: typeof messages;
  observations: typeof observations;
  people: typeof people;
  qa: typeof qa;
  seed: typeof seed;
  telegram: typeof telegram;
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
