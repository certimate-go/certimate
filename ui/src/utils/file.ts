import { saveAs } from "file-saver";

export const readFile = (file: File): Promise<ArrayBuffer> => {
  const { promise, resolve, reject } = Promise.withResolvers<ArrayBuffer>();

  const reader = new FileReader();
  reader.onload = () => {
    if (reader.result != null) {
      resolve(reader.result as ArrayBuffer);
    } else {
      reject(new Error("Read file failed: result is null"));
    }
  };
  reader.onerror = () => reject(reader.error);
  reader.readAsArrayBuffer(file);

  return promise;
};

export const readFileAsText = (file: File): Promise<string> => {
  return readFile(file).then((buffer) => new TextDecoder("utf-8").decode(buffer));
};

export const saveFile = (blob: Blob | ArrayBuffer | Uint8Array<ArrayBuffer>, options?: { filename?: string; type?: string }): void => {
  const { filename = "download.bin", type = "application/octet-stream" } = options ?? {};
  if (blob instanceof ArrayBuffer || ArrayBuffer.isView(blob)) {
    blob = new Blob([blob], { type });
  } else if (blob instanceof Uint8Array) {
    blob = new Blob([blob], { type });
  }
  saveAs(blob, filename);
};

export const saveFileAsText = (text: string, options?: { filename?: string }): void => {
  const blob = new Blob([text], { type: "text/plain;charset=utf-8" });
  return saveFile(blob, { filename: options?.filename ?? "download.txt", ...options });
};
