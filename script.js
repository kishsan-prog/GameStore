const games = [];

const uploadModal = document.getElementById("uploadModal");
const detailsModal = document.getElementById("detailsModal");
const openUploadModalButton = document.getElementById("openUploadModal");
const uploadForm = document.getElementById("uploadForm");
const gamesGrid = document.getElementById("gamesGrid");
const emptyState = document.getElementById("emptyState");
const searchInput = document.getElementById("searchInput");
const resultsText = document.getElementById("resultsText");
const cardTemplate = document.getElementById("gameCardTemplate");
const serverStatus = document.getElementById("serverStatus");
const imageInput = document.getElementById("gameImage");
const imageDropzone = document.getElementById("imageDropzone");
const imagePreview = document.getElementById("imagePreview");
const detailsImage = document.getElementById("detailsImage");
const detailsTitle = document.getElementById("detailsTitle");
const detailsDescription = document.getElementById("detailsDescription");
const downloadButton = document.getElementById("downloadButton");

let activeGame = null;
let storageMode = "server";

openUploadModalButton.addEventListener("click", () => openModal(uploadModal));
searchInput.addEventListener("input", renderGames);
uploadForm.addEventListener("submit", handleUpload);

document.querySelectorAll("[data-close]").forEach((element) => {
  element.addEventListener("click", () => {
    const target = element.getAttribute("data-close");
    closeModal(target === "upload" ? uploadModal : detailsModal);
  });
});

document.addEventListener("keydown", (event) => {
  if (event.key === "Escape") {
    closeModal(uploadModal);
    closeModal(detailsModal);
  }
});

downloadButton.addEventListener("click", () => {
  if (!activeGame) {
    return;
  }

  const link = document.createElement("a");
  link.href = activeGame.zipUrl;
  link.download = activeGame.zipName;
  document.body.appendChild(link);
  link.click();
  link.remove();
});

imageDropzone.addEventListener("click", () => imageInput.click());
imageDropzone.addEventListener("keydown", (event) => {
  if (event.key === "Enter" || event.key === " ") {
    event.preventDefault();
    imageInput.click();
  }
});

imageInput.addEventListener("change", () => {
  const [file] = imageInput.files;
  if (file) {
    showImagePreview(file);
  }
});

["dragenter", "dragover"].forEach((eventName) => {
  imageDropzone.addEventListener(eventName, (event) => {
    event.preventDefault();
    imageDropzone.classList.add("is-active");
  });
});

["dragleave", "drop"].forEach((eventName) => {
  imageDropzone.addEventListener(eventName, (event) => {
    event.preventDefault();
    imageDropzone.classList.remove("is-active");
  });
});

imageDropzone.addEventListener("drop", (event) => {
  const [file] = event.dataTransfer.files;
  if (!file || !file.type.startsWith("image/")) {
    return;
  }

  const dataTransfer = new DataTransfer();
  dataTransfer.items.add(file);
  imageInput.files = dataTransfer.files;
  showImagePreview(file);
});

function openModal(modal) {
  modal.classList.remove("hidden");
  modal.setAttribute("aria-hidden", "false");
}

function closeModal(modal) {
  modal.classList.add("hidden");
  modal.setAttribute("aria-hidden", "true");
}

function showImagePreview(file) {
  const reader = new FileReader();
  reader.onload = () => {
    imagePreview.src = reader.result;
    imagePreview.classList.remove("hidden");
    imageDropzone.querySelector(".dropzone-content").classList.add("hidden");
  };
  reader.readAsDataURL(file);
}

function resetUploadForm() {
  uploadForm.reset();
  imagePreview.src = "";
  imagePreview.classList.add("hidden");
  imageDropzone.querySelector(".dropzone-content").classList.remove("hidden");
}

function setServerStatus(message) {
  serverStatus.textContent = message;
  serverStatus.classList.remove("hidden");
}

function clearServerStatus() {
  serverStatus.textContent = "";
  serverStatus.classList.add("hidden");
}

