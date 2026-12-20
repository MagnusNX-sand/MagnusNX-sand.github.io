const STORAGE_KEY = "spool-filament-inventory";

const grid = document.querySelector("#inventory-grid");
const emptyState = document.querySelector("#empty-state");
const emptyTitle = document.querySelector("#empty-title");
const emptyDescription = document.querySelector("#empty-description");
const dialog = document.querySelector("#filament-dialog");
const form = document.querySelector("#filament-form");
const colorPicker = document.querySelector("#color-picker");
const searchInput = document.querySelector("#search-input");
const spoolsCount = document.querySelector("#spool-count");
const spoolUnit = document.querySelector("#spool-unit");
const totalWeight = document.querySelector("#total-weight");
const visibleCount = document.querySelector("#visible-count");

let filaments = loadFilaments();

function loadFilaments() {
  try {
    const stored = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "[]");
    if (!Array.isArray(stored)) return [];
    return stored.filter(
      (item) =>
        item &&
        typeof item.id === "string" &&
        typeof item.name === "string" &&
        typeof item.color === "string" &&
        Number.isFinite(item.grams) &&
        item.grams >= 0,
    );
  } catch (error) {
    console.error("Could not read the saved filament inventory.", error);
    window.alert("Your saved filament inventory couldn't be read. You can continue with an empty inventory.");
    return [];
  }
}

function saveFilaments() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(filaments));
  } catch {
    window.alert("Your browser couldn't save this update. Check your storage settings and try again.");
  }
}

function createIconButton(label, iconMarkup) {
  const button = document.createElement("button");
  button.className = "card-delete";
  button.type = "button";
  button.setAttribute("aria-label", label);
  button.innerHTML = iconMarkup;
  return button;
}

function renderFilament(item) {
  const card = document.createElement("article");
  card.className = "filament-card";

  const swatch = document.createElement("div");
  swatch.className = "filament-swatch";
  swatch.style.backgroundColor = item.color;
  swatch.setAttribute("aria-hidden", "true");

  const copy = document.createElement("div");
  copy.className = "card-copy";

  const name = document.createElement("h3");
  name.textContent = item.name;

  const color = document.createElement("p");
  color.className = "card-color";
  const dot = document.createElement("span");
  dot.className = "card-color-dot";
  dot.style.backgroundColor = item.color;
  dot.setAttribute("aria-hidden", "true");
  const colorValue = document.createElement("span");
  colorValue.textContent = item.color.toUpperCase();
  color.append(dot, colorValue);

  const brand = document.createElement("p");
  brand.className = "card-brand";
  brand.textContent = item.brand || "Brand not specified";

  const type = document.createElement("p");
  type.className = "card-brand";
  type.textContent = item.type || "Type not specified";
  copy.append(name, brand, type, color);

  const quantity = document.createElement("div");
  quantity.className = "card-quantity";
  const grams = document.createElement("strong");
  grams.textContent = item.grams.toLocaleString();
  const unit = document.createElement("span");
  unit.textContent = "grams left";
  quantity.append(grams, unit);

  const remove = createIconButton(
    `Remove ${item.name} from inventory`,
    '<svg viewBox="0 0 20 20" fill="none" aria-hidden="true"><path d="M4.5 6h11M8 6V4.5h4V6m2 0-.6 9.5H6.6L6 6m3 3v4m2-4v4" /></svg>',
  );
  remove.addEventListener("click", () => {
    filaments = filaments.filter((filament) => filament.id !== item.id);
    saveFilaments();
    render();
  });

  const edit = document.createElement("button");
  edit.className = "card-edit";
  edit.type = "button";
  edit.textContent = "Edit";
  edit.setAttribute("aria-label", `Record filament used from ${item.name}`);
  edit.addEventListener("click", (event) => {
    event.stopPropagation();
    openUseDialog(item);
  });

  card.tabIndex = 0;
  card.addEventListener("click", () => {
    card.classList.toggle("is-selected");
  });
  card.addEventListener("keydown", (event) => {
    if (event.target !== card || !["Enter", " "].includes(event.key)) return;
    event.preventDefault();
    card.classList.toggle("is-selected");
  });
  card.append(swatch, copy, quantity, edit, remove);
  return card;
}

