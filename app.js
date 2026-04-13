const STORAGE_KEY = "qagenda-state-v1";

const state = loadState();

const elements = {
  addDayBtn: document.getElementById("addDayBtn"),
  clearAgendaBtn: document.getElementById("clearAgendaBtn"),
  editorTabBtn: document.getElementById("editorTabBtn"),
  printTabBtn: document.getElementById("printTabBtn"),
  editorView: document.getElementById("editorView"),
  printView: document.getElementById("printView"),
  printPreview: document.getElementById("printPreview"),
  agendaTitleInput: document.getElementById("agendaTitleInput"),
  venueInput: document.getElementById("venueInput"),
  datesInput: document.getElementById("datesInput"),
  headerColorInput: document.getElementById("headerColorInput"),
  headerColorPresets: document.getElementById("headerColorPresets"),
  stylePresetButtons: document.getElementById("stylePresetButtons"),
  fontFamilySelect: document.getElementById("fontFamilySelect"),
  fontSizeInput: document.getElementById("fontSizeInput"),
  resetStyleBtn: document.getElementById("resetStyleBtn"),
  fieldTime: document.getElementById("fieldTime"),
  fieldTitle: document.getElementById("fieldTitle"),
  fieldType: document.getElementById("fieldType"),
  fieldDuration: document.getElementById("fieldDuration"),
  fieldPresenters: document.getElementById("fieldPresenters"),
  fieldAttendees: document.getElementById("fieldAttendees"),
  exportJsonBtn: document.getElementById("exportJsonBtn"),
  exportCsvBtn: document.getElementById("exportCsvBtn"),
  exportMarkdownBtn: document.getElementById("exportMarkdownBtn"),
  exportIcsBtn: document.getElementById("exportIcsBtn"),
  exportHtmlBtn: document.getElementById("exportHtmlBtn"),
  exportPdfBtn: document.getElementById("exportPdfBtn"),
  copyHtmlBtn: document.getElementById("copyHtmlBtn"),
  importJsonBtn: document.getElementById("importJsonBtn"),
  importJsonInput: document.getElementById("importJsonInput"),
  daysContainer: document.getElementById("daysContainer"),
  agendaMeta: document.getElementById("agendaMeta"),
  entryForm: document.getElementById("entryForm"),
  entryFormTitle: document.getElementById("entryFormTitle"),
  daySelect: document.getElementById("daySelect"),
  entryId: document.getElementById("entryId"),
  typeInput: document.getElementById("typeInput"),
  titleInput: document.getElementById("titleInput"),
  durationInput: document.getElementById("durationInput"),
  attendeesInput: document.getElementById("attendeesInput"),
  presentersInput: document.getElementById("presentersInput"),
  cancelEditBtn: document.getElementById("cancelEditBtn")
};

let activeView = "editor";

wireEvents();
render();
registerServiceWorker();

function wireEvents() {
  elements.addDayBtn.addEventListener("click", () => {
    state.days.push(makeDay(state.days.length + 1));
    persistAndRender();
  });
  elements.clearAgendaBtn.addEventListener("click", clearAgenda);

  elements.exportJsonBtn.addEventListener("click", exportAgendaJson);
  elements.exportCsvBtn.addEventListener("click", exportAgendaCsv);
  elements.exportMarkdownBtn.addEventListener("click", exportAgendaMarkdown);
  elements.exportIcsBtn.addEventListener("click", exportAgendaIcs);
  elements.exportHtmlBtn.addEventListener("click", exportAgendaHtml);
  elements.exportPdfBtn.addEventListener("click", exportAgendaPdf);
  elements.copyHtmlBtn.addEventListener("click", copyAgenda);
  elements.importJsonBtn.addEventListener("click", () => elements.importJsonInput.click());
  elements.importJsonInput.addEventListener("change", importAgendaJson);
  elements.editorTabBtn.addEventListener("click", () => switchView("editor"));
  elements.printTabBtn.addEventListener("click", () => switchView("print"));
  elements.agendaTitleInput.addEventListener("input", updateAgendaMetaFields);
  elements.venueInput.addEventListener("input", updateAgendaMetaFields);
  elements.datesInput.addEventListener("input", updateAgendaMetaFields);
  elements.headerColorInput.addEventListener("input", updateStyleSettings);
  elements.fontFamilySelect.addEventListener("change", updateStyleSettings);
  elements.fontSizeInput.addEventListener("input", updateStyleSettings);
  elements.headerColorPresets.addEventListener("click", onPresetColorClick);
  elements.stylePresetButtons.addEventListener("click", onStylePresetClick);
  elements.resetStyleBtn.addEventListener("click", resetStyleSettings);
  [
    elements.fieldTime,
    elements.fieldTitle,
    elements.fieldType,
    elements.fieldDuration,
    elements.fieldPresenters,
    elements.fieldAttendees
  ].forEach((el) => el.addEventListener("change", updateVisibleFields));

  elements.entryForm.addEventListener("submit", (event) => {
    event.preventDefault();
    upsertSessionFromForm();
  });

  elements.cancelEditBtn.addEventListener("click", resetForm);

  elements.daysContainer.addEventListener("change", onDayFieldChange);
  elements.daysContainer.addEventListener("click", onDayActionClick);
  elements.daysContainer.addEventListener("dragstart", onDragStart);
  elements.daysContainer.addEventListener("dragover", onDragOver);
  elements.daysContainer.addEventListener("dragleave", onDragLeave);
  elements.daysContainer.addEventListener("drop", onDrop);
  elements.daysContainer.addEventListener("dragend", clearDragIndicators);
}

