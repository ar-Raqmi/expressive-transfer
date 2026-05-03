import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";

export default defineSchema({
  files: defineTable({
    storageId: v.id("_storage"),
    name: v.string(),
    size: v.number(),
    type: v.string(),
    expiresAt: v.number(), // Unix timestamp in ms
    isTextSnippet: v.optional(v.boolean()),
    textMode: v.optional(v.string()), // 'markdown' or 'raw'
  }).index("by_expiresAt", ["expiresAt"]),

  batches: defineTable({
    name: v.string(),
    fileIds: v.array(v.id("files")),
    expiresAt: v.number(),
  }).index("by_expiresAt", ["expiresAt"]),
});