function render() {
  const query = searchInput.value.trim().toLocaleLowerCase();
  const visibleFilaments = filaments.filter(
    (item) =>
      item.name.toLocaleLowerCase().includes(query) ||
      (item.brand ?? "").toLocaleLowerCase().includes(query) ||
      (item.type ?? "").toLocaleLowerCase().includes(query),
  );
  const fragment = document.createDocumentFragment();
  visibleFilaments.forEach((item) => fragment.append(renderFilament(item)));
  grid.replaceChildren(fragment);

  spoolsCount.textContent = filaments.length.toLocaleString();
  spoolUnit.textContent = filaments.length === 1 ? "spool" : "spools";
  totalWeight.textContent = filaments.reduce((total, item) => total + item.grams, 0).toLocaleString();
  visibleCount.textContent = visibleFilaments.length.toLocaleString();

  const showEmptyState = visibleFilaments.length === 0;
  emptyState.classList.toggle("is-visible", showEmptyState);
  if (showEmptyState && filaments.length > 0) {
    emptyTitle.textContent = "No filament found.";
    emptyDescription.textContent = "Try another color name, or add a new spool to your shelf.";
    emptyState.querySelector(".text-button").hidden = true;
  } else {
    emptyTitle.textContent = "Your shelf is looking a little empty.";
    emptyDescription.textContent = "Add your first filament to start keeping track of what you have.";
    emptyState.querySelector(".text-button").hidden = false;
  }
}

function openDialog() {
  form.reset();
  colorPicker.dispatchEvent(new Event("input"));
  dialog.showModal();
  document.querySelector("#color-name").focus();
}

const useDialog = document.querySelector("#use-dialog");
const useForm = document.querySelector("#use-form");
const usedGramsInput = document.querySelector("#used-grams");
let editingFilamentId;

function openUseDialog(item) {
  editingFilamentId = item.id;
  document.querySelector("#use-dialog-title").textContent = `Use ${item.name}`;
  document.querySelector("#use-current-grams").textContent = item.grams.toLocaleString();
  usedGramsInput.max = String(item.grams);
  usedGramsInput.value = "";
  useDialog.showModal();
  usedGramsInput.focus();
}

document.querySelector("#open-form").addEventListener("click", openDialog);
document.querySelector("#empty-add").addEventListener("click", openDialog);
document.querySelector("#close-form").addEventListener("click", () => dialog.close());
document.querySelector("#cancel-form").addEventListener("click", () => dialog.close());
document.querySelector("#close-use-form").addEventListener("click", () => useDialog.close());
document.querySelector("#cancel-use-form").addEventListener("click", () => useDialog.close());
searchInput.addEventListener("input", render);

colorPicker.addEventListener("input", () => {
  document.querySelector("#color-value").textContent = colorPicker.value.toUpperCase();
});

form.addEventListener("submit", (event) => {
  event.preventDefault();
  const nameInput = document.querySelector("#color-name");
  const name = nameInput.value.trim();
  nameInput.value = name;
  if (!form.reportValidity()) return;

  const formData = new FormData(form);

  filaments.unshift({
    id: crypto.randomUUID(),
    name,
    brand: String(formData.get("brand")),
    type: String(formData.get("type")),
    color: String(formData.get("color")),
    grams: Number(formData.get("remainingGrams")),
  });
  saveFilaments();
  searchInput.value = "";
  render();
  dialog.close();
});

useForm.addEventListener("submit", (event) => {
  event.preventDefault();
  if (!useForm.reportValidity()) return;

  const filament = filaments.find((item) => item.id === editingFilamentId);
  if (!filament) {
    useDialog.close();
    return;
  }

  const usedGrams = Number(usedGramsInput.value);
  if (!Number.isInteger(usedGrams) || usedGrams < 1 || usedGrams > filament.grams) {
    usedGramsInput.reportValidity();
    return;
  }

  filament.grams -= usedGrams;
  saveFilaments();
  render();
  useDialog.close();
});

document.addEventListener("keydown", (event) => {
  if (event.key === "/" && !dialog.open && !["INPUT", "TEXTAREA"].includes(document.activeElement.tagName)) {
    event.preventDefault();
    searchInput.focus();
  }
});

render();

const installButton = document.querySelector("#install-app");
let installPrompt;

window.addEventListener("beforeinstallprompt", (event) => {
  event.preventDefault();
  installPrompt = event;
  installButton.hidden = false;
});

installButton.addEventListener("click", async () => {
  if (!installPrompt) return;
  await installPrompt.prompt();
  installPrompt = null;
  installButton.hidden = true;
});

window.addEventListener("appinstalled", () => {
  installPrompt = null;
  installButton.hidden = true;
});

if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("./service-worker.js").catch((error) => {
      console.error("Could not register the offline app worker.", error);
    });
  });
}