function onDayFieldChange(event) {
  const target = event.target;
  const dayId = target.dataset.dayId;
  if (!dayId) {
    return;
  }

  const day = state.days.find((entry) => entry.id === dayId);
  if (!day) {
    return;
  }

  if (target.dataset.field === "name") {
    day.name = target.value.trim() || day.name;
  } else if (target.dataset.field === "start") {
    day.start = target.value;
  } else if (target.dataset.field === "end") {
    day.end = target.value;
  }

  persistAndRender();
}

function onDayActionClick(event) {
  const button = event.target.closest("button[data-action]");
  if (!button) {
    return;
  }

  const action = button.dataset.action;
  const dayId = button.dataset.dayId;
  const itemId = button.dataset.itemId;

  if (action === "delete-day") {
    if (state.days.length === 1) {
      return;
    }
    const confirmed = window.confirm("Are you sure you want to delete this day and all of its sessions?");
    if (!confirmed) {
      return;
    }
    const idx = state.days.findIndex((day) => day.id === dayId);
    if (idx >= 0) {
      state.days.splice(idx, 1);
      persistAndRender();
    }
    return;
  }

  const day = state.days.find((entry) => entry.id === dayId);
  if (!day) {
    return;
  }

  const itemIndex = day.items.findIndex((item) => item.id === itemId);
  if (itemIndex < 0) {
    return;
  }

  if (action === "delete-session") {
    day.items.splice(itemIndex, 1);
    persistAndRender();
  } else if (action === "edit-session") {
    fillForm(day.id, day.items[itemIndex]);
  }
}

function upsertSessionFromForm() {
  const dayId = elements.daySelect.value;
  const day = state.days.find((entry) => entry.id === dayId);
  if (!day) {
    return;
  }

  const payload = {
    type: elements.typeInput.value,
    title: elements.titleInput.value.trim(),
    duration: Number(elements.durationInput.value),
    attendees: elements.attendeesInput.value.trim(),
    presenters: elements.presentersInput.value.trim()
  };

  if (!payload.title || !Number.isFinite(payload.duration) || payload.duration < 5) {
    return;
  }

  const editId = elements.entryId.value;
  if (editId) {
    const editDay = state.days.find((entry) => entry.items.some((item) => item.id === editId));
    if (editDay) {
      const editItem = editDay.items.find((item) => item.id === editId);
      Object.assign(editItem, payload);
      if (editDay.id !== day.id) {
        editDay.items = editDay.items.filter((item) => item.id !== editId);
        day.items.push(editItem);
      }
    }
  } else {
    day.items.push({ id: uid(), ...payload });
  }

  resetForm();
  persistAndRender();
}

function fillForm(dayId, item) {
  elements.entryId.value = item.id;
  elements.daySelect.value = dayId;
  elements.typeInput.value = item.type;
  elements.titleInput.value = item.title;
  elements.durationInput.value = item.duration;
  elements.attendeesInput.value = item.attendees || "";
  elements.presentersInput.value = item.presenters || "";
  elements.entryFormTitle.textContent = "Edit Session";
  elements.cancelEditBtn.hidden = false;
  elements.titleInput.focus();
}

function resetForm() {
  elements.entryForm.reset();
  elements.entryId.value = "";
  elements.durationInput.value = 30;
  elements.entryFormTitle.textContent = "Add Session";
  elements.cancelEditBtn.hidden = true;
}

function render() {
  syncSettingsControls();
  renderDaySelect();
  renderDays();
  renderMeta();
  renderPrintPreview();
  updateViewState();
}

