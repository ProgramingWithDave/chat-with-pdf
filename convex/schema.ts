import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";

export default defineSchema({
    pdfFile: defineTable({
        // Clerk user ID for multi-tenant isolation
        userId: v.string(),
        // Firebase Storage URL (or new Convex storage ID)
        fileName: v.string(),
        fileSize: v.number(), // in bytes
        fileType: v.string(),
       
        embeddingStatus: v.union(
            v.literal("pending")
        ),
        fileStorageRef: v.id("_storage"),
        // Pinecone namespace for this specific document
        pineconeNamespace: v.optional(v.string()),
        // Total questions asked against this doc (for freemium limit: 2 free / 20 pro)
        questionCount: v.number(),
        createdAt: v.number(), // timestamp
    })
        .index("by_user", ["userId"])
        .index("by_user_and_created", ["userId", "createdAt"]),
      

    chat: defineTable({
        // Reference to the pdfFile document
        fileId: v.id("pdfFile"),
       
        userId: v.string(),
        // 'user' or 'assistant' (or 'system')
        role: v.union(v.literal("user"), v.literal("ai")),
        content: v.string(),
        createdAt: v.number(),
    })
        .index("by_file", ["fileId"])
        .index("by_user_and_file", ["userId", "fileId"]),
})