import { v } from "convex/values";
import { mutation, query, internalMutation } from "./_generated/server";
import { ConvexError } from "convex/values";

export const deleteExpiredFiles = internalMutation({
  handler: async (ctx) => {
    const now = Date.now();
    
    // Clear expired files
    const expiredFiles = await ctx.db
      .query("files")
      .withIndex("by_expiresAt", (q) => q.lt("expiresAt", now))
      .collect();

    for (const file of expiredFiles) {
      try {
        await ctx.storage.delete(file.storageId);
      } catch (e) {
        // Skip if storage already deleted
      }
      await ctx.db.delete(file._id);
    }

    // Clear expired batches
    const expiredBatches = await ctx.db
      .query("batches")
      .withIndex("by_expiresAt", (q) => q.lt("expiresAt", now))
      .collect();

    for (const batch of expiredBatches) {
      await ctx.db.delete(batch._id);
    }
  },
});

export const generateUploadUrl = mutation(async (ctx) => {
  return await ctx.storage.generateUploadUrl();
});

export const saveFile = mutation({
  args: {
    storageId: v.id("_storage"),
    name: v.string(),
    size: v.number(),
    type: v.string(),
    expiresAt: v.number(),
    isTextSnippet: v.optional(v.boolean()),
    textMode: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    // Basic clean up: optional delete of expired files here if we wanted to
    // But we'll just insert for now
    const fileId = await ctx.db.insert("files", {
      storageId: args.storageId,
      name: args.name,
      size: args.size,
      type: args.type,
      expiresAt: args.expiresAt,
      isTextSnippet: args.isTextSnippet,
      textMode: args.textMode,
    });
    return fileId;
  },
});

export const getFileDetails = query({
  args: { id: v.string() },
  handler: async (ctx, args) => {
    try {
      const fileId = ctx.db.normalizeId("files", args.id);
      if (!fileId) return null;
      
      const file = await ctx.db.get(fileId);
      if (!file) return null;
      
      // Check expiration
      if (file.expiresAt < Date.now()) {
        return { expired: true };
      }
      
      const url = await ctx.storage.getUrl(file.storageId);
      if (!url) return null;

      return {
        id: file._id,
        name: file.name,
        size: file.size,
        type: file.type,
        url,
        expiresAt: file.expiresAt,
        expired: false,
        isTextSnippet: file.isTextSnippet,
        textMode: file.textMode,
      };
    } catch (e) {
      return null; // Invalid ID format or other error
    }
  },
});

export const deleteFile = mutation({
  args: { id: v.id("files") },
  handler: async (ctx, args) => {
    const file = await ctx.db.get(args.id);
    if (!file) return;
    try { await ctx.storage.delete(file.storageId); } catch(e) {}
    await ctx.db.delete(args.id);
  }
});

export const getHistoryItems = query({
  args: { ids: v.array(v.string()) },
  handler: async (ctx, args) => {
    const results = [];
    for (const historyId of args.ids) {
      if (!historyId || !historyId.includes(':')) continue;
      
      const parts = historyId.split(':');
      const typeStr = parts[0];
      const rawId = parts.slice(1).join(':');

      if (typeStr === 'f') {
        let fileId: any;
        try {
          fileId = ctx.db.normalizeId("files", rawId);
        } catch(e) { continue; }
        if (!fileId) continue;
        const file: any = await ctx.db.get(fileId);
        if (!file) continue;
        results.push({
          historyId,
          id: file._id,
          name: file.name,
          size: file.size,
          type: file.type,
          itemType: 'file',
          expiresAt: file.expiresAt,
          expired: file.expiresAt < Date.now(),
        });
      } else if (typeStr === 'b') {
        let batchId: any;
        try {
          batchId = ctx.db.normalizeId("batches", rawId);
        } catch(e) { continue; }
        if (!batchId) continue;
        const batch: any = await ctx.db.get(batchId);
        if (!batch) continue;
        results.push({
          historyId,
          id: batch._id,
          name: batch.name,
          itemType: 'batch',
          expiresAt: batch.expiresAt,
          expired: batch.expiresAt < Date.now(),
        });
      }
    }
    return results;
  },
});

