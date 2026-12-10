"use client"

import { useAuth } from "@clerk/nextjs";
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

function useUpload() {
    const [progress, setProgress] = useState<number | null>(null)
    const [fileId, setFileId] = useState<string | null>(null)
    const [status, setStatus] = useState<status | null>(null)
    const { userId, sessionId, getToken, isLoaded, isSignedIn } = useAuth()
    const router = useRouter()

    const handleUpload = async (file: File) => {
        if(!file || !userId) return; 
          // Generate a unique ID for this file. Used as the Storage path
        // segment and as the Firestore document ID, keeping them in sync.
        const fileIdToUploadTo = uuidv4()
    }
}