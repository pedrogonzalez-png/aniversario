const list = document.getElementById("list");
const itemTpl = document.getElementById("itemTpl");
const modal = document.getElementById("identifyModal");
const form = document.getElementById("identifyForm");
const resetBtn = document.getElementById("resetBtn");

const socket = io();

async function api(path, opts = {}) {
  const res = await fetch(path, {
    credentials: "include",
    headers: { "Content-Type": "application/json" },
    ...opts,
  });
  if (!res.ok) throw new Error((await res.json()).error || "Erro");
  return res.json();
}

function renderItem(p) {
  const li = itemTpl.content.firstElementChild.cloneNode(true);
  li.dataset.id = p.id;
  li.querySelector(".title").textContent = p.title;
  li.querySelector(".desc").textContent = p.description || "";
  const btn = li.querySelector(".confirm");
  btn.addEventListener("click", async () => {
    btn.disabled = true;
    btn.textContent = "Confirmando...";
    try {
      await api(`/api/products/${p.id}/confirm`, { method: "POST" });
      // sumirá para todos via socket. Para este cliente, remove local também:
      li.remove();
    } catch (e) {
      alert(e.message);
      btn.disabled = false;
      btn.textContent = "Confirmar";
    }
  });
  return li;
}

async function load() {
  const data = await api("/api/products");
  list.innerHTML = "";
  data.forEach((p) => list.appendChild(renderItem(p)));
}

// Recebe confirmação em tempo real e remove da lista
socket.on("product-confirmed", ({ id }) => {
  const li = list.querySelector(`li[data-id="${id}"]`);
  if (li) li.remove();
});

socket.on("reset", () => load());

// Identificação
function needsIdentify() {
  // simples: tenta uma chamada protegida (confirm) só para ver se cookie existe? Melhor pedir sempre na 1ª visita.
  return !localStorage.getItem("identified");
}

async function identifyFlow() {
  if (!needsIdentify()) return;
  if (typeof modal.showModal === "function") modal.showModal();
  else modal.setAttribute("open", "");

  form.addEventListener(
    "submit",
    async (e) => {
      e.preventDefault();
      const name = document.getElementById("name").value.trim();
      const email = document.getElementById("email").value.trim();
      try {
        await api("/api/identify", {
          method: "POST",
          body: JSON.stringify({ name, email: email || undefined }),
        });
        localStorage.setItem("identified", "1");
        if (modal.close) modal.close();
        else modal.removeAttribute("open");
        await load();
      } catch (err) {
        alert(err.message);
      }
    },
    { once: true }
  );
}

// Reset (apenas para testar em dev)
resetBtn.addEventListener("click", async () => {
  if (!confirm("Resetar escolhas?")) return;
  try {
    await api("/api/reset", { method: "POST" });
  } catch (e) {
    alert(e.message);
  }
});

(async function init() {
  await identifyFlow();
  if (!needsIdentify()) await load();
})();
