/** Entry point of @mapez/demo-reports-plugin, and the module that the worker loads. Re-exports only. */
export { reportsPlugin as default } from "./internal/reports-plugin.js";
export type { Report, ReportsContract } from "./types.js";
