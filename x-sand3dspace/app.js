const fallbackArt = `<path d="m120 43 53 31v69l-53 31-53-31V74z" fill="#aaa" stroke="#555" stroke-width="2"/><path d="m67 74 53 31 53-31m-53 31v69" fill="none" stroke="#fff" stroke-width="2"/>`;
const grid = document.querySelector("#model-grid");
const searchInput = document.querySelector("#model-search");
const emptyState = document.querySelector(".empty-state");
const toast = document.querySelector(".toast");
const uploadDialog = document.querySelector("#upload-dialog");
const modelDialog = document.querySelector("#model-dialog");
const loginDialog = document.querySelector("#login-dialog");
let activeCategory = "All";
let toastTimer;
let uploadedModels = [];
let selectedModel = null;
let photoPreviewUrl = null;
let showingOwnModels = false;
let pendingLoginAction = null;
let currentUser = null;
const uploadedPhotoUrls = new Map();
const accountStorageKey = "x-sand-3d-space-profile";

try {
  const savedUser = JSON.parse(localStorage.getItem(accountStorageKey) || "null");
  if (savedUser && typeof savedUser.id === "string" && typeof savedUser.name === "string") {
    currentUser = savedUser;
  }
} catch (error) {
  console.error("Could not read the saved local profile.", error);
}

function openModelDatabase() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open("x-sand-3d-space", 1);
    request.onupgradeneeded = () => request.result.createObjectStore("uploads", { keyPath: "id" });
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error("Could not open browser storage"));
  });
}

const database = openModelDatabase();

function escapeHTML(value) {
  return String(value).replace(/[&<>"']/g, (character) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
  })[character]);
}

function allModels() {
  return uploadedModels;
}

function updateAccountUI() {
  const accountButton = document.querySelector("#account-button");
  const accountName = document.querySelector("#account-name");
  accountButton.textContent = currentUser ? "Log out" : "Log in";
  accountButton.title = currentUser ? `Signed in as ${currentUser.email}` : "Log in on this device";
  accountButton.setAttribute("aria-label", currentUser ? `Log out ${currentUser.name}` : "Log in");
  accountName.textContent = currentUser ? currentUser.name : "";
  accountName.hidden = !currentUser;
  document.querySelectorAll("[data-view-your-models]").forEach((button) => {
    button.setAttribute("aria-pressed", String(showingOwnModels));
  });
}

function getUploadedPhotoUrl(model) {
  if (!uploadedPhotoUrls.has(model.id)) {
    uploadedPhotoUrls.set(model.id, URL.createObjectURL(model.photoBlob));
  }
  return uploadedPhotoUrls.get(model.id);
}

function renderModels() {
  const query = searchInput.value.trim().toLowerCase();
  const availableModels = showingOwnModels
    ? uploadedModels.filter((model) => model.ownerId === currentUser?.id)
    : allModels();
  const filtered = availableModels.filter((model) => {
    const matchesCategory = activeCategory === "All" || model.category === activeCategory;
    const matchesSearch = `${model.title} ${model.author} ${model.category}`.toLowerCase().includes(query);
    return matchesCategory && matchesSearch;
  });

  document.querySelector("#all-model-count").textContent = String(availableModels.length).padStart(2, "0");
  document.querySelector("#discover-title").innerHTML = showingOwnModels
    ? "Your models"
    : 'Find your next <span>print.</span>';
  emptyState.textContent = showingOwnModels && !query
    ? "You haven't uploaded any models yet. Select “Upload model” to add your first."
    : query
      ? "No designs found. Try another search or category."
      : "No models have been uploaded yet. Log in to share your first print.";
  grid.innerHTML = filtered.map((model) => {
    const title = escapeHTML(model.title);
    const author = escapeHTML(model.author);
    const category = escapeHTML(model.category);
    const modelId = escapeHTML(model.id);
    const canDelete = Boolean(currentUser && model.ownerId === currentUser.id);
    const photoUrl = model.photoBlob ? getUploadedPhotoUrl(model) : model.photo;
    const preview = photoUrl
      ? `<img class="model-photo" src="${escapeHTML(photoUrl)}" alt="Photo of ${title}">`
      : `<svg viewBox="0 0 240 220" role="img" aria-label="3D preview of ${title}">${fallbackArt}</svg>`;
    return `
      <article class="model-card">
        <div class="model-art${photoUrl ? " model-art-photo" : ""}">
          <button class="model-open model-open-art" data-model-id="${modelId}" aria-label="View ${title}">
            ${preview}
          </button>
          <span class="card-tag">${escapeHTML(model.tag)}</span>
          <button class="like-button" aria-label="Like ${title}" aria-pressed="false">
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20.8 8.7c0 4.1-8.8 10-8.8 10s-8.8-5.9-8.8-10a4.6 4.6 0 0 1 8.8-1.8 4.6 4.6 0 0 1 8.8 1.8Z"/></svg>
          </button>
        </div>
        <div class="model-card-body">
          <div class="model-title-line"><h3 class="model-title"><button class="model-open model-title-button" data-model-id="${modelId}">${title}</button></h3><span class="download-count">↓ ${escapeHTML(model.downloads)}</span></div>
          <p class="model-author">${author}</p>
          <div class="model-meta"><span><b>★</b> ${escapeHTML(model.rating)}</span><span>${category} <b>·</b> 3D print</span></div>
          ${canDelete ? `<button class="delete-model-button" data-delete-model="${modelId}" aria-label="Delete ${title}">Delete model</button>` : ""}
        </div>
      </article>
    `;
  }).join("");
  emptyState.hidden = filtered.length !== 0;
  grid.hidden = filtered.length === 0;
  updateAccountUI();
}