function syncSettingsControls() {
  const settings = normalizeSettings(state.settings);
  elements.agendaTitleInput.value = settings.agendaTitle;
  elements.venueInput.value = settings.venue;
  elements.datesInput.value = settings.dates;
  elements.fieldTime.checked = settings.visibleFields.time;
  elements.fieldTitle.checked = settings.visibleFields.title;
  elements.fieldType.checked = settings.visibleFields.type;
  elements.fieldDuration.checked = settings.visibleFields.duration;
  elements.fieldPresenters.checked = settings.visibleFields.presenters;
  elements.fieldAttendees.checked = settings.visibleFields.attendees;
  elements.headerColorInput.value = settings.style.headerColor;
  elements.fontFamilySelect.value = settings.style.fontFamily;
  elements.fontSizeInput.value = String(settings.style.fontSizePt);
  updatePresetHighlight(settings.stylePreset);
}

function updateAgendaMetaFields() {
  state.settings.agendaTitle = elements.agendaTitleInput.value;
  state.settings.venue = elements.venueInput.value;
  state.settings.dates = elements.datesInput.value;
  persistState();
  renderPrintPreview();
}

function updateVisibleFields() {
  state.settings.visibleFields = {
    time: elements.fieldTime.checked,
    title: elements.fieldTitle.checked,
    type: elements.fieldType.checked,
    duration: elements.fieldDuration.checked,
    presenters: elements.fieldPresenters.checked,
    attendees: elements.fieldAttendees.checked
  };
  persistAndRender();
}

function updateStyleSettings() {
  state.settings.style = normalizeStyleSettings({
    headerColor: elements.headerColorInput.value,
    fontFamily: elements.fontFamilySelect.value,
    fontSizePt: Number(elements.fontSizeInput.value)
  });
  state.settings.stylePreset = "";
  persistState();
  updatePresetHighlight("");
  renderPrintPreview();
}

function onPresetColorClick(event) {
  const button = event.target.closest("button[data-color]");
  if (!button) {
    return;
  }

  elements.headerColorInput.value = button.dataset.color;
  updateStyleSettings();
}

function resetStyleSettings() {
  state.settings.style = defaultSettings().style;
  state.settings.stylePreset = "";
  persistAndRender();
}

function onStylePresetClick(event) {
  const button = event.target.closest("button[data-preset]");
  if (!button) {
    return;
  }

  const preset = getStylePreset(button.dataset.preset);
  if (!preset) {
    return;
  }

  state.settings.style = normalizeStyleSettings(preset);
  state.settings.stylePreset = button.dataset.preset;
  persistAndRender();
}

function updatePresetHighlight(activePreset) {
  elements.stylePresetButtons.querySelectorAll("button[data-preset]").forEach((button) => {
    button.classList.toggle("active", button.dataset.preset === activePreset);
  });
}

function renderDaySelect() {
  const selected = elements.daySelect.value;
  elements.daySelect.innerHTML = state.days
    .map((day) => `<option value="${day.id}">${escapeHtml(day.name)}</option>`)
    .join("");
  if (selected && state.days.some((day) => day.id === selected)) {
    elements.daySelect.value = selected;
  }
}

function renderDays() {
  elements.daysContainer.innerHTML = state.days
    .map((day) => {
      const slots = computeSchedule(day);
      const rows = slots
        .map(
          ({ item, start, end, overflow }) => `
            <li class="session-item${overflow ? " overflow" : ""}" draggable="true" data-day-id="${day.id}" data-item-id="${item.id}">
              <span class="drag-handle" aria-hidden="true">::</span>
              <div>
                <div class="session-title">${escapeHtml(item.title)}</div>
                <div class="session-meta">${start} - ${end} | ${escapeHtml(item.type)} | ${item.duration} min${item.attendees ? ` | Attendees: ${escapeHtml(item.attendees)}` : ""}${item.presenters ? ` | Presenters: ${escapeHtml(item.presenters)}` : ""}</div>
              </div>
              <div class="session-actions">
                <button type="button" data-action="edit-session" data-day-id="${day.id}" data-item-id="${item.id}">Edit</button>
                <button type="button" class="delete" data-action="delete-session" data-day-id="${day.id}" data-item-id="${item.id}">Delete</button>
              </div>
            </li>
          `
        )
        .join("");
      const rowMarkup = rows || '<li class="drop-hint">Drop sessions here</li>';

      return `
        <article class="day-card" data-day-id="${day.id}">
          <div class="day-header">
            <label class="day-name">
              Day name
              <input data-day-id="${day.id}" data-field="name" value="${escapeHtml(day.name)}" />
            </label>
            <label>
              Start
              <input type="time" data-day-id="${day.id}" data-field="start" value="${day.start}" />
            </label>
            <label>
              End
              <input type="time" data-day-id="${day.id}" data-field="end" value="${day.end}" />
            </label>
            <button type="button" class="btn btn-danger" data-action="delete-day" data-day-id="${day.id}">Delete Day</button>
          </div>
          <ul class="session-list" data-day-id="${day.id}">${rowMarkup}</ul>
        </article>
      `;
    })
    .join("");
}