async function handleUpload(event) {
  event.preventDefault();

  const name = document.getElementById("gameName").value.trim();
  const description = document.getElementById("gameDescription").value.trim();
  const imageFile = imageInput.files[0];
  const zipFile = document.getElementById("gameZip").files[0];

  if (!name || !description || !imageFile || !zipFile) {
    return;
  }

  const submitButton = uploadForm.querySelector(".submit-button");
  submitButton.disabled = true;
  submitButton.textContent = "Uploading...";

  try {
    let game;

    if (storageMode === "server") {
      const formData = new FormData();
      formData.append("name", name);
      formData.append("description", description);
      formData.append("image", imageFile);
      formData.append("zipFile", zipFile);

      const response = await fetch("/api/games", {
        method: "POST",
        body: formData,
      });

      if (!response.ok) {
        throw new Error("Upload failed");
      }

      game = await response.json();
    } else {
      game = {
        id: crypto.randomUUID(),
        name,
        description,
        imageUrl: await fileToDataUrl(imageFile),
        zipUrl: await fileToDataUrl(zipFile),
        zipName: zipFile.name,
        createdAt: new Date().toISOString(),
      };

      await saveLocalGame(game);
    }

    games.unshift(game);
    renderGames();
    resetUploadForm();
    closeModal(uploadModal);
  } catch (error) {
    if (storageMode === "server") {
      setServerStatus("Upload failed. If you want shared uploads for friends, start the app with 'npm start' and open http://localhost:3000, then try again.");
    } else {
      setServerStatus("Upload failed in browser-only mode. Try again with a valid image and ZIP file.");
    }
  } finally {
    submitButton.disabled = false;
    submitButton.textContent = "Add to store";
  }
}

function renderGames() {
  const query = searchInput.value.trim().toLowerCase();
  const visibleGames = games.filter((game) => game.name.toLowerCase().includes(query));

  gamesGrid.innerHTML = "";

  visibleGames.forEach((game) => {
    const fragment = cardTemplate.content.cloneNode(true);
    const button = fragment.querySelector(".game-card-button");
    const image = fragment.querySelector(".game-card-image");
    const name = fragment.querySelector(".game-card-name");

    image.src = game.imageUrl;
    image.alt = game.name;
    name.textContent = game.name;

    button.addEventListener("click", () => openDetails(game));
    gamesGrid.appendChild(fragment);
  });

  const hasGames = visibleGames.length > 0;
  emptyState.classList.toggle("hidden", hasGames || games.length > 0);
  resultsText.textContent = `${visibleGames.length} game${visibleGames.length === 1 ? "" : "s"} available`;

  if (!hasGames && games.length > 0) {
    emptyState.classList.remove("hidden");
    emptyState.querySelector("h3").textContent = "No matching games";
    emptyState.querySelector("p").textContent = "Try a different search term or upload another game.";
  } else if (games.length === 0) {
    emptyState.classList.remove("hidden");
    emptyState.querySelector("h3").textContent = "No games yet";
    emptyState.querySelector("p").textContent = "Use the Upload button to add your first game to the store.";
  }
}

function openDetails(game) {
  activeGame = game;
  detailsImage.src = game.imageUrl;
  detailsImage.alt = game.name;
  detailsTitle.textContent = game.name;
  detailsDescription.textContent = game.description;
  openModal(detailsModal);
}

async function loadGames() {
  if (window.location.protocol === "file:") {
    storageMode = "browser";
    setServerStatus("Browser-only mode is active. Your uploads will persist on this device and work from index.html, but they will not be shared with friends unless you run or deploy the server.");
    const localGames = await getAllLocalGames();
    games.splice(0, games.length, ...localGames);
    renderGames();
    return;
  }

  try {
    const response = await fetch("/api/games");
    if (!response.ok) {
      throw new Error("Failed to load games");
    }

    const sharedGames = await response.json();
    games.splice(0, games.length, ...sharedGames);
    storageMode = "server";
    clearServerStatus();
  } catch (error) {
    storageMode = "browser";
    setServerStatus("Server not available, so browser-only mode is active. Uploads will persist in this browser, but they will not be shared with friends unless you run or deploy the server.");
    const localGames = await getAllLocalGames();
    games.splice(0, games.length, ...localGames);
  }

  renderGames();
}

function openDatabase() {
  return new Promise((resolve, reject) => {
    const request = window.indexedDB.open("games-playstore-db", 1);

    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains("games")) {
        db.createObjectStore("games", { keyPath: "id" });
      }
    };

    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function getAllLocalGames() {
  const db = await openDatabase();

  return new Promise((resolve, reject) => {
    const transaction = db.transaction("games", "readonly");
    const store = transaction.objectStore("games");
    const request = store.getAll();

    request.onsuccess = () => {
      const items = request.result.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
      resolve(items);
    };
    request.onerror = () => reject(request.error);
  });
}

async function saveLocalGame(game) {
  const db = await openDatabase();

  return new Promise((resolve, reject) => {
    const transaction = db.transaction("games", "readwrite");
    const store = transaction.objectStore("games");
    const request = store.put(game);

    request.onsuccess = () => resolve();
    request.onerror = () => reject(request.error);
  });
}

function fileToDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}

loadGames();