function showToast(message) {
  toast.textContent = message;
  toast.classList.add("visible");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove("visible"), 3200);
}

function clearPhotoPreview() {
  if (photoPreviewUrl) URL.revokeObjectURL(photoPreviewUrl);
  photoPreviewUrl = null;
  const image = document.querySelector("#photo-preview img");
  image.removeAttribute("src");
  image.hidden = true;
  document.querySelector("#photo-preview span").textContent = "Photo preview";
  updateUploadAvailability();
}

function updateUploadAvailability() {
  const form = document.querySelector("#upload-form");
  document.querySelector("#submit-model").disabled = !form.elements.file.files.length
    || !form.elements.photo.files.length;
}

document.querySelector('[name="file"]').addEventListener("change", () => {
  document.querySelector("#upload-message").textContent = "";
  updateUploadAvailability();
});

document.querySelector('[name="photo"]').addEventListener("change", (event) => {
  clearPhotoPreview();
  const file = event.currentTarget.files[0];
  if (!file) return;
  if (!file.type.startsWith("image/")) {
    document.querySelector("#upload-message").textContent = "Choose an image file for the model photo.";
    event.currentTarget.value = "";
    updateUploadAvailability();
    return;
  }
  document.querySelector("#upload-message").textContent = "";
  photoPreviewUrl = URL.createObjectURL(file);
  const image = document.querySelector("#photo-preview img");
  image.src = photoPreviewUrl;
  image.hidden = false;
  document.querySelector("#photo-preview span").textContent = file.name;
  updateUploadAvailability();
});

function requestResult(request) {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error("Browser storage request failed"));
  });
}

function saveUploadedModel(db, model) {
  return new Promise((resolve, reject) => {
    const transaction = db.transaction("uploads", "readwrite");
    transaction.objectStore("uploads").put(model);
    transaction.oncomplete = () => resolve();
    transaction.onerror = () => reject(transaction.error || new Error("Could not save this model"));
    transaction.onabort = () => reject(transaction.error || new Error("Saving this model was cancelled"));
  });
}

function deleteUploadedModel(db, modelId) {
  return new Promise((resolve, reject) => {
    const transaction = db.transaction("uploads", "readwrite");
    transaction.objectStore("uploads").delete(modelId);
    transaction.oncomplete = () => resolve();
    transaction.onerror = () => reject(transaction.error || new Error("Could not delete this model"));
    transaction.onabort = () => reject(transaction.error || new Error("Deleting this model was cancelled"));
  });
}

function downloadModelFile(model) {
  if (!model.fileBlob) {
    showToast("This model has no uploaded STL file.");
    return;
  }
  const file = new Blob([model.fileBlob], { type: "model/stl" });
  const url = URL.createObjectURL(file);
  const link = document.createElement("a");
  const safeName = model.title.normalize("NFKD").replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9_-]+/gi, "-").replace(/^-+|-+$/g, "").toLowerCase();
  link.href = url;
  link.download = `${safeName || "x-sand-model"}.stl`;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function openModelDetails(modelId) {
  selectedModel = allModels().find((model) => model.id === modelId);
  if (!selectedModel) {
    showToast("That model could not be found.");
    return;
  }
  const title = escapeHTML(selectedModel.title);
  document.querySelector("#model-detail-title").textContent = selectedModel.title;
  document.querySelector("#model-detail-author").textContent = selectedModel.author;
  document.querySelector("#model-detail-category").textContent = `${selectedModel.category} · STL file`;
  document.querySelector(".download-note").textContent = selectedModel.fileBlob
    ? "Original uploaded STL · Ready for your slicer"
    : "Demo STL geometry · Ready for your slicer";
  const detailArt = document.querySelector("#model-detail-art");
  const photoUrl = selectedModel.photoBlob ? getUploadedPhotoUrl(selectedModel) : selectedModel.photo;
  detailArt.classList.toggle("photo-mode", Boolean(photoUrl));
  detailArt.innerHTML = photoUrl
    ? `<img class="model-photo" src="${escapeHTML(photoUrl)}" alt="Photo of ${title}">`
    : `<svg viewBox="0 0 240 220" role="img" aria-label="3D preview of ${title}">${fallbackArt}</svg>`;
  modelDialog.showModal();
}

