const fs = require("node:fs");
const http = require("node:http");
const path = require("node:path");

const rootDir = __dirname;
const publicDir = path.join(rootDir, "public");
const maxUploadBytes = 20 * 1024 * 1024;
const allowedExtensions = new Set([".pdf", ".docx", ".txt", ".md", ".rtf"]);

loadEnv(path.join(rootDir, ".env"));

const port = Number(process.env.PORT || 3000);

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, `http://${req.headers.host}`);

    if (req.method === "POST" && url.pathname === "/api/read") {
      await readDocument(req, res);
      return;
    }

    if (req.method === "GET" && url.pathname === "/api/health") {
      sendJson(res, 200, { ok: true });
      return;
    }

    if (req.method === "GET") {
      serveStatic(url.pathname, res);
      return;
    }

    sendJson(res, 405, { message: "Metodo non supportato." });
  } catch (error) {
    const status = error.statusCode || 500;
    const message = error.publicMessage || "Qualcosa non ha funzionato. Riprova tra poco.";
    console.error(error);
    sendJson(res, status, { message });
  }
});

server.listen(port, () => {
  console.log(`D. C. documents reader IA attivo su http://localhost:${port}`);
});

async function readDocument(req, res) {
  const apiKey = String(process.env.OPENAI_API_KEY || "").trim();

  if (!apiKey || apiKey === "Incollare_la-tua-chiave") {
    sendJson(res, 400, {
      message: "Inserisci la tua API key OpenAI nel file .env al posto di Incollare_la-tua-chiave."
    });
    return;
  }

  const boundary = getBoundary(req.headers["content-type"]);

  if (!boundary) {
    sendJson(res, 400, { message: "Carica un documento valido." });
    return;
  }

  const body = await readBody(req, maxUploadBytes);
  const parts = parseMultipart(body, boundary);
  const file = parts.find((part) => part.filename && part.data.length);

  if (!file) {
    sendJson(res, 400, { message: "Non ho trovato nessun file da leggere." });
    return;
  }

  const filename = cleanFilename(file.filename);
  const extension = path.extname(filename).toLowerCase();

  if (!allowedExtensions.has(extension)) {
    sendJson(res, 400, { message: "Formato non supportato. Usa PDF, DOCX, TXT, MD o RTF." });
    return;
  }

  const payload = buildOpenAiPayload(filename, file.data);

  const aiResponse = await fetch("https://api.openai.com/v1/responses", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json"
    },
    body: JSON.stringify(payload)
  });

  const data = await aiResponse.json().catch(() => ({}));

  if (!aiResponse.ok) {
    const message = data.error?.message || "L'IA non ha potuto leggere il documento.";
    sendJson(res, 502, { message });
    return;
  }

  const text = extractOutputText(data);
  const result = parseAiResult(text);

  sendJson(res, 200, {
    file: {
      name: filename,
      size: file.data.length,
      format: extension.slice(1).toUpperCase()
    },
    result
  });
}

function buildOpenAiPayload(filename, fileBuffer) {
  const schema = {
    type: "object",
    additionalProperties: false,
    properties: {
      title: { type: "string" },
      description: { type: "string" },
      summary: { type: "string" },
      documentType: { type: "string" },
      detectedLanguage: { type: "string" },
      tone: { type: "string" },
      suggestedUse: { type: "string" },
      keyPoints: {
        type: "array",
        items: { type: "string" }
      }
    },
    required: [
      "title",
      "description",
      "summary",
      "documentType",
      "detectedLanguage",
      "tone",
      "suggestedUse",
      "keyPoints"
    ]
  };

  return {
    model: process.env.OPENAI_MODEL || "gpt-4.1",
    input: [
      {
        role: "user",
        content: [
          {
            type: "input_text",
            text:
              "Leggi il documento allegato e rispondi in italiano. Devi spiegare che cos'e', fare un riassunto breve, indicare il tipo di documento, la lingua rilevata, il tono e 3-6 punti chiave. Non inventare dettagli non presenti."
          },
          {
            type: "input_file",
            filename,
            file_data: fileBuffer.toString("base64")
          }
        ]
      }
    ],
    text: {
      format: {
        type: "json_schema",
        name: "document_reader_result",
        strict: true,
        schema
      }
    }
  };
}

function parseAiResult(text) {
  try {
    return JSON.parse(text);
  } catch {
    return {
      title: "Documento analizzato",
      description: "L'IA ha letto il documento, ma la risposta non era nel formato previsto.",
      summary: text || "Nessun testo restituito.",
      documentType: "Non specificato",
      detectedLanguage: "Non specificata",
      tone: "Non specificato",
      suggestedUse: "Revisione manuale",
      keyPoints: []
    };
  }
}

function extractOutputText(data) {
  if (typeof data.output_text === "string") {
    return data.output_text;
  }

  const chunks = [];

  for (const item of data.output || []) {
    for (const content of item.content || []) {
      if (typeof content.text === "string") {
        chunks.push(content.text);
      }
    }
  }

  return chunks.join("\n").trim();
}

