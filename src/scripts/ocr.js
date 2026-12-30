import { PDFParse } from "pdf-parse"
import { createWorker } from "tesseract.js"
import english from "@tesseract.js-data/eng"

export async function readPdf(upload) {
    const parser = new PDFParse({ data: Uint8Array.from(upload) })
    let worker
    try {
        const { pages } = await parser.getText()
        const docs = []
        for (const page of pages) {
            let text = page.text.trim()
            if (!text) {
                worker ??= await createWorker("eng", 1, { ...english, cacheMethod: "none" })
                const result = await parser.getScreenshot({ partial: [page.num], desiredWidth: 1200, imageDataUrl: false })
                text = (await worker.recognize(Buffer.from(result.pages[0].data))).data.text.trim()
            }
            if (text) docs.push({ pageContent: text, metadata: { loc: { pageNumber: page.num } } })
        }
        return docs
    } finally {
        await worker?.terminate()
        await parser.destroy()
    }
}