async function validateSTL(file) {
  if (!file.name.toLowerCase().endsWith(".stl")) return false;
  const buffer = await file.arrayBuffer();
  if (buffer.byteLength >= 84) {
    const triangleCount = new DataView(buffer).getUint32(80, true);
    if (triangleCount > 0 && 84 + triangleCount * 50 === buffer.byteLength) return true;
  }
  const text = new TextDecoder().decode(buffer);
  return /^\s*solid\b/i.test(text)
    && /facet\s+normal\b/i.test(text)
    && (text.match(/\bvertex\b/gi) || []).length >= 3
    && /endsolid\b/i.test(text);
}

async function validateModelPhoto(file) {
  if (!file.type.startsWith("image/")) return false;
  try {
    const image = await createImageBitmap(file);
    const isValid = image.width > 0 && image.height > 0;
    image.close();
    return isValid;
  } catch {
    return false;
  }
}

document.querySelectorAll(".category-chip").forEach((chip) => {
  chip.addEventListener("click", () => {
    document.querySelector(".category-chip.active")?.classList.remove("active");
    chip.classList.add("active");
    activeCategory = chip.dataset.category;
    showingOwnModels = false;
    renderModels();
  });
});

searchInput.addEventListener("input", renderModels);
grid.addEventListener("click", (event) => {
  const likeButton = event.target.closest(".like-button");
  if (likeButton) {
    const isLiked = likeButton.getAttribute("aria-pressed") === "true";
    likeButton.setAttribute("aria-pressed", String(!isLiked));
    likeButton.classList.toggle("liked", !isLiked);
    showToast(isLiked ? "Removed from your favorites" : "Added to your favorites");
    return;
  }
  const deleteButton = event.target.closest("[data-delete-model]");
  if (deleteButton) {
    const model = uploadedModels.find((item) => item.id === deleteButton.dataset.deleteModel);
    if (!currentUser || model?.ownerId !== currentUser.id) {
      showToast("You can only delete models from your own profile.");
      return;
    }
    if (!window.confirm(`Delete “${model.title}” from your models? This cannot be undone.`)) return;
    database.then(async (db) => {
      await deleteUploadedModel(db, model.id);
      uploadedModels = uploadedModels.filter((item) => item.id !== model.id);
      const photoUrl = uploadedPhotoUrls.get(model.id);
      if (photoUrl) URL.revokeObjectURL(photoUrl);
      uploadedPhotoUrls.delete(model.id);
      renderModels();
      showToast(`“${model.title}” was deleted`);
    }).catch((error) => {
      console.error("Could not delete the uploaded model.", error);
      showToast(`Delete failed: ${error.message}`);
    });
    return;
  }
  const modelButton = event.target.closest(".model-open");
  if (modelButton) openModelDetails(modelButton.dataset.modelId);
});

document.querySelector(".search-shortcut").addEventListener("click", () => searchInput.focus());
document.addEventListener("keydown", (event) => {
  if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
    event.preventDefault();
    searchInput.focus();
    document.querySelector("#discover").scrollIntoView({ behavior: "smooth" });
  }
});

function openLogin(action) {
  pendingLoginAction = action;
  document.querySelector("#login-message").textContent = "";
  loginDialog.showModal();
}

function openUpload() {
  if (!currentUser) {
    openLogin("upload");
    return;
  }
  document.querySelector("#upload-message").textContent = "";
  uploadDialog.showModal();
}

document.querySelectorAll("[data-open-upload]").forEach((button) => {
  button.addEventListener("click", () => {
    openUpload();
  });
});
document.querySelectorAll("[data-view-your-models]").forEach((button) => {
  button.addEventListener("click", () => {
    if (!currentUser) {
      openLogin("models");
      return;
    }
    showingOwnModels = true;
    searchInput.value = "";
    document.querySelector(".category-chip.active")?.classList.remove("active");
    document.querySelector('[data-category="All"]').classList.add("active");
    activeCategory = "All";
    renderModels();
    document.querySelector("#discover").scrollIntoView({ behavior: "smooth" });
    document.querySelector(".main-nav").classList.remove("open");
    document.querySelector(".menu-toggle").setAttribute("aria-expanded", "false");
  });
});
document.querySelectorAll(".dialog-close").forEach((button) => {
  button.addEventListener("click", () => button.closest("dialog").close());
});
for (const dialog of [uploadDialog, modelDialog, loginDialog]) {
  dialog.addEventListener("click", (event) => {
    if (event.target === dialog) dialog.close();
  });
}