function renderMeta() {
  const totalSessions = state.days.reduce((sum, day) => sum + day.items.length, 0);
  elements.agendaMeta.textContent = `${state.days.length} day(s) and ${totalSessions} session(s). Drag and drop sessions to reorder.`;
}

function renderPrintPreview() {
  const settings = normalizeSettings(state.settings);
  const fontFamily = getFontStack(settings.style.fontFamily);
  const fontSize = `${settings.style.fontSizePt}pt`;
  const headerColor = settings.style.headerColor;
  const headerText = getHeaderTextColor(headerColor);
  elements.printPreview.innerHTML = `<div class="print-doc">${buildPrintableMarkup()}</div>`;
  const printDoc = elements.printPreview.firstElementChild;
  if (printDoc) {
    printDoc.style.setProperty("--agenda-font-family", fontFamily);
    printDoc.style.setProperty("--agenda-font-size", fontSize);
    printDoc.style.setProperty("--agenda-header-bg", headerColor);
    printDoc.style.setProperty("--agenda-header-fg", headerText);
  }
}

function switchView(view) {
  activeView = view;
  updateViewState();
}

function updateViewState() {
  const inEditor = activeView === "editor";
  elements.editorView.hidden = !inEditor;
  elements.printView.hidden = inEditor;
  elements.editorTabBtn.classList.toggle("btn-primary", inEditor);
  elements.printTabBtn.classList.toggle("btn-primary", !inEditor);
  elements.editorTabBtn.setAttribute("aria-selected", String(inEditor));
  elements.printTabBtn.setAttribute("aria-selected", String(!inEditor));
}

function computeSchedule(day) {
  let minuteCursor = parseTime(day.start) ?? 9 * 60;
  const hardEnd = parseTime(day.end);
  return day.items.map((item) => {
    const start = minuteCursor;
    const end = minuteCursor + item.duration;
    minuteCursor = end;
    return {
      item,
      start: formatTime(start),
      end: formatTime(end),
      overflow: hardEnd !== null && end > hardEnd
    };
  });
}

function onDragStart(event) {
  const row = event.target.closest(".session-item");
  if (!row) {
    return;
  }
  row.classList.add("dragging");
  event.dataTransfer.effectAllowed = "move";
  event.dataTransfer.setData(
    "text/plain",
    JSON.stringify({ fromDayId: row.dataset.dayId, itemId: row.dataset.itemId })
  );
}

function onDragOver(event) {
  const dayCard = event.target.closest(".day-card[data-day-id]");
  if (!dayCard) {
    return;
  }
  event.preventDefault();
  dayCard.classList.add("drop-target-card");
  const list = dayCard.querySelector(".session-list");
  if (list) {
    list.classList.add("drop-target");
  }
}

function onDragLeave(event) {
  const dayCard = event.target.closest(".day-card[data-day-id]");
  if (dayCard && !dayCard.contains(event.relatedTarget)) {
    dayCard.classList.remove("drop-target-card");
    const list = dayCard.querySelector(".session-list");
    if (list) {
      list.classList.remove("drop-target");
    }
  }
}

function onDrop(event) {
  const targetDayCard = event.target.closest(".day-card[data-day-id]");
  if (!targetDayCard) {
    return;
  }

  event.preventDefault();
  clearDragIndicators();

  const targetList = targetDayCard.querySelector(".session-list");
  if (!targetList) {
    return;
  }

  const data = safeJsonParse(event.dataTransfer.getData("text/plain"));
  if (!data || !data.itemId || !data.fromDayId) {
    return;
  }

  const fromDay = state.days.find((day) => day.id === data.fromDayId);
  const toDay = state.days.find((day) => day.id === targetDayCard.dataset.dayId);
  if (!fromDay || !toDay) {
    return;
  }

  const fromIdx = fromDay.items.findIndex((item) => item.id === data.itemId);
  if (fromIdx < 0) {
    return;
  }

  const [moved] = fromDay.items.splice(fromIdx, 1);
  const afterElement = findDropSibling(targetList, event.clientY);
  if (!afterElement) {
    toDay.items.push(moved);
  } else {
    const insertIdx = toDay.items.findIndex((item) => item.id === afterElement.dataset.itemId);
    toDay.items.splice(insertIdx, 0, moved);
  }

  persistAndRender();
}

function findDropSibling(list, y) {
  const items = [...list.querySelectorAll(".session-item:not(.dragging)")];
  return items.find((item) => y < item.getBoundingClientRect().top + item.offsetHeight / 2) || null;
}

function clearDragIndicators() {
  document.querySelectorAll(".session-list").forEach((list) => list.classList.remove("drop-target"));
  document.querySelectorAll(".day-card").forEach((card) => card.classList.remove("drop-target-card"));
  document.querySelectorAll(".session-item.dragging").forEach((row) => row.classList.remove("dragging"));
}

function persistAndRender() {
  persistState();
  render();
}

