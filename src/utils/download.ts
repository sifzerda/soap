export function downloadBlob(blob: Blob, filename: string) {
    const link = document.createElement("a");
    const url = URL.createObjectURL(blob);
    try {
        link.href = url;
        link.download = filename;
        document.body.appendChild(link);
        link.click();
    } finally {
        link.remove();
        // Give WebView time to start reading the file.
        setTimeout(() => URL.revokeObjectURL(url), 60_000);
    }
}