document.querySelector("#account-button").addEventListener("click", () => {
  if (!currentUser) {
    openLogin(null);
    return;
  }
  currentUser = null;
  showingOwnModels = false;
  try {
    localStorage.removeItem(accountStorageKey);
  } catch (error) {
    console.error("Could not clear the saved local profile.", error);
    showToast(`Could not clear your saved profile: ${error.message}`);
  }
  renderModels();
  showToast("You are logged out");
});

document.querySelector("#login-form").addEventListener("submit", (event) => {
  event.preventDefault();
  const formData = new FormData(event.currentTarget);
  const name = String(formData.get("name") || "").trim();
  const email = String(formData.get("email") || "").trim().toLowerCase();
  if (!name || !email) {
    document.querySelector("#login-message").textContent = "Enter your name and email address.";
    return;
  }
  currentUser = { id: email, name, email };
  try {
    localStorage.setItem(accountStorageKey, JSON.stringify(currentUser));
  } catch (error) {
    currentUser = null;
    console.error("Could not save the local profile.", error);
    document.querySelector("#login-message").textContent = `Could not save your profile: ${error.message}`;
    return;
  }
  const action = pendingLoginAction;
  pendingLoginAction = null;
  loginDialog.close();
  renderModels();
  showToast(`Welcome, ${name}`);
  if (action === "upload") openUpload();
  if (action === "models") {
    showingOwnModels = true;
    renderModels();
    document.querySelector("#discover").scrollIntoView({ behavior: "smooth" });
  }
});

document.querySelector("#upload-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  if (!currentUser) {
    uploadDialog.close();
    openLogin("upload");
    return;
  }
  const form = event.currentTarget;
  const formData = new FormData(form);
  const file = formData.get("file");
  const photo = formData.get("photo");
  const message = document.querySelector("#upload-message");
  message.textContent = "";
  const title = String(formData.get("name") || "").trim();
  if (!title) {
    message.textContent = "Enter a name for your model.";
    return;
  }
  if (!(file instanceof File) || file.size === 0) {
    message.textContent = "Choose an STL file to upload.";
    return;
  }
  if (!(photo instanceof File) || photo.size === 0) {
    message.textContent = "Choose a photo of your model.";
    return;
  }
  try {
    if (!await validateSTL(file)) {
      message.textContent = "That file does not look like a valid STL.";
      return;
    }
    if (!await validateModelPhoto(photo)) {
      message.textContent = "That photo could not be opened as an image.";
      return;
    }
    const model = {
      id: crypto.randomUUID(),
      title,
      author: `by ${currentUser.name}`,
      ownerId: currentUser.id,
      category: formData.get("category"),
      tag: "Your upload",
      downloads: "0",
      rating: "—",
      shape: "upload",
      fileName: file.name,
      fileBlob: file,
      photoName: photo.name,
      photoBlob: photo,
    };
    const db = await database;
    await saveUploadedModel(db, model);
    uploadedModels.unshift(model);
    renderModels();
    uploadDialog.close();
    form.reset();
    clearPhotoPreview();
    updateUploadAvailability();
    showToast(`“${model.title}” is now in the space`);
  } catch (error) {
    console.error("Could not upload this STL model.", error);
    message.textContent = `Upload failed: ${error.message}`;
  }
});

document.querySelector("#download-model").addEventListener("click", () => {
  if (!selectedModel) {
    showToast("Select a model before downloading.");
    return;
  }
  downloadModelFile(selectedModel);
  modelDialog.close();
  showToast("Your STL download has started");
});

document.querySelector("#load-more").addEventListener("click", () => {
  showToast("You're all caught up — new designs are on the way");
});

const menuToggle = document.querySelector(".menu-toggle");
menuToggle.addEventListener("click", () => {
  const isOpen = menuToggle.getAttribute("aria-expanded") === "true";
  menuToggle.setAttribute("aria-expanded", String(!isOpen));
  document.querySelector(".main-nav").classList.toggle("open", !isOpen);
});
document.querySelectorAll(".main-nav a").forEach((link) => {
  link.addEventListener("click", () => {
    document.querySelector(".main-nav").classList.remove("open");
    menuToggle.setAttribute("aria-expanded", "false");
  });
});

database.then(async (db) => {
  const transaction = db.transaction("uploads", "readonly");
  const records = await requestResult(transaction.objectStore("uploads").getAll());
  uploadedModels = records;
  renderModels();
  updateUploadAvailability();

  window.addEventListener("pagehide", () => {
    if (photoPreviewUrl) URL.revokeObjectURL(photoPreviewUrl);
    uploadedPhotoUrls.forEach((url) => URL.revokeObjectURL(url));
  });
}).catch((error) => {
  console.error("Could not load locally uploaded STL models.", error);
  showToast(`Local model storage unavailable: ${error.message}`);
});

renderModels();