function readBody(req, maxBytes) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let total = 0;

    req.on("data", (chunk) => {
      total += chunk.length;

      if (total > maxBytes) {
        const error = new Error("Il file supera il limite di 20 MB.");
        error.statusCode = 413;
        error.publicMessage = error.message;
        req.destroy(error);
        return;
      }

      chunks.push(chunk);
    });

    req.on("end", () => resolve(Buffer.concat(chunks)));
    req.on("error", reject);
  });
}

function parseMultipart(buffer, boundary) {
  const boundaryBuffer = Buffer.from(`--${boundary}`);
  const headerBreak = Buffer.from("\r\n\r\n");
  const parts = [];
  let cursor = buffer.indexOf(boundaryBuffer);

  while (cursor !== -1) {
    cursor += boundaryBuffer.length;

    if (buffer[cursor] === 45 && buffer[cursor + 1] === 45) {
      break;
    }

    if (buffer[cursor] === 13 && buffer[cursor + 1] === 10) {
      cursor += 2;
    }

    const headerEnd = buffer.indexOf(headerBreak, cursor);

    if (headerEnd === -1) {
      break;
    }

    const headers = parsePartHeaders(buffer.subarray(cursor, headerEnd).toString("utf8"));
    const dataStart = headerEnd + headerBreak.length;
    const nextBoundary = buffer.indexOf(boundaryBuffer, dataStart);

    if (nextBoundary === -1) {
      break;
    }

    let dataEnd = nextBoundary;

    if (buffer[dataEnd - 2] === 13 && buffer[dataEnd - 1] === 10) {
      dataEnd -= 2;
    }

    const disposition = headers["content-disposition"] || "";
    const name = matchHeaderValue(disposition, "name");
    const filename = matchHeaderValue(disposition, "filename");

    parts.push({
      name,
      filename,
      contentType: headers["content-type"] || "application/octet-stream",
      data: buffer.subarray(dataStart, dataEnd)
    });

    cursor = nextBoundary;
  }

  return parts;
}

function parsePartHeaders(headersText) {
  const headers = {};

  for (const line of headersText.split("\r\n")) {
    const separator = line.indexOf(":");

    if (separator === -1) {
      continue;
    }

    const key = line.slice(0, separator).trim().toLowerCase();
    headers[key] = line.slice(separator + 1).trim();
  }

  return headers;
}

function matchHeaderValue(header, key) {
  const match = header.match(new RegExp(`${key}="([^"]*)"`, "i"));
  return match ? match[1] : "";
}

function getBoundary(contentType = "") {
  const match = contentType.match(/boundary=(?:"([^"]+)"|([^;]+))/i);
  return match ? match[1] || match[2] : "";
}

function cleanFilename(filename) {
  const fallback = `documento-${Date.now()}`;
  const clean = path.basename(filename || fallback).replace(/[^\w.\-() ]/g, "_").slice(0, 120);
  return clean || fallback;
}

function serveStatic(urlPath, res) {
  const pathname = decodeURIComponent(urlPath === "/" ? "/index.html" : urlPath);
  const filePath = path.resolve(publicDir, `.${pathname}`);

  if (filePath !== publicDir && !filePath.startsWith(publicDir + path.sep)) {
    sendText(res, 403, "Accesso negato.");
    return;
  }

  fs.readFile(filePath, (error, file) => {
    if (error) {
      sendText(res, 404, "Pagina non trovata.");
      return;
    }

    const ext = path.extname(filePath).toLowerCase();
    res.writeHead(200, {
      "Content-Type": mimeType(ext),
      "Cache-Control": ext === ".html" ? "no-store" : "public, max-age=3600"
    });
    res.end(file);
  });
}

function sendJson(res, status, data) {
  res.writeHead(status, { "Content-Type": "application/json; charset=utf-8" });
  res.end(JSON.stringify(data));
}

function sendText(res, status, text) {
  res.writeHead(status, { "Content-Type": "text/plain; charset=utf-8" });
  res.end(text);
}

function mimeType(ext) {
  return {
    ".html": "text/html; charset=utf-8",
    ".css": "text/css; charset=utf-8",
    ".js": "text/javascript; charset=utf-8",
    ".png": "image/png",
    ".svg": "image/svg+xml",
    ".ico": "image/x-icon"
  }[ext] || "application/octet-stream";
}

function loadEnv(filePath) {
  if (!fs.existsSync(filePath)) {
    return;
  }

  const lines = fs.readFileSync(filePath, "utf8").split(/\r?\n/);

  for (const line of lines) {
    const trimmed = line.trim();

    if (!trimmed || trimmed.startsWith("#")) {
      continue;
    }

    const separator = trimmed.indexOf("=");

    if (separator === -1) {
      continue;
    }

    const key = trimmed.slice(0, separator).trim();
    const value = trimmed.slice(separator + 1).trim().replace(/^["']|["']$/g, "");

    if (!process.env[key]) {
      process.env[key] = value;
    }
  }
}
