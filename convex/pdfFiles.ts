import { ConvexError, v } from "convex/values";
import { mutation, query } from "./_generated/server";
import { Id } from "./_generated/dataModel";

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
    handler: async (ctx, { fileName, storageId }) => {
        const identity = await ctx.auth.getUserIdentity();
        if (!identity) {
            return { success: false, fileId: null, message: "Authorization error" }
        }
        const userId = identity.subject;
        const meta = await ctx.db.system.get(storageId);

        const reject = async (message: string) => {
            await ctx.storage.delete(storageId);
            return { success: false as const, message, fileId: null };
        };

        if (meta?.contentType !== "application/pdf") {
            return { success: false, fileId: null, message: "Only PDF files are supported." }
        }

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
        return { success: true as const, fileId: fileId, message: "Successful." };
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
        fileId: v.id("pdfFile"),
        userId: v.string()
    },
    handler: async (ctx, args) => {
        // get file by id
        const file = await ctx.db.get("pdfFile", args.fileId );
        // const pdf = await ctx.db.query()

        if (!file) {
            console.error("Couldn't find the Document")
            return null
        }

        if (!file.fileStorageRef) {
            console.error("Document missing file reference")
            return null
        }

        const downloadUrl = await ctx.storage.getUrl(file.fileStorageRef)

        console.log("DownloadUrl: "), downloadUrl
        if (!downloadUrl) {
            console.error("Storage ID is not correct.")
            return null
        }
        return downloadUrl
    }
})


