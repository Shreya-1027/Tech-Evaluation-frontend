const DATABASE_NAME = 'sylvaeval-candidate-documents';
const DATABASE_VERSION = 1;
const JOB_DESCRIPTION_STORE = 'job-descriptions';

export interface StoredJobDescription {
  candidateId: string;
  name: string;
  type: string;
  size: number;
  blob: Blob;
}

export interface ValidatedCandidateDocument {
  name: string;
  blob: Blob;
  contentType: string;
}

const DOCUMENT_CONTENT_TYPES: Record<string, string> = {
  pdf: 'application/pdf',
  doc: 'application/msword',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
};

export async function prepareCandidateDocument(
  blob: Blob,
  fileName: string,
  responseType: string
): Promise<ValidatedCandidateDocument> {
  const extension = fileName.toLowerCase().match(/\.([^.]+)$/)?.[1] || '';
  const contentType = DOCUMENT_CONTENT_TYPES[extension];
  if (!contentType) throw new Error('Unsupported file type. PDF, DOC, or DOCX files are supported.');
  if (blob.size === 0) throw new Error('The stored document is empty or corrupted.');
  if (responseType && responseType !== 'application/octet-stream' && responseType !== contentType) {
    throw new Error(`Unexpected document type: expected ${contentType}, received ${responseType}.`);
  }

  const prefix = new Uint8Array(await blob.slice(0, 8).arrayBuffer());
  if (extension === 'pdf') {
    const header = await blob.slice(0, 1024).text();
    const trailer = await blob.slice(Math.max(0, blob.size - 2048)).text();
    if (!header.includes('%PDF-') || !trailer.includes('%%EOF')) {
      throw new Error('The PDF file is invalid or incomplete and cannot be previewed.');
    }
  } else if (extension === 'docx' && !(prefix[0] === 0x50 && prefix[1] === 0x4b && prefix[2] === 0x03 && prefix[3] === 0x04)) {
    throw new Error('The DOCX file is invalid or corrupted.');
  } else if (extension === 'doc' && !(prefix[0] === 0xd0 && prefix[1] === 0xcf && prefix[2] === 0x11 && prefix[3] === 0xe0)) {
    throw new Error('The DOC file is invalid or corrupted.');
  }

  return {
    name: fileName,
    blob: new Blob([blob], { type: contentType }),
    contentType,
  };
}

function openDatabase(): Promise<IDBDatabase> {
  if (typeof indexedDB === 'undefined') {
    return Promise.reject(new Error('Browser document storage is unavailable.'));
  }

  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DATABASE_NAME, DATABASE_VERSION);
    request.onupgradeneeded = () => {
      if (!request.result.objectStoreNames.contains(JOB_DESCRIPTION_STORE)) {
        request.result.createObjectStore(JOB_DESCRIPTION_STORE, { keyPath: 'candidateId' });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error('Unable to open browser document storage.'));
    request.onblocked = () => reject(new Error('Browser document storage is blocked by another tab.'));
  });
}

export async function saveCandidateJobDescription(candidateId: string, file: File): Promise<void> {
  const database = await openDatabase();
  try {
    await new Promise<void>((resolve, reject) => {
      const transaction = database.transaction(JOB_DESCRIPTION_STORE, 'readwrite');
      transaction.objectStore(JOB_DESCRIPTION_STORE).put({
        candidateId,
        name: file.name,
        type: file.type,
        size: file.size,
        blob: file,
      } satisfies StoredJobDescription);
      transaction.oncomplete = () => resolve();
      transaction.onerror = () => reject(transaction.error || new Error('Unable to save the JD document.'));
      transaction.onabort = () => reject(transaction.error || new Error('Saving the JD document was cancelled.'));
    });
  } finally {
    database.close();
  }
}

export async function getCandidateJobDescription(candidateId: string): Promise<StoredJobDescription | null> {
  const database = await openDatabase();
  try {
    return await new Promise((resolve, reject) => {
      const transaction = database.transaction(JOB_DESCRIPTION_STORE, 'readonly');
      const request = transaction.objectStore(JOB_DESCRIPTION_STORE).get(candidateId);
      request.onsuccess = () => resolve((request.result as StoredJobDescription | undefined) || null);
      request.onerror = () => reject(request.error || new Error('Unable to load the JD document.'));
    });
  } finally {
    database.close();
  }
}
