export interface ConversionResponse {
  jobId?: string;
  inputFilename: string;
  inputFormat: string;
  inputSizeBytes: number;
  outputFilename: string;
  outputFormat: string;
  sizeBytes: number;
  mimeType: string;
  engineUsed: string;
  durationMs: number;
  downloadUrl: string;
  previewUrl: string;
  inlineDataBase64?: string;
  blobUrl?: string;
}

export async function readConversionResponse(response: Response, fallbackError: string) {
  const metadata = response.headers.get('X-Conversion-Result');
  if (response.ok && metadata) {
    const result = JSON.parse(decodeURIComponent(metadata)) as ConversionResponse;
    const blob = await response.blob();
    if (blob.size !== result.sizeBytes) throw new Error('The converted file was incomplete.');
    return { ...result, blobUrl: URL.createObjectURL(blob) };
  }
  const result = await response.json().catch(() => null);
  if (!response.ok || !result) throw new Error(result?.error || fallbackError);
  return result as ConversionResponse;
}
