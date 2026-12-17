"use server"

import { Id } from "@/convex/_generated/dataModel";
import { generateEmbeddingsInPineconeVectorStore } from "@/lib/langchain"
import { auth } from "@clerk/nextjs/server"
import { revalidatePath } from "next/cache"



export async function generateEmbedding(docId: Id<"pdfFile">) {
    await auth.protect();
    
    // turn a PDF into embeddings [0.012343, 0.2345]
    await generateEmbeddingsInPineconeVectorStore(docId)

    revalidatePath("/dashboard")

    return { completed: true }
}