export const deleteHistoryItem = mutation({
  args: { historyId: v.string() },
  handler: async (ctx, args) => {
    if (!args.historyId || !args.historyId.includes(':')) return;
    
    const parts = args.historyId.split(':');
    const typeStr = parts[0];
    const rawId = parts.slice(1).join(':');

    if (typeStr === 'f') {
      let fileId: any;
      try {
        fileId = ctx.db.normalizeId("files", rawId);
      } catch(e) { return; }
      if (!fileId) return;
      const file: any = await ctx.db.get(fileId);
      if (!file) return;
      
      try {
        await ctx.storage.delete(file.storageId);
      } catch(e) {}
      
      await ctx.db.delete(fileId);
    } else if (typeStr === 'b') {
      let batchId: any;
      try {
        batchId = ctx.db.normalizeId("batches", rawId);
      } catch(e) { return; }
      if (!batchId) return;
      
      const batch: any = await ctx.db.get(batchId);
      if (!batch) return;
      
      // Delete all files in the batch
      for (const fileId of batch.fileIds) {
        let fId: any;
        try { fId = ctx.db.normalizeId("files", fileId); } catch(e) { continue; }
        if (!fId) continue;
        const file: any = await ctx.db.get(fId);
        if (file) {
          try {
            await ctx.storage.delete(file.storageId);
          } catch(e) {}
          await ctx.db.delete(file._id);
        }
      }
      
      await ctx.db.delete(batchId);
    }
  },
});

export const createBatch = mutation({
  args: {
    name: v.string(),
    fileIds: v.array(v.id("files")),
    expiresAt: v.number(),
  },
  handler: async (ctx, args) => {
    const batchId = await ctx.db.insert("batches", {
      name: args.name,
      fileIds: args.fileIds,
      expiresAt: args.expiresAt,
    });
    return batchId;
  },
});

export const getBatchDetails = query({
  args: { id: v.string() },
  handler: async (ctx, args) => {
    let batchId: any;
    try {
      batchId = ctx.db.normalizeId("batches", args.id);
    } catch { return null; }
    if (!batchId) return null;
    
    const batch: any = await ctx.db.get(batchId);
    if (!batch) return null;
    
    if (batch.expiresAt < Date.now()) {
      return { expired: true };
    }
    
    const files = [];
    for (const fileId of batch.fileIds) {
      const file: any = await ctx.db.get(fileId);
      if (file && file.expiresAt >= Date.now()) {
        const url = await ctx.storage.getUrl(file.storageId);
        files.push({
          id: file._id,
          name: file.name,
          size: file.size,
          type: file.type,
          url,
          expiresAt: file.expiresAt,
          isTextSnippet: file.isTextSnippet,
          textMode: file.textMode,
        });
      }
    }
    
    return {
      id: batch._id,
      name: batch.name,
      expiresAt: batch.expiresAt,
      files,
      expired: false,
    };
  },
});

export const updateBatch = mutation({
  args: {
    id: v.id("batches"),
    fileIds: v.optional(v.array(v.id("files"))),
    name: v.optional(v.string()),
    expiresAt: v.optional(v.number()),
  },
  handler: async (ctx, args) => {
    const { id, ...updates } = args;
    await ctx.db.patch(id, updates);
  },
});

export const removeFromBatch = mutation({
  args: {
    batchId: v.id("batches"),
    fileId: v.id("files"),
  },
  handler: async (ctx, args) => {
    const batch = await ctx.db.get(args.batchId);
    if (!batch) throw new ConvexError("Batch not found");

    const newFileIds = batch.fileIds.filter((id) => id !== args.fileId);
    
    // Update the batch
    const updates: any = { fileIds: newFileIds };
    if (batch.name && typeof batch.name === 'string' && batch.name.startsWith("Batch of ")) {
      updates.name = `Batch of ${newFileIds.length} ${newFileIds.length === 1 ? 'file' : 'files'}`;
    }
    
    await ctx.db.patch(args.batchId, updates);
  },
});


export const deleteBatch = mutation({
  args: { id: v.id("batches") },
  handler: async (ctx, args) => {
    const batch: any = await ctx.db.get(args.id);
    if (batch) {
      for (const fileId of batch.fileIds) {
        const file: any = await ctx.db.get(fileId);
        if (file) {
          try {
            await ctx.storage.delete(file.storageId);
          } catch(e) {}
          await ctx.db.delete(file._id);
        }
      }
    }
    await ctx.db.delete(args.id);
  },
});