function persistState() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
}

function clearAgenda() {
  const confirmed = window.confirm(
    "Are you sure you want to clear this agenda? This will remove all saved agenda data from this browser."
  );
  if (!confirmed) {
    return;
  }

  state.days = [makeDay(1)];
  state.settings = defaultSettings();
  localStorage.removeItem(STORAGE_KEY);
  resetForm();
  activeView = "editor";
  render();
}

function loadState() {
  const saved = safeJsonParse(localStorage.getItem(STORAGE_KEY));
  if (saved && Array.isArray(saved.days) && saved.days.length) {
    return {
      days: saved.days,
      settings: normalizeSettings(saved.settings)
    };
  }
  return {
    days: [makeDay(1)],
    settings: defaultSettings()
  };
}

function defaultSettings() {
  return {
    agendaTitle: "",
    venue: "",
    dates: "",
    visibleFields: {
      time: true,
      title: true,
      type: false,
      duration: false,
      presenters: false,
      attendees: false
    },
    style: {
      headerColor: "#eaf3f6",
      fontFamily: "avenir",
      fontSizePt: 10.5
    },
    stylePreset: ""
  };
}

function normalizeSettings(input) {
  const defaults = defaultSettings();
  if (!input) {
    return defaults;
  }
  return {
    agendaTitle: input.agendaTitle ? String(input.agendaTitle) : "",
    venue: input.venue ? String(input.venue) : "",
    dates: input.dates ? String(input.dates) : "",
    visibleFields: {
      time: Boolean(input.visibleFields?.time ?? defaults.visibleFields.time),
      title: Boolean(input.visibleFields?.title ?? defaults.visibleFields.title),
      type: Boolean(input.visibleFields?.type ?? defaults.visibleFields.type),
      duration: Boolean(input.visibleFields?.duration ?? defaults.visibleFields.duration),
      presenters: Boolean(input.visibleFields?.presenters ?? defaults.visibleFields.presenters),
      attendees: Boolean(input.visibleFields?.attendees ?? defaults.visibleFields.attendees)
    },
    style: normalizeStyleSettings(input.style),
    stylePreset: normalizeStylePreset(input.stylePreset)
  };
}

function normalizeStylePreset(value) {
  return getStylePreset(String(value || "")) ? String(value) : "";
}

function normalizeStyleSettings(style) {
  const defaults = defaultSettings().style;
  return {
    headerColor: normalizeHexColor(style?.headerColor, defaults.headerColor),
    fontFamily: normalizeFontChoice(style?.fontFamily, defaults.fontFamily),
    fontSizePt: clampNumber(style?.fontSizePt, 9, 14, defaults.fontSizePt)
  };
}

function makeDay(index) {
  return {
    id: uid(),
    name: `Day ${index}`,
    start: "09:00",
    end: "17:00",
    items: []
  };
}

function parseTime(value) {
  if (!value || !value.includes(":")) {
    return null;
  }
  const [hour, minute] = value.split(":").map(Number);
  if (!Number.isFinite(hour) || !Number.isFinite(minute)) {
    return null;
  }
  return hour * 60 + minute;
}

function formatTime(totalMinutes) {
  const safe = ((totalMinutes % 1440) + 1440) % 1440;
  const hours = String(Math.floor(safe / 60)).padStart(2, "0");
  const minutes = String(safe % 60).padStart(2, "0");
  return `${hours}:${minutes}`;
}

