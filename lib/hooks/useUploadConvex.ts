"use client"

import { generateEmbedding } from "@/actions/generateEmbeddings";
import { api } from "@/convex/_generated/api";
import { Id } from "@/convex/_generated/dataModel";
import { useAuth } from "@clerk/nextjs";
import { useMutation } from "convex/react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { v4 as uuidv4 } from 'uuid';

export enum StatusText {
    UPLOADING = "Uploading file..",
    UPLOADED = "File uploaded successfully",
    SAVING = "Saving file to database...",
    GENERATING = "Generating AI Embeddings, This will only take few seconds..."
}

export type status = StatusText[keyof StatusText]

// fetch() can't report upload progress, so use XHR. Convex replies { storageId }.
function uploadWithProgress(url: string, file: File, onProgress: (p: number) => void) {
    return new Promise<Id<"_storage">>((resolve, reject) => {
        const xhr = new XMLHttpRequest();
        xhr.open("POST", url);
        xhr.setRequestHeader("Content-Type", file.type || "application/pdf");
        xhr.upload.onprogress = (e) => {
            if (e.lengthComputable) onProgress(Math.round((e.loaded / e.total) * 100));
        };
        xhr.onload = () => {
            if (xhr.status >= 200 && xhr.status < 300) {
                try { resolve(JSON.parse(xhr.responseText).storageId); }
                catch { reject(new Error("Unexpected response from storage.")); }
            } else reject(new Error(`Upload failed (${xhr.status}).`));
        };
        xhr.onerror = () => reject(new Error("Network error during upload."));
        xhr.send(file);
    });
}

function useUpload() {
    const [progress, setProgress] = useState<number | null>(null)
    const [fileId, setFileId] = useState<string | null>(null)
    const [status, setStatus] = useState<status | null>(null)
    const [error, setError] = useState<string | null>(null);
    const { isSignedIn } = useAuth()
    const router = useRouter()
    // convex
    const generateUploadUrl = useMutation(api.pdfFiles.generateUploadUrl);
    const createFile = useMutation(api.pdfFiles.createFile);



    const handleUpload = async (file: File) => {
        if (!file || !isSignedIn) return;
        setError(null);
        setFileId(null);
        setProgress(0);
        setStatus(StatusText.UPLOADING);

        try {
            // step 1. get upload url from convex 
            setStatus(StatusText.UPLOADED);
            const uploadUrl = await generateUploadUrl();
            const storageId = await uploadWithProgress(uploadUrl, file, setProgress);
            
            console.log("1.storage Id:", storageId);
            // 2. create file in convex
            setStatus(StatusText.SAVING);
            const result = await createFile({ storageId, fileName: file.name });

            if (!result?.success) {
                console.error("Error uploading file", result.message);
                setError( result.message);
                setProgress(null); // back to the dropzone instead of staying stuck
                setStatus(null);
                return;
            }
            if (!result.fileId) {
                console.error("Error uploading file", result.message);
                setError( result.message);
                setProgress(null); // back to the dropzone instead of staying stuck
                setStatus(null);
                return;
            }
            console.log("2.file Id:", result.fileId);
            // 3. generate embedding
            setStatus(StatusText.GENERATING)
            await generateEmbedding(result.fileId)


            setFileId(result.fileId)
        } catch (err) {
            console.error("Error uploading file", err);
            setError(err instanceof Error ? err.message : "Something went wrong.");
            setProgress(null); // back to the dropzone instead of staying stuck
            setStatus(null);
        }
    }

    return { progress, status, fileId, handleUpload }
}
export default useUpload