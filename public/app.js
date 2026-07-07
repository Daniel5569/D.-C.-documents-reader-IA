const fileInput = document.querySelector("#fileInput");
const pickFileButton = document.querySelector("#pickFileButton");
const dropZone = document.querySelector("#dropZone");
const fileBox = document.querySelector("#fileBox");
const fileName = document.querySelector("#fileName");
const fileSize = document.querySelector("#fileSize");
const removeFileButton = document.querySelector("#removeFileButton");
const analyzeButton = document.querySelector("#analyzeButton");
const resultStatus = document.querySelector("#resultStatus");
const statusPill = document.querySelector("#statusPill");
const emptyState = document.querySelector("#emptyState");
const resultContent = document.querySelector("#resultContent");
const resultMeta = document.querySelector("#resultMeta");
const descriptionText = document.querySelector("#descriptionText");
const summaryText = document.querySelector("#summaryText");
const keyPoints = document.querySelector("#keyPoints");
const copyButton = document.querySelector("#copyButton");
const downloadButton = document.querySelector("#downloadButton");

let selectedFile = null;
let latestResult = null;

pickFileButton.addEventListener("click", () => fileInput.click());
fileInput.addEventListener("change", () => setFile(fileInput.files[0]));
removeFileButton.addEventListener("click", clearFile);
analyzeButton.addEventListener("click", analyzeFile);
copyButton.addEventListener("click", copySummary);
downloadButton.addEventListener("click", downloadJson);

for (const eventName of ["dragenter", "dragover"]) {
  dropZone.addEventListener(eventName, (event) => {
    event.preventDefault();
    dropZone.classList.add("is-dragging");
  });
}

for (const eventName of ["dragleave", "drop"]) {
  dropZone.addEventListener(eventName, (event) => {
    event.preventDefault();
    dropZone.classList.remove("is-dragging");
  });
}

dropZone.addEventListener("drop", (event) => {
  setFile(event.dataTransfer.files[0]);
});

function setFile(file) {
  if (!file) {
    return;
  }

  selectedFile = file;
  fileName.textContent = file.name;
  fileSize.textContent = `${formatBytes(file.size)} · pronto per la lettura`;
  fileBox.hidden = false;
  analyzeButton.disabled = false;
  setStatus("Pronto", "File caricato. Puoi avviare la lettura IA.", "ready");
}

function clearFile() {
  selectedFile = null;
  fileInput.value = "";
  fileBox.hidden = true;
  analyzeButton.disabled = true;
  setStatus("In attesa", "Il riassunto apparira' qui dopo il caricamento.");
}

async function analyzeFile() {
  if (!selectedFile) {
    return;
  }

  const form = new FormData();
  form.append("document", selectedFile);

  analyzeButton.disabled = true;
  analyzeButton.textContent = "Lettura in corso...";
  setStatus("Analisi", "Sto leggendo il documento con l'IA.", "ready");

  try {
    const response = await fetch("/api/read", {
      method: "POST",
      body: form
    });

    const payload = await response.json().catch(() => ({}));

    if (!response.ok) {
      throw new Error(payload.message || "Non sono riuscito a leggere il documento.");
    }

    latestResult = payload;
    renderResult(payload);
  } catch (error) {
    setStatus("Errore", error.message, "error");
  } finally {
    analyzeButton.disabled = !selectedFile;
    analyzeButton.textContent = "Leggi con IA";
  }
}

function renderResult(payload) {
  const result = payload.result;

  emptyState.hidden = true;
  resultContent.hidden = false;
  setStatus("Completato", "Documento letto correttamente.", "ready");

  resultMeta.replaceChildren(
    metaTag(payload.file.format),
    metaTag(result.documentType),
    metaTag(result.detectedLanguage),
    metaTag(result.tone)
  );

  descriptionText.textContent = result.description;
  summaryText.textContent = result.summary;
  keyPoints.replaceChildren(...result.keyPoints.map((point) => {
    const item = document.createElement("li");
    item.textContent = point;
    return item;
  }));
}

function metaTag(text) {
  const tag = document.createElement("span");
  tag.textContent = text || "Non specificato";
  return tag;
}

async function copySummary() {
  if (!latestResult) {
    return;
  }

  await navigator.clipboard.writeText(latestResult.result.summary);
  setStatus("Copiato", "Riassunto copiato negli appunti.", "ready");
}

function downloadJson() {
  if (!latestResult) {
    return;
  }

  const blob = new Blob([JSON.stringify(latestResult, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = "document-reader-result.json";
  link.click();
  URL.revokeObjectURL(url);
}

function setStatus(label, message, state = "") {
  statusPill.textContent = label;
  resultStatus.textContent = message;
  statusPill.classList.toggle("is-ready", state === "ready");
  statusPill.classList.toggle("is-error", state === "error");
}

function formatBytes(bytes) {
  if (bytes < 1024) {
    return `${bytes} B`;
  }

  if (bytes < 1024 * 1024) {
    return `${(bytes / 1024).toFixed(1)} KB`;
  }

  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