function escapeHtml(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function safeJsonParse(raw) {
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

function uid() {
  return Math.random().toString(36).slice(2, 11);
}

function registerServiceWorker() {
  if ("serviceWorker" in navigator) {
    window.addEventListener("load", () => {
      navigator.serviceWorker.register("sw.js").catch((error) => {
        console.warn("Service worker registration failed:", error);
      });
    });
  }
}

function exportAgendaJson() {
  const fileName = `qagenda-${new Date().toISOString().slice(0, 10)}.json`;
  downloadText(fileName, JSON.stringify(state, null, 2), "application/json");
}

function exportAgendaCsv() {
  const header = [
    "day",
    "day_start",
    "day_end",
    "start_time",
    "end_time",
    "type",
    "title",
    "duration",
    "attendees",
    "presenters"
  ];

  const rows = [header];
  state.days.forEach((day) => {
    const slots = computeSchedule(day);
    slots.forEach(({ item, start, end }) => {
      rows.push([
        day.name,
        day.start,
        day.end,
        start,
        end,
        item.type,
        item.title,
        item.duration,
        item.attendees || "",
        item.presenters || ""
      ]);
    });
  });

  const csv = rows.map((row) => row.map(csvEscape).join(",")).join("\n");
  const fileName = `qagenda-${new Date().toISOString().slice(0, 10)}.csv`;
  downloadText(fileName, csv, "text/csv");
}

function exportAgendaMarkdown() {
  const fileName = `qagenda-${new Date().toISOString().slice(0, 10)}.md`;
  downloadText(fileName, buildMarkdownDocument(), "text/markdown");
}

function exportAgendaIcs() {
  const fileName = `qagenda-${new Date().toISOString().slice(0, 10)}.ics`;
  downloadText(fileName, buildIcsDocument(), "text/calendar");
}

function exportAgendaHtml() {
  const fileName = `qagenda-${new Date().toISOString().slice(0, 10)}.html`;
  downloadText(fileName, buildPrintableDocument(), "text/html");
}

function exportAgendaPdf() {
  const printWindow = window.open("", "_blank");
  if (!printWindow) {
    alert("Pop-up blocked. Allow pop-ups to export PDF.");
    return;
  }

  printWindow.document.write(buildPrintableDocument());
  printWindow.document.close();
  printWindow.focus();
  printWindow.print();
}

async function copyAgenda() {
  const html = buildPrintableMarkup();
  const text = htmlToPlainText(html);

  try {
    if (navigator.clipboard.write && window.ClipboardItem) {
      const item = new ClipboardItem({
        "text/html": new Blob([html], { type: "text/html" }),
        "text/plain": new Blob([text], { type: "text/plain" })
      });
      await navigator.clipboard.write([item]);
      return;
    }

    await navigator.clipboard.writeText(text);
  } catch {
    alert("Could not copy the agenda. Try Export HTML instead.");
  }
}

function htmlToPlainText(html) {
  const scratch = document.createElement("div");
  scratch.innerHTML = html;
  return scratch.innerText;
}

function buildMarkdownDocument() {
  const settings = normalizeSettings(state.settings);
  const title = settings.agendaTitle.trim() || "Event programme";
  const columns = getActiveColumns(settings.visibleFields);
  const lines = [`# ${title}`];

  if (settings.venue.trim()) {
    lines.push(`Venue: ${settings.venue.trim()}`);
  }
  if (settings.dates.trim()) {
    lines.push(`Dates: ${settings.dates.trim()}`);
  }

  state.days.forEach((day) => {
    lines.push("");
    lines.push(`## ${day.name} (${day.start} - ${day.end})`);
    lines.push("");
    lines.push(`| ${columns.map((column) => column.label).join(" | ")} |`);
    lines.push(`| ${columns.map(() => "---").join(" | ")} |`);

    const rows = computeSchedule(day).map(({ item, start, end }) => {
      const values = buildSessionValues(item, start, end);
      return `| ${columns.map((column) => markdownEscape(values[column.key] || "")).join(" | ")} |`;
    });

    if (rows.length) {
      lines.push(...rows);
    } else {
      lines.push(`| ${columns.map(() => "").join(" | ")} |`);
    }
  });

  return `${lines.join("\n")}\n`;
}

function buildIcsDocument() {
  const settings = normalizeSettings(state.settings);
  const title = settings.agendaTitle.trim() || "Event programme";
  const startDate = resolveCalendarStartDate(settings.dates);
  const nowStamp = formatIcsDateTime(new Date());

  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//QAgenda//Agenda Export//EN",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    `X-WR-CALNAME:${escapeIcsText(title)}`
  ];

  state.days.forEach((day, dayIndex) => {
    const eventDate = addDays(startDate, dayIndex);
    computeSchedule(day).forEach(({ item, start, end }) => {
      const startDateTime = combineDateAndTime(eventDate, start);
      const endDateTime = combineDateAndTime(eventDate, end);
      const descriptionBits = [
        `Day: ${day.name}`,
        `Type: ${item.type}`,
        `Duration: ${item.duration} min`
      ];

      if (item.presenters) {
        descriptionBits.push(`Presenters: ${item.presenters}`);
      }
      if (item.attendees) {
        descriptionBits.push(`Attendees: ${item.attendees}`);
      }

      lines.push("BEGIN:VEVENT");
      lines.push(`UID:${escapeIcsText(`${item.id}-${dayIndex}@qagenda.local`)}`);
      lines.push(`DTSTAMP:${nowStamp}`);
      lines.push(`DTSTART:${formatIcsDateTime(startDateTime)}`);
      lines.push(`DTEND:${formatIcsDateTime(endDateTime)}`);
      lines.push(`SUMMARY:${escapeIcsText(item.title)}`);
      lines.push(`DESCRIPTION:${escapeIcsText(descriptionBits.join("\\n"))}`);
      lines.push("END:VEVENT");
    });
  });

  lines.push("END:VCALENDAR");
  return `${lines.join("\r\n")}\r\n`;
}

function importAgendaJson(event) {
  const [file] = event.target.files;
  if (!file) {
    return;
  }

  const reader = new FileReader();
  reader.onload = () => {
    const parsed = safeJsonParse(String(reader.result));
    const normalized = normalizeImportedState(parsed);
    if (!normalized) {
      alert("Could not import file. Ensure it is a QAgenda JSON export.");
      return;
    }

    state.days = normalized.days;
    state.settings = normalized.settings;
    resetForm();
    persistAndRender();
  };
  reader.readAsText(file);
  event.target.value = "";
}

function normalizeImportedState(input) {
  if (!input || !Array.isArray(input.days) || input.days.length === 0) {
    return null;
  }

  const days = input.days
    .map((day, idx) => {
      if (!day || !Array.isArray(day.items)) {
        return null;
      }

      return {
        id: day.id || uid(),
        name: day.name || `Day ${idx + 1}`,
        start: day.start || "09:00",
        end: day.end || "17:00",
        items: day.items
          .map((item) => {
            if (!item || !item.title || !Number.isFinite(Number(item.duration))) {
              return null;
            }

            return {
              id: item.id || uid(),
              type: item.type || "Session",
              title: String(item.title),
              duration: Number(item.duration),
              attendees: item.attendees ? String(item.attendees) : "",
              presenters: item.presenters ? String(item.presenters) : ""
            };
          })
          .filter(Boolean)
      };
    })
    .filter(Boolean);

  return days.length
    ? {
        days,
        settings: normalizeSettings(input.settings)
      }
    : null;
}

function csvEscape(value) {
  const text = String(value ?? "");
  if (text.includes(",") || text.includes("\"") || text.includes("\n")) {
    return `"${text.replaceAll("\"", "\"\"")}"`;
  }
  return text;
}

function buildPrintableDocument() {
  const settings = normalizeSettings(state.settings);
  const fontFamily = getFontStack(settings.style.fontFamily);
  const fontSize = `${settings.style.fontSizePt}pt`;
  const headerColor = settings.style.headerColor;
  const headerText = getHeaderTextColor(headerColor);

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>QAgenda Export</title>
  <style>
    @page { size: A4; margin: 0.6in; }
    body { font-family: ${fontFamily}; margin: 0; color: #13262f; font-size: ${fontSize}; }
    .wrap { max-width: 100%; }
    h1 { margin: 0 0 4px; color: #124559; }
    p { margin: 2px 0; }
    h3 { margin: 8px 0 4px; }
    .print-day { margin-top: 12px; }
    table { width: 100%; max-width: 100%; table-layout: fixed; border-collapse: collapse; border-spacing: 0; margin-top: 4px; }
    th, td { border: 1px solid #c7d7db; padding: 4pt 5pt; text-align: left; vertical-align: top; font-size: ${fontSize}; line-height: 1.2; white-space: normal; overflow-wrap: anywhere; word-break: break-word; }
    th { background: ${headerColor}; color: ${headerText}; }
    img { max-width: 100%; height: auto; }
  </style>
</head>
<body>
  <div class="wrap">${buildPrintableMarkup()}</div>
</body>
</html>`;
}

function buildPrintableMarkup() {
  const settings = normalizeSettings(state.settings);
  const title = settings.agendaTitle.trim() || "Event programme";
  const columns = getActiveColumns(settings.visibleFields);
  const columnWidths = getColumnWidths(columns);
  const sections = state.days
    .map((day) => {
      const rows = computeSchedule(day)
        .map(({ item, start, end }) => {
          const values = {
            time: `${start} - ${end}`,
            title: item.title,
            type: item.type,
            duration: `${item.duration} min`,
            presenters: item.presenters || "",
            attendees: item.attendees || ""
          };

          const cells = columns.map((column) => `<td>${escapeHtml(values[column.key] || "")}</td>`).join("");
          return `<tr>${cells}</tr>`;
        })
        .join("");

      const colGroup = columns
        .map((column) => `<col style="width:${columnWidths[column.key]}%" />`)
        .join("");
      const headCells = columns.map((column) => `<th>${escapeHtml(column.label)}</th>`).join("");

      return `<section class="print-day">
        <h3>${escapeHtml(day.name)} (${day.start} - ${day.end})</h3>
        <table>
          <colgroup>${colGroup}</colgroup>
          <thead>
            <tr>${headCells}</tr>
          </thead>
          <tbody>${rows || `<tr><td colspan="${columns.length}">No sessions</td></tr>`}</tbody>
        </table>
      </section>`;
    })
    .join("");

  const venue = settings.venue.trim();
  const dates = settings.dates.trim();
  const venueLine = venue ? `<p><strong>Venue:</strong> ${escapeHtml(venue)}</p>` : "";
  const datesLine = dates ? `<p><strong>Dates:</strong> ${escapeHtml(dates)}</p>` : "";
  return `<h1>${escapeHtml(title)}</h1>${venueLine}${datesLine}${sections}`;
}

function getVisibleColumns(visibleFields) {
  const all = [
    { key: "time", label: "Time" },
    { key: "title", label: "Title" },
    { key: "type", label: "Type" },
    { key: "duration", label: "Duration" },
    { key: "presenters", label: "Presenters" },
    { key: "attendees", label: "Attendees" }
  ];
  return all.filter((column) => visibleFields[column.key]);
}

function getActiveColumns(visibleFields) {
  const columns = getVisibleColumns(visibleFields);
  if (!columns.length) {
    return [
      { key: "time", label: "Time" },
      { key: "title", label: "Title" }
    ];
  }
  return columns;
}

function buildSessionValues(item, start, end) {
  return {
    time: `${start} - ${end}`,
    title: item.title,
    type: item.type,
    duration: `${item.duration} min`,
    presenters: item.presenters || "",
    attendees: item.attendees || ""
  };
}

function markdownEscape(value) {
  return String(value ?? "").replaceAll("|", "\\|").replaceAll("\n", " ");
}

function resolveCalendarStartDate(datesText) {
  const text = (datesText || "").trim();
  const isoMatch = text.match(/\d{4}-\d{2}-\d{2}/);
  if (isoMatch) {
    const [year, month, day] = isoMatch[0].split("-").map(Number);
    return new Date(year, month - 1, day);
  }
  const today = new Date();
  return new Date(today.getFullYear(), today.getMonth(), today.getDate());
}

function addDays(date, days) {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() + days);
}

function combineDateAndTime(date, hhmm) {
  const [hours, minutes] = hhmm.split(":").map(Number);
  return new Date(date.getFullYear(), date.getMonth(), date.getDate(), hours || 0, minutes || 0, 0);
}

function formatIcsDateTime(date) {
  const year = String(date.getFullYear());
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  const hours = String(date.getHours()).padStart(2, "0");
  const minutes = String(date.getMinutes()).padStart(2, "0");
  const seconds = String(date.getSeconds()).padStart(2, "0");
  return `${year}${month}${day}T${hours}${minutes}${seconds}`;
}

function escapeIcsText(value) {
  return String(value ?? "")
    .replaceAll("\\", "\\\\")
    .replaceAll(";", "\\;")
    .replaceAll(",", "\\,")
    .replaceAll("\n", "\\n");
}

function getColumnWidths(columns) {
  const weights = {
    time: 16,
    title: 34,
    type: 12,
    duration: 10,
    presenters: 14,
    attendees: 14
  };
  const total = columns.reduce((sum, column) => sum + (weights[column.key] || 10), 0) || 1;
  return columns.reduce((result, column) => {
    result[column.key] = (((weights[column.key] || 10) / total) * 100).toFixed(2);
    return result;
  }, {});
}

function getFontStack(fontFamily) {
  const stacks = {
    avenir: '"Avenir Next", "Segoe UI", sans-serif',
    calibri: 'Calibri, "Segoe UI", Arial, sans-serif',
    georgia: 'Georgia, "Times New Roman", serif',
    arial: 'Arial, "Helvetica Neue", sans-serif',
    courier: '"Courier New", Courier, monospace'
  };
  return stacks[fontFamily] || stacks.avenir;
}

function normalizeFontChoice(value, fallback) {
  const options = new Set(["avenir", "calibri", "georgia", "arial", "courier"]);
  return options.has(value) ? value : fallback;
}

function normalizeHexColor(value, fallback) {
  return /^#[0-9a-fA-F]{6}$/.test(String(value || "")) ? String(value).toLowerCase() : fallback;
}

function clampNumber(value, min, max, fallback) {
  const num = Number(value);
  if (!Number.isFinite(num)) {
    return fallback;
  }
  return Math.min(max, Math.max(min, num));
}

function getHeaderTextColor(hexColor) {
  const raw = normalizeHexColor(hexColor, "#eaf3f6").slice(1);
  const r = Number.parseInt(raw.slice(0, 2), 16);
  const g = Number.parseInt(raw.slice(2, 4), 16);
  const b = Number.parseInt(raw.slice(4, 6), 16);
  const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return luminance > 0.62 ? "#13262f" : "#ffffff";
}

function getStylePreset(name) {
  const presets = {
    professional: {
      headerColor: "#eaf3f6",
      fontFamily: "calibri",
      fontSizePt: 10.5
    },
    classic: {
      headerColor: "#fff1c8",
      fontFamily: "georgia",
      fontSizePt: 11
    },
    bw: {
      headerColor: "#000000",
      fontFamily: "arial",
      fontSizePt: 10
    }
  };
  return presets[name] || null;
}

function downloadText(fileName, content, mimeType) {
  const blob = new Blob([content], { type: `${mimeType};charset=utf-8` });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  document.body.append(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}
