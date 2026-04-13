const STORAGE_KEY = "qagenda-state-v1";

const state = loadState();

const elements = {
  addDayBtn: document.getElementById("addDayBtn"),
  editorTabBtn: document.getElementById("editorTabBtn"),
  printTabBtn: document.getElementById("printTabBtn"),
  editorView: document.getElementById("editorView"),
  printView: document.getElementById("printView"),
  printPreview: document.getElementById("printPreview"),
  exportJsonBtn: document.getElementById("exportJsonBtn"),
  exportCsvBtn: document.getElementById("exportCsvBtn"),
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

  elements.exportJsonBtn.addEventListener("click", exportAgendaJson);
  elements.exportCsvBtn.addEventListener("click", exportAgendaCsv);
  elements.exportHtmlBtn.addEventListener("click", exportAgendaHtml);
  elements.exportPdfBtn.addEventListener("click", exportAgendaPdf);
  elements.copyHtmlBtn.addEventListener("click", copyAgendaHtml);
  elements.importJsonBtn.addEventListener("click", () => elements.importJsonInput.click());
  elements.importJsonInput.addEventListener("change", importAgendaJson);
  elements.editorTabBtn.addEventListener("click", () => switchView("editor"));
  elements.printTabBtn.addEventListener("click", () => switchView("print"));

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
  renderDaySelect();
  renderDays();
  renderMeta();
  renderPrintPreview();
  updateViewState();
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
  elements.printPreview.innerHTML = buildPrintableMarkup();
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
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  render();
}

function loadState() {
  const saved = safeJsonParse(localStorage.getItem(STORAGE_KEY));
  if (saved && Array.isArray(saved.days) && saved.days.length) {
    return saved;
  }
  return { days: [makeDay(1)] };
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

async function copyAgendaHtml() {
  try {
    await navigator.clipboard.writeText(buildPrintableMarkup());
  } catch {
    alert("Could not copy HTML. Try Export HTML instead.");
  }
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

  return days.length ? { days } : null;
}

function csvEscape(value) {
  const text = String(value ?? "");
  if (text.includes(",") || text.includes("\"") || text.includes("\n")) {
    return `"${text.replaceAll("\"", "\"\"")}"`;
  }
  return text;
}

function buildPrintableDocument() {
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>QAgenda Export</title>
  <style>
    body { font-family: "Avenir Next", "Segoe UI", sans-serif; margin: 24px; color: #13262f; }
    h1 { margin: 0 0 6px; color: #124559; }
    .print-day { margin-top: 20px; }
    table { width: 100%; border-collapse: collapse; margin-top: 8px; }
    th, td { border: 1px solid #c7d7db; padding: 8px; text-align: left; vertical-align: top; font-size: 14px; }
    th { background: #eaf3f6; }
  </style>
</head>
<body>
  ${buildPrintableMarkup()}
</body>
</html>`;
}

function buildPrintableMarkup() {
  const generatedOn = new Date().toLocaleString();
  const sections = state.days
    .map((day) => {
      const rows = computeSchedule(day)
        .map(
          ({ item, start, end }) => `<tr>
            <td>${start} - ${end}</td>
            <td>${escapeHtml(item.type)}</td>
            <td>${escapeHtml(item.title)}</td>
            <td>${item.duration} min</td>
            <td>${escapeHtml(item.presenters || "")}</td>
            <td>${escapeHtml(item.attendees || "")}</td>
          </tr>`
        )
        .join("");

      return `<section class="print-day">
        <h3>${escapeHtml(day.name)} (${day.start} - ${day.end})</h3>
        <table>
          <thead>
            <tr>
              <th>Time</th>
              <th>Type</th>
              <th>Title</th>
              <th>Duration</th>
              <th>Presenters</th>
              <th>Attendees</th>
            </tr>
          </thead>
          <tbody>${rows || '<tr><td colspan="6">No sessions</td></tr>'}</tbody>
        </table>
      </section>`;
    })
    .join("");

  return `<h1>QAgenda Programme</h1><p>Generated ${escapeHtml(generatedOn)}</p>${sections}`;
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
