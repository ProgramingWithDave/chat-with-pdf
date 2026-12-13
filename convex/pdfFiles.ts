import { ConvexError, v } from "convex/values";
import { mutation, query } from "./_generated/server";

// MUTATION: URL the browser uploads the PDF bytes to
export const generateUploadUrl = mutation({
    args: {},
    handler: async (ctx) => {
        const identity = await ctx.auth.getUserIdentity();
        if (!identity) {
            throw new Error("Not authenticated");
        }
        const userId = identity.subject;          // Clerk user ID
        // plan from Clerk's `pla` claim
        const count = (await ctx.db.query("pdfFile")
            .withIndex("by_user", (q) => q.eq("userId", userId)).collect()).length;

        return await ctx.storage.generateUploadUrl();
    },
});


export const createFile = mutation({
    args: {
        storageId: v.id("_storage"), fileName: v.string()
    },
    handler: async (ctx, {fileName, storageId}) => {
        const identity = await ctx.auth.getUserIdentity();
        if (!identity) {
            throw new Error("Not authenticated");
        }
        const userId = identity.subject;
        const meta = await ctx.db.system.get(storageId);

        const reject = async (message: string) => {
            await ctx.storage.delete(storageId);
            return { success: false as const, message, fileId: null };
          };

          if (meta?.contentType !== "application/pdf") return await reject("Only PDF files are supported.");

          const fileId = await ctx.db.insert("pdfFile", {
            userId,
            fileName,
            fileSize: meta.size,
            fileType: meta?.contentType || "N/A",
            embeddingStatus: "pending",
            questionCount: 0,
            createdAt: Date.now(),
            fileStorageRef: storageId,
           
          });
          return { success: false as const, fileId: fileId, message: "Successful." };
    //       const fileId = await ctx.db.insert("pdfFile", {
    //         userId,
    //         fileName,
    //         fileSize: meta.size,
    //         fileType: meta?.contentType || "N/A",
    //         storageId: storageId,
    //         embeddingStatus: "pending",
    //         questionCount: 0,
    //         createdAt: Date.now(),
    //         fileStorageRef: storageId
    //       });
    }
})

export const getFileDownloadUrl = query({
    args: {
        fileId: v.id("_storage"),
        userId: v.string()
    },
    handler: async (ctx, args) => {
        const identity = await ctx.auth.getUserIdentity();
       
        if (!identity) {
            return null
        }
        const userId = identity.subject;
        if(args.userId !== userId) {
            return null
        }
        return await ctx.storage.getUrl(args.fileId)
    }
})
