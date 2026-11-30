// QR rendering for the lobby. The only module that imports the QR library (architecture rule of the game package).
import { toDataURL } from "qrcode";

const QR_OPTIONS = { errorCorrectionLevel: "M", margin: 2, width: 720 } as const;

// Renders the text as a PNG data URL, usable as image source.
export function renderQrDataUrl(text: string): Promise<string> {
  return toDataURL(text, QR_OPTIONS);
}
