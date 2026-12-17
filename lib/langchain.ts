import { ChatOpenAI } from "@langchain/openai";
import { PDFLoader } from "@langchain/community/document_loaders/fs/pdf";
import { RecursiveCharacterTextSplitter } from "langchain/text_splitter";
import { OpenAIEmbeddings } from "@langchain/openai";
import { createStuffDocumentsChain } from "langchain/chains/combine_documents";
import { ChatPromptTemplate } from "@langchain/core/prompts";
import { createRetrievalChain } from "langchain/chains/retrieval";
import { createHistoryAwareRetriever } from "langchain/chains/history_aware_retriever";
import { HumanMessage, AIMessage } from "@langchain/core/messages";
import pineconeClient from "./pinecone";
import { PineconeStore } from "@langchain/pinecone";
import { PineconeConflictError } from "@pinecone-database/pinecone/dist/errors";
import { Index, RecordMetadata } from "@pinecone-database/pinecone";
import { auth } from "@clerk/nextjs/server";

import convex from "./convexHttpsClient";
import { api } from "@/convex/_generated/api";
import { Id } from "@/convex/_generated/dataModel";

// initialize the OpenAi model with API key and model name
const model = new ChatOpenAI({
  apiKey: process.env.OPENAI_API_KEY,
  modelName: "gpt-4o"
});

export const indexName = "daveprogrammer";

async function fetchMessagesFromDB(docId: string) {
  const { userId } = await auth()
  if (!userId) {
    throw Error("user not found")
  }

  console.log("--- Fetching chat history from the firetore database... ---")
  //Get the last 6 message from the chat history
  const chats = await adminDb
    .collection('users')
    .doc(userId)
    .collection('files')
    .doc(docId)
  .collection("chat")
    .orderBy("createdAt", "desc")
  .get()

  const chatHistory = chats.docs.map((doc) => 
    doc.data().role === "human"
      ? new HumanMessage(doc.data().message)
      : new AIMessage(doc.data().message)
  )

  console.log(`-- fetched last ${chatHistory.length} messages successfully ---`)
 console.log(chatHistory.map((msg) => msg.content.toString()))

  return chatHistory
}

export async function generateDocs(docId: Id<"pdfFile">) {
  const { userId } = await auth();

  if (!userId) {
    throw new Error("user not found");
  }

  console.log("--- fetching the download URL from Convex... ---");
  
  
  console.log("The docId: ", docId)
    const downloadUrl = await convex.query(api.pdfFiles.getFileDownloadUrl, {
      fileId: docId,
      userId
    })

    console.log("The docId: ", downloadUrl)

    if (!downloadUrl) {
        throw new Error("Download URL not found")
    }

    console.log(`--- Download url fetched succesfully: ${downloadUrl} ---`)

    // fetch the pdf from specified ulf
    const response = await fetch(downloadUrl)

    // Load the PDF into a PDFDocument object
    const data = await response.blob()

    // load the pdf document from the specified path
    console.log("-- loading PDF document.. ---")
    const loader = new PDFLoader(data)
    const docs = await loader.load()

    // split the loader document into smaller parts for easier processing
    console.log("--- splitting the document into smaller parts.. ---")
    const splitter = new RecursiveCharacterTextSplitter()
    const splitDocs = await splitter.splitDocuments(docs)
    console.log(`--- split into ${splitDocs.length} parts ---`)

    return splitDocs
}

// returns true or false
async function namespaceExists(
  index: Index<RecordMetadata>,
  namespace: string
) {
  if (namespace === null) throw new Error("No namespace value provided");

  const { namespaces } = await index.describeIndexStats();

  return namespaces?.[namespace] !== undefined;
}

export async function generateEmbeddingsInPineconeVectorStore(docId: Id<"pdfFile">) {
  const { userId } = await auth();

  if (!userId) {
    throw new Error("user not found");
  }

  let pineconeVectorStore;

  // Generate embeddings (numerical representations) from the split documents
  console.log("--- Generate embedding.. ---");
  const embeddings = new OpenAIEmbeddings();

  const index = await pineconeClient.index(indexName);
  const namespaceAlreadyExists = await namespaceExists(index, docId);

  if (namespaceAlreadyExists) {
    console.log(
      `--- Namespace ${docId} already exists, reusing existing embedding.. ---`
    );

    pineconeVectorStore = await PineconeStore.fromExistingIndex(embeddings, {
      pineconeIndex: index,
      namespace: docId,
    });

    return pineconeVectorStore;
  } else {
    // if the namespace does not exist , download the pdf from firestore via the stored download URL & generate the embedding and store them in the pinecone vector store
    const splitDocs = await generateDocs(docId);

      console.log(
          `--- storing the embedding in namespace ${docId} in the ${indexName} pinecone vector store... ---`
      )

      pineconeVectorStore = await PineconeStore.fromDocuments(
          splitDocs,
          embeddings,
          {
              pineconeIndex: index,
              namespace: docId
          }
      )

      return pineconeVectorStore
  }
}


const generateLangChainCompletion = async (docId: string, question: string) => {
  let pineconeVectorStore;
  pineconeVectorStore = await generateEmbeddingsInPineconeVectorStore(docId)


  if (!pineconeVectorStore) {
    throw new Error("Pinecone vector store not found")
  }

  // Create a Retriever to search through the vector store
  console.log("--- Creating a retriever")
  const retriever = pineconeVectorStore.asRetriever()
  
  // fetch the chat history from the database
  const chatHistory = await fetchMessagesFromDB(docId)

  // define a prompt template for generating search queries based on conversation history
  console.log("--Define a prompt template... ---")
  const historyAwarePrompt = ChatPromptTemplate.fromMessages([
    ...chatHistory, // Insert the actual chat history here

    ["user", "{input}"],
    [
      "user",
      "Given the above conversation, generate a search query to look up in order to get information relevant to the conversation"
    ]

  ])

  // Create a history-aware retriever chain that uses the model, retriever, and prompt
  console.log("--- Craeting a history-aware retriever chain.. --")
  const historyAwareRetrieverChain = await createHistoryAwareRetriever({
    llm: model,
    retriever,
    rephrasePrompt: historyAwarePrompt
  })

  //Define a prompt template for answering questions based on retieved context
  console.log("--- defining a prompt template for answering questions... ---")
  const historyAwareRetrievalPrompt = ChatPromptTemplate.fromMessages([
    ["system",
      "Answer the user's questions based on the below context:\n\n{context}"
    ],

    ...chatHistory, // Insert the actual chat history here

    ["user", "{input}"],
  ])

  // Create a chain to combine the retrieved documents into a coherent response
  console.log("--- Creating a document combing chain... ---")
  const historyAwareCombineDocsChain = await createStuffDocumentsChain({
    llm: model,
    prompt: historyAwareRetrievalPrompt,
  })

  // Create the main retrieval chain that combines the history-aware retriever and document combining chains
  console.log("--- Creating the main retrieval chain... ---")
  const conversationRetrievalChain = await createRetrievalChain({
    retriever: historyAwareRetrieverChain,
    combineDocsChain: historyAwareCombineDocsChain
  })

  console.log("--- Running the chain with a simple conversation...---")
  const reply = await conversationRetrievalChain.invoke({
    chat_history: chatHistory,
    input: question,
  })

  // Print the result to the console
  console.log(reply.answer)
  return reply.answer;

  

}

// Export the model and the run function
export {model, generateLangChainCompletion}