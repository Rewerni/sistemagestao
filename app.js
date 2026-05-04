const STORAGE_KEY = "proposta-flow-draft-v1";

const formatter = new Intl.NumberFormat("pt-BR", {
  style: "currency",
  currency: "BRL"
});

const fieldElements = Array.from(document.querySelectorAll("[data-field]"));
const serviceList = document.getElementById("serviceList");
const serviceEditor = document.querySelector(".service-editor");
const serviceSubmit = document.getElementById("serviceSubmit");
const saveDraft = document.getElementById("saveDraft");
const clearDraft = document.getElementById("clearDraft");
const pdfAction = document.getElementById("pdfAction");
const summarySubtotal = document.getElementById("summarySubtotal");
const summaryDiscount = document.getElementById("summaryDiscount");
const summaryTotal = document.getElementById("summaryTotal");
const documentPreviewShell = document.querySelector(".document-preview-shell");
const proposalDocumentPreview = document.getElementById("proposalDocumentPreview");
const sidebar = document.querySelector(".sidebar");
const mobileMenuToggle = document.querySelector(".mobile-menu-toggle");
const mobileNavigation = document.getElementById("mobileNavigation");
const clearProposalModal = document.getElementById("clearProposalModal");
const cancelClearProposal = document.getElementById("cancelClearProposal");
const confirmClearProposal = document.getElementById("confirmClearProposal");
const draftRequirementModal = document.getElementById("draftRequirementModal");
const closeDraftRequirement = document.getElementById("closeDraftRequirement");

const serviceInputs = {
  name: document.querySelector('[data-service-input="name"]'),
  description: document.querySelector('[data-service-input="description"]'),
  quantity: document.querySelector('[data-service-input="quantity"]'),
  unitValue: document.querySelector('[data-service-input="unitValue"]'),
  discount: document.querySelector('[data-service-input="discount"]')
};

let editingServiceId = null;
let pdfMode = "idle";
let previewRequested = false;
let savedFeedbackTimer = null;
let pdfFeedbackTimer = null;
let pdfPrepareTimer = null;
let clearFeedbackTimer = null;
let summaryState = {
  subtotal: 0,
  discount: 0,
  total: 0
};
const summaryAnimations = new Map();
let hasSavedDraft = Boolean(localStorage.getItem(STORAGE_KEY));

const refreshIcons = () => {
  if (window.lucide) {
    window.lucide.createIcons();
  }
};

const setMobileMenuOpen = (isOpen) => {
  if (!sidebar || !mobileMenuToggle) {
    return;
  }

  sidebar.classList.toggle("menu-open", isOpen);
  mobileMenuToggle.setAttribute("aria-expanded", String(isOpen));
  mobileMenuToggle.setAttribute("aria-label", isOpen ? "Fechar menu" : "Abrir menu");
};

const createId = () => {
  if (window.crypto && window.crypto.randomUUID) {
    return window.crypto.randomUUID();
  }
  return `service-${Date.now()}-${Math.random().toString(16).slice(2)}`;
};

const setPath = (target, path, value) => {
  const keys = path.split(".");
  const lastKey = keys.pop();
  const parent = keys.reduce((current, key) => {
    current[key] = current[key] || {};
    return current[key];
  }, target);
  parent[lastKey] = value;
};

const getPath = (target, path, fallback = "") => {
  const value = path.split(".").reduce((current, key) => {
    return current && current[key] !== undefined ? current[key] : undefined;
  }, target);

  return value !== undefined && value !== null ? value : fallback;
};

const readFieldsFromPage = () => {
  const fields = {};
  fieldElements.forEach((field) => {
    setPath(fields, field.dataset.field, field.value);
  });
  return fields;
};

const getEmptyServiceDraft = () => ({
  name: "",
  description: "",
  quantity: "",
  unitValue: "",
  discount: ""
});

const createReference = () => {
  const year = new Date().getFullYear();
  return `PRJ-${year}-001`;
};

const normalizeService = (service) => {
  return {
    id: service.id || createId(),
    name: String(service.name || ""),
    description: String(service.description || ""),
    quantity: Math.max(1, Number(service.quantity) || 1),
    unitValue: Math.max(0, Number(service.unitValue) || 0),
    discount: Math.max(0, Number(service.discount) || 0)
  };
};

const getDefaultState = () => ({
  reference: createReference(),
  fields: readFieldsFromPage(),
  serviceDraft: getEmptyServiceDraft(),
  services: []
});

const loadState = () => {
  const defaults = getDefaultState();

  try {
    const stored = JSON.parse(localStorage.getItem(STORAGE_KEY));
    if (!stored) {
      return defaults;
    }

    return {
      reference: stored.reference || defaults.reference,
      fields: {
        ...defaults.fields,
        ...stored.fields
      },
      serviceDraft: {
        ...defaults.serviceDraft,
        ...stored.serviceDraft
      },
      services: Array.isArray(stored.services)
        ? stored.services.map(normalizeService)
        : []
    };
  } catch {
    return defaults;
  }
};

let state = loadState();

const persistState = () => {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  hasSavedDraft = true;
  window.clearTimeout(clearFeedbackTimer);
  if (clearDraft) {
    clearDraft.classList.remove("is-cleared");
    clearDraft.innerHTML = '<i data-lucide="trash-2"></i>Limpar proposta';
  }
  setClearDraftVisible(true);
  refreshIcons();
};

const showSavedFeedback = () => {
  if (!saveDraft) {
    return;
  }

  window.clearTimeout(savedFeedbackTimer);
  saveDraft.classList.add("is-saved");
  saveDraft.textContent = "Rascunho salvo";

  savedFeedbackTimer = window.setTimeout(() => {
    saveDraft.classList.remove("is-saved");
    saveDraft.textContent = "Salvar rascunho";
  }, 1200);
};

const setClearDraftVisible = (visible) => {
  if (!clearDraft) {
    return;
  }

  clearDraft.classList.toggle("is-visible", visible);
  clearDraft.setAttribute("aria-hidden", String(!visible));
  clearDraft.tabIndex = visible ? 0 : -1;
};

const setClearModalOpen = (isOpen) => {
  if (!clearProposalModal) {
    return;
  }

  clearProposalModal.classList.toggle("is-open", isOpen);
  clearProposalModal.setAttribute("aria-hidden", String(!isOpen));
  document.body.classList.toggle("modal-open", isOpen);

  if (isOpen) {
    window.setTimeout(() => {
      cancelClearProposal?.focus();
    }, 80);
  }
};

const setDraftRequirementModalOpen = (isOpen) => {
  if (!draftRequirementModal) {
    return;
  }

  draftRequirementModal.classList.toggle("is-open", isOpen);
  draftRequirementModal.setAttribute("aria-hidden", String(!isOpen));
  document.body.classList.toggle("modal-open", isOpen);

  if (isOpen) {
    window.setTimeout(() => {
      closeDraftRequirement?.focus();
    }, 80);
  }
};

const showClearFeedback = () => {
  if (!clearDraft) {
    return;
  }

  window.clearTimeout(clearFeedbackTimer);
  const originalHTML = '<i data-lucide="trash-2"></i>Limpar proposta';

  clearDraft.classList.add("is-cleared");
  clearDraft.innerHTML = '<i data-lucide="check"></i>Proposta limpa';
  refreshIcons();

  clearFeedbackTimer = window.setTimeout(() => {
    clearDraft.classList.remove("is-cleared");
    clearDraft.innerHTML = originalHTML;
    setClearDraftVisible(hasSavedDraft);
    refreshIcons();
  }, 1600);
};

const parseMoney = (value) => {
  const raw = String(value || "").replace(/[^\d,.-]/g, "");
  if (!raw) {
    return 0;
  }

  const hasComma = raw.includes(",");
  const hasDot = raw.includes(".");
  let normalized = raw;

  if (hasComma) {
    normalized = raw.replace(/\./g, "").replace(",", ".");
  } else if (hasDot) {
    const parts = raw.split(".");
    normalized = parts.length > 1 && parts[parts.length - 1].length === 3
      ? parts.join("")
      : raw;
  }

  const parsed = Number(normalized);
  return Number.isFinite(parsed) ? Math.max(0, parsed) : 0;
};

const formatMoneyInput = (value) => {
  if (!value) {
    return "";
  }
  return value.toLocaleString("pt-BR", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  });
};

const escapeHTML = (value) => String(value || "").replace(/[&<>"']/g, (char) => ({
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&#039;"
}[char]));

const getFieldValue = (path, fallback = "") => getPath(state.fields, path, fallback);

const getValidityDays = () => {
  const validity = getFieldValue("commercial.validity", "15 dias");
  const days = parseInt(validity, 10);
  return Number.isFinite(days) ? days : 15;
};

const formatDocumentDate = (date) => {
  return date.toLocaleDateString("pt-BR", {
    day: "2-digit",
    month: "long",
    year: "numeric"
  });
};

const addDays = (date, days) => {
  const nextDate = new Date(date);
  nextDate.setDate(nextDate.getDate() + days);
  return nextDate;
};

const resizeTextarea = (textarea) => {
  textarea.style.height = "auto";
  textarea.style.height = `${textarea.scrollHeight}px`;
};

const hydrateFields = () => {
  fieldElements.forEach((field) => {
    field.value = getPath(state.fields, field.dataset.field, field.value);
    setPath(state.fields, field.dataset.field, field.value);
    if (field.tagName === "TEXTAREA") {
      resizeTextarea(field);
    }
  });
};

const hydrateServiceDraft = () => {
  Object.entries(serviceInputs).forEach(([key, input]) => {
    if (input) {
      input.value = state.serviceDraft && state.serviceDraft[key] ? state.serviceDraft[key] : "";
    }
  });
};

const resetFieldElement = (field) => {
  if (field.tagName === "SELECT") {
    const defaultOption = Array.from(field.options).findIndex((option) => option.defaultSelected);
    field.selectedIndex = defaultOption >= 0 ? defaultOption : 0;
    return;
  }

  field.value = "";
};

const syncServiceDraft = () => {
  state.serviceDraft = Object.fromEntries(
    Object.entries(serviceInputs).map(([key, input]) => [key, input ? input.value : ""])
  );
};

const serviceSubtotal = (service) => service.quantity * service.unitValue;
const serviceTotal = (service) => Math.max(0, serviceSubtotal(service) - service.discount);

const getSummary = () => {
  const subtotal = state.services.reduce((sum, service) => sum + serviceSubtotal(service), 0);
  const discount = state.services.reduce((sum, service) => sum + service.discount, 0);
  const total = Math.max(0, subtotal - discount);

  return { subtotal, discount, total };
};

const getPdfFileName = () => {
  const company = getFieldValue("client.company", "proposta");
  const slug = company
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "") || "proposta";

  return `proposta-${slug}.pdf`;
};

const hasDocumentContent = () => state.services.length > 0;

const getDocumentPlaceholder = () => `
  <div class="preview-skeleton-bar"></div>
  <div class="preview-skeleton-line"></div>
  <div class="preview-skeleton-line medium"></div>
  <div class="preview-skeleton-line wide"></div>
  <div class="preview-skeleton-line soft"></div>
  <div class="preview-skeleton-block"></div>
  <div class="preview-skeleton-line wide"></div>
  <div class="preview-skeleton-line medium"></div>
`;

const buildDocumentHTML = ({ forExport = false } = {}) => {
  const summary = getSummary();
  const issuedAt = new Date();
  const validUntil = addDays(issuedAt, getValidityDays());
  const company = getFieldValue("client.company", "Cliente");
  const contact = getFieldValue("client.contact", "Responsável não informado");
  const documentNumber = getFieldValue("client.document", "Documento não informado");
  const proposalTitle = getFieldValue("proposal.title", "Nova proposta comercial");
  const payment = getFieldValue("commercial.payment", "A definir");
  const deadline = getFieldValue("commercial.deadline", "A definir");
  const notes = getFieldValue("commercial.notes", "");
  const visibleServices = forExport ? state.services : state.services.slice(0, 4);
  const sectionTitle = (number, title) => `
    <div class="doc-section-title">
      <span>${number}</span>
      <h3>${title}</h3>
    </div>
  `;
  const serviceRows = visibleServices.map((service) => `
    <div class="doc-service-row">
      <div>
        <strong>${escapeHTML(service.name || "Serviço sem nome")}</strong>
        <span>${escapeHTML(service.description || "Sem descrição")}</span>
      </div>
      <em>${service.quantity}x</em>
      <b>${formatter.format(serviceTotal(service))}</b>
    </div>
  `).join("");
  const remainingServices = !forExport && state.services.length > 4
    ? `<div class="doc-service-row">
        <div>
          <strong>+ ${state.services.length - 4} serviço(s)</strong>
          <span>Incluídos no total da proposta</span>
        </div>
        <em></em>
        <b>${formatter.format(summary.total)}</b>
      </div>`
    : "";
  const emptyServices = `
    <div class="doc-service-row">
      <div>
        <strong>Nenhum serviço adicionado</strong>
        <span>Adicione serviços para montar a proposta</span>
      </div>
      <em>0x</em>
      <b>${formatter.format(0)}</b>
    </div>
  `;

  return `
    <header class="doc-header">
      <div class="doc-brand">
        <strong>PropostaFlow</strong>
        <span>contato@propostaflow.com</span>
      </div>
      <div class="doc-title-block">
        <h2>Proposta</h2>
        <strong>Comercial</strong>
      </div>
    </header>

    <div class="doc-rule"></div>

    <div class="doc-reference-line">
      <span>Ref: ${escapeHTML(state.reference)}</span>
      <span>Data: ${escapeHTML(formatDocumentDate(issuedAt))}</span>
    </div>

    <section class="doc-meta-grid">
      <div class="doc-meta-block">
        <span class="doc-label">Cliente</span>
        <strong>${escapeHTML(company)}</strong>
        <span>${escapeHTML(contact)}<br>${escapeHTML(documentNumber)}</span>
      </div>
      <div class="doc-meta-block accent">
        <span class="doc-label">Validade</span>
        <strong>Válido até ${escapeHTML(formatDocumentDate(validUntil))}</strong>
        <span>Prazo: ${escapeHTML(deadline)}</span>
      </div>
    </section>

    <section class="doc-section">
      ${sectionTitle(1, "Visão geral da proposta")}
      <p class="doc-body">
        Esta proposta apresenta os serviços e condições comerciais para
        <strong>${escapeHTML(proposalTitle)}</strong>, organizada para simplificar a análise,
        aprovação e acompanhamento da entrega.
      </p>
    </section>

    <section class="doc-section">
      ${sectionTitle(2, "Serviços e investimento")}
      <div class="doc-services">
        <div class="doc-services-head">
          <span>Serviço</span>
          <span>Qtd</span>
          <span>Valor total</span>
        </div>
        ${state.services.length ? `${serviceRows}${remainingServices}` : emptyServices}
      </div>
    </section>

    <footer class="doc-footer">
      <div class="doc-conditions">
        ${sectionTitle(3, "Condições comerciais")}
        Pagamento: ${escapeHTML(payment)}<br>
        Prazo: ${escapeHTML(deadline)}<br>
        ${notes ? `Observações: ${escapeHTML(notes)}` : "Observações: sem observações adicionais."}
      </div>
      <div class="doc-total-box">
        <div class="doc-total-line">
          <span>Subtotal</span>
          <strong>${formatter.format(summary.subtotal)}</strong>
        </div>
        <div class="doc-total-line">
          <span>Desconto</span>
          <strong>- ${formatter.format(summary.discount)}</strong>
        </div>
        <div class="doc-total-line final">
          <span>Total</span>
          <strong>${formatter.format(summary.total)}</strong>
        </div>
      </div>
    </footer>
  `;
};

const renderDocumentPreview = () => {
  if (!proposalDocumentPreview) {
    return;
  }

  if (!hasDocumentContent()) {
    if (documentPreviewShell) {
      documentPreviewShell.classList.add("is-placeholder");
    }
    proposalDocumentPreview.innerHTML = getDocumentPlaceholder();
    return;
  }

  if (documentPreviewShell) {
    documentPreviewShell.classList.remove("is-placeholder");
  }
  proposalDocumentPreview.innerHTML = buildDocumentHTML();
};

const animateValue = (key, element, to, formatValue) => {
  if (!element) {
    return;
  }

  const from = parseMoney(element.textContent);
  const duration = 420;
  const startedAt = performance.now();

  if (summaryAnimations.has(key)) {
    cancelAnimationFrame(summaryAnimations.get(key));
  }

  const tick = (now) => {
    const progress = Math.min((now - startedAt) / duration, 1);
    const eased = 1 - Math.pow(1 - progress, 3);
    const current = from + (to - from) * eased;

    element.textContent = formatValue(current);

    if (progress < 1) {
      summaryAnimations.set(key, requestAnimationFrame(tick));
      return;
    }

    element.textContent = formatValue(to);
    summaryState[key] = to;
    summaryAnimations.delete(key);
  };

  summaryAnimations.set(key, requestAnimationFrame(tick));
};

const updateSummary = (animate = true) => {
  const nextSummary = getSummary();

  if (!animate) {
    summaryState = nextSummary;
    summarySubtotal.textContent = formatter.format(nextSummary.subtotal);
    summaryDiscount.textContent = `- ${formatter.format(nextSummary.discount)}`;
    summaryTotal.textContent = formatter.format(nextSummary.total);
    renderDocumentPreview();
    return;
  }

  animateValue("subtotal", summarySubtotal, nextSummary.subtotal, (value) => formatter.format(value));
  animateValue("discount", summaryDiscount, nextSummary.discount, (value) => `- ${formatter.format(value)}`);
  animateValue("total", summaryTotal, nextSummary.total, (value) => formatter.format(value));
  renderDocumentPreview();
};

const setPdfButton = ({ mode, label, icon, disabled = false }) => {
  if (!pdfAction) {
    return;
  }

  pdfMode = mode;
  pdfAction.dataset.mode = mode;
  pdfAction.disabled = disabled;
  pdfAction.innerHTML = icon
    ? `<i data-lucide="${icon}"></i>${label}`
    : label;
  refreshIcons();
};

const resetPdfButton = () => {
  window.clearTimeout(pdfFeedbackTimer);
  window.clearTimeout(pdfPrepareTimer);
  previewRequested = state.services.length > 0;
  renderDocumentPreview();
  setPdfButton({
    mode: "idle",
    label: "Gerar PDF",
    icon: "file-down"
  });
};

const preparePdfPreview = () => {
  if (state.services.length === 0) {
    renderDocumentPreview();
    return;
  }

  window.clearTimeout(pdfFeedbackTimer);
  window.clearTimeout(pdfPrepareTimer);
  previewRequested = true;
  renderDocumentPreview();
  setPdfButton({
    mode: "generating",
    label: "Gerando PDF...",
    icon: "loader",
    disabled: true
  });

  pdfPrepareTimer = window.setTimeout(() => {
    setPdfButton({
      mode: "success",
      label: "Gerado com sucesso!",
      icon: "check",
      disabled: true
    });

    pdfPrepareTimer = window.setTimeout(() => {
      setPdfButton({
        mode: "ready",
        label: "Exportar documento",
        icon: "download"
      });
    }, 1500);
  }, 2000);
};

const pdfColors = {
  text: [24, 23, 26],
  muted: [110, 107, 117],
  pale: [168, 164, 176],
  border: [232, 231, 228],
  accent: [37, 99, 235],
  accentSoft: [239, 246, 255],
  accentBorder: [219, 234, 254],
  danger: [220, 38, 38],
  surface: [248, 248, 247],
  white: [255, 255, 255]
};

const setPdfText = (doc, { size = 10, style = "normal", color = pdfColors.text } = {}) => {
  doc.setFont("helvetica", style);
  doc.setFontSize(size);
  doc.setTextColor(color[0], color[1], color[2]);
};

const pdfLineHeight = (size, ratio = 1.35) => size * 0.3528 * ratio;

const drawPdfTextBlock = (doc, text, x, y, maxWidth, options = {}) => {
  const size = options.size || 10;
  const lineHeight = options.lineHeight || pdfLineHeight(size);
  const lines = doc.splitTextToSize(String(text || ""), maxWidth);

  setPdfText(doc, {
    size,
    style: options.style || "normal",
    color: options.color || pdfColors.text
  });

  doc.text(lines, x, y, {
    align: options.align || "left",
    lineHeightFactor: lineHeight / (size * 0.3528)
  });

  return y + (lines.length * lineHeight);
};

const drawPdfPageHeader = (doc, pageNumber) => {
  // Accent top bar on every page
  doc.setFillColor(...pdfColors.accent);
  doc.rect(0, 0, 210, 6, "F");

  if (pageNumber === 1) {
    return 14;
  }

  setPdfText(doc, { size: 8, style: "bold", color: pdfColors.muted });
  doc.text("PropostaFlow", 18, 15);
  setPdfText(doc, { size: 8, color: pdfColors.pale });
  doc.text(`· ${state.reference}`, 37, 15);
  doc.setDrawColor(...pdfColors.border);
  doc.setLineWidth(0.3);
  doc.line(18, 19, 192, 19);
  return 28;
};

const ensurePdfSpace = (doc, currentY, neededHeight) => {
  const pageBottom = 276;
  if (currentY + neededHeight <= pageBottom) {
    return currentY;
  }

  doc.addPage();
  return drawPdfPageHeader(doc, doc.getNumberOfPages());
};

const drawPdfSectionTitle = (doc, number, title, y) => {
  const badgeX = 21.5;
  const badgeY = y - 0.6;
  const badgeSize = 6.8;

  doc.setFillColor(...pdfColors.accent);
  doc.roundedRect(
    badgeX - badgeSize / 2,
    badgeY - badgeSize / 2,
    badgeSize,
    badgeSize,
    badgeSize / 2,
    badgeSize / 2,
    "F"
  );
  setPdfText(doc, { size: 6, style: "bold", color: pdfColors.white });
  doc.text(String(number), badgeX, badgeY + 0.05, {
    align: "center",
    baseline: "middle"
  });

  setPdfText(doc, { size: 13, style: "bold", color: pdfColors.text });
  doc.text(title, 27.5, y);
  return y + 9;
};

const drawPdfMetaLabel = (doc, text, x, y) => {
  setPdfText(doc, { size: 7.5, style: "bold", color: pdfColors.pale });
  doc.text(String(text || "").toUpperCase(), x, y);
};

const drawPdfServices = (doc, startY) => {
  let y = startY;

  // Column header background
  doc.setFillColor(...pdfColors.surface);
  doc.rect(18, y - 2, 174, 8, "F");

  setPdfText(doc, { size: 7, style: "bold", color: pdfColors.pale });
  doc.text("SERVIÇO", 22, y + 3.5);
  doc.text("QTD", 154, y + 3.5, { align: "right" });
  doc.text("VALOR TOTAL", 192, y + 3.5, { align: "right" });
  y += 9;

  doc.setDrawColor(...pdfColors.border);
  doc.setLineWidth(0.4);
  doc.line(18, y, 192, y);
  y += 5;

  if (state.services.length === 0) {
    setPdfText(doc, { size: 10, style: "bold", color: pdfColors.muted });
    doc.text("Nenhum serviço adicionado", 22, y + 4);
    setPdfText(doc, { size: 8, color: pdfColors.pale });
    doc.text("Adicione serviços para montar a proposta.", 22, y + 10);
    return y + 18;
  }

  state.services.forEach((service, index) => {
    const nameLines = doc.splitTextToSize(service.name, 106);
    const descLines = doc.splitTextToSize(service.description || "Sem descrição", 106);
    const rowH = Math.max(13, 3 + (nameLines.length * 4.2) + (descLines.length * 3.8) + 4);
    y = ensurePdfSpace(doc, y, rowH + 3);

    // Alternating row shading
    if (index % 2 === 0) {
      doc.setFillColor(252, 252, 252);
      doc.rect(18, y - 2, 174, rowH + 1, "F");
    }

    // Name
    setPdfText(doc, { size: 9.2, style: "bold", color: pdfColors.text });
    doc.text(nameLines, 22, y + 3, { lineHeightFactor: 1.2 });

    // Description
    const descY = y + 3 + nameLines.length * 4.2 + 1;
    setPdfText(doc, { size: 7.5, color: pdfColors.muted });
    doc.text(descLines, 22, descY, { lineHeightFactor: 1.2 });

    // Qty + value
    setPdfText(doc, { size: 9, style: "bold", color: pdfColors.text });
    doc.text(`${service.quantity}×`, 154, y + 3, { align: "right" });
    doc.text(formatter.format(serviceTotal(service)), 192, y + 3, { align: "right" });

    y += rowH;
    doc.setDrawColor(...pdfColors.border);
    doc.setLineWidth(0.2);
    doc.line(18, y, 192, y);
    y += 4;
  });

  return y;
};

const drawPdfTotals = (doc, startY, summary) => {
  let y = ensurePdfSpace(doc, startY, 44);
  const boxX = 108;
  const boxW = 84;
  const boxH = 42;
  const lx = boxX + 8;
  const rx = boxX + boxW - 8;

  // Grey box with subtle border
  doc.setFillColor(246, 246, 245);
  doc.roundedRect(boxX, y, boxW, boxH, 4, 4, "F");
  doc.setDrawColor(218, 216, 212);
  doc.setLineWidth(0.4);
  doc.roundedRect(boxX, y, boxW, boxH, 4, 4, "S");

  // Subtotal row
  setPdfText(doc, { size: 8, color: pdfColors.muted });
  doc.text("Subtotal", lx, y + 10);
  setPdfText(doc, { size: 8, style: "bold", color: pdfColors.text });
  doc.text(formatter.format(summary.subtotal), rx, y + 10, { align: "right" });

  // Discount row — use ASCII hyphen, jsPDF breaks on Unicode minus
  setPdfText(doc, { size: 8, color: pdfColors.muted });
  doc.text("Desconto", lx, y + 19);
  doc.setTextColor(...pdfColors.danger);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(8);
  doc.text("- " + formatter.format(summary.discount), rx, y + 19, { align: "right" });

  // Divider
  doc.setDrawColor(218, 216, 212);
  doc.setLineWidth(0.35);
  doc.line(lx, y + 24, rx, y + 24);

  // Total row — dark text on grey bg
  setPdfText(doc, { size: 9, style: "bold", color: pdfColors.text });
  doc.text("Total", lx, y + 33);
  setPdfText(doc, { size: 18, style: "bold", color: pdfColors.text });
  doc.text(formatter.format(summary.total), rx, y + 34, { align: "right" });

  return y + boxH + 6;
};

const generateProposalPdf = () => {
  const jspdfNamespace = window.jspdf;
  if (!jspdfNamespace || !jspdfNamespace.jsPDF) {
    throw new Error("jsPDF indisponível");
  }

  const { jsPDF } = jspdfNamespace;
  const doc = new jsPDF({
    unit: "mm",
    format: "a4",
    orientation: "portrait",
    compress: true
  });

  const summary = getSummary();
  const issuedAt = new Date();
  const validUntil = addDays(issuedAt, getValidityDays());
  const company = getFieldValue("client.company", "Cliente");
  const contact = getFieldValue("client.contact", "Responsável não informado");
  const documentNumber = getFieldValue("client.document", "Documento não informado");
  const proposalTitle = getFieldValue("proposal.title", "Nova proposta comercial");
  const payment = getFieldValue("commercial.payment", "A definir");
  const deadline = getFieldValue("commercial.deadline", "A definir");
  const notes = getFieldValue("commercial.notes", "");

  // ─── PAGE 1 SETUP ────────────────────────────────────────────────
  let y = drawPdfPageHeader(doc, 1);

  // ─── HEADER: BRAND (LEFT) + TITLE (RIGHT) ───────────────────────
  // Brand name + tagline (no mark/logo)
  setPdfText(doc, { size: 13, style: "bold", color: pdfColors.text });
  doc.text("PropostaFlow", 18, y + 7);
  setPdfText(doc, { size: 7.5, color: pdfColors.pale });
  doc.text("contato@propostaflow.com", 18, y + 13);

  // Title stacked (right-aligned)
  setPdfText(doc, { size: 22, style: "bold", color: pdfColors.text });
  doc.text("PROPOSTA", 192, y + 5, { align: "right" });
  setPdfText(doc, { size: 22, style: "bold", color: pdfColors.accent });
  doc.text("COMERCIAL", 192, y + 13, { align: "right" });

  y += 20;

  // Divider + reference/date
  doc.setDrawColor(...pdfColors.border);
  doc.setLineWidth(0.4);
  doc.line(18, y, 192, y);
  y += 5;

  setPdfText(doc, { size: 7, color: pdfColors.pale });
  doc.text(`Referência: ${state.reference}`, 18, y);
  doc.text(`Emitido em: ${formatDocumentDate(issuedAt)}`, 192, y, { align: "right" });
  y += 10;

  // ─── INFO BOXES: CLIENT (LEFT) + VALIDITY (RIGHT) ───────────────
  const boxY = y;
  const boxH = 28;

  // Client box (warm grey)
  doc.setFillColor(...pdfColors.surface);
  doc.roundedRect(18, boxY, 88, boxH, 3, 3, "F");
  drawPdfMetaLabel(doc, "Preparado para", 24, boxY + 7);
  const cLines = doc.splitTextToSize(company, 78);
  setPdfText(doc, { size: 10, style: "bold", color: pdfColors.text });
  doc.text(cLines.slice(0, 2), 24, boxY + 13, { lineHeightFactor: 1.2 });
  const cInfoY = boxY + 13 + Math.min(cLines.length, 2) * 4.5;
  setPdfText(doc, { size: 7.5, color: pdfColors.muted });
  doc.text([contact, documentNumber], 24, cInfoY + 1, { lineHeightFactor: 1.3 });

  // Validity box (blue soft)
  doc.setFillColor(...pdfColors.accentSoft);
  doc.setDrawColor(...pdfColors.accentBorder);
  doc.setLineWidth(0.4);
  doc.roundedRect(112, boxY, 80, boxH, 3, 3, "FD");
  drawPdfMetaLabel(doc, "Validade da proposta", 118, boxY + 7);
  setPdfText(doc, { size: 9, style: "bold", color: pdfColors.accent });
  doc.text(`Válido até ${formatDocumentDate(validUntil)}`, 118, boxY + 13);
  setPdfText(doc, { size: 7.5, color: pdfColors.muted });
  doc.text(`Prazo: ${deadline}`, 118, boxY + 20);

  y = boxY + boxH + 12;

  // ─── SECTION 1: OVERVIEW ────────────────────────────────────────
  y = drawPdfSectionTitle(doc, 1, "Visão geral da proposta", y);
  y = drawPdfTextBlock(
    doc,
    `Esta proposta apresenta os serviços e condições comerciais para "${proposalTitle}", organizada para simplificar a análise, aprovação e acompanhamento da entrega.`,
    18, y, 174,
    { size: 9.5, color: pdfColors.muted, lineHeight: 4.8 }
  ) + 10;

  // ─── SECTION 2: SERVICES ────────────────────────────────────────
  y = ensurePdfSpace(doc, y, 34);
  y = drawPdfSectionTitle(doc, 2, "Serviços e investimento", y);
  y = drawPdfServices(doc, y);

  // ─── SECTION 3: CONDITIONS + TOTALS ─────────────────────────────
  y = ensurePdfSpace(doc, y + 4, 60);
  y = drawPdfSectionTitle(doc, 3, "Condições comerciais", y);
  const condStartY = y;

  const condEndY = drawPdfTextBlock(
    doc,
    `Pagamento: ${payment}\nPrazo de entrega: ${deadline}\n${notes ? `Observações: ${notes}` : "Sem observações adicionais."}`,
    18, y, 100,
    { size: 9, color: pdfColors.muted, lineHeight: 4.8 }
  );

  const totalsEndY = drawPdfTotals(doc, condStartY, summary);
  y = Math.max(condEndY, totalsEndY) + 14;

  // ─── SIGNATURE BLOCK ────────────────────────────────────────────
  y = ensurePdfSpace(doc, y, 32);
  doc.setDrawColor(...pdfColors.border);
  doc.setLineWidth(0.5);

  // Left line
  doc.line(18, y + 14, 84, y + 14);
  setPdfText(doc, { size: 7, color: pdfColors.pale });
  doc.text("Assinatura do responsável", 18, y + 19);
  setPdfText(doc, { size: 8, style: "bold", color: pdfColors.muted });
  doc.text("PropostaFlow Inc.", 18, y + 24);

  // Right line
  doc.line(126, y + 14, 192, y + 14);
  setPdfText(doc, { size: 7, color: pdfColors.pale });
  doc.text("Aceite do cliente", 126, y + 19);
  setPdfText(doc, { size: 8, style: "bold", color: pdfColors.muted });
  doc.text(company.length > 26 ? company.substring(0, 24) + "…" : company, 126, y + 24);

  // ─── FOOTER (all pages) ──────────────────────────────────────────
  const pageCount = doc.getNumberOfPages();
  for (let page = 1; page <= pageCount; page++) {
    doc.setPage(page);
    doc.setFillColor(...pdfColors.surface);
    doc.rect(0, 285, 210, 12, "F");
    doc.setDrawColor(...pdfColors.border);
    doc.setLineWidth(0.3);
    doc.line(18, 286, 192, 286);
    setPdfText(doc, { size: 7, color: pdfColors.pale });
    doc.text("PropostaFlow · Documento confidencial", 18, 292);
    doc.text(`Página ${page} de ${pageCount}`, 192, 292, { align: "right" });
  }

  doc.save(getPdfFileName());
};

const exportDocument = async () => {
  if (!window.jspdf || !window.jspdf.jsPDF) {
    setPdfButton({
      mode: "idle",
      label: "Gerador indisponível",
      icon: "alert-circle",
      disabled: true
    });
    pdfFeedbackTimer = window.setTimeout(resetPdfButton, 6000);
    return;
  }

  setPdfButton({
    mode: "exporting",
    label: "Exportando...",
    icon: "loader",
    disabled: true
  });

  renderDocumentPreview();

  try {
    generateProposalPdf();
    setPdfButton({
      mode: "success",
      label: "Exportado com sucesso!",
      icon: "check",
      disabled: true
    });
  } catch {
    setPdfButton({
      mode: "idle",
      label: "Erro ao exportar",
      icon: "alert-circle",
      disabled: true
    });
  }

  pdfFeedbackTimer = window.setTimeout(resetPdfButton, 6000);
};

const setServiceButtonMode = () => {
  if (!serviceSubmit) {
    return;
  }

  const isEditing = Boolean(editingServiceId);
  const icon = isEditing ? "check" : "plus";
  const label = isEditing ? "Salvar serviço" : "Adicionar serviço";

  serviceSubmit.innerHTML = `<i data-lucide="${icon}"></i>${label}`;
  refreshIcons();
};

const clearServiceEditor = () => {
  editingServiceId = null;
  if (serviceEditor) {
    serviceEditor.classList.remove("has-error");
  }

  Object.values(serviceInputs).forEach((input) => {
    if (input) {
      input.value = "";
    }
  });

  state.serviceDraft = getEmptyServiceDraft();
  setServiceButtonMode();
};

const readServiceEditor = () => ({
  name: serviceInputs.name ? serviceInputs.name.value.trim() : "",
  description: serviceInputs.description ? serviceInputs.description.value.trim() : "",
  quantity: Math.max(1, Number(serviceInputs.quantity ? serviceInputs.quantity.value : "") || 1),
  unitValue: parseMoney(serviceInputs.unitValue ? serviceInputs.unitValue.value : ""),
  discount: parseMoney(serviceInputs.discount ? serviceInputs.discount.value : "")
});

const renderServices = () => {
  if (!serviceList) {
    return;
  }

  serviceList.hidden = false;

  if (state.services.length === 0) {
    serviceList.innerHTML = '<div class="service-empty">Nenhum serviço adicionado ainda.</div>';
    return;
  }

  serviceList.innerHTML = state.services.map((service) => {
    const isEditing = service.id === editingServiceId ? " is-editing" : "";
    const description = service.description || "Sem descrição";

    return `
      <article class="service-item${isEditing}" data-service-id="${service.id}">
        <div class="service-info">
          <strong>${escapeHTML(service.name)}</strong>
          <span>${escapeHTML(description)}</span>
        </div>
        <div class="service-right">
          <div class="service-metrics">
            <div class="metric-chip">
              <span class="chip-label">Qtd</span>
              <strong>${service.quantity}</strong>
            </div>
            <div class="metric-chip">
              <span class="chip-label">R$</span>
              <strong>${formatter.format(serviceTotal(service))}</strong>
            </div>
          </div>
          <div class="service-actions">
            <button class="action-btn edit" data-service-action="edit" data-service-id="${service.id}" type="button" title="Editar serviço">
              <i data-lucide="pencil"></i>
            </button>
            <button class="action-btn delete" data-service-action="delete" data-service-id="${service.id}" type="button" title="Remover serviço">
              <i data-lucide="trash-2"></i>
            </button>
          </div>
        </div>
      </article>
    `;
  }).join("");

  refreshIcons();
};

const saveService = () => {
  const service = readServiceEditor();

  if (!service.name || service.unitValue <= 0) {
    if (serviceEditor) {
      serviceEditor.classList.add("has-error");
    }
    if (serviceInputs.name) {
      serviceInputs.name.focus();
    }
    return;
  }

  if (serviceEditor) {
    serviceEditor.classList.remove("has-error");
  }

  if (editingServiceId) {
    state.services = state.services.map((item) => {
      return item.id === editingServiceId
        ? normalizeService({ ...service, id: editingServiceId })
        : item;
    });
  } else {
    state.services.push(normalizeService({ ...service, id: createId() }));
  }

  clearServiceEditor();
  renderServices();
  updateSummary();
};

const editService = (id) => {
  const service = state.services.find((item) => item.id === id);
  if (!service) {
    return;
  }

  editingServiceId = id;
  serviceInputs.name.value = service.name;
  serviceInputs.description.value = service.description;
  serviceInputs.quantity.value = service.quantity;
  serviceInputs.unitValue.value = formatMoneyInput(service.unitValue);
  serviceInputs.discount.value = formatMoneyInput(service.discount);
  syncServiceDraft();

  if (serviceEditor) {
    serviceEditor.classList.remove("has-error");
  }
  setServiceButtonMode();
  renderServices();
  if (serviceInputs.name) {
    serviceInputs.name.focus();
  }
};

const deleteService = (id) => {
  state.services = state.services.filter((service) => service.id !== id);

  if (editingServiceId === id) {
    clearServiceEditor();
  }

  renderServices();
  updateSummary();
  if (state.services.length === 0) {
    resetPdfButton();
  }
};

const requestClearProposal = () => {
  setClearModalOpen(true);
};

const clearCurrentProposal = () => {
  window.clearTimeout(savedFeedbackTimer);
  window.clearTimeout(pdfFeedbackTimer);
  window.clearTimeout(pdfPrepareTimer);

  if (saveDraft) {
    saveDraft.classList.remove("is-saved");
    saveDraft.textContent = "Salvar rascunho";
  }

  if (serviceEditor) {
    serviceEditor.classList.remove("has-error");
  }

  editingServiceId = null;
  previewRequested = false;
  state = {
    reference: createReference(),
    fields: {},
    serviceDraft: getEmptyServiceDraft(),
    services: []
  };

  fieldElements.forEach((field) => {
    resetFieldElement(field);
    setPath(state.fields, field.dataset.field, field.value);
    if (field.tagName === "TEXTAREA") {
      resizeTextarea(field);
    }
  });

  Object.values(serviceInputs).forEach((input) => {
    if (input) {
      input.value = "";
    }
  });

  renderServices();
  setServiceButtonMode();
  updateSummary(false);
  resetPdfButton();
  localStorage.removeItem(STORAGE_KEY);
  hasSavedDraft = false;
  showClearFeedback();
};

fieldElements.forEach((field) => {
  field.addEventListener("input", () => {
    setPath(state.fields, field.dataset.field, field.value);
    if (field.tagName === "TEXTAREA") {
      resizeTextarea(field);
    }
    renderDocumentPreview();
  });

  field.addEventListener("change", () => {
    setPath(state.fields, field.dataset.field, field.value);
    renderDocumentPreview();
  });
});

Object.values(serviceInputs).forEach((input) => {
  if (!input) {
    return;
  }

  input.addEventListener("input", () => {
    if (serviceEditor) {
      serviceEditor.classList.remove("has-error");
    }
    syncServiceDraft();
  });

  input.addEventListener("keydown", (event) => {
    if (event.key === "Enter") {
      event.preventDefault();
      saveService();
    }
  });
});

[serviceInputs.unitValue, serviceInputs.discount].forEach((input) => {
  if (!input) {
    return;
  }

  input.addEventListener("blur", () => {
    input.value = formatMoneyInput(parseMoney(input.value));
    syncServiceDraft();
  });
});

if (serviceSubmit) {
  serviceSubmit.addEventListener("click", saveService);
}

if (serviceList) {
  serviceList.addEventListener("click", (event) => {
    const button = event.target.closest("[data-service-action]");
    if (!button) {
      return;
    }

    const id = button.dataset.serviceId;

    if (button.dataset.serviceAction === "edit") {
      editService(id);
      return;
    }

    deleteService(id);
  });
}

if (pdfAction) {
  pdfAction.addEventListener("click", () => {
    if (pdfMode === "idle") {
      preparePdfPreview();
      return;
    }

    if (pdfMode === "ready") {
      exportDocument();
    }
  });
}

if (saveDraft) {
  saveDraft.addEventListener("click", () => {
    if (state.services.length === 0) {
      setDraftRequirementModalOpen(true);
      return;
    }

    persistState();
    showSavedFeedback();
  });
}

if (clearDraft) {
  clearDraft.addEventListener("click", requestClearProposal);
}

if (cancelClearProposal) {
  cancelClearProposal.addEventListener("click", () => {
    setClearModalOpen(false);
  });
}

if (confirmClearProposal) {
  confirmClearProposal.addEventListener("click", () => {
    setClearModalOpen(false);
    clearCurrentProposal();
  });
}

if (clearProposalModal) {
  clearProposalModal.addEventListener("click", (event) => {
    if (event.target.matches("[data-modal-close]")) {
      setClearModalOpen(false);
    }
  });
}

if (closeDraftRequirement) {
  closeDraftRequirement.addEventListener("click", () => {
    setDraftRequirementModalOpen(false);
  });
}

if (draftRequirementModal) {
  draftRequirementModal.addEventListener("click", (event) => {
    if (event.target.matches("[data-modal-close]")) {
      setDraftRequirementModalOpen(false);
    }
  });
}

if (mobileMenuToggle) {
  mobileMenuToggle.addEventListener("click", () => {
    const isOpen = sidebar ? sidebar.classList.contains("menu-open") : false;
    setMobileMenuOpen(!isOpen);
  });
}

if (mobileNavigation) {
  mobileNavigation.addEventListener("click", (event) => {
    if (event.target.closest(".side-link")) {
      setMobileMenuOpen(false);
    }
  });
}

document.addEventListener("keydown", (event) => {
  if (event.key === "Escape") {
    setClearModalOpen(false);
    setDraftRequirementModalOpen(false);
    setMobileMenuOpen(false);
  }
});

hydrateFields();
hydrateServiceDraft();
renderServices();
setServiceButtonMode();
resetPdfButton();
updateSummary();
setClearDraftVisible(hasSavedDraft);
refreshIcons();